package learning

import (
	"context"
	"encoding/json"
	"errors"
	"io"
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

// Release policy for the `memory_rooms` flag: the four admin routes here are on
// the OPEN side of the allow-list next to registerMemoryRoomChoiceRoutes
// (memory_rooms_api.go) — they are the operator's de-escalation desk and cannot
// reach a learner while the switch is off. The public mirror at the bottom is
// on the CLOSED side: it is room content. Read that table before adding a route
// here.
func (h *Handler) registerMemoryRoomAdminRoutes(mux httproute.Router) {
	free := httproute.With(mux, httproute.Free(), httproute.Access(httproute.Public))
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
	httputil.WriteJSON(w, http.StatusOK, adminMemoryRoomOverridesResponse{Overrides: out})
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
	httputil.WriteJSON(w, http.StatusOK, publicMemoryRoomOverridesResponse{Overrides: out})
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
	httputil.WriteJSON(w, http.StatusOK, adminMemoryRoomOverridesResponse{Overrides: out})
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
	row, err := store.UpdateMemoryRoomPublishStatus(r.Context(), itemID, roomID, body, audit)
	if errors.Is(err, errMemoryRoomOverrideConflict) {
		httputil.WriteErr(w, http.StatusConflict, err.Error())
		return
	}
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "memory room status change failed")
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	httputil.WriteJSON(w, http.StatusOK, adminMemoryRoomOverrideResponse{
		Override: adminMemoryRoomOverrideFromRow(row),
	})
}
