package canvas

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/pgtext"
)

// Store defines the data access methods required by this domain.
type Store interface {
	ListCanvases(ctx context.Context, profileID string, before *CanvasCursor) ([]map[string]any, error)
	CreateCanvas(ctx context.Context, ownerProfileID, title string, doc json.RawMessage, roomCode *string) (string, time.Time, error)
	GetCanvas(ctx context.Context, id string) (*Canvas, error)
	// UpdateCanvas with a non-nil expectedUpdatedAt writes only while the row is
	// still that version; otherwise it returns a *StaleCanvasError.
	UpdateCanvas(ctx context.Context, id, ownerProfileID string, doc json.RawMessage, title *string, roomCode *string, expectedUpdatedAt *time.Time) (time.Time, bool, error)
	DeleteCanvas(ctx context.Context, id, ownerProfileID string) (bool, error)
	UpdateCanvasArchived(ctx context.Context, id, ownerProfileID string, archived bool) (*time.Time, bool, error)
}

// MaxCanvasesPerProfile caps how many saved canvases one account holds (each
// up to the request body limit), archived ones included. Study canvases have
// their own cap (problemcanvas.MaxCanvasesPerProfile).
const MaxCanvasesPerProfile = 500

// ErrCanvasLimit means the owner already holds MaxCanvasesPerProfile canvases.
var ErrCanvasLimit = errors.New("canvas limit reached")

// StaleCanvasError reports a save made against a version of the canvas that a
// newer save has since replaced.
type StaleCanvasError struct{ UpdatedAt time.Time }

func (e *StaleCanvasError) Error() string { return "canvas changed since it was opened" }

type limitedCanvasStore interface {
	CreateCanvasWithLimit(ctx context.Context, ownerProfileID, title string, doc json.RawMessage, roomCode *string, maxCanvases int) (string, time.Time, error)
}

type Handler struct {
	repo        Store
	auth        identitykit.Authenticator
	evictDoc    func(doc string)
	maxCanvases func(ctx context.Context) int
}

// WithMaxCanvases installs a live provider for the per-profile canvas cap.
func WithMaxCanvases(fn func(ctx context.Context) int) HandlerOption {
	return func(h *Handler) {
		h.maxCanvases = fn
	}
}

func (h *Handler) maxCanvasesLimit(ctx context.Context) int {
	if h != nil && h.maxCanvases != nil {
		if n := h.maxCanvases(ctx); n > 0 {
			return n
		}
	}
	return MaxCanvasesPerProfile
}

// HandlerOption configures optional constructor dependencies on a canvas Handler.
type HandlerOption func(*Handler)

// WithDocumentEvictor notifies the collab relay to evict a purged Yjs document
// from memory and discard pending debounced writes so a deleted canvas cannot
// be resurrected on flush.
func WithDocumentEvictor(fn func(doc string)) HandlerOption {
	return func(h *Handler) {
		h.evictDoc = fn
	}
}

type purgedDocDeleter interface {
	DeleteCanvasAndPurgedDoc(ctx context.Context, id, ownerProfileID string) (bool, string, error)
}

// maxCanvasTitleRunes matches the other board titles (interviews, calendly).
const maxCanvasTitleRunes = 200

// canvasTitle trims and caps a title. A blank one becomes the create default,
// so a rename can never leave a canvas listed with an empty name.
func canvasTitle(raw string) string {
	title := strings.TrimSpace(pgtext.Text(raw))
	if utf8.RuneCountInString(title) > maxCanvasTitleRunes {
		title = strings.TrimSpace(string([]rune(title)[:maxCanvasTitleRunes]))
	}
	if title == "" {
		return "Untitled"
	}
	return title
}

// canvasDoc reads a request's board. An absent or JSON null doc means "no doc"
// (create stores {}, update keeps the stored one): null used to be written as
// jsonb 'null' and the next open applied a null project state. Anything other
// than an object is refused. A NUL or half an emoji in any note is made
// storable (database.JSONBSafe) rather than failing every save of the board.
func canvasDoc(raw json.RawMessage) (json.RawMessage, bool) {
	trimmed := bytes.TrimSpace(raw)
	if len(trimmed) == 0 || bytes.Equal(trimmed, []byte("null")) {
		return nil, true
	}
	if trimmed[0] != '{' {
		return nil, false
	}
	doc, err := database.JSONBSafe(raw)
	return doc, err == nil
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

func (h *Handler) Register(mux httproute.Router) {
	saved := httproute.With(mux, httproute.Access(httproute.User), httproute.Entitlement(entitlementkit.FlagPersonalization))
	free := httproute.With(mux, httproute.Access(httproute.User), httproute.Free())
	saved.HandleFunc("GET /api/canvases", h.handleListCanvases)
	saved.HandleFunc("POST /api/canvases", h.handleCreateCanvas)
	saved.HandleFunc("GET /api/canvases/{id}", h.handleGetCanvas)
	saved.HandleFunc("PUT /api/canvases/{id}", h.handleUpdateCanvas)
	free.HandleFunc("DELETE /api/canvases/{id}", h.handleDeleteCanvas)
	saved.HandleFunc("POST /api/canvases/{id}/archive", h.handleArchiveCanvas)
	saved.HandleFunc("POST /api/canvases/{id}/restore", h.handleRestoreCanvas)
}

func (h *Handler) handleListCanvases(w http.ResponseWriter, r *http.Request) {
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return
	}
	before, ok := canvasCursorFromQuery(r)
	if !ok {
		httputil.WriteErr(w, http.StatusBadRequest, "before and beforeId must be sent together")
		return
	}
	list, err := h.repo.ListCanvases(r.Context(), p.ID, before)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if list == nil {
		list = []map[string]any{}
	}
	httputil.WriteJSON(w, http.StatusOK, list)
}

// canvasCursorFromQuery reads the optional ?before=<updatedAt>&beforeId=<id>
// page cursor. Without either the first page is listed.
func canvasCursorFromQuery(r *http.Request) (*CanvasCursor, bool) {
	at := strings.TrimSpace(r.URL.Query().Get("before"))
	id := strings.TrimSpace(r.URL.Query().Get("beforeId"))
	if at == "" && id == "" {
		return nil, true
	}
	t, err := time.Parse(time.RFC3339Nano, at)
	if err != nil || id == "" {
		return nil, false
	}
	if _, err := database.ParseUUID(id); err != nil {
		return nil, false
	}
	return &CanvasCursor{UpdatedAt: t, ID: id}, true
}

func (h *Handler) handleCreateCanvas(w http.ResponseWriter, r *http.Request) {
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return
	}
	var body struct {
		Title string          `json:"title"`
		Doc   json.RawMessage `json:"doc"`
		// Client-supplied roomCode is ignored — short/guessable codes opened
		// strangers' Yjs docs. The server always mints a high-entropy code.
		RoomCode *string `json:"roomCode"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeDecodeErr(w, err)
		return
	}
	doc, ok := canvasDoc(body.Doc)
	if !ok {
		httputil.WriteErr(w, http.StatusBadRequest, "doc must be an object")
		return
	}
	title := canvasTitle(body.Title)
	roomCode, err := database.NewPersonalRoomCode()
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	var (
		id      string
		updated time.Time
	)
	if limited, ok := h.repo.(limitedCanvasStore); ok {
		id, updated, err = limited.CreateCanvasWithLimit(r.Context(), p.ID, title, doc, &roomCode, h.maxCanvasesLimit(r.Context()))
	} else {
		id, updated, err = h.repo.CreateCanvas(r.Context(), p.ID, title, doc, &roomCode)
	}
	if errors.Is(err, ErrCanvasLimit) {
		httputil.WriteErr(w, http.StatusConflict, "canvas limit reached: delete a canvas to save a new one")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, canvasCreatedResponse{
		ID:        id,
		Title:     title,
		RoomCode:  roomCode,
		UpdatedAt: updated,
	})
}

func (h *Handler) handleGetCanvas(w http.ResponseWriter, r *http.Request) {
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return
	}
	id := r.PathValue("id")
	c, err := h.repo.GetCanvas(r.Context(), id)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	// Respond 404 for both missing and unauthorized canvases so ids cannot be
	// probed by non-owners.
	if c == nil || !canvasReadableBy(c, p.ID) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, canvasResponse{
		ID:             c.ID,
		Title:          c.Title,
		Doc:            c.Doc,
		OwnerProfileID: c.OwnerProfileID,
		RoomCode:       c.RoomCode,
		UpdatedAt:      c.UpdatedAt,
	})
}

// canvasReadableBy authorizes a REST GET-by-id. Only the owner may read via
// this path. Collaboration uses Yjs/Hocuspocus (+ collab tokens); interview
// guests use the guest-token interview endpoint — not an open roomCode check
// that would make any canvas with a room world-readable by ID.
func canvasReadableBy(c *Canvas, profileID string) bool {
	if c == nil || profileID == "" {
		return false
	}
	return c.OwnerProfileID != nil && *c.OwnerProfileID == profileID
}

func (h *Handler) handleUpdateCanvas(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return
	}
	var body struct {
		Title *string         `json:"title"`
		Doc   json.RawMessage `json:"doc"`
		// Room codes are server-owned share capabilities; clients cannot rotate
		// them to a weak or colliding value via REST.
		RoomCode *string `json:"roomCode"`
		// The updatedAt the client loaded. A stale tab's save is refused with
		// 409 instead of silently replacing a newer one; omitted (older
		// clients) the save overwrites as before.
		ExpectedUpdatedAt *string `json:"expectedUpdatedAt"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeDecodeErr(w, err)
		return
	}
	doc, ok := canvasDoc(body.Doc)
	if !ok {
		httputil.WriteErr(w, http.StatusBadRequest, "doc must be an object")
		return
	}
	var expected *time.Time
	if body.ExpectedUpdatedAt != nil && strings.TrimSpace(*body.ExpectedUpdatedAt) != "" {
		t, err := time.Parse(time.RFC3339Nano, strings.TrimSpace(*body.ExpectedUpdatedAt))
		if err != nil {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid expectedUpdatedAt")
			return
		}
		expected = &t
	}
	if body.Title != nil {
		title := canvasTitle(*body.Title)
		body.Title = &title
	}
	updated, ok, err := h.repo.UpdateCanvas(r.Context(), id, p.ID, doc, body.Title, nil, expected)
	var stale *StaleCanvasError
	if errors.As(err, &stale) {
		httputil.WriteJSON(w, http.StatusConflict, canvasStaleResponse{
			Error:     stale.Error(),
			UpdatedAt: stale.UpdatedAt,
		})
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	if !ok {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, canvasUpdatedResponse{ID: id, UpdatedAt: updated})
}

type canvasCreatedResponse struct {
	ID        string    `json:"id"`
	Title     string    `json:"title"`
	RoomCode  string    `json:"roomCode"`
	UpdatedAt time.Time `json:"updatedAt"`
}

type canvasResponse struct {
	ID             string          `json:"id"`
	Title          string          `json:"title"`
	Doc            json.RawMessage `json:"doc"`
	OwnerProfileID *string         `json:"ownerProfileId"`
	RoomCode       *string         `json:"roomCode"`
	UpdatedAt      time.Time       `json:"updatedAt"`
}

type canvasStaleResponse struct {
	Error     string    `json:"error"`
	UpdatedAt time.Time `json:"updatedAt"`
}

type canvasUpdatedResponse struct {
	ID        string    `json:"id"`
	UpdatedAt time.Time `json:"updatedAt"`
}

// writeDecodeErr answers 413 for a board past the server body cap, so the
// client can tell "too big to save" from a malformed request.
func writeDecodeErr(w http.ResponseWriter, err error) {
	var tooLarge *http.MaxBytesError
	if errors.As(err, &tooLarge) {
		httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "canvas too large")
		return
	}
	httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
}

func (h *Handler) handleDeleteCanvas(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return
	}
	var (
		ok        bool
		purgedDoc string
		err       error
	)
	if deleter, has := h.repo.(purgedDocDeleter); has {
		ok, purgedDoc, err = deleter.DeleteCanvasAndPurgedDoc(r.Context(), id, p.ID)
	} else {
		ok, err = h.repo.DeleteCanvas(r.Context(), id, p.ID)
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "delete failed")
		return
	}
	if !ok {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if purgedDoc != "" && h.evictDoc != nil {
		h.evictDoc(purgedDoc)
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func (h *Handler) handleArchiveCanvas(w http.ResponseWriter, r *http.Request) {
	h.setCanvasArchived(w, r, true)
}

func (h *Handler) handleRestoreCanvas(w http.ResponseWriter, r *http.Request) {
	h.setCanvasArchived(w, r, false)
}

// setCanvasArchived flips the owner's archive flag. Archive never deletes: the
// doc, its room, and its collab document stay as they were, and updated_at is
// untouched so a restored canvas returns to its old place in the list.
func (h *Handler) setCanvasArchived(w http.ResponseWriter, r *http.Request, archived bool) {
	id := r.PathValue("id")
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return
	}
	at, ok, err := h.repo.UpdateCanvasArchived(r.Context(), id, p.ID, archived)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "archive failed")
		return
	}
	if !ok {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		ID         string     `json:"id"`
		ArchivedAt *time.Time `json:"archivedAt"`
	}{ID: id, ArchivedAt: at})
}
