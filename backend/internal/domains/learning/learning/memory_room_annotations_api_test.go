package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"sync"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type memoryRoomAnnotationTestStore struct {
	coachingTestStore
	rows        []memoryRoomAnnotationRow
	putErr      error
	listCalls   int
	putCalls    int
	deleteCalls int
	lastItemID  string
	lastRoomID  string
	lastWrite   memoryRoomAnnotationWrite
	lastAudit   memoryRoomAuditContext
}

func (s *memoryRoomAnnotationTestStore) ListMemoryRoomAnnotations(
	context.Context,
) ([]memoryRoomAnnotationRow, error) {
	s.listCalls++
	return append([]memoryRoomAnnotationRow(nil), s.rows...), nil
}

func (s *memoryRoomAnnotationTestStore) ListAllMemoryRoomAnnotations(
	context.Context,
) ([]memoryRoomAnnotationRow, error) {
	s.listCalls++
	return append([]memoryRoomAnnotationRow(nil), s.rows...), nil
}

func (s *memoryRoomAnnotationTestStore) PutMemoryRoomAnnotation(
	_ context.Context,
	itemID string,
	roomID string,
	req memoryRoomAnnotationWrite,
	audit memoryRoomAuditContext,
) (memoryRoomAnnotationRow, error) {
	s.putCalls++
	s.lastItemID = itemID
	s.lastRoomID = roomID
	s.lastWrite = req
	s.lastAudit = audit
	if s.putErr != nil {
		return memoryRoomAnnotationRow{}, s.putErr
	}
	return memoryRoomAnnotationRow{
		ItemID: itemID, RoomID: roomID, AssetKey: req.AssetKey,
		Placements: req.Placements, SpecGrammar: req.SpecGrammar,
		PlateAligned: req.PlateAligned, Note: req.Note,
		Version: req.ExpectedVersion + 1,
	}, nil
}

func (s *memoryRoomAnnotationTestStore) DeleteMemoryRoomAnnotations(
	_ context.Context,
	itemID string,
	roomID string,
	audit memoryRoomAuditContext,
) error {
	s.deleteCalls++
	s.lastItemID = itemID
	s.lastRoomID = roomID
	s.lastAudit = audit
	s.rows = nil
	return nil
}

func memoryRoomAnnotationTestMux(
	p *identitykit.Profile,
	store *memoryRoomAnnotationTestStore,
) *http.ServeMux {
	h := NewHandler(store, coachingTestAuth{profile: p})
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

const memoryRoomTestPlate = "memory-scenes/problems/arrays/two-sum-sorted.e850552aaeba.webp"

func memoryRoomAnnotationBody(overrides map[string]any) map[string]any {
	body := map[string]any{
		"assetKey":        memoryRoomTestPlate,
		"placements":      []map[string]any{{"factId": "anchor", "x": 12.5, "y": 34}},
		"specGrammar":     "v2.0",
		"plateAligned":    false,
		"note":            nil,
		"reason":          "placed the anchor dot",
		"expectedVersion": 0,
	}
	for key, value := range overrides {
		body[key] = value
	}
	return body
}

func TestMemoryRoomAnnotationAdminRoutesRequireCanEditContent(t *testing.T) {
	store := &memoryRoomAnnotationTestStore{}
	viewer := &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111", AdminRole: "support"}
	mux := memoryRoomAnnotationTestMux(viewer, store)

	listDenied := serveSceneAdmin(mux, "GET", "/api/admin/memory-rooms/annotations")
	if listDenied.Code != 403 {
		t.Fatalf("viewer GET status=%d", listDenied.Code)
	}
	putDenied := serveSceneAdminJSON(
		mux, "PUT", "/api/admin/memory-rooms/two-sum-sorted/problem/annotations",
		memoryRoomAnnotationBody(nil),
	)
	if putDenied.Code != 403 {
		t.Fatalf("viewer PUT status=%d body=%s", putDenied.Code, putDenied.Body.String())
	}
	deleteDenied := serveSceneAdmin(
		mux, "DELETE",
		"/api/admin/memory-rooms/two-sum-sorted/problem/annotations?reason=clear+the+dots",
	)
	if deleteDenied.Code != 403 {
		t.Fatalf("viewer DELETE status=%d", deleteDenied.Code)
	}
	// A denied request must never have reached the store: an authorization
	// check that runs after the write is not an authorization check.
	if store.putCalls != 0 || store.deleteCalls != 0 || store.listCalls != 0 {
		t.Fatalf(
			"store touched by a support viewer: list=%d put=%d delete=%d",
			store.listCalls, store.putCalls, store.deleteCalls,
		)
	}

	// The learner-facing mirror is unauthenticated and must serve the same
	// viewer — and anyone else — without a CanEditContent check.
	public := serveSceneAdmin(mux, "GET", "/api/memory-room-annotations")
	if public.Code != 200 {
		t.Fatalf("public GET status=%d body=%s", public.Code, public.Body.String())
	}
	if got := public.Header().Get("Cache-Control"); got != "public, max-age=60" {
		t.Fatalf("public Cache-Control=%q", got)
	}
	if store.listCalls != 1 {
		t.Fatalf("public GET listCalls=%d, want 1", store.listCalls)
	}
}

func TestMemoryRoomAnnotationViewGrantListsWithoutAllowingWrites(t *testing.T) {
	store := &memoryRoomAnnotationTestStore{}
	viewer := &identitykit.Profile{
		ID:           "11111111-1111-4111-8111-111111111111",
		AdminRole:    identitykit.RoleAdmin,
		AdminModules: map[string]string{identitykit.ModuleContent: identitykit.GrantView},
	}
	mux := memoryRoomAnnotationTestMux(viewer, store)
	if got := serveSceneAdmin(mux, http.MethodGet, "/api/admin/memory-rooms/annotations"); got.Code != http.StatusOK || store.listCalls != 1 {
		t.Fatalf("viewer list status=%d calls=%d", got.Code, store.listCalls)
	}
	if got := serveSceneAdminJSON(mux, http.MethodPut, "/api/admin/memory-rooms/two-sum-sorted/problem/annotations", memoryRoomAnnotationBody(nil)); got.Code != http.StatusForbidden || store.putCalls != 0 {
		t.Fatalf("viewer write status=%d calls=%d", got.Code, store.putCalls)
	}

	viewer.AdminModules = nil
	if got := serveSceneAdmin(mux, http.MethodGet, "/api/admin/memory-rooms/annotations"); got.Code != http.StatusForbidden {
		t.Fatalf("ungranted list status=%d", got.Code)
	}
}

func TestMemoryRoomAnnotationPublicMirrorWithholdsOperatorFields(t *testing.T) {
	note := "beam reads as a pointer, ask for a re-render"
	updatedBy := "editor@example.com"
	store := &memoryRoomAnnotationTestStore{rows: []memoryRoomAnnotationRow{{
		ItemID: "two-sum-sorted", RoomID: "problem", AssetKey: memoryRoomTestPlate,
		Placements:   []memoryRoomPlacement{{FactID: "anchor", X: 12.5, Y: 34}},
		SpecGrammar:  "v2.0",
		PlateAligned: true, Note: &note, Version: 7, UpdatedByEmail: &updatedBy,
	}}}
	// No profile at all: the mirror is served to signed-out learners.
	mux := memoryRoomAnnotationTestMux(nil, store)

	public := serveSceneAdmin(mux, "GET", "/api/memory-room-annotations")
	if public.Code != 200 {
		t.Fatalf("public status=%d body=%s", public.Code, public.Body.String())
	}
	payload := public.Body.String()
	// `note` is an internal remark on a world-readable, proxy-cached endpoint,
	// exactly like memory_room_overrides.status_note. Version and actor are
	// audit trail, not display metadata.
	for _, leaked := range []string{"note", "version", "updatedAt", "updatedBy", updatedBy, note} {
		if strings.Contains(payload, leaked) {
			t.Fatalf("public payload leaked %q: %s", leaked, payload)
		}
	}

	var out struct {
		Annotations []publicMemoryRoomAnnotation `json:"annotations"`
	}
	if err := json.Unmarshal(public.Body.Bytes(), &out); err != nil {
		t.Fatal(err)
	}
	if len(out.Annotations) != 1 {
		t.Fatalf("annotations=%+v", out.Annotations)
	}
	got := out.Annotations[0]
	if got.ItemID != "two-sum-sorted" || got.RoomID != "problem" || got.AssetKey != memoryRoomTestPlate {
		t.Fatalf("annotation identity=%+v", got)
	}
	if !got.PlateAligned || got.SpecGrammar != "v2.0" || len(got.Placements) != 1 {
		t.Fatalf("annotation body=%+v", got)
	}
	if got.Placements[0] != (memoryRoomPlacement{FactID: "anchor", X: 12.5, Y: 34}) {
		t.Fatalf("placement=%+v", got.Placements[0])
	}
}

func TestMemoryRoomAnnotationPutValidatesEveryPlacement(t *testing.T) {
	store := &memoryRoomAnnotationTestStore{}
	editor := &identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", Email: "editor@example.com", AdminRole: "editor",
	}
	mux := memoryRoomAnnotationTestMux(editor, store)
	path := "/api/admin/memory-rooms/two-sum-sorted/problem/annotations"

	tooMany := make([]map[string]any, 0, maxMemoryRoomPlacements+1)
	for i := 0; i <= maxMemoryRoomPlacements; i++ {
		tooMany = append(tooMany, map[string]any{
			"factId": "prop-" + string(rune('a'+i%26)) + string(rune('a'+i/26)), "x": 1, "y": 1,
		})
	}

	rejected := map[string]map[string]any{
		"x past the plate edge": {
			"placements": []map[string]any{{"factId": "anchor", "x": 100.5, "y": 10}},
		},
		"negative y": {
			"placements": []map[string]any{{"factId": "anchor", "x": 10, "y": -1}},
		},
		"blank factId": {
			"placements": []map[string]any{{"factId": "", "x": 10, "y": 10}},
		},
		"unslugged factId": {
			"placements": []map[string]any{{"factId": "Anchor Point", "x": 10, "y": 10}},
		},
		"duplicate factId": {
			"placements": []map[string]any{
				{"factId": "anchor", "x": 10, "y": 10},
				{"factId": "anchor", "x": 20, "y": 20},
			},
		},
		"over the placement cap": {"placements": tooMany},
		"aligned with no dots":   {"placements": []map[string]any{}, "plateAligned": true},
		"assetKey with a query string": {
			"assetKey": memoryRoomTestPlate + "?v=2",
		},
		"empty assetKey":           {"assetKey": ""},
		"unknown grammar":          {"specGrammar": "latest"},
		"short reason":             {"reason": "no"},
		"negative expectedVersion": {"expectedVersion": -1},
	}
	for name, overrides := range rejected {
		res := serveSceneAdminJSON(mux, "PUT", path, memoryRoomAnnotationBody(overrides))
		if res.Code != 400 {
			t.Fatalf("%s status=%d body=%s", name, res.Code, res.Body.String())
		}
	}
	if store.putCalls != 0 {
		t.Fatalf("rejected payloads reached the store %d times", store.putCalls)
	}

	ok := serveSceneAdminJSON(mux, "PUT", path, memoryRoomAnnotationBody(map[string]any{
		"placements": []map[string]any{
			{"factId": "anchor", "x": 0, "y": 0},
			{"factId": "modifier-1", "x": 100, "y": 100},
		},
		"plateAligned": true,
	}))
	if ok.Code != 200 || store.putCalls != 1 {
		t.Fatalf("ok status=%d calls=%d body=%s", ok.Code, store.putCalls, ok.Body.String())
	}
	if store.lastItemID != "two-sum-sorted" || store.lastRoomID != "problem" {
		t.Fatalf("item=%q room=%q", store.lastItemID, store.lastRoomID)
	}
	if store.lastAudit.Reason != "placed the anchor dot" || store.lastAudit.ActorEmail != editor.Email {
		t.Fatalf("audit=%+v", store.lastAudit)
	}
	if len(store.lastWrite.Placements) != 2 {
		t.Fatalf("placements=%+v", store.lastWrite.Placements)
	}

	store.putErr = errMemoryRoomAnnotationConflict
	conflict := serveSceneAdminJSON(mux, "PUT", path, memoryRoomAnnotationBody(map[string]any{
		"expectedVersion": 3,
	}))
	if conflict.Code != 409 {
		t.Fatalf("conflict status=%d body=%s", conflict.Code, conflict.Body.String())
	}
}

func TestMemoryRoomAnnotationDeleteRequiresAReason(t *testing.T) {
	store := &memoryRoomAnnotationTestStore{}
	editor := &identitykit.Profile{
		ID: "33333333-3333-4333-8333-333333333333", Email: "editor@example.com", AdminRole: "owner",
	}
	mux := memoryRoomAnnotationTestMux(editor, store)
	path := "/api/admin/memory-rooms/two-sum-sorted/problem/annotations"

	// Clearing destroys work nobody can regenerate, so it is audited like a
	// write — and an audit entry with no reason is not an audit entry.
	noReason := serveSceneAdmin(mux, "DELETE", path)
	if noReason.Code != 400 || store.deleteCalls != 0 {
		t.Fatalf("no-reason status=%d calls=%d", noReason.Code, store.deleteCalls)
	}
	shortReason := serveSceneAdmin(mux, "DELETE", path+"?reason=no")
	if shortReason.Code != 400 || store.deleteCalls != 0 {
		t.Fatalf("short-reason status=%d calls=%d", shortReason.Code, store.deleteCalls)
	}
	badRoom := serveSceneAdmin(
		mux, "DELETE", "/api/admin/memory-rooms/two-sum-sorted/Not+A+Slug/annotations?reason=clear",
	)
	if badRoom.Code != 400 || store.deleteCalls != 0 {
		t.Fatalf("bad-room status=%d calls=%d", badRoom.Code, store.deleteCalls)
	}

	ok := serveSceneAdmin(mux, "DELETE", path+"?reason=plate+was+re-rendered")
	if ok.Code != 200 || !strings.Contains(ok.Body.String(), `"ok":true`) {
		t.Fatalf("delete status=%d body=%s", ok.Code, ok.Body.String())
	}
	if store.deleteCalls != 1 || store.lastRoomID != "problem" {
		t.Fatalf("delete calls=%d room=%q", store.deleteCalls, store.lastRoomID)
	}
	if store.lastAudit.Reason != "plate was re-rendered" {
		t.Fatalf("audit reason=%q", store.lastAudit.Reason)
	}
}

// blockingAnnotationStore snapshots its rows when the list starts, then holds
// the read until released, so a test can land an admin write mid-load.
type blockingAnnotationStore struct {
	memoryRoomAnnotationTestStore
	mu      sync.Mutex
	started chan struct{}
	release chan struct{}
	block   bool
}

func (s *blockingAnnotationStore) ListMemoryRoomAnnotations(
	context.Context,
) ([]memoryRoomAnnotationRow, error) {
	s.mu.Lock()
	snapshot := append([]memoryRoomAnnotationRow(nil), s.rows...)
	block := s.block
	s.block = false
	s.listCalls++
	s.mu.Unlock()
	if block {
		close(s.started)
		<-s.release
	}
	return snapshot, nil
}

func TestPublicMemoryRoomAnnotationCacheDropsALoadThatAWriteOvertook(t *testing.T) {
	store := &blockingAnnotationStore{
		started: make(chan struct{}),
		release: make(chan struct{}),
		block:   true,
	}
	store.rows = []memoryRoomAnnotationRow{{ItemID: "stale-item", RoomID: "problem", AssetKey: memoryRoomTestPlate}}
	h := NewHandler(store, coachingTestAuth{})
	mux := http.NewServeMux()
	h.Register(mux)

	done := make(chan struct{})
	go func() {
		defer close(done)
		serveSceneAdmin(mux, "GET", "/api/memory-room-annotations")
	}()
	<-store.started
	// The admin write commits and invalidates while the read above still
	// holds the pre-write snapshot.
	store.mu.Lock()
	store.rows = []memoryRoomAnnotationRow{{ItemID: "fresh-item", RoomID: "problem", AssetKey: memoryRoomTestPlate}}
	store.mu.Unlock()
	h.invalidatePublicMemoryRoomAnnotationCache()
	close(store.release)
	<-done

	next := serveSceneAdmin(mux, "GET", "/api/memory-room-annotations")
	if next.Code != 200 {
		t.Fatalf("status=%d body=%s", next.Code, next.Body.String())
	}
	if !strings.Contains(next.Body.String(), "fresh-item") {
		t.Fatalf("stale load re-armed the cache past the write: %s", next.Body.String())
	}
	if store.listCalls != 2 {
		t.Fatalf("listCalls=%d, want the second read to reload", store.listCalls)
	}
}

func TestMemoryRoomAnnotationWriteInvalidatesEvenWhenTheStoreFails(t *testing.T) {
	editor := &identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", Email: "editor@example.com", AdminRole: "editor",
	}
	store := &memoryRoomAnnotationTestStore{putErr: errMemoryRoomAnnotationConflict}
	h := NewHandler(store, coachingTestAuth{profile: editor})
	mux := http.NewServeMux()
	h.Register(mux)

	if rec := serveSceneAdmin(mux, "GET", "/api/memory-room-annotations"); rec.Code != 200 {
		t.Fatalf("warm status=%d", rec.Code)
	}
	h.publicMemoryRoomAnnotationCache.mu.Lock()
	genBefore := h.publicMemoryRoomAnnotationCache.gen
	h.publicMemoryRoomAnnotationCache.mu.Unlock()

	// A store error (here a version conflict) can still follow a committed
	// write, so the mirror must be cleared on every exit path.
	put := serveSceneAdminJSON(
		mux, "PUT", "/api/admin/memory-rooms/two-sum-sorted/problem/annotations",
		memoryRoomAnnotationBody(nil),
	)
	if put.Code != http.StatusConflict {
		t.Fatalf("PUT status=%d body=%s", put.Code, put.Body.String())
	}
	h.publicMemoryRoomAnnotationCache.mu.Lock()
	gen, at := h.publicMemoryRoomAnnotationCache.gen, h.publicMemoryRoomAnnotationCache.at
	h.publicMemoryRoomAnnotationCache.mu.Unlock()
	if gen == genBefore || !at.IsZero() {
		t.Fatalf("failed PUT left the mirror cached: gen %d->%d at=%v", genBefore, gen, at)
	}
}
