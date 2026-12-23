package orbit

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/jackc/pgx/v5/pgconn"
)

// Authenticator resolves the (optional) signed-in viewer.
type Authenticator interface {
	ProfileFromRequest(ctx context.Context, r *http.Request) (*identitykit.Profile, int, string)
}

// auditExecutor is what audit.Record needs; *pgxpool.Pool satisfies it.
type auditExecutor interface {
	Exec(context.Context, string, ...any) (pgconn.CommandTag, error)
}

// Handler serves the orbit read and the account-only writes.
type Handler struct {
	repo  Store
	auth  Authenticator
	flags featureflags.Gate
	audit auditExecutor
	now   func() time.Time
}

// HandlerOption configures optional dependencies on an orbit Handler.
type HandlerOption func(*Handler)

// WithFeatureGate wires the release flag gate for orbit routes.
func WithFeatureGate(flags featureflags.Gate) HandlerOption {
	return func(h *Handler) { h.flags = flags }
}

// WithAuditExecutor turns on the admin audit trail for moderator deletes.
func WithAuditExecutor(exec auditExecutor) HandlerOption {
	return func(h *Handler) { h.audit = exec }
}

func NewHandler(repo Store, auth Authenticator, opts ...HandlerOption) *Handler {
	h := &Handler{repo: repo, auth: auth, now: time.Now}
	for _, opt := range opts {
		if opt != nil {
			opt(h)
		}
	}
	return h
}

// Register mounts the orbit routes.
//
// Policy for the `orbit` release flag (defaultOn true, failureMode open):
//
//	closed:	every route below, reads included. An operator reaches for this
//		switch because of what people wrote, so a read that keeps serving
//		the thread defeats it. The client hides the whole surface on the
//		same flag, so with it off nothing on the page asks for these.
//	open:	nothing. There is no operator desk in this package; moderation is
//		DELETE /api/orbit/comments/{id} under the feedback module grant, and
//		it closes with the rest because a takedown is the time to stop
//		writing, not to keep pruning.
//
// release_flags_test.go pins the closed list against Register.
func (h *Handler) Register(mux httproute.Router) {
	mux.HandleFunc("GET /api/orbit/{entityType}/{entityId}", h.released(h.handleSnapshot))
	mux.HandleFunc("PUT /api/orbit/{entityType}/{entityId}/reaction", h.released(h.handlePutReaction))
	mux.HandleFunc("DELETE /api/orbit/{entityType}/{entityId}/reaction", h.released(h.handleDeleteReaction))
	mux.HandleFunc("GET /api/orbit/{entityType}/{entityId}/comments", h.released(h.handleListComments))
	mux.HandleFunc("POST /api/orbit/{entityType}/{entityId}/comments", h.released(h.handlePostComment))
	mux.HandleFunc("GET /api/orbit/comments/mine", h.released(h.handleListMyComments))
	mux.HandleFunc("PATCH /api/orbit/comments/{id}", h.released(h.handleEditComment))
	mux.HandleFunc("DELETE /api/orbit/comments/{id}", h.released(h.handleDeleteComment))
}

func (h *Handler) released(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !featureflags.Enabled(r.Context(), h.flags, featureflags.Orbit) {
			w.Header().Set("Retry-After", "60")
			httputil.WriteErr(w, http.StatusServiceUnavailable, "feature temporarily unavailable")
			return
		}
		next(w, r)
	}
}

func (h *Handler) clock() time.Time {
	if h.now == nil {
		return time.Now()
	}
	return h.now()
}

func (h *Handler) store(w http.ResponseWriter) (Store, bool) {
	if h.repo == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "orbit unavailable")
		return nil, false
	}
	return h.repo, true
}

// viewer resolves the signed-in profile without requiring one. A guest or an
// expired session reads the orbit like anyone else.
func (h *Handler) viewer(r *http.Request) *identitykit.Profile {
	if h.auth == nil {
		return nil
	}
	p, code, _ := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 || p == nil || p.IsAnonymous {
		return nil
	}
	return p
}

// author is the write-side viewer: a real account or a 401. Anonymous guest
// profiles are refused with the same status so the client's one recovery
// path (prompt sign-in) covers both.
func (h *Handler) author(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	if h.auth == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "auth unavailable")
		return nil, false
	}
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return nil, false
	}
	if p == nil || p.IsAnonymous || strings.TrimSpace(p.ID) == "" {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return nil, false
	}
	return p, true
}

func (h *Handler) entity(w http.ResponseWriter, r *http.Request) (string, string, bool) {
	entityType, entityID, err := normalizeEntity(r.PathValue("entityType"), r.PathValue("entityId"))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return "", "", false
	}
	return entityType, entityID, true
}

// visible answers 404 for a write to an entity its id space does not show.
func (h *Handler) visible(w http.ResponseWriter, r *http.Request, store Store, entityType, entityID string) bool {
	ok, err := store.EntityVisible(r.Context(), entityType, entityID)
	if err != nil {
		h.fail(w, r, err, "orbit read failed")
		return false
	}
	if !ok {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return false
	}
	return true
}

func (h *Handler) fail(w http.ResponseWriter, r *http.Request, err error, msg string) {
	httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, msg)
}

func decode(w http.ResponseWriter, r *http.Request, dst any) bool {
	decoder := json.NewDecoder(r.Body)
	if err := decoder.Decode(dst); err != nil {
		writeDecodeError(w, err)
		return false
	}
	// Reject trailing JSON: a second document after the body is a bug in the
	// caller, never a second request.
	if err := decoder.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		writeDecodeError(w, err)
		return false
	}
	return true
}

func writeDecodeError(w http.ResponseWriter, err error) {
	var tooLarge *http.MaxBytesError
	if errors.As(err, &tooLarge) {
		httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "request too large")
		return
	}
	httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
}

func pageLimit(r *http.Request) int {
	n, err := strconv.Atoi(r.URL.Query().Get("limit"))
	if err != nil || n <= 0 {
		return defaultCommentsPage
	}
	if n > maxCommentsPage {
		return maxCommentsPage
	}
	return n
}

func commentsCursor(w http.ResponseWriter, r *http.Request) (time.Time, string, bool) {
	var before time.Time
	if raw := strings.TrimSpace(r.URL.Query().Get("before")); raw != "" {
		parsed, err := time.Parse(time.RFC3339Nano, raw)
		if err != nil {
			httputil.WriteErr(w, http.StatusBadRequest, "before must be an RFC3339 timestamp")
			return time.Time{}, "", false
		}
		before = parsed.UTC()
	}
	beforeID := strings.TrimSpace(r.URL.Query().Get("beforeId"))
	if before.IsZero() && beforeID != "" {
		httputil.WriteErr(w, http.StatusBadRequest, "beforeId requires before")
		return time.Time{}, "", false
	}
	if len(beforeID) > maxEntityIDLen || strings.ContainsRune(beforeID, 0) || !utf8.ValidString(beforeID) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid beforeId")
		return time.Time{}, "", false
	}
	return before, beforeID, true
}

func stampMine(comments []Comment, viewer *identitykit.Profile) []Comment {
	if viewer == nil {
		return comments
	}
	for i := range comments {
		comments[i].Mine = comments[i].authorID != "" && comments[i].authorID == viewer.ID
	}
	return comments
}

// canModerate is who may remove someone else's comment. Moderation rides the
// feedback grant (pruning what learners wrote is the same job as triaging what
// they reported) or the Community module, and like every other destructive
// action it needs `manage`: CanManageFeedback admits a view-only grantee, who
// may read the inbox but not change it.
func canModerate(p *identitykit.Profile) bool {
	return p.CanManageModule(identitykit.ModuleFeedback) || p.CanManageModule(identitykit.ModuleCommunity)
}

func optionalReaction(reaction string) *string {
	if reaction == "" {
		return nil
	}
	return &reaction
}

// publicComment and publicElectrons bound the identity shown beside a comment
// or on an electron. profiles.display_name and avatar_seed have no limit in the
// database, so a row written before the write paths were bounded can still hold
// megabytes, and the snapshot is a public, uncacheable read of a page of
// comments plus every shell's electrons. Clipping on the way out keeps such a
// row readable instead of rejecting it, and needs no migration.
func publicComment(c Comment) Comment {
	if c.Author != nil {
		c.Author = &Author{
			ProfileID:   c.Author.ProfileID,
			DisplayName: identitykit.NormalizeDisplayName(c.Author.DisplayName),
			AvatarSeed:  identitykit.NormalizeAvatarSeed(c.Author.AvatarSeed),
		}
	}
	return c
}

func publicComments(comments []Comment) []Comment {
	for i := range comments {
		comments[i] = publicComment(comments[i])
	}
	return comments
}

// maskProfileIDs swaps each account id on a thread read for one that is stable
// within the entity (the client keys faces by it) but cannot be joined across
// entities into one learner's activity. The viewer's own id stays real, since
// the client finds its own electron by it, and so does a moderator's view.
func maskProfileIDs(entityType, entityID string, viewer *identitykit.Profile, electrons []Electron, comments []Comment) {
	if viewer != nil && canModerate(viewer) {
		return
	}
	mask := func(id string) string {
		if id == "" || (viewer != nil && id == viewer.ID) {
			return id
		}
		sum := sha256.Sum256([]byte("orbit-face\x00" + entityType + "\x00" + entityID + "\x00" + id))
		return "f_" + hex.EncodeToString(sum[:12])
	}
	for i := range electrons {
		electrons[i].ProfileID = mask(electrons[i].ProfileID)
	}
	for i := range comments {
		if comments[i].Author != nil {
			comments[i].Author.ProfileID = mask(comments[i].Author.ProfileID)
		}
	}
}

func publicElectrons(electrons []Electron) []Electron {
	for i := range electrons {
		electrons[i].DisplayName = identitykit.NormalizeDisplayName(electrons[i].DisplayName)
		electrons[i].AvatarSeed = identitykit.NormalizeAvatarSeed(electrons[i].AvatarSeed)
	}
	return electrons
}

// handleSnapshot is a PUBLIC read: a guest weighing up whether to sign in is
// exactly who the shell counts are for.
func (h *Handler) handleSnapshot(w http.ResponseWriter, r *http.Request) {
	store, ok := h.store(w)
	if !ok {
		return
	}
	entityType, entityID, ok := h.entity(w, r)
	if !ok {
		return
	}
	ctx := r.Context()
	viewer := h.viewer(r)
	votes := OffersReactions(entityType)

	var (
		electrons []Electron
		overflow  map[string]int
		err       error
	)
	// A comments-only thread never shows a vote, so it never reads one either
	// (a plan template can still hold votes cast before it became one).
	if votes {
		electrons, overflow, err = store.Electrons(ctx, entityType, entityID, electronsPerShell)
		if err != nil {
			h.fail(w, r, err, "orbit read failed")
			return
		}
	}
	// Electrons already carries every shell's full size (the capped electrons
	// plus the overflow), so the shell counts need no separate group-by.
	counts := shellCounts(electrons, overflow)
	comments, err := store.ListComments(ctx, entityType, entityID, time.Time{}, "", defaultCommentsPage)
	if err != nil {
		h.fail(w, r, err, "orbit read failed")
		return
	}
	count, err := store.CountComments(ctx, entityType, entityID)
	if err != nil {
		h.fail(w, r, err, "orbit read failed")
		return
	}
	if electrons == nil {
		electrons = []Electron{}
	}
	if overflow == nil {
		overflow = map[string]int{}
	}
	snapshot := Snapshot{
		EntityType:   entityType,
		EntityID:     entityID,
		Levels:       levels(counts),
		Electrons:    publicElectrons(electrons),
		Overflow:     overflow,
		Comments:     stampMine(publicComments(threadComments(entityType, comments)), viewer),
		CommentCount: count,
	}
	maskProfileIDs(entityType, entityID, viewer, snapshot.Electrons, snapshot.Comments)
	if viewer != nil {
		if votes {
			mine, err := store.MyReaction(ctx, entityType, entityID, viewer.ID)
			if err != nil {
				h.fail(w, r, err, "orbit read failed")
				return
			}
			snapshot.Mine = optionalReaction(mine)
		}
		snapshot.CanModerate = canModerate(viewer)
	}
	if len(comments) == defaultCommentsPage {
		last := comments[len(comments)-1]
		at := last.CreatedAt
		snapshot.NextBefore = &at
		snapshot.NextBeforeID = last.ID
	}
	// Mine and canModerate are per viewer: never let a shared cache serve them.
	w.Header().Set("Cache-Control", "private, no-store")
	httputil.WriteJSON(w, http.StatusOK, snapshot)
}

// shellCounts is the per-reaction total: the electrons shown plus the overflow
// beyond the per-shell cap.
func shellCounts(electrons []Electron, overflow map[string]int) map[string]int {
	counts := make(map[string]int, len(overflow))
	for _, e := range electrons {
		counts[e.Reaction]++
	}
	for reaction, extra := range overflow {
		counts[reaction] += extra
	}
	return counts
}

// threadComments drops the vote stamp from a comments-only thread's comments:
// a remark posted before the entity stopped taking votes still carries one.
func threadComments(entityType string, comments []Comment) []Comment {
	if OffersReactions(entityType) {
		return comments
	}
	for i := range comments {
		comments[i].Reaction = ""
	}
	return comments
}

type orbitLevelsResponse struct {
	Levels []LevelCount `json:"levels"`
	Mine   *string      `json:"mine"`
}

func (h *Handler) writeLevels(w http.ResponseWriter, r *http.Request, store Store, entityType, entityID, mine string) {
	counts, err := store.Levels(r.Context(), entityType, entityID)
	if err != nil {
		h.fail(w, r, err, "orbit read failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, orbitLevelsResponse{
		Levels: levels(counts),
		Mine:   optionalReaction(mine),
	})
}

func (h *Handler) handlePutReaction(w http.ResponseWriter, r *http.Request) {
	p, ok := h.author(w, r)
	if !ok {
		return
	}
	store, ok := h.store(w)
	if !ok {
		return
	}
	entityType, entityID, ok := h.entity(w, r)
	if !ok {
		return
	}
	// DELETE stays open on these: it clears a vote cast before the entity
	// became comments-only.
	if !OffersReactions(entityType) {
		httputil.WriteErr(w, http.StatusBadRequest, "this discussion takes comments only")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxRequestBody)
	var in struct {
		Reaction string `json:"reaction"`
	}
	if !decode(w, r, &in) {
		return
	}
	reaction, ok := normalizeReaction(in.Reaction)
	if !ok {
		httputil.WriteErr(w, http.StatusBadRequest, "reaction must be one of "+strings.Join(ReactionOrder, ", "))
		return
	}
	if !h.visible(w, r, store, entityType, entityID) {
		return
	}
	if err := store.UpsertReaction(r.Context(), entityType, entityID, p.ID, reaction); err != nil {
		h.fail(w, r, err, "reaction write failed")
		return
	}
	h.writeLevels(w, r, store, entityType, entityID, reaction)
}

func (h *Handler) handleDeleteReaction(w http.ResponseWriter, r *http.Request) {
	p, ok := h.author(w, r)
	if !ok {
		return
	}
	store, ok := h.store(w)
	if !ok {
		return
	}
	entityType, entityID, ok := h.entity(w, r)
	if !ok {
		return
	}
	if err := store.DeleteReaction(r.Context(), entityType, entityID, p.ID); err != nil {
		h.fail(w, r, err, "reaction write failed")
		return
	}
	h.writeLevels(w, r, store, entityType, entityID, "")
}
