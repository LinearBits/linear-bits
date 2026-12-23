package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func depthRoomsMux(auth memoryRoomBookAuth, rooms bool) *http.ServeMux {
	defs := map[string]entitlement.EntitlementDef{
		entitlementkit.FlagProblemScenes: {Key: entitlementkit.FlagProblemScenes, Kind: "flag"},
		entitlementkit.FlagDepthRooms:    {Key: entitlementkit.FlagDepthRooms, Kind: "flag"},
	}
	engine := entitlement.NewMemoryEngine(nil, []entitlement.GrantRule{
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "free", EntitlementKey: entitlementkit.FlagProblemScenes},
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagProblemScenes},
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagDepthRooms},
	}, defs)
	h := NewHandler(nil, auth)
	h.SetFeatureGate(featureflags.StaticGate{featureflags.MemoryRooms: rooms})
	h.SetEntitlementEngine(engine)
	m := http.NewServeMux()
	h.Register(m)
	return m
}

func requestDepthRooms(mux http.Handler, itemID string) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/learn/depth-rooms/"+itemID, nil))
	return rec
}

func TestDepthRoomsOpenOnlyForViewersWhoWalkEveryRoom(t *testing.T) {
	free := memoryRoomBookAuth{profile: &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111", PlanID: "free"}}
	pro := memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", PlanID: "pro", SubscriptionStatus: "active",
	}}
	guest := memoryRoomBookAuth{code: http.StatusUnauthorized, message: "sign in required"}
	for _, tc := range []struct {
		name   string
		auth   memoryRoomBookAuth
		rooms  bool
		itemID string
		want   int
	}{
		{"guest", guest, true, "binary-search", http.StatusUnauthorized},
		{"free account holds problem_scenes only", free, true, "binary-search", http.StatusPaymentRequired},
		{"pro account", pro, true, "binary-search", http.StatusOK},
		{"pro account, item without a depth room", pro, true, "no-such-item", http.StatusNoContent},
		{"memory_rooms off", pro, false, "binary-search", http.StatusServiceUnavailable},
	} {
		rec := requestDepthRooms(depthRoomsMux(tc.auth, tc.rooms), tc.itemID)
		if rec.Code != tc.want {
			t.Fatalf("%s: status=%d want %d body=%s", tc.name, rec.Code, tc.want, rec.Body.String())
		}
		if got := rec.Header().Get("Cache-Control"); got != "no-store" {
			t.Fatalf("%s: Cache-Control=%q, want no-store", tc.name, got)
		}
	}
}

func TestDepthRoomsAnswerAnAliasWithItsEntry(t *testing.T) {
	book, err := parseDepthRoomBook(depthRoomsJSON)
	if err != nil {
		t.Fatal(err)
	}
	if len(book.Items) == 0 || len(book.Aliases) == 0 {
		t.Fatalf("embedded depth rooms: %d items, %d aliases", len(book.Items), len(book.Aliases))
	}
	pro := memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", PlanID: "pro", SubscriptionStatus: "active",
	}}
	mux := depthRoomsMux(pro, true)
	for alias, owner := range book.Aliases {
		rec := requestDepthRooms(mux, alias)
		if rec.Code != http.StatusOK {
			t.Fatalf("%s: status=%d body=%s", alias, rec.Code, rec.Body.String())
		}
		var got, want any
		if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
			t.Fatal(err)
		}
		if err := json.Unmarshal(book.Items[owner], &want); err != nil {
			t.Fatal(err)
		}
		gotJSON, _ := json.Marshal(got)
		wantJSON, _ := json.Marshal(want)
		if string(gotJSON) != string(wantJSON) {
			t.Fatalf("%s answered something other than %s", alias, owner)
		}
		return
	}
}

type stubDepthRoomItemGate struct{ openID string }

func (g stubDepthRoomItemGate) ItemsLockedForProfileIDs(_ context.Context, _ *identitykit.Profile, ids []string) map[string]bool {
	out := make(map[string]bool, len(ids))
	for _, id := range ids {
		out[id] = id != g.openID
	}
	return out
}

func TestDepthRoomsStayProEvenWithOpenLibraryAndOpenItemGate(t *testing.T) {
	defs := map[string]entitlement.EntitlementDef{
		entitlementkit.FlagProblemScenes:  {Key: entitlementkit.FlagProblemScenes, Kind: "flag"},
		entitlementkit.FlagPremiumContent: {Key: entitlementkit.FlagPremiumContent, Kind: "flag"},
		entitlementkit.FlagDepthRooms:     {Key: entitlementkit.FlagDepthRooms, Kind: "flag"},
	}
	engine := entitlement.NewMemoryEngine(nil, []entitlement.GrantRule{
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "free", EntitlementKey: entitlementkit.FlagProblemScenes},
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "free", EntitlementKey: entitlementkit.FlagPremiumContent},
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagProblemScenes},
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagPremiumContent},
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagDepthRooms},
	}, defs)

	free := memoryRoomBookAuth{profile: &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111", PlanID: "free"}}
	hFree := NewHandler(nil, free)
	hFree.SetFeatureGate(featureflags.StaticGate{featureflags.MemoryRooms: true})
	hFree.SetEntitlementEngine(engine)
	hFree.SetMemoryRoomItemGate(stubDepthRoomItemGate{openID: "binary-search"})
	mFree := http.NewServeMux()
	hFree.Register(mFree)
	if rec := requestDepthRooms(mFree, "binary-search"); rec.Code != http.StatusPaymentRequired {
		t.Fatalf("signed-in Free account depth room status=%d want 402 body=%s", rec.Code, rec.Body.String())
	}

	guest := memoryRoomBookAuth{code: http.StatusUnauthorized, message: "sign in required"}
	hGuest := NewHandler(nil, guest)
	hGuest.SetFeatureGate(featureflags.StaticGate{featureflags.MemoryRooms: true})
	hGuest.SetEntitlementEngine(engine)
	hGuest.SetMemoryRoomItemGate(stubDepthRoomItemGate{openID: "binary-search"})
	mGuest := http.NewServeMux()
	hGuest.Register(mGuest)
	if rec := requestDepthRooms(mGuest, "binary-search"); rec.Code != http.StatusUnauthorized {
		t.Fatalf("guest open item depth room status=%d, want 401", rec.Code)
	}
	if rec := requestDepthRooms(mGuest, "edit-distance"); rec.Code != http.StatusUnauthorized {
		t.Fatalf("guest locked item depth room status=%d, want 401", rec.Code)
	}
}
