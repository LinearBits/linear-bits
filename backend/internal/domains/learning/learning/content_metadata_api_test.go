package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type contentMetadataTestStore struct {
	coachingTestStore
	calls int
}

func (s *contentMetadataTestStore) MemoryRoomOperatorMetadata(
	_ context.Context, itemID, roomID string,
) (operatorContentMetadata, error) {
	s.calls++
	indexed := "2026-10-01T12:00:00Z"
	return operatorContentMetadata{
		Kind: "memory-room", ItemID: itemID, RoomID: &roomID, RoomIndexedAt: &indexed,
	}, nil
}

func (s *contentMetadataTestStore) IllustrationOperatorMetadata(
	_ context.Context, itemID, sampleID, _ string,
) (operatorContentMetadata, error) {
	s.calls++
	return operatorContentMetadata{Kind: "illustration", ItemID: itemID, SampleID: &sampleID}, nil
}

func TestOperatorContentMetadataRequiresContentView(t *testing.T) {
	store := &contentMetadataTestStore{}
	path := "/api/admin/content/metadata?kind=memory-room&itemId=two-sum&roomId=problem"
	for _, viewer := range []*identitykit.Profile{
		{ID: "11111111-1111-4111-8111-111111111111", Email: "staff@linearbits.com", AdminRole: identitykit.RoleAdmin},
		{ID: "11111111-1111-4111-8111-111111111111", Email: "staff@linearbits.com", AdminRole: identitykit.RoleAdmin, AdminModules: map[string]string{identitykit.ModuleUsers: identitykit.GrantView}},
		{ID: "11111111-1111-4111-8111-111111111111", Email: "editor@linearbits.com", AdminRole: identitykit.RoleEditor},
	} {
		h := NewHandler(store, coachingTestAuth{profile: viewer})
		mux := http.NewServeMux()
		h.Register(mux)
		if got := serveSceneAdmin(mux, http.MethodGet, path); got.Code != http.StatusForbidden {
			t.Fatalf("ungranted admin status=%d", got.Code)
		}
	}
	if store.calls != 0 {
		t.Fatalf("ungranted metadata reads=%d", store.calls)
	}
}

func TestOperatorContentMetadataReturnsOnlyRecordedDates(t *testing.T) {
	store := &contentMetadataTestStore{}
	viewer := &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111", Email: "staff@linearbits.com", AdminRole: identitykit.RoleAdmin, AdminModules: map[string]string{
		identitykit.ModuleContent: identitykit.GrantView,
	}}
	h := NewHandler(store, coachingTestAuth{profile: viewer})
	mux := http.NewServeMux()
	h.Register(mux)
	room := serveSceneAdmin(mux, http.MethodGet,
		"/api/admin/content/metadata?kind=memory-room&itemId=two-sum&roomId=problem")
	if room.Code != http.StatusOK || room.Header().Get("Cache-Control") != "private, no-store" {
		t.Fatalf("room status=%d cache=%q", room.Code, room.Header().Get("Cache-Control"))
	}
	var body map[string]any
	if err := json.Unmarshal(room.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body["roomIndexedAt"] != "2026-10-01T12:00:00Z" || body["createdAt"] != nil {
		t.Fatalf("room dates=%v", body)
	}
	illustration := serveSceneAdmin(mux, http.MethodGet,
		"/api/admin/content/metadata?kind=illustration&itemId=two-sum&sampleId=front")
	if illustration.Code != http.StatusOK {
		t.Fatalf("illustration status=%d body=%s", illustration.Code, illustration.Body.String())
	}
	if store.calls != 2 {
		t.Fatalf("metadata reads=%d", store.calls)
	}
}

func TestOperatorContentMetadataRejectsInvalidIdentifiers(t *testing.T) {
	store := &contentMetadataTestStore{}
	h := NewHandler(store, coachingTestAuth{profile: &identitykit.Profile{
		ID: "11111111-1111-4111-8111-111111111111", Email: "admin@linearbits.com", AdminRole: identitykit.RoleOwner,
	}})
	mux := http.NewServeMux()
	h.Register(mux)
	for _, path := range []string{
		"/api/admin/content/metadata?kind=memory-room&itemId=two-sum&roomId=Bad/Room",
		"/api/admin/content/metadata?kind=illustration&itemId=two-sum",
		"/api/admin/content/metadata?kind=other&itemId=two-sum",
		"/api/admin/content/metadata?kind=illustration&itemId=two%00sum&sampleId=s1",
		"/api/admin/content/metadata?kind=illustration&itemId=two%FFsum&sampleId=s1",
		"/api/admin/content/metadata?kind=illustration&itemId=two-sum&sampleId=s%001",
		"/api/admin/content/metadata?kind=illustration&itemId=two-sum&src=a%FF.png",
	} {
		if got := serveSceneAdmin(mux, http.MethodGet, path); got.Code != http.StatusBadRequest {
			t.Fatalf("%s status=%d", path, got.Code)
		}
	}
	if store.calls != 0 {
		t.Fatalf("invalid metadata reads=%d", store.calls)
	}
}
