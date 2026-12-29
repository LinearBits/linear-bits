package learning

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"net/http"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/pgtext"
)

// Operator-placed decode dots on a Memory Room plate.
//
// A room's SPEC says what is in the room; nothing derivable says WHERE in a
// given painting each thing ended up. Somebody has to look at the plate, so
// these coordinates are the one part of the feature that is authored in the
// admin console rather than seeded from generated content
// (memory_room_specs / memory_room_similar are the seeded half; see migration
// 189).
//
// Coordinates belong to a plate REVISION, not to a room: the unique key
// includes asset_key, the content-hashed catalog key of the exact painting the
// dots were measured against. A republished plate gets a new hash and therefore
// starts with no dots, because a dot in the wrong place still looks
// authoritative.

const (
	maxMemoryRoomAnnotationBody = 32 << 10
	maxMemoryRoomAssetKeyLen    = 300
	maxMemoryRoomSpecGrammarLen = 32

	// A decoded room has 11 fixed fact slots (setting, anchor, data, oddity,
	// turn, witness, tone, climb, rug, trap, null) plus one per support,
	// modifier and prop; the richest room in the catalog decodes to 17. 64
	// leaves roughly 4x headroom for a future grammar without letting one row
	// balloon the world-readable, proxy-cached mirror — at ~48 bytes a
	// placement it caps a room at ~3 KB. The same number is enforced by
	// memory_room_annotations_placements_check, so the database does not merely
	// trust this handler.
	maxMemoryRoomPlacements = 64
)

var errMemoryRoomAnnotationConflict = errors.New(
	"memory room annotations changed; reload and try again",
)

// Fact ids come from the spec decoder: `anchor`, `rug`, `modifier-2`,
// `prop-0`, … Slug-shaped by construction, and validated here so a placement
// can never name something that is not addressable as a fact.
var memoryRoomFactIDPattern = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,63}$`)

// Published catalog keys look like
// `memory-scenes/problems/arrays/two-sum-sorted.e850552aaeba.webp`: a path with
// a content hash. Constrained to that alphabet so an operator cannot store a
// URL, a query string, or whitespace as a plate identity.
var memoryRoomAssetKeyPattern = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9._/-]*$`)

// Grammar generations in play are `v1.10` (hand-written against one plate) and
// `v2.0` (the workstation's, covering every catalogued problem).
var memoryRoomSpecGrammarPattern = regexp.MustCompile(`^v[0-9]+(\.[0-9]+)*$`)

// memoryRoomPlacement is one dot: which spec fact it names, and where it sits
// on the plate as a percentage across and down. Percentages rather than pixels
// so a placement survives every rendition size.
type memoryRoomPlacement struct {
	FactID string  `json:"factId"`
	X      float64 `json:"x"`
	Y      float64 `json:"y"`
}

// memoryRoomAnnotationRow is the store-agnostic shape a
// MemoryRoomAnnotationStore hands back, independent of the sqlc row type.
type memoryRoomAnnotationRow struct {
	ItemID         string
	RoomID         string
	AssetKey       string
	Placements     []memoryRoomPlacement
	SpecGrammar    string
	PlateAligned   bool
	Note           *string
	Version        int64
	UpdatedAt      time.Time
	UpdatedByID    *string
	UpdatedByEmail *string
}

type memoryRoomAnnotationWrite struct {
	AssetKey        string                `json:"assetKey"`
	Placements      []memoryRoomPlacement `json:"placements"`
	SpecGrammar     string                `json:"specGrammar"`
	PlateAligned    bool                  `json:"plateAligned"`
	Note            *string               `json:"note"`
	Reason          string                `json:"reason"`
	ExpectedVersion int64                 `json:"expectedVersion"`
}

// MemoryRoomAnnotationStore is the persistence surface for operator plate
// annotations. An optional interface resolved through storeOrUnavailable, like
// every other feature store — the base Store interface stays unwidened.
type MemoryRoomAnnotationStore interface {
	// ListMemoryRoomAnnotations returns at most one row per (item, room): what
	// the learner-facing mirror serves.
	ListMemoryRoomAnnotations(ctx context.Context) ([]memoryRoomAnnotationRow, error)
	// ListAllMemoryRoomAnnotations returns every revision, including rows placed
	// against plates that have since been republished.
	ListAllMemoryRoomAnnotations(ctx context.Context) ([]memoryRoomAnnotationRow, error)
	PutMemoryRoomAnnotation(
		ctx context.Context,
		itemID string,
		roomID string,
		req memoryRoomAnnotationWrite,
		audit memoryRoomAuditContext,
	) (memoryRoomAnnotationRow, error)
	DeleteMemoryRoomAnnotations(
		ctx context.Context,
		itemID string,
		roomID string,
		audit memoryRoomAuditContext,
	) error
}

// Release policy for the `memory_rooms` flag: the public mirror below is on the
// CLOSED side of the allow-list next to registerMemoryRoomChoiceRoutes
// (memory_rooms_api.go) — measured dots are room content — and the three admin
// routes are on the OPEN side, as the operator's de-escalation desk. Read that
// table before adding a route here.
func (h *Handler) registerMemoryRoomAnnotationRoutes(mux httproute.Router) {
	free := httproute.With(mux, httproute.Free(), httproute.Access(httproute.Public))
	// Public, unauthenticated: the same posture as GET
	// /api/memory-room-overrides. Small, non-sensitive display metadata fetched
	// once at learner app boot.
	free.HandleFunc("GET /api/memory-room-annotations", h.learnGated(h.handleGetPublicMemoryRoomAnnotations))
	h.registerMemoryRoomAnnotationConsoleRoutes(httproute.With(mux, httproute.Access(httproute.Staff), httproute.Denied("forbidden")))
}

// The console half is declared staff-only where it is handed its router. It
// keeps the name mux because the client route contract test
// (web/src/platform/api/learningRouteContract.test.ts) reads these
// registrations by their `mux.HandleFunc(` spelling.
func (h *Handler) registerMemoryRoomAnnotationConsoleRoutes(mux httproute.Router) {
	// Admin read exists because a CAS write needs the current version, and the
	// public mirror deliberately carries neither `version` nor `note`.
	mux.HandleFunc("GET /api/admin/memory-rooms/annotations", h.learnGated(h.handleListAdminMemoryRoomAnnotations))
	mux.HandleFunc(
		"PUT /api/admin/memory-rooms/{itemId}/{roomId}/annotations",
		h.learnGated(h.handlePutAdminMemoryRoomAnnotations),
	)
	mux.HandleFunc(
		"DELETE /api/admin/memory-rooms/{itemId}/{roomId}/annotations",
		h.learnGated(h.handleDeleteAdminMemoryRoomAnnotations),
	)
}

func (h *Handler) memoryRoomAnnotationStore(w http.ResponseWriter) (MemoryRoomAnnotationStore, bool) {
	return storeOrUnavailable[MemoryRoomAnnotationStore](
		h, w, "memory room annotations unavailable",
	)
}

func (h *Handler) invalidatePublicMemoryRoomAnnotationCache() {
	if h == nil {
		return
	}
	h.publicMemoryRoomAnnotationCache.mu.Lock()
	h.publicMemoryRoomAnnotationCache.gen++
	h.publicMemoryRoomAnnotationCache.at = time.Time{}
	h.publicMemoryRoomAnnotationCache.payload = nil
	h.publicMemoryRoomAnnotationCache.mu.Unlock()
}

// publicMemoryRoomAnnotation is the learner-facing shape, matched field for
// field by src/shell/config/loadMemoryRoomAnnotations.ts.
//
// `note` is deliberately absent. This endpoint is unauthenticated AND
// proxy-cached, which makes it the widest surface in the feature; the note is
// an internal remark about a plate ("beam reads as a pointer, ask for a
// re-render") that no learner surface renders. Withholding it mirrors
// publicMemoryRoomOverride dropping statusNote for exactly the same reason. The
// client tolerates the absence — it reads the field defensively and stores
// null — so nothing downstream has to change to keep operator prose off a CDN.
type publicMemoryRoomAnnotation struct {
	ItemID       string                `json:"itemId"`
	RoomID       string                `json:"roomId"`
	AssetKey     string                `json:"assetKey"`
	Placements   []memoryRoomPlacement `json:"placements"`
	SpecGrammar  string                `json:"specGrammar"`
	PlateAligned bool                  `json:"plateAligned"`
}

func publicMemoryRoomAnnotationFromRow(row memoryRoomAnnotationRow) publicMemoryRoomAnnotation {
	placements := row.Placements
	if placements == nil {
		placements = []memoryRoomPlacement{}
	}
	return publicMemoryRoomAnnotation{
		ItemID: row.ItemID, RoomID: row.RoomID, AssetKey: row.AssetKey,
		Placements: placements, SpecGrammar: row.SpecGrammar, PlateAligned: row.PlateAligned,
	}
}

type adminMemoryRoomAnnotation struct {
	ItemID       string                `json:"itemId"`
	RoomID       string                `json:"roomId"`
	AssetKey     string                `json:"assetKey"`
	Placements   []memoryRoomPlacement `json:"placements"`
	SpecGrammar  string                `json:"specGrammar"`
	PlateAligned bool                  `json:"plateAligned"`
	Note         *string               `json:"note"`
	Version      int64                 `json:"version"`
	UpdatedAt    string                `json:"updatedAt"`
	UpdatedBy    *string               `json:"updatedBy"`
}

func adminMemoryRoomAnnotationFromRow(row memoryRoomAnnotationRow) adminMemoryRoomAnnotation {
	updatedBy := row.UpdatedByEmail
	if updatedBy == nil {
		updatedBy = row.UpdatedByID
	}
	placements := row.Placements
	if placements == nil {
		placements = []memoryRoomPlacement{}
	}
	return adminMemoryRoomAnnotation{
		ItemID: row.ItemID, RoomID: row.RoomID, AssetKey: row.AssetKey,
		Placements: placements, SpecGrammar: row.SpecGrammar,
		PlateAligned: row.PlateAligned, Note: row.Note, Version: row.Version,
		UpdatedAt: row.UpdatedAt.UTC().Format(time.RFC3339), UpdatedBy: updatedBy,
	}
}

func (h *Handler) handleGetPublicMemoryRoomAnnotations(w http.ResponseWriter, r *http.Request) {
	// Room content, so it closes with the kill switch — and it closes BEFORE the
	// `public, max-age=60` header below is set, so a shared cache never holds
	// the refusal past the flag flip. See the allow-list next to
	// registerMemoryRoomChoiceRoutes.
	if !h.requireReleaseFeature(w, r, featureflags.MemoryRooms) {
		return
	}
	store, ok := h.memoryRoomAnnotationStore(w)
	if !ok {
		return
	}
	out, err := h.publicMemoryRoomAnnotationCache.load(r.Context(), 30*time.Second,
		func(ctx context.Context) ([]publicMemoryRoomAnnotation, error) {
			rows, err := store.ListMemoryRoomAnnotations(ctx)
			if err != nil {
				return nil, err
			}
			out := make([]publicMemoryRoomAnnotation, 0, len(rows))
			for _, row := range rows {
				out = append(out, publicMemoryRoomAnnotationFromRow(row))
			}
			return out, nil
		})
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "list memory room annotations failed")
		return
	}
	// Same reasoning as the overrides mirror: changes rarely, fetched at every
	// learner app boot, carries nothing per-viewer or entitlement-gated.
	w.Header().Set("Cache-Control", "public, max-age=60")
	httputil.WriteJSON(w, http.StatusOK, publicMemoryRoomAnnotationsResponse{Annotations: out})
}

func (h *Handler) handleListAdminMemoryRoomAnnotations(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.contentViewer(w, r); !ok {
		return
	}
	store, ok := h.memoryRoomAnnotationStore(w)
	if !ok {
		return
	}
	rows, err := store.ListAllMemoryRoomAnnotations(r.Context())
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "list memory room annotations failed")
		return
	}
	out := make([]adminMemoryRoomAnnotation, 0, len(rows))
	for _, row := range rows {
		out = append(out, adminMemoryRoomAnnotationFromRow(row))
	}
	w.Header().Set("Cache-Control", "private, no-store")
	httputil.WriteJSON(w, http.StatusOK, adminMemoryRoomAnnotationsResponse{Annotations: out})
}

func (h *Handler) handlePutAdminMemoryRoomAnnotations(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.memoryRoomAdmin(w, r)
	if !ok {
		return
	}
	itemID := strings.TrimSpace(r.PathValue("itemId"))
	roomID := strings.TrimSpace(r.PathValue("roomId"))

	r.Body = http.MaxBytesReader(w, r.Body, maxMemoryRoomAnnotationBody)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	var body memoryRoomAnnotationWrite
	if err := decoder.Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid memory room annotation payload")
		return
	}
	if err := decoder.Decode(&struct{}{}); err != io.EOF {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid memory room annotation payload")
		return
	}
	body.AssetKey = strings.TrimSpace(body.AssetKey)
	body.SpecGrammar = strings.TrimSpace(body.SpecGrammar)
	body.Reason = strings.TrimSpace(pgtext.Text(body.Reason))
	if note := body.Note; note != nil {
		*note = pgtext.Text(*note)
	}

	if err := validateMemoryRoomAnnotationWrite(itemID, roomID, body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}

	store, ok := h.memoryRoomAnnotationStore(w)
	if !ok {
		return
	}
	if len(body.Placements) == 0 && !actor.CanDeleteContent() {
		if !h.allowMemoryRoomPlateClear(w, r, store, itemID, roomID, body) {
			return
		}
	}
	audit := memoryRoomAuditContextFor(actor, r)
	audit.Reason = body.Reason
	defer h.invalidatePublicMemoryRoomAnnotationCache()
	row, err := store.PutMemoryRoomAnnotation(r.Context(), itemID, roomID, body, audit)
	if errors.Is(err, errMemoryRoomAnnotationConflict) {
		httputil.WriteErr(w, http.StatusConflict, err.Error())
		return
	}
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "update memory room annotations failed")
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	httputil.WriteJSON(w, http.StatusOK, adminMemoryRoomAnnotationResponse{
		Annotation: adminMemoryRoomAnnotationFromRow(row),
	})
}

// allowMemoryRoomPlateClear refuses an empty-placements PUT that would wipe a
// plate's dots unless the caller may delete content: the DELETE route needs
// that permission, and a write must not become the way around it. The version
// check pins the decision to the row the store's CAS will replace.
func (h *Handler) allowMemoryRoomPlateClear(
	w http.ResponseWriter,
	r *http.Request,
	store MemoryRoomAnnotationStore,
	itemID, roomID string,
	body memoryRoomAnnotationWrite,
) bool {
	rows, err := store.ListAllMemoryRoomAnnotations(r.Context())
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "update memory room annotations failed")
		return false
	}
	for _, row := range rows {
		if row.ItemID != itemID || row.RoomID != roomID || row.AssetKey != body.AssetKey {
			continue
		}
		if row.Version != body.ExpectedVersion {
			httputil.WriteErr(w, http.StatusConflict, errMemoryRoomAnnotationConflict.Error())
			return false
		}
		if len(row.Placements) > 0 {
			httputil.WriteErr(w, http.StatusForbidden, "removing every dot from a plate requires the content delete permission")
			return false
		}
	}
	return true
}

func (h *Handler) handleDeleteAdminMemoryRoomAnnotations(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.memoryRoomDeleter(w, r)
	if !ok {
		return
	}
	itemID := strings.TrimSpace(r.PathValue("itemId"))
	roomID := strings.TrimSpace(r.PathValue("roomId"))
	if !validMemoryRoomItemID(itemID) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid itemId")
		return
	}
	if !memoryRoomIDPattern.MatchString(roomID) {
		httputil.WriteErr(w, http.StatusBadRequest, "roomId must be a slug of 1 to 80 characters")
		return
	}
	store, ok := h.memoryRoomAnnotationStore(w)
	if !ok {
		return
	}
	audit := memoryRoomAuditContextFor(actor, r)
	// A clear is a deletion of authored work, so it carries the same 3-500
	// character reason the write does — taken from the query string because a
	// DELETE has no body to read it from.
	audit.Reason = strings.TrimSpace(pgtext.Text(r.URL.Query().Get("reason")))
	if n := utf8.RuneCountInString(audit.Reason); n < 3 || n > 500 || !utf8.ValidString(audit.Reason) {
		httputil.WriteErr(w, http.StatusBadRequest, "reason must be 3-500 characters")
		return
	}
	defer h.invalidatePublicMemoryRoomAnnotationCache()
	if err := store.DeleteMemoryRoomAnnotations(r.Context(), itemID, roomID, audit); err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "clear memory room annotations failed")
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func validateMemoryRoomAnnotationWrite(
	itemID string,
	roomID string,
	body memoryRoomAnnotationWrite,
) error {
	if !validMemoryRoomItemID(itemID) {
		return errors.New("invalid itemId")
	}
	if !memoryRoomIDPattern.MatchString(roomID) {
		return errors.New("roomId must be a slug of 1 to 80 characters")
	}
	if n := utf8.RuneCountInString(body.AssetKey); n == 0 || n > maxMemoryRoomAssetKeyLen {
		return fmt.Errorf("assetKey must be 1-%d characters", maxMemoryRoomAssetKeyLen)
	}
	if !memoryRoomAssetKeyPattern.MatchString(body.AssetKey) {
		return errors.New("assetKey must be a published catalog key path")
	}
	if n := utf8.RuneCountInString(body.SpecGrammar); n == 0 || n > maxMemoryRoomSpecGrammarLen {
		return errors.New("specGrammar is required")
	}
	if !memoryRoomSpecGrammarPattern.MatchString(body.SpecGrammar) {
		return errors.New("specGrammar must be a grammar generation such as v2.0")
	}
	if err := validateMemoryRoomPlacements(body.Placements); err != nil {
		return err
	}
	if body.PlateAligned && len(body.Placements) == 0 {
		// memory_room_annotations_aligned_needs_placements_check rejects this
		// too; catching it here turns a 500 into a message that explains why.
		return errors.New("plateAligned requires at least one placement")
	}
	if err := validateMemoryRoomAnnotationNote(body.Note); err != nil {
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

// validateMemoryRoomPlacements checks and NORMALIZES in place: the trimmed
// factId is what gets stored, so a stray space cannot produce a row whose id
// fails to match the fact it was validated against.
func validateMemoryRoomPlacements(placements []memoryRoomPlacement) error {
	if len(placements) > maxMemoryRoomPlacements {
		return fmt.Errorf("at most %d placements are allowed", maxMemoryRoomPlacements)
	}
	seen := make(map[string]bool, len(placements))
	for i := range placements {
		factID := strings.TrimSpace(placements[i].FactID)
		if !memoryRoomFactIDPattern.MatchString(factID) {
			return fmt.Errorf(
				"placement factId %q must be a slug of 1 to 64 characters", placements[i].FactID,
			)
		}
		if seen[factID] {
			// The client indexes placements by factId, so a duplicate is not a
			// second dot — it is one dot silently discarded.
			return fmt.Errorf("duplicate placement for fact %q", factID)
		}
		seen[factID] = true
		if err := validateMemoryRoomCoordinate(factID, "x", placements[i].X); err != nil {
			return err
		}
		if err := validateMemoryRoomCoordinate(factID, "y", placements[i].Y); err != nil {
			return err
		}
		placements[i].FactID = factID
	}
	return nil
}

// A coordinate off the plate is the one failure worse than no dot at all: a
// marker pinned to the frame edge still reads as a real reading.
func validateMemoryRoomCoordinate(factID string, axis string, value float64) error {
	if math.IsNaN(value) || math.IsInf(value, 0) || value < 0 || value > 100 {
		return fmt.Errorf("placement %q %s must be between 0 and 100", factID, axis)
	}
	return nil
}

func validateMemoryRoomAnnotationNote(note *string) error {
	if note == nil {
		return nil
	}
	if n := utf8.RuneCountInString(strings.TrimSpace(*note)); n == 0 || n > 500 {
		return errors.New("note must be 1-500 characters when present")
	}
	return nil
}
