package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type memoryRoomAdminTestStore struct {
	coachingTestStore
	rows               []memoryRoomOverrideRow
	putErr             error
	statusErr          error
	putCalls           int
	statusCalls        int
	deleteCalls        int
	lastItemID         string
	lastRoomID         string
	lastRooms          []memoryRoomOverrideWrite
	lastStatus         memoryRoomStatusRequest
	lastAudit          memoryRoomAuditContext
	defaultCalls       int
	defaultErr         error
	lastDefaultVersion int64
}

func (s *memoryRoomAdminTestStore) SaveDefaultMemoryRoom(
	_ context.Context, itemID, roomID string, expectedVersion int64, audit memoryRoomAuditContext,
) ([]memoryRoomOverrideRow, error) {
	s.defaultCalls++
	s.lastItemID, s.lastRoomID = itemID, roomID
	s.lastDefaultVersion, s.lastAudit = expectedVersion, audit
	if s.defaultErr != nil {
		return nil, s.defaultErr
	}
	return []memoryRoomOverrideRow{{ItemID: itemID, RoomID: roomID, PublishStatus: memoryRoomPublished, IsDefault: true, Version: expectedVersion + 1}}, nil
}

func (s *memoryRoomAdminTestStore) ListMemoryRoomOverrides(context.Context) ([]memoryRoomOverrideRow, error) {
	return append([]memoryRoomOverrideRow(nil), s.rows...), nil
}

func (s *memoryRoomAdminTestStore) PutMemoryRoomOverrides(
	_ context.Context,
	itemID string,
	rooms []memoryRoomOverrideWrite,
	audit memoryRoomAuditContext,
) ([]memoryRoomOverrideRow, error) {
	s.putCalls++
	s.lastItemID = itemID
	s.lastRooms = append([]memoryRoomOverrideWrite(nil), rooms...)
	s.lastAudit = audit
	if s.putErr != nil {
		return nil, s.putErr
	}
	out := make([]memoryRoomOverrideRow, 0, len(rooms))
	for _, room := range rooms {
		out = append(out, memoryRoomOverrideRow{
			ItemID: itemID, RoomID: room.RoomID,
			PublishStatus: room.PublishStatus, StatusNote: room.StatusNote,
			// Mirrors the derivation UpsertMemoryRoomOverride does in SQL, so a
			// handler test can never observe a hidden/status pair the database
			// would have rejected.
			Hidden: memoryRoomHiddenFor(room.PublishStatus), IsDefault: room.IsDefault,
			SortOrder: room.SortOrder, Version: room.ExpectedVersion + 1,
		})
	}
	s.rows = out
	return out, nil
}

func (s *memoryRoomAdminTestStore) DeleteMemoryRoomOverrides(
	_ context.Context,
	itemID string,
	expectedVersions map[string]int64,
	audit memoryRoomAuditContext,
) error {
	s.deleteCalls++
	s.lastItemID = itemID
	s.lastAudit = audit
	var current []memoryRoomOverrideRow
	for _, row := range s.rows {
		if row.ItemID == itemID {
			current = append(current, row)
		}
	}
	if memoryRoomResetDrifted(current, expectedVersions) {
		return errMemoryRoomOverrideConflict
	}
	s.rows = nil
	return nil
}

func (s *memoryRoomAdminTestStore) UpdateMemoryRoomPublishStatus(
	_ context.Context,
	itemID string,
	roomID string,
	req memoryRoomStatusRequest,
	audit memoryRoomAuditContext,
) (memoryRoomOverrideRow, error) {
	s.statusCalls++
	s.lastItemID = itemID
	s.lastRoomID = roomID
	s.lastStatus = req
	s.lastAudit = audit
	if s.statusErr != nil {
		return memoryRoomOverrideRow{}, s.statusErr
	}
	return memoryRoomOverrideRow{
		ItemID: itemID, RoomID: roomID, PublishStatus: req.PublishStatus,
		StatusNote: req.StatusNote, Hidden: memoryRoomHiddenFor(req.PublishStatus),
		Version: req.ExpectedVersion + 1,
	}, nil
}

func memoryRoomAdminTestMux(p *identitykit.Profile, store *memoryRoomAdminTestStore) *http.ServeMux {
	h := NewHandler(store, coachingTestAuth{profile: p})
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

func TestMemoryRoomAdminRoutesRequireCanEditContent(t *testing.T) {
	store := &memoryRoomAdminTestStore{}
	viewer := &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111", AdminRole: "support"}
	mux := memoryRoomAdminTestMux(viewer, store)

	getDenied := serveSceneAdmin(mux, "GET", "/api/admin/memory-rooms")
	if getDenied.Code != 403 {
		t.Fatalf("viewer GET status=%d", getDenied.Code)
	}
	putDenied := serveSceneAdminJSON(mux, "PUT", "/api/admin/memory-rooms/two-sum-sorted", map[string]any{
		"rooms":  []map[string]any{{"roomId": "problem", "publishStatus": "published", "isDefault": false, "expectedVersion": 0}},
		"reason": "test",
	})
	if putDenied.Code != 403 || store.putCalls != 0 {
		t.Fatalf("viewer PUT status=%d calls=%d", putDenied.Code, store.putCalls)
	}
	deleteDenied := serveSceneAdmin(mux, "DELETE", "/api/admin/memory-rooms/two-sum-sorted")
	if deleteDenied.Code != 403 || store.deleteCalls != 0 {
		t.Fatalf("viewer DELETE status=%d calls=%d", deleteDenied.Code, store.deleteCalls)
	}
	statusDenied := serveSceneAdminJSON(
		mux, "POST", "/api/admin/memory-rooms/two-sum-sorted/problem/status",
		map[string]any{"publishStatus": "unpublished", "reason": "test", "expectedVersion": 0},
	)
	if statusDenied.Code != 403 || store.statusCalls != 0 {
		t.Fatalf("viewer status status=%d calls=%d", statusDenied.Code, store.statusCalls)
	}

	// The public endpoint is unauthenticated and must not require CanEditContent.
	public := serveSceneAdmin(mux, "GET", "/api/memory-room-overrides")
	if public.Code != 200 {
		t.Fatalf("public GET status=%d body=%s", public.Code, public.Body.String())
	}
	if got := public.Header().Get("Cache-Control"); got != "public, max-age=0, s-maxage=60" {
		t.Fatalf("public Cache-Control=%q", got)
	}
}

func TestMemoryRoomAdminViewGrantListsWithoutAllowingWrites(t *testing.T) {
	store := &memoryRoomAdminTestStore{}
	viewer := &identitykit.Profile{
		ID:           "11111111-1111-4111-8111-111111111111",
		AdminRole:    identitykit.RoleAdmin,
		AdminModules: map[string]string{identitykit.ModuleContent: identitykit.GrantView},
	}
	mux := memoryRoomAdminTestMux(viewer, store)
	if got := serveSceneAdmin(mux, http.MethodGet, "/api/admin/memory-rooms"); got.Code != http.StatusOK {
		t.Fatalf("viewer list status=%d body=%s", got.Code, got.Body.String())
	}
	if got := serveSceneAdminJSON(mux, http.MethodPut, "/api/admin/memory-rooms/two-sum-sorted", map[string]any{}); got.Code != http.StatusForbidden || store.putCalls != 0 {
		t.Fatalf("viewer write status=%d calls=%d", got.Code, store.putCalls)
	}

	viewer.AdminModules = nil
	if got := serveSceneAdmin(mux, http.MethodGet, "/api/admin/memory-rooms"); got.Code != http.StatusForbidden {
		t.Fatalf("ungranted list status=%d", got.Code)
	}
}

func TestMemoryRoomPlatformDefaultRequiresManageAndReturnsPublicItemRows(t *testing.T) {
	store := &memoryRoomAdminTestStore{}
	path := "/api/admin/memory-rooms/two-sum-sorted/problem/default"
	body := map[string]any{"expectedVersion": 3, "reason": "Use the clearer plate"}
	for name, denied := range map[string]*identitykit.Profile{
		"guest":         nil,
		"legacy editor": {ID: "33333333-3333-4333-8333-333333333333", Email: "editor@linearbits.com", AdminRole: identitykit.RoleEditor},
		"support":       {ID: "44444444-4444-4444-8444-444444444444", Email: "support@linearbits.com", AdminRole: identitykit.RoleSupport},
	} {
		got := serveSceneAdminJSON(memoryRoomAdminTestMux(denied, store), http.MethodPost, path, body)
		if got.Code != http.StatusForbidden && got.Code != http.StatusUnauthorized {
			t.Fatalf("%s default status=%d", name, got.Code)
		}
	}
	if store.defaultCalls != 0 {
		t.Fatalf("denied default calls=%d", store.defaultCalls)
	}
	viewer := &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111", Email: "staff@linearbits.com", AdminRole: identitykit.RoleAdmin,
		AdminModules: map[string]string{identitykit.ModuleContent: identitykit.GrantView}}
	if got := serveSceneAdminJSON(memoryRoomAdminTestMux(viewer, store), http.MethodPost, path, body); got.Code != http.StatusForbidden || store.defaultCalls != 0 {
		t.Fatalf("view-only default status=%d calls=%d", got.Code, store.defaultCalls)
	}
	viewer.AdminModules[identitykit.ModuleContent] = identitykit.GrantManage
	got := serveSceneAdminJSON(memoryRoomAdminTestMux(viewer, store), http.MethodPost, path, body)
	if got.Code != http.StatusOK || got.Header().Get("Cache-Control") != "private, no-store" {
		t.Fatalf("default status=%d cache=%q body=%s", got.Code, got.Header().Get("Cache-Control"), got.Body.String())
	}
	if store.defaultCalls != 1 || store.lastDefaultVersion != 3 || store.lastAudit.Reason != "Use the clearer plate" {
		t.Fatalf("default call=%d version=%d audit=%+v", store.defaultCalls, store.lastDefaultVersion, store.lastAudit)
	}
	var payload struct {
		Overrides []publicMemoryRoomOverride `json:"overrides"`
	}
	if err := json.Unmarshal(got.Body.Bytes(), &payload); err != nil {
		t.Fatal(err)
	}
	if len(payload.Overrides) != 1 || !payload.Overrides[0].IsDefault || payload.Overrides[0].RoomID != "problem" {
		t.Fatalf("public overrides=%+v", payload.Overrides)
	}
	store.defaultErr = errMemoryRoomOverrideConflict
	if stale := serveSceneAdminJSON(memoryRoomAdminTestMux(viewer, store), http.MethodPost, path, body); stale.Code != http.StatusConflict {
		t.Fatalf("stale status=%d", stale.Code)
	}
	bad := serveSceneAdminJSON(memoryRoomAdminTestMux(viewer, store), http.MethodPost, path,
		map[string]any{"expectedVersion": 0, "reason": "x"})
	if bad.Code != http.StatusBadRequest {
		t.Fatalf("short reason status=%d", bad.Code)
	}
}

func TestMemoryRoomAdminPutRejectsMultipleDefaultsAndMapsConflict(t *testing.T) {
	store := &memoryRoomAdminTestStore{}
	editor := &identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", Email: "editor@example.com", AdminRole: "editor",
	}
	mux := memoryRoomAdminTestMux(editor, store)

	twoDefaults := serveSceneAdminJSON(mux, "PUT", "/api/admin/memory-rooms/two-sum-sorted", map[string]any{
		"rooms": []map[string]any{
			{"roomId": "problem", "publishStatus": "published", "isDefault": true, "expectedVersion": 0},
			{"roomId": "problem-lighthouse", "publishStatus": "published", "isDefault": true, "expectedVersion": 0},
		},
		"reason": "pin a default",
	})
	if twoDefaults.Code != 400 || store.putCalls != 0 {
		t.Fatalf("two-defaults status=%d calls=%d body=%s", twoDefaults.Code, store.putCalls, twoDefaults.Body.String())
	}
	if !strings.Contains(twoDefaults.Body.String(), "only one room may be the default") {
		t.Fatalf("two-defaults body=%s", twoDefaults.Body.String())
	}

	store.putErr = errMemoryRoomOverrideConflict
	conflict := serveSceneAdminJSON(mux, "PUT", "/api/admin/memory-rooms/two-sum-sorted", map[string]any{
		"rooms":  []map[string]any{{"roomId": "problem", "publishStatus": "unpublished", "isDefault": false, "expectedVersion": 3}},
		"reason": "hide it",
	})
	if conflict.Code != 409 {
		t.Fatalf("conflict status=%d body=%s", conflict.Code, conflict.Body.String())
	}

	store.putErr = nil
	ok := serveSceneAdminJSON(mux, "PUT", "/api/admin/memory-rooms/two-sum-sorted", map[string]any{
		"rooms":  []map[string]any{{"roomId": "problem", "publishStatus": "unpublished", "isDefault": false, "expectedVersion": 0}},
		"reason": "hide it",
	})
	if ok.Code != 200 || store.putCalls != 2 || store.lastItemID != "two-sum-sorted" {
		t.Fatalf("ok status=%d calls=%d item=%q body=%s", ok.Code, store.putCalls, store.lastItemID, ok.Body.String())
	}
	if store.lastAudit.ActorEmail != editor.Email || store.lastAudit.Reason != "hide it" {
		t.Fatalf("audit=%+v", store.lastAudit)
	}
	var out struct {
		Overrides []adminMemoryRoomOverride `json:"overrides"`
	}
	if err := json.Unmarshal(ok.Body.Bytes(), &out); err != nil {
		t.Fatal(err)
	}
	if len(out.Overrides) != 1 || out.Overrides[0].RoomID != "problem" || out.Overrides[0].Version != 1 {
		t.Fatalf("overrides=%+v", out.Overrides)
	}
}

func TestMemoryRoomAdminDeleteResetsAndPublicShapeExcludesAuditFields(t *testing.T) {
	sortOrder := 10
	updatedBy := "editor@example.com"
	store := &memoryRoomAdminTestStore{rows: []memoryRoomOverrideRow{{
		ItemID: "two-sum-sorted", RoomID: "problem", Hidden: true, IsDefault: true,
		SortOrder: &sortOrder, Version: 4, UpdatedByEmail: &updatedBy,
	}}}
	editor := &identitykit.Profile{ID: "22222222-2222-4222-8222-222222222222", AdminRole: "owner"}
	mux := memoryRoomAdminTestMux(editor, store)

	public := serveSceneAdmin(mux, "GET", "/api/memory-room-overrides")
	if public.Code != 200 {
		t.Fatalf("public status=%d", public.Code)
	}
	if strings.Contains(public.Body.String(), "version") || strings.Contains(public.Body.String(), "updatedAt") ||
		strings.Contains(public.Body.String(), "updatedBy") {
		t.Fatalf("public payload leaked audit fields: %s", public.Body.String())
	}

	deleted := serveSceneAdminJSON(mux, "DELETE", "/api/admin/memory-rooms/two-sum-sorted", map[string]any{
		"reason": "back to the authored set", "expectedVersions": map[string]int64{"problem": 4},
	})
	if deleted.Code != 200 || !strings.Contains(deleted.Body.String(), `"ok":true`) {
		t.Fatalf("delete status=%d body=%s", deleted.Code, deleted.Body.String())
	}
	if store.deleteCalls != 1 || store.lastItemID != "two-sum-sorted" {
		t.Fatalf("delete calls=%d item=%q", store.deleteCalls, store.lastItemID)
	}
	if store.lastAudit.Reason != "back to the authored set" {
		t.Fatalf("delete audit reason=%q", store.lastAudit.Reason)
	}

	after := serveSceneAdmin(mux, "GET", "/api/memory-room-overrides")
	var afterOut struct {
		Overrides []publicMemoryRoomOverride `json:"overrides"`
	}
	if err := json.Unmarshal(after.Body.Bytes(), &afterOut); err != nil {
		t.Fatal(err)
	}
	if len(afterOut.Overrides) != 0 {
		t.Fatalf("overrides after reset=%+v", afterOut.Overrides)
	}
}

func TestMemoryRoomAdminPutDerivesHiddenFromPublishStatus(t *testing.T) {
	store := &memoryRoomAdminTestStore{}
	editor := &identitykit.Profile{
		ID: "33333333-3333-4333-8333-333333333333", Email: "editor@example.com", AdminRole: "editor",
	}
	mux := memoryRoomAdminTestMux(editor, store)

	res := serveSceneAdminJSON(mux, "PUT", "/api/admin/memory-rooms/two-sum-sorted", map[string]any{
		"rooms": []map[string]any{
			{"roomId": "problem", "publishStatus": "in_review", "isDefault": false, "expectedVersion": 0},
		},
		"reason": "send to the review desk",
	})
	if res.Code != 200 {
		t.Fatalf("status=%d body=%s", res.Code, res.Body.String())
	}
	var out struct {
		Overrides []adminMemoryRoomOverride `json:"overrides"`
	}
	if err := json.Unmarshal(res.Body.Bytes(), &out); err != nil {
		t.Fatal(err)
	}
	if len(out.Overrides) != 1 {
		t.Fatalf("overrides=%+v", out.Overrides)
	}
	if got := out.Overrides[0]; got.PublishStatus != "in_review" || !got.Hidden {
		t.Fatalf("status=%q hidden=%v — a room at the review desk must be withheld", got.PublishStatus, got.Hidden)
	}

	bad := serveSceneAdminJSON(mux, "PUT", "/api/admin/memory-rooms/two-sum-sorted", map[string]any{
		"rooms": []map[string]any{
			{"roomId": "problem", "publishStatus": "in_review", "isDefault": true, "expectedVersion": 0},
		},
		"reason": "pin an unreviewed room",
	})
	if bad.Code != 400 || !strings.Contains(bad.Body.String(), "cannot be the default") {
		t.Fatalf("unpublished default status=%d body=%s", bad.Code, bad.Body.String())
	}
}

func TestMemoryRoomAdminStatusRouteTransitionsAndValidates(t *testing.T) {
	store := &memoryRoomAdminTestStore{}
	editor := &identitykit.Profile{
		ID: "44444444-4444-4444-8444-444444444444", Email: "editor@example.com", AdminRole: "editor",
	}
	mux := memoryRoomAdminTestMux(editor, store)

	note := "check the lighthouse beam reads as a pointer"
	review := serveSceneAdminJSON(
		mux, "POST", "/api/admin/memory-rooms/two-sum-sorted/problem/status",
		map[string]any{
			"publishStatus": "in_review", "statusNote": note,
			"reason": "second pass on the art", "expectedVersion": 2,
		},
	)
	if review.Code != 200 || store.statusCalls != 1 {
		t.Fatalf("review status=%d calls=%d body=%s", review.Code, store.statusCalls, review.Body.String())
	}
	if store.lastRoomID != "problem" || store.lastStatus.PublishStatus != "in_review" {
		t.Fatalf("room=%q status=%+v", store.lastRoomID, store.lastStatus)
	}
	if store.lastStatus.StatusNote == nil || *store.lastStatus.StatusNote != note {
		t.Fatalf("note=%v", store.lastStatus.StatusNote)
	}
	if store.lastAudit.Reason != "second pass on the art" {
		t.Fatalf("audit=%+v", store.lastAudit)
	}
	var out struct {
		Override adminMemoryRoomOverride `json:"override"`
	}
	if err := json.Unmarshal(review.Body.Bytes(), &out); err != nil {
		t.Fatal(err)
	}
	if !out.Override.Hidden || out.Override.Version != 3 {
		t.Fatalf("override=%+v", out.Override)
	}

	for name, body := range map[string]map[string]any{
		"unknown status": {"publishStatus": "archived", "reason": "nope", "expectedVersion": 0},
		"short reason":   {"publishStatus": "published", "reason": "no", "expectedVersion": 0},
		"blank note":     {"publishStatus": "published", "statusNote": "  ", "reason": "ship it", "expectedVersion": 0},
	} {
		res := serveSceneAdminJSON(
			mux, "POST", "/api/admin/memory-rooms/two-sum-sorted/problem/status", body,
		)
		if res.Code != 400 {
			t.Fatalf("%s status=%d body=%s", name, res.Code, res.Body.String())
		}
	}

	store.statusErr = errMemoryRoomOverrideConflict
	conflict := serveSceneAdminJSON(
		mux, "POST", "/api/admin/memory-rooms/two-sum-sorted/problem/status",
		map[string]any{"publishStatus": "published", "reason": "ship it", "expectedVersion": 1},
	)
	if conflict.Code != 409 {
		t.Fatalf("conflict status=%d body=%s", conflict.Code, conflict.Body.String())
	}
}

func TestClipUTF8CutsOnARuneBoundary(t *testing.T) {
	got := clipUTF8("a"+strings.Repeat("é", 300), 512)
	if got != "a"+strings.Repeat("é", 255) {
		t.Fatalf("clipUTF8 kept %d bytes", len(got))
	}
	if got := clipUTF8("short", 512); got != "short" {
		t.Fatalf("clipUTF8 rewrote a short value: %q", got)
	}
}

func TestGuestImportKeepsTheScratchPadNote(t *testing.T) {
	notes := []NoteDTO{{ItemID: scratchPadItemID}, {ItemID: "locked-item"}, {ItemID: "open-item"}}
	locked := map[string]bool{scratchPadItemID: true, "locked-item": true}
	kept := filterGuestImportNotes(notes, locked)
	if len(kept) != 2 || kept[0].ItemID != scratchPadItemID || kept[1].ItemID != "open-item" {
		t.Fatalf("kept %+v", kept)
	}
}

func TestValidateMemoryRoomOverridesRejectsSortOrderPastInt32(t *testing.T) {
	tooBig := 1 << 32 // would wrap to 0 through pgInt4Ptr
	body := memoryRoomOverridesWriteRequest{
		Reason: "reorder rooms",
		Rooms: []memoryRoomOverrideWrite{{
			RoomID: "room-a", PublishStatus: memoryRoomPublished, SortOrder: &tooBig,
		}},
	}
	if err := validateMemoryRoomOverridesWrite("two-sum", body); err == nil ||
		!strings.Contains(err.Error(), "sortOrder") {
		t.Fatalf("err = %v, want sortOrder range error", err)
	}
	ok := 7
	body.Rooms[0].SortOrder = &ok
	if err := validateMemoryRoomOverridesWrite("two-sum", body); err != nil {
		t.Fatalf("valid sortOrder rejected: %v", err)
	}
}

func TestMemoryRoomAdminDeleteRequiresReasonAndRefusesVersionDrift(t *testing.T) {
	store := &memoryRoomAdminTestStore{rows: []memoryRoomOverrideRow{
		{ItemID: "two-sum-sorted", RoomID: "problem", PublishStatus: memoryRoomUnpublished, Hidden: true, Version: 4},
	}}
	editor := &identitykit.Profile{ID: "22222222-2222-4222-8222-222222222222", AdminRole: "owner"}
	mux := memoryRoomAdminTestMux(editor, store)
	path := "/api/admin/memory-rooms/two-sum-sorted"

	if got := serveSceneAdmin(mux, "DELETE", path); got.Code != http.StatusBadRequest || store.deleteCalls != 0 {
		t.Fatalf("bodyless delete status=%d calls=%d", got.Code, store.deleteCalls)
	}
	short := serveSceneAdminJSON(mux, "DELETE", path, map[string]any{"reason": "x", "expectedVersions": map[string]int64{}})
	if short.Code != http.StatusBadRequest || store.deleteCalls != 0 {
		t.Fatalf("short reason status=%d calls=%d", short.Code, store.deleteCalls)
	}

	for name, expected := range map[string]map[string]int64{
		"stale version": {"problem": 3},
		"missing row":   {},
		"extra row":     {"problem": 4, "problem-lighthouse": 1},
	} {
		got := serveSceneAdminJSON(mux, "DELETE", path, map[string]any{"reason": "reset it", "expectedVersions": expected})
		if got.Code != http.StatusConflict {
			t.Fatalf("%s status=%d body=%s", name, got.Code, got.Body.String())
		}
		if len(store.rows) != 1 {
			t.Fatalf("%s wiped rows", name)
		}
	}
}

func TestValidMemoryRoomItemIDRefusesUnstorableText(t *testing.T) {
	for id, want := range map[string]bool{
		"two-sum":                true,
		"":                       false,
		strings.Repeat("é", 200): true,
		strings.Repeat("x", 201): false,
		"two\x00sum":             false,
		"two\xffsum":             false,
	} {
		if got := validMemoryRoomItemID(id); got != want {
			t.Errorf("validMemoryRoomItemID(%q) = %v, want %v", id, got, want)
		}
	}
}
