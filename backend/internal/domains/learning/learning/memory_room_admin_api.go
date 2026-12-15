package learning

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/clientip"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/pgtext"
)

// Memory Room admin overrides: hide/show, order, and pin-default metadata over
// a gallery that is otherwise 100% derived client-side from published art
// filenames. Go has no catalog of rooms, so unlike the Scene Book there is no
// "known room ids for this item" list to validate a roomId against — the
// slug shape (memoryRoomIDPattern, shared with memory_room_choices) is the
// only server-side check available.

const maxMemoryRoomAdminBody = 32 << 10

var errMemoryRoomOverrideConflict = errors.New("memory room overrides changed; reload and try again")

// memoryRoomOverrideRow is the store-agnostic shape a MemoryRoomOverrideStore
// hands back, independent of the sqlc-generated row type.
type memoryRoomOverrideRow struct {
	ItemID          string
	RoomID          string
	PublishStatus   string
	StatusNote      *string
	StatusChangedAt time.Time
	Hidden          bool
	IsDefault       bool
	SortOrder       *int
	Version         int64
	UpdatedAt       time.Time
	UpdatedByID     *string
	UpdatedByEmail  *string
}

// The publication lifecycle an (item, room) pair moves through. A room with no
// override row at all is published — art that reaches the catalog is live by
// default, so an operator only ever records a departure from that.
const (
	memoryRoomPublished   = "published"
	memoryRoomInReview    = "in_review"
	memoryRoomUnpublished = "unpublished"
)

func validMemoryRoomPublishStatus(status string) bool {
	switch status {
	case memoryRoomPublished, memoryRoomInReview, memoryRoomUnpublished:
		return true
	}
	return false
}

// memoryRoomHiddenFor is the one place learner visibility is derived from the
// lifecycle. UpsertMemoryRoomOverride computes the stored `hidden` column the
// same way in SQL; this mirror exists for the in-memory stores used by tests.
func memoryRoomHiddenFor(status string) bool { return status != memoryRoomPublished }

// validMemoryRoomItemID bounds a staff route's {itemId} to 1-200 characters
// Postgres can store: the mux hands NUL and invalid UTF-8 through decoded,
// and either reached the text parameter as a 500.
func validMemoryRoomItemID(itemID string) bool {
	n := utf8.RuneCountInString(itemID)
	return n > 0 && n <= 200 && utf8.ValidString(itemID) && !strings.ContainsRune(itemID, 0)
}

// memoryRoomAuditContext mirrors memorySceneAuditContext's fields. Kept as its
// own type (rather than reused across features) so the memory-room admin
// surface can evolve independently of the Scene Book's.
type memoryRoomAuditContext struct {
	ActorProfileID string
	ActorEmail     string
	ActorRole      string
	IP             string
	UserAgent      string
	RequestID      string
	Reason         string
}

type memoryRoomOverrideWrite struct {
	RoomID string `json:"roomId"`
	// PublishStatus is the room's lifecycle state; empty means published (see
	// normalizeMemoryRoomWrites). The stored hidden column is derived from it.
	PublishStatus   string  `json:"publishStatus"`
	StatusNote      *string `json:"statusNote"`
	IsDefault       bool    `json:"isDefault"`
	SortOrder       *int    `json:"sortOrder"`
	ExpectedVersion int64   `json:"expectedVersion"`
}

// normalizeMemoryRoomWrites cleans each status note and gives a write without
// a status an explicit published one, so everything past validation deals in
// one vocabulary.
func normalizeMemoryRoomWrites(rooms []memoryRoomOverrideWrite) {
	for i := range rooms {
		if note := rooms[i].StatusNote; note != nil {
			*note = pgtext.Text(*note)
		}
		if rooms[i].PublishStatus == "" {
			rooms[i].PublishStatus = memoryRoomPublished
		}
	}
}

// memoryRoomStatusRequest is the body of the per-room transition route: one
// room, one decision, one reason. The whole-gallery PUT can express the same
// change, but the review desk acts on a single room it did not load a full
// draft for.
type memoryRoomStatusRequest struct {
	PublishStatus   string  `json:"publishStatus"`
	StatusNote      *string `json:"statusNote"`
	Reason          string  `json:"reason"`
	ExpectedVersion int64   `json:"expectedVersion"`
}

type memoryRoomOverridesWriteRequest struct {
	Rooms  []memoryRoomOverrideWrite `json:"rooms"`
	Reason string                    `json:"reason"`
}

// memoryRoomOverridesResetRequest is the DELETE body. ExpectedVersions names
// every override row the operator saw for the item (roomId -> version); a
// reset is refused when the item's rows no longer match it exactly, so a stale
// panel cannot wipe another operator's newer change.
type memoryRoomOverridesResetRequest struct {
	Reason           string           `json:"reason"`
	ExpectedVersions map[string]int64 `json:"expectedVersions"`
}

// MemoryRoomOverrideStore is the persistence surface for admin display
// overrides over the client-derived Memory Room gallery.
type MemoryRoomOverrideStore interface {
	ListMemoryRoomOverrides(ctx context.Context) ([]memoryRoomOverrideRow, error)
	PutMemoryRoomOverrides(
		ctx context.Context,
		itemID string,
		rooms []memoryRoomOverrideWrite,
		audit memoryRoomAuditContext,
	) ([]memoryRoomOverrideRow, error)
	SetMemoryRoomPublishStatus(
		ctx context.Context,
		itemID string,
		roomID string,
		req memoryRoomStatusRequest,
		audit memoryRoomAuditContext,
	) (memoryRoomOverrideRow, error)
	DeleteMemoryRoomOverrides(
		ctx context.Context,
		itemID string,
		expectedVersions map[string]int64,
		audit memoryRoomAuditContext,
	) error
}

// Release policy for the `memory_rooms` flag: the four admin routes here are on
// the OPEN side of the allow-list next to registerMemoryRoomChoiceRoutes
// (memory_rooms_api.go) — they are the operator's de-escalation desk and cannot
// reach a learner while the switch is off. The public mirror at the bottom is
// on the CLOSED side: it is room content. Read that table before adding a route
// here.
func (h *Handler) registerMemoryRoomAdminRoutes(mux httproute.Router) {
	free := httproute.With(mux, httproute.Free())
	h.registerMemoryRoomConsoleRoutes(httproute.With(mux, httproute.Access(httproute.Staff), httproute.Denied("forbidden")))
	// Public, unauthenticated: small, cacheable, non-sensitive display metadata
	// fetched at every learner app boot. Mirrors GET /api/billing/catalog, not
	// the owner-scoped GET /api/memory-room-choices right above it in api.go.
	free.HandleFunc("GET /api/memory-room-overrides", h.learnGated(h.handleGetPublicMemoryRoomOverrides))
}

// The console half is declared staff-only where it is handed its router. It
// keeps the name mux because the client route contract test
// (web/src/platform/api/learningRouteContract.test.ts) reads these
// registrations by their `mux.HandleFunc(` spelling.
func (h *Handler) registerMemoryRoomConsoleRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/memory-rooms", h.learnGated(h.handleListAdminMemoryRoomOverrides))
	mux.HandleFunc("PUT /api/admin/memory-rooms/{itemId}", h.learnGated(h.handlePutAdminMemoryRoomOverrides))
	mux.HandleFunc("POST /api/admin/memory-rooms/{itemId}/{roomId}/default", h.learnGated(h.handleSetDefaultMemoryRoom))
	mux.HandleFunc(
		"POST /api/admin/memory-rooms/{itemId}/{roomId}/status",
		h.learnGated(h.handleSetAdminMemoryRoomPublishStatus),
	)
	mux.HandleFunc("DELETE /api/admin/memory-rooms/{itemId}", h.learnGated(h.handleDeleteAdminMemoryRoomOverrides))
}

func (h *Handler) memoryRoomOverrideStore(w http.ResponseWriter) (MemoryRoomOverrideStore, bool) {
	return storeOrUnavailable[MemoryRoomOverrideStore](h, w, "memory room administration unavailable")
}

func (h *Handler) memoryRoomAdmin(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	p, ok := h.contentViewer(w, r)
	if !ok {
		return nil, false
	}
	if !p.CanEditContent() {
		httputil.WriteErr(w, http.StatusForbidden, "forbidden")
		return nil, false
	}
	return p, true
}

// memoryRoomDeleter gates the two routes that destroy authored room work:
// resetting an item's overrides and clearing a room's dots. The console offers
// both only with the content `delete` permission, which the legacy editor role
// lacks — editors author rooms but never remove them, as with scene retire.
func (h *Handler) memoryRoomDeleter(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	p, ok := h.memoryRoomAdmin(w, r)
	if !ok {
		return nil, false
	}
	if !p.CanDeleteContent() {
		httputil.WriteErr(w, http.StatusForbidden, "forbidden")
		return nil, false
	}
	return p, true
}

// clipUTF8 cuts s to at most max bytes where a rune starts. A plain byte cut
// can leave half a rune, which Postgres rejects as text and JSON turns into a
// replacement character.
func clipUTF8(s string, max int) string {
	if len(s) <= max {
		return s
	}
	for max > 0 && !utf8.RuneStart(s[max]) {
		max--
	}
	return s[:max]
}

func memoryRoomAuditContextFor(p *identitykit.Profile, r *http.Request) memoryRoomAuditContext {
	ua := clipUTF8(r.UserAgent(), 512)
	requestID := clipUTF8(strings.TrimSpace(r.Header.Get("X-Request-ID")), 128)
	return memoryRoomAuditContext{
		ActorProfileID: p.ID, ActorEmail: p.Email, ActorRole: p.ResolvedAdminRole(),
		IP: clientip.From(r), UserAgent: ua, RequestID: requestID,
	}
}

type adminMemoryRoomOverride struct {
	ItemID          string  `json:"itemId"`
	RoomID          string  `json:"roomId"`
	PublishStatus   string  `json:"publishStatus"`
	StatusNote      *string `json:"statusNote"`
	StatusChangedAt string  `json:"statusChangedAt"`
	Hidden          bool    `json:"hidden"`
	IsDefault       bool    `json:"isDefault"`
	SortOrder       *int    `json:"sortOrder"`
	Version         int64   `json:"version"`
	UpdatedAt       string  `json:"updatedAt"`
	UpdatedBy       *string `json:"updatedBy"`
}

func adminMemoryRoomOverrideFromRow(row memoryRoomOverrideRow) adminMemoryRoomOverride {
	updatedBy := row.UpdatedByEmail
	if updatedBy == nil {
		updatedBy = row.UpdatedByID
	}
	return adminMemoryRoomOverride{
		ItemID: row.ItemID, RoomID: row.RoomID,
		PublishStatus: row.PublishStatus, StatusNote: row.StatusNote,
		StatusChangedAt: row.StatusChangedAt.UTC().Format(time.RFC3339),
		Hidden:          row.Hidden, IsDefault: row.IsDefault,
		SortOrder: row.SortOrder, Version: row.Version,
		UpdatedAt: row.UpdatedAt.UTC().Format(time.RFC3339), UpdatedBy: updatedBy,
	}
}

// The learner-facing mirror carries publishStatus alongside hidden, but
// visibility keeps flowing through `hidden`: clients deployed before the review
// desk shipped read only that field, and the two can never disagree.
// statusNote is deliberately absent — operator notes are internal.
type publicMemoryRoomOverride struct {
	ItemID        string `json:"itemId"`
	RoomID        string `json:"roomId"`
	PublishStatus string `json:"publishStatus"`
	Hidden        bool   `json:"hidden"`
	IsDefault     bool   `json:"isDefault"`
	SortOrder     *int   `json:"sortOrder"`
}

func publicMemoryRoomOverrideFromRow(row memoryRoomOverrideRow) publicMemoryRoomOverride {
	return publicMemoryRoomOverride{
		ItemID: row.ItemID, RoomID: row.RoomID, PublishStatus: row.PublishStatus,
		Hidden: row.Hidden, IsDefault: row.IsDefault, SortOrder: row.SortOrder,
	}
}

func (h *Handler) handleListAdminMemoryRoomOverrides(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.contentViewer(w, r); !ok {
		return
	}
	store, ok := h.memoryRoomOverrideStore(w)
	if !ok {
		return
	}
	rows, err := store.ListMemoryRoomOverrides(r.Context())
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "list memory room overrides failed")
		return
	}
	out := make([]adminMemoryRoomOverride, 0, len(rows))
	for _, row := range rows {
		out = append(out, adminMemoryRoomOverrideFromRow(row))
	}
	w.Header().Set("Cache-Control", "private, no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"overrides": out})
}

// publicMemoryRoomOverrideTTL bounds staleness on replicas that did not take
// the admin write; the replica that did invalidates immediately.
const publicMemoryRoomOverrideTTL = 30 * time.Second

func (h *Handler) publicMemoryRoomOverrides(
	ctx context.Context,
	store MemoryRoomOverrideStore,
) ([]publicMemoryRoomOverride, error) {
	return h.publicMemoryRoomOverrideCache.load(ctx, publicMemoryRoomOverrideTTL,
		func(ctx context.Context) ([]publicMemoryRoomOverride, error) {
			rows, err := store.ListMemoryRoomOverrides(ctx)
			if err != nil {
				return nil, err
			}
			out := make([]publicMemoryRoomOverride, 0, len(rows))
			for _, row := range rows {
				out = append(out, publicMemoryRoomOverrideFromRow(row))
			}
			return out, nil
		})
}

func (h *Handler) invalidatePublicMemoryRoomOverrideCache() {
	c := &h.publicMemoryRoomOverrideCache
	c.mu.Lock()
	c.gen++
	c.at = time.Time{}
	c.payload = nil
	c.mu.Unlock()
}

func (h *Handler) handleGetPublicMemoryRoomOverrides(w http.ResponseWriter, r *http.Request) {
	// Room content, so it closes with the kill switch — and it closes BEFORE the
	// `public, max-age=60` header below is set, so a shared cache never holds
	// the refusal past the flag flip. See the allow-list next to
	// registerMemoryRoomChoiceRoutes.
	if !h.requireReleaseFeature(w, r, featureflags.MemoryRooms) {
		return
	}
	store, ok := h.memoryRoomOverrideStore(w)
	if !ok {
		return
	}
	out, err := h.publicMemoryRoomOverrides(r.Context(), store)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "list memory room overrides failed")
		return
	}
	// Rarely changes and is fetched at every learner app boot; a shared proxy
	// cache serving it to the next visitor for a minute is fine because it
	// carries no per-viewer or entitlement-gated content (contrast
	// sceneCacheControl, which must stay private/no-store for that reason).
	// Browsers revalidate on every boot instead of reusing their own copy, so a
	// staff member who changes a room and reloads waits at most for the shared
	// cache's minute, not a browser cache's.
	w.Header().Set("Cache-Control", "public, max-age=0, s-maxage=60")
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"overrides": out})
}

func decodeMemoryRoomOverridesWrite(
	w http.ResponseWriter,
	r *http.Request,
) (memoryRoomOverridesWriteRequest, bool) {
	r.Body = http.MaxBytesReader(w, r.Body, maxMemoryRoomAdminBody)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	var body memoryRoomOverridesWriteRequest
	if err := decoder.Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid memory room payload")
		return memoryRoomOverridesWriteRequest{}, false
	}
	if err := decoder.Decode(&struct{}{}); err != io.EOF {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid memory room payload")
		return memoryRoomOverridesWriteRequest{}, false
	}
	return body, true
}

func validateMemoryRoomOverridesWrite(itemID string, body memoryRoomOverridesWriteRequest) error {
	if !validMemoryRoomItemID(itemID) {
		return errors.New("invalid itemId")
	}
	if len(body.Rooms) == 0 {
		return errors.New("rooms is required")
	}
	if n := utf8.RuneCountInString(body.Reason); n < 3 || n > 500 {
		return errors.New("reason must be 3-500 characters")
	}
	seen := make(map[string]bool, len(body.Rooms))
	defaults := 0
	for i := range body.Rooms {
		room := body.Rooms[i]
		if !memoryRoomIDPattern.MatchString(room.RoomID) {
			return fmt.Errorf("room %q roomId must be a slug of 1 to 80 characters", room.RoomID)
		}
		if seen[room.RoomID] {
			return fmt.Errorf("duplicate room %q", room.RoomID)
		}
		seen[room.RoomID] = true
		if room.ExpectedVersion < 0 {
			return fmt.Errorf("room %q expectedVersion must be >= 0", room.RoomID)
		}
		// sort_order is a Postgres integer; pgInt4Ptr truncates to int32, so a
		// larger value would silently wrap instead of failing.
		if room.SortOrder != nil && (*room.SortOrder < 0 || *room.SortOrder > math.MaxInt32) {
			return fmt.Errorf("room %q sortOrder must be between 0 and %d", room.RoomID, math.MaxInt32)
		}
		if !validMemoryRoomPublishStatus(room.PublishStatus) {
			return fmt.Errorf(
				"room %q publishStatus must be published, in_review, or unpublished", room.RoomID,
			)
		}
		if err := validateMemoryRoomStatusNote(room.StatusNote); err != nil {
			return fmt.Errorf("room %q %s", room.RoomID, err.Error())
		}
		if room.IsDefault {
			// The database rejects this too (see
			// memory_room_overrides_default_is_published_check); catching it here
			// turns a 500 into a message naming the room.
			if room.PublishStatus != memoryRoomPublished {
				return fmt.Errorf("room %q cannot be the default while it is not published", room.RoomID)
			}
			defaults++
		}
	}
	if defaults > 1 {
		return errors.New("only one room may be the default")
	}
	return nil
}

func validateMemoryRoomStatusNote(note *string) error {
	if note == nil {
		return nil
	}
	if n := utf8.RuneCountInString(strings.TrimSpace(*note)); n == 0 || n > 500 {
		return errors.New("statusNote must be 1-500 characters when present")
	}
	return nil
}

func (h *Handler) handlePutAdminMemoryRoomOverrides(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.memoryRoomAdmin(w, r)
	if !ok {
		return
	}
	itemID := strings.TrimSpace(r.PathValue("itemId"))
	body, ok := decodeMemoryRoomOverridesWrite(w, r)
	if !ok {
		return
	}
	body.Reason = strings.TrimSpace(pgtext.Text(body.Reason))
	normalizeMemoryRoomWrites(body.Rooms)
	if err := validateMemoryRoomOverridesWrite(itemID, body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	store, ok := h.memoryRoomOverrideStore(w)
	if !ok {
		return
	}
	defer h.invalidatePublicMemoryRoomOverrideCache()
	audit := memoryRoomAuditContextFor(actor, r)
	audit.Reason = body.Reason
	rows, err := store.PutMemoryRoomOverrides(r.Context(), itemID, body.Rooms, audit)
	if errors.Is(err, errMemoryRoomOverrideConflict) {
		httputil.WriteErr(w, http.StatusConflict, err.Error())
		return
	}
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "update memory room overrides failed")
		return
	}
	out := make([]adminMemoryRoomOverride, 0, len(rows))
	for _, row := range rows {
		out = append(out, adminMemoryRoomOverrideFromRow(row))
	}
	w.Header().Set("Cache-Control", "private, no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"overrides": out})
}

func (h *Handler) handleDeleteAdminMemoryRoomOverrides(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.memoryRoomDeleter(w, r)
	if !ok {
		return
	}
	itemID := strings.TrimSpace(r.PathValue("itemId"))
	if !validMemoryRoomItemID(itemID) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid itemId")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxMemoryRoomAdminBody)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	var body memoryRoomOverridesResetRequest
	if err := decoder.Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid memory room reset payload")
		return
	}
	if err := decoder.Decode(&struct{}{}); err != io.EOF {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid memory room reset payload")
		return
	}
	body.Reason = strings.TrimSpace(pgtext.Text(body.Reason))
	if err := validateMemoryRoomOverridesReset(body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	store, ok := h.memoryRoomOverrideStore(w)
	if !ok {
		return
	}
	defer h.invalidatePublicMemoryRoomOverrideCache()
	audit := memoryRoomAuditContextFor(actor, r)
	audit.Reason = body.Reason
	err := store.DeleteMemoryRoomOverrides(r.Context(), itemID, body.ExpectedVersions, audit)
	if errors.Is(err, errMemoryRoomOverrideConflict) {
		httputil.WriteErr(w, http.StatusConflict, err.Error())
		return
	}
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "reset memory room overrides failed")
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func validateMemoryRoomOverridesReset(body memoryRoomOverridesResetRequest) error {
	if n := utf8.RuneCountInString(body.Reason); n < 3 || n > 500 {
		return errors.New("reason must be 3-500 characters")
	}
	for roomID, version := range body.ExpectedVersions {
		if !memoryRoomIDPattern.MatchString(roomID) {
			return fmt.Errorf("room %q roomId must be a slug of 1 to 80 characters", roomID)
		}
		if version < 1 {
			return fmt.Errorf("room %q expectedVersion must be >= 1", roomID)
		}
	}
	return nil
}

// memoryRoomResetDrifted reports whether the item's current override rows
// differ from the versions the operator reset against: a row changed, a row
// appeared, or an expected row is gone.
func memoryRoomResetDrifted(current []memoryRoomOverrideRow, expected map[string]int64) bool {
	if len(current) != len(expected) {
		return true
	}
	for _, row := range current {
		if version, ok := expected[row.RoomID]; !ok || version != row.Version {
			return true
		}
	}
	return false
}

// handleSetAdminMemoryRoomPublishStatus moves one room through the publication
// lifecycle: send to review, publish, or unpublish. It is a narrower operation
// than the whole-gallery PUT — the review desk acts on a single room without
// holding the item's full ordering draft — and it records the transition itself
// as the audit action, so the log reads "publish"/"unpublish" rather than a
// generic "update".
func (h *Handler) handleSetAdminMemoryRoomPublishStatus(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.memoryRoomAdmin(w, r)
	if !ok {
		return
	}
	itemID := strings.TrimSpace(r.PathValue("itemId"))
	roomID := strings.TrimSpace(r.PathValue("roomId"))

	r.Body = http.MaxBytesReader(w, r.Body, maxMemoryRoomAdminBody)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	var body memoryRoomStatusRequest
	if err := decoder.Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid memory room status payload")
		return
	}
	if err := decoder.Decode(&struct{}{}); err != io.EOF {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid memory room status payload")
		return
	}
	body.Reason = strings.TrimSpace(pgtext.Text(body.Reason))

	if note := body.StatusNote; note != nil {
		*note = pgtext.Text(*note)
	}
	if err := validateMemoryRoomStatusRequest(itemID, roomID, body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}

	store, ok := h.memoryRoomOverrideStore(w)
	if !ok {
		return
	}
	defer h.invalidatePublicMemoryRoomOverrideCache()
	audit := memoryRoomAuditContextFor(actor, r)
	audit.Reason = body.Reason
	row, err := store.SetMemoryRoomPublishStatus(r.Context(), itemID, roomID, body, audit)
	if errors.Is(err, errMemoryRoomOverrideConflict) {
		httputil.WriteErr(w, http.StatusConflict, err.Error())
		return
	}
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "memory room status change failed")
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"override": adminMemoryRoomOverrideFromRow(row),
	})
}

func validateMemoryRoomStatusRequest(
	itemID string,
	roomID string,
	body memoryRoomStatusRequest,
) error {
	if !validMemoryRoomItemID(itemID) {
		return errors.New("invalid itemId")
	}
	if !memoryRoomIDPattern.MatchString(roomID) {
		return errors.New("roomId must be a slug of 1 to 80 characters")
	}
	if !validMemoryRoomPublishStatus(body.PublishStatus) {
		return errors.New("publishStatus must be published, in_review, or unpublished")
	}
	if err := validateMemoryRoomStatusNote(body.StatusNote); err != nil {
		return err
	}
	if n := utf8.RuneCountInString(body.Reason); n < 3 || n > 500 {
		return errors.New("reason must be 3-500 characters")
	}
	if body.ExpectedVersion < 0 {
		return errors.New("expectedVersion must be >= 0")
	}
	return nil
}
