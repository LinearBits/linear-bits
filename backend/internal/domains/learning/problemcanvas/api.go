package problemcanvas

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"net/http"
	"regexp"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/itemalias"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	// MaxDocBytes caps one decoded Yjs document.
	MaxDocBytes = 2 << 20
	// maxBodyBytes leaves room for base64's 4/3 expansion of MaxDocBytes plus
	// the JSON envelope.
	maxBodyBytes = 3 << 20
	// MaxCanvasesPerProfile caps how many problems one learner can hold a
	// canvas for, and is the list endpoint's limit, so the list is complete.
	// Writing a canvas that already exists is always allowed.
	MaxCanvasesPerProfile = 1000
)

// Catalog item ids: slugs, optionally namespaced with ':' or '.'.
var itemIDPattern = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$`)

// Store defines the data access methods required by this domain.
type Store interface {
	ListProblemCanvases(ctx context.Context, profileID string, limit int) ([]Summary, error)
	// GetProblemCanvas returns nil, nil when there is no canvas.
	GetProblemCanvas(ctx context.Context, profileID, itemID string) (*Canvas, error)
	// SaveProblemCanvas writes only a catalog item, only when base matches the
	// stored copy, and only creates a canvas below maxCanvases; the result's
	// Status says which of those refused.
	SaveProblemCanvas(ctx context.Context, profileID, itemID string, doc []byte, reset bool, base Base, maxCanvases int) (SaveResult, error)
}

type Handler struct {
	repo                  Store
	auth                  identitykit.Authenticator
	flags                 featureflags.Gate
	versionEngine         entitlementkit.Resolver
	versionHistoryEnabled bool
	maxCanvases           func(ctx context.Context) int
}

// HandlerOption configures optional dependencies on a problemcanvas Handler.
type HandlerOption func(*Handler)

// WithMaxCanvases installs a live provider for the per-profile study canvas cap.
func WithMaxCanvases(fn func(ctx context.Context) int) HandlerOption {
	return func(h *Handler) {
		h.maxCanvases = fn
	}
}

// WithFeatureGate installs the operator kill-switch layer for `study_canvas`.
func WithFeatureGate(flags featureflags.Gate) HandlerOption {
	return func(h *Handler) { h.flags = flags }
}

func (h *Handler) maxCanvasesLimit(ctx context.Context) int {
	if h != nil && h.maxCanvases != nil {
		if n := h.maxCanvases(ctx); n > 0 {
			return n
		}
	}
	return MaxCanvasesPerProfile
}

func NewHandler(repo Store, auth identitykit.Authenticator, opts ...HandlerOption) *Handler {
	h := &Handler{repo: repo, auth: auth}
	for _, opt := range opts {
		if opt != nil {
			opt(h)
		}
	}
	return h
}

// Register mounts the study-canvas routes.
//
// Policy for the `study_canvas` release flag (defaultOn true, failureMode
// open) — a drain: stop writing, keep the learner's work in reach.
//
//	closed:	PUT /api/problem-canvases/{itemId} — every save, and a reset,
//		since a reset is a write of a fresh document.
//	open:	GET /api/problem-canvases — read: the list of canvases.
//		GET /api/problem-canvases/{itemId} — read: a learner can still open
//		and copy out their work while the surface is paused.
//		DELETE /api/problem-canvases/{itemId} — writes nothing (canvases are
//		reset, never deleted); it only explains that, so there is nothing
//		to stop.
//
// release_flags_test.go pins both sides against Register.
func (h *Handler) Register(mux httproute.Router) {
	saved := httproute.With(mux, httproute.Access(httproute.User), httproute.Entitlement(entitlementkit.FlagPersonalization))
	free := httproute.With(mux, httproute.Access(httproute.User), httproute.Free())
	saved.HandleFunc("GET /api/problem-canvases", h.handleList)
	saved.HandleFunc("GET /api/problem-canvases/{itemId}", h.handleGet)
	saved.HandleFunc("PUT /api/problem-canvases/{itemId}", h.handlePut)
	free.HandleFunc("DELETE /api/problem-canvases/{itemId}", h.handleDelete)
	h.registerVersions(mux)
}

type summaryJSON struct {
	ItemID    string     `json:"itemId"`
	UpdatedAt time.Time  `json:"updatedAt"`
	ResetAt   *time.Time `json:"resetAt"`
}

// staleJSON answers a write whose base is not the stored copy: updatedAt is the
// stored copy's version, so the client can fetch it, merge and save again.
type staleJSON struct {
	Error     string    `json:"error"`
	UpdatedAt time.Time `json:"updatedAt"`
}

type canvasJSON struct {
	ItemID    string     `json:"itemId"`
	Update    string     `json:"update"`
	UpdatedAt time.Time  `json:"updatedAt"`
	ResetAt   *time.Time `json:"resetAt"`
}

func toSummaryJSON(s Summary) summaryJSON {
	return summaryJSON(s)
}

// signedIn answers 401 for a missing or guest profile.
func (h *Handler) signedIn(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return nil, false
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return nil, false
	}
	return p, true
}

func itemIDFrom(w http.ResponseWriter, r *http.Request) (string, bool) {
	id := r.PathValue("itemId")
	if !itemIDPattern.MatchString(id) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid item id")
		return "", false
	}
	// A retired twin's canvas moved to its canonical item (migration 375).
	return itemalias.Canonical(id), true
}

func (h *Handler) handleList(w http.ResponseWriter, r *http.Request) {
	p, ok := h.signedIn(w, r)
	if !ok {
		return
	}
	list, err := h.repo.ListProblemCanvases(r.Context(), p.ID, h.maxCanvasesLimit(r.Context()))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	out := make([]summaryJSON, len(list))
	for i, s := range list {
		out[i] = toSummaryJSON(s)
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (h *Handler) handleGet(w http.ResponseWriter, r *http.Request) {
	p, ok := h.signedIn(w, r)
	if !ok {
		return
	}
	itemID, ok := itemIDFrom(w, r)
	if !ok {
		return
	}
	c, err := h.repo.GetProblemCanvas(r.Context(), p.ID, itemID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if c == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, canvasJSON{
		ItemID:    c.ItemID,
		Update:    base64.StdEncoding.EncodeToString(c.Doc),
		UpdatedAt: c.UpdatedAt,
		ResetAt:   c.ResetAt,
	})
}

// handlePut saves the whole document: {"update": base64, "reset": bool,
// "baseUpdatedAt": string|null}. baseUpdatedAt is the updatedAt of the copy the
// update builds on, echoed exactly:
//   - absent: write unconditionally;
//   - null: the client has never seen a server copy, so only create one;
//   - a timestamp: write only while the stored copy still has that updatedAt
//     (or create when there is none).
//
// A refused base answers 412 {"error":"canvas changed","updatedAt":<stored>};
// an item outside the catalog 404; a new canvas past the cap 409.
func (h *Handler) handlePut(w http.ResponseWriter, r *http.Request) {
	if !featureflags.Enabled(r.Context(), h.flags, featureflags.StudyCanvas) {
		w.Header().Set("Retry-After", "60")
		httputil.WriteErr(w, http.StatusServiceUnavailable, "feature temporarily unavailable")
		return
	}
	p, ok := h.signedIn(w, r)
	if !ok {
		return
	}
	itemID, ok := itemIDFrom(w, r)
	if !ok {
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxBodyBytes)
	var body struct {
		Update string `json:"update"`
		Reset  bool   `json:"reset"`
		// Raw, so an absent key and an explicit null stay distinguishable.
		BaseUpdatedAt json.RawMessage `json:"baseUpdatedAt"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeDecodeErr(w, err)
		return
	}
	base, err := parseBase(body.BaseUpdatedAt)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "baseUpdatedAt must be an RFC 3339 timestamp or null")
		return
	}
	doc, err := base64.StdEncoding.DecodeString(body.Update)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "update must be base64")
		return
	}
	if len(doc) == 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "update is empty")
		return
	}
	if len(doc) > MaxDocBytes {
		httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "canvas too large")
		return
	}
	res, err := h.repo.SaveProblemCanvas(r.Context(), p.ID, itemID, doc, body.Reset, base, h.maxCanvasesLimit(r.Context()))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	switch res.Status {
	case Saved:
		httputil.WriteJSON(w, http.StatusOK, toSummaryJSON(res.Summary))
	case SaveStale:
		httputil.WriteJSON(w, http.StatusPreconditionFailed, staleJSON{Error: "canvas changed", UpdatedAt: res.CurrentUpdatedAt})
	case SaveUnknownItem:
		httputil.WriteErr(w, http.StatusNotFound, "unknown problem")
	case SaveOverCap:
		httputil.WriteErr(w, http.StatusConflict, "too many study canvases")
	default:
		httputil.WriteErr(w, http.StatusInternalServerError, "save failed")
	}
}

// parseBase reads baseUpdatedAt: absent is unconditional, null is create-only,
// a timestamp is the version the write must replace.
func parseBase(raw json.RawMessage) (Base, error) {
	if len(raw) == 0 {
		return Base{}, nil
	}
	if string(raw) == "null" {
		return Base{Checked: true}, nil
	}
	var s string
	if err := json.Unmarshal(raw, &s); err != nil {
		return Base{}, err
	}
	t, err := time.Parse(time.RFC3339Nano, s)
	if err != nil {
		return Base{}, err
	}
	t = t.UTC()
	return Base{Checked: true, UpdatedAt: &t}, nil
}

// handleDelete is registered so a DELETE gets an explanation instead of the
// mux's plain-text 405: a study canvas is reset, never deleted.
func (h *Handler) handleDelete(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.signedIn(w, r); !ok {
		return
	}
	w.Header().Set("Allow", "GET, PUT")
	httputil.WriteErr(w, http.StatusMethodNotAllowed, "study canvases cannot be deleted; reset instead")
}

// writeDecodeErr answers 413 for a body past maxBodyBytes, so the client can
// tell "too big to save" from a malformed request.
func writeDecodeErr(w http.ResponseWriter, err error) {
	var tooLarge *http.MaxBytesError
	if errors.As(err, &tooLarge) {
		httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "canvas too large")
		return
	}
	httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
}
