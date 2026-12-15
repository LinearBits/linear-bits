package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type memoryRoomBookAuth struct {
	profile *identitykit.Profile
	code    int
	message string
}

func (a memoryRoomBookAuth) ProfileFromRequest(
	context.Context,
	*http.Request,
) (*identitykit.Profile, int, string) {
	return a.profile, a.code, a.message
}

func memoryRoomBookMuxWithGate(
	auth memoryRoomBookAuth, gate featureflags.StaticGate, engines ...*entitlement.Engine,
) *http.ServeMux {
	h := NewHandler(nil, auth)
	h.SetFeatureGate(gate)
	if len(engines) > 0 {
		h.SetEntitlementEngine(engines[0])
	}
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

// The `scenes` release flag this helper flips reaches the Scene Book endpoints
// only. The memory-room read has its own switch — see
// TestMemoryRoomsSurviveASceneBookTakedown.
func memoryRoomBookMux(auth memoryRoomBookAuth, scenes bool, engines ...*entitlement.Engine) *http.ServeMux {
	return memoryRoomBookMuxWithGate(auth, featureflags.StaticGate{featureflags.Scenes: scenes}, engines...)
}

func requestMemoryRoom(mux http.Handler, itemID string) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/learn/memory-rooms/"+itemID, nil))
	return rec
}

func requirePrivateMemoryRoomResponse(t *testing.T, rec *httptest.ResponseRecorder) {
	t.Helper()
	if got := rec.Header().Get("Cache-Control"); got != "private, max-age=60" {
		t.Fatalf("Cache-Control=%q", got)
	}
	if got := rec.Header().Get("Vary"); got != "Cookie" {
		t.Fatalf("Vary=%q", got)
	}
}

// requireUncachedMemoryRoomRefusal: a room may be reused for a minute, a
// refusal never is, or an unlock bought in that minute keeps reading the 402.
func requireUncachedMemoryRoomRefusal(t *testing.T, rec *httptest.ResponseRecorder) {
	t.Helper()
	if got := rec.Header().Get("Cache-Control"); got != "no-store" {
		t.Fatalf("status=%d Cache-Control=%q, want no-store", rec.Code, got)
	}
	if got := rec.Header().Get("Vary"); got != "Cookie" {
		t.Fatalf("Vary=%q", got)
	}
}

// requireMemoryRoomCaching checks a room fetch whichever way it was answered.
func requireMemoryRoomCaching(t *testing.T, rec *httptest.ResponseRecorder) {
	t.Helper()
	if rec.Code == http.StatusOK {
		requirePrivateMemoryRoomResponse(t, rec)
		return
	}
	requireUncachedMemoryRoomRefusal(t, rec)
}

func TestMemoryRoomBookAccessContractAndPrivateCaching(t *testing.T) {
	guest := requestMemoryRoom(memoryRoomBookMux(memoryRoomBookAuth{
		code: http.StatusUnauthorized, message: "sign in required",
	}, true), "two-sum-sorted")
	if guest.Code != http.StatusUnauthorized {
		t.Fatalf("guest status=%d body=%s", guest.Code, guest.Body.String())
	}
	requireUncachedMemoryRoomRefusal(t, guest)

	free := requestMemoryRoom(memoryRoomBookMux(memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "11111111-1111-4111-8111-111111111111", PlanID: "free",
	}}, true), "two-sum-sorted")
	if free.Code != http.StatusPaymentRequired {
		t.Fatalf("free status=%d body=%s", free.Code, free.Body.String())
	}
	requireUncachedMemoryRoomRefusal(t, free)

	adminAuth := memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", IsAdmin: true,
	}}
	unknown := requestMemoryRoom(memoryRoomBookMux(adminAuth, true), "does-not-exist")
	if unknown.Code != http.StatusNotFound {
		t.Fatalf("unknown status=%d body=%s", unknown.Code, unknown.Body.String())
	}
	requireUncachedMemoryRoomRefusal(t, unknown)

	// The switch that takes this endpoint down is `memory_rooms`, not `scenes`;
	// this used to flip `scenes` and expect a 503, which pinned the coupling
	// that TestMemoryRoomsSurviveASceneBookTakedown now forbids.
	unavailable := requestMemoryRoom(memoryRoomBookMuxWithGate(adminAuth, featureflags.StaticGate{
		featureflags.MemoryRooms: false,
	}), "two-sum-sorted")
	if unavailable.Code != http.StatusServiceUnavailable {
		t.Fatalf("feature-off status=%d body=%s", unavailable.Code, unavailable.Body.String())
	}
	requireUncachedMemoryRoomRefusal(t, unavailable)
}

func TestMemoryRoomBookReturnsOneCanonicalRoomAndReferencedLexiconOnly(t *testing.T) {
	pro := memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", PlanID: "pro", SubscriptionStatus: "active",
	}}
	engine := entitlement.NewMemoryEngine(nil, []entitlement.GrantRule{{
		SourceKind: entitlement.RuleSourcePlan, SourceID: "pro",
		EntitlementKey: entitlementkit.FlagProblemScenes,
	}}, map[string]entitlement.EntitlementDef{
		entitlementkit.FlagProblemScenes: {Key: entitlementkit.FlagProblemScenes, Kind: "flag"},
	})
	rec := requestMemoryRoom(memoryRoomBookMux(pro, true, engine), "two-sum-sorted")
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	requirePrivateMemoryRoomResponse(t, rec)
	var body map[string]json.RawMessage
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if len(body) != 4 {
		t.Fatalf("response keys=%v", body)
	}
	var itemID string
	if err := json.Unmarshal(body["itemId"], &itemID); err != nil || itemID != "two-sum-sorted" {
		t.Fatalf("itemId=%q err=%v", itemID, err)
	}
	for _, field := range []string{"spec", "summary"} {
		var identity struct {
			ID string `json:"id"`
		}
		if err := json.Unmarshal(body[field], &identity); err != nil || identity.ID != itemID {
			t.Fatalf("%s identity=%q err=%v", field, identity.ID, err)
		}
	}
	var lexicon memoryRoomLexicon
	if err := json.Unmarshal(body["referencedLexicon"], &lexicon); err != nil {
		t.Fatal(err)
	}
	if lexicon.Version != "v2.0" || len(lexicon.Settings) != 1 || len(lexicon.Beacons) != 1 ||
		len(lexicon.Characters) != 1 || len(lexicon.Props) != 0 {
		t.Fatalf("referenced lexicon=%+v", lexicon)
	}
	for _, entries := range [][]json.RawMessage{lexicon.Settings, lexicon.Beacons, lexicon.Characters} {
		for _, entry := range entries {
			if string(entry) == "null" {
				t.Fatal("referenced lexicon contains null")
			}
		}
	}

	alias := requestMemoryRoom(memoryRoomBookMux(pro, true, engine), "prep-strings-is-palindrome")
	if alias.Code != http.StatusOK {
		t.Fatalf("alias status=%d body=%s", alias.Code, alias.Body.String())
	}
	var aliasBody struct {
		ItemID string `json:"itemId"`
	}
	if err := json.Unmarshal(alias.Body.Bytes(), &aliasBody); err != nil || aliasBody.ItemID != "valid-palindrome-core" {
		t.Fatalf("alias itemId=%q err=%v", aliasBody.ItemID, err)
	}
}

func TestValidateMemoryRoomBook(t *testing.T) {
	if err := ValidateMemoryRoomBook(); err != nil {
		t.Fatalf("validate embedded Memory Room book: %v", err)
	}
}

func TestMemoryRoomBookExportRejectsCatalogDrift(t *testing.T) {
	tests := []struct {
		name   string
		mutate func(*memoryRoomBookDocument)
		want   string
	}{
		{
			name: "stale source digest",
			mutate: func(doc *memoryRoomBookDocument) {
				doc.SourceDigest = "stale"
			},
			want: "stale lifecycle identity",
		},
		{
			name: "stale grammar",
			mutate: func(doc *memoryRoomBookDocument) {
				doc.Grammar = "v1.0"
			},
			want: "stale lifecycle identity",
		},
		{
			name: "wrong room count",
			mutate: func(doc *memoryRoomBookDocument) {
				delete(doc.Rooms, "two-sum-sorted")
			},
			want: "rooms, want 381",
		},
		{
			name: "unknown alias target",
			mutate: func(doc *memoryRoomBookDocument) {
				doc.Aliases["prep-strings-is-palindrome"] = "does-not-exist"
			},
			want: "targets unknown room",
		},
		{
			name: "mismatched lexicon version",
			mutate: func(doc *memoryRoomBookDocument) {
				doc.Lexicon.Version = "v1.0"
			},
			want: "lexicon version",
		},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			var doc memoryRoomBookDocument
			if err := json.Unmarshal(memoryRoomBookJSON, &doc); err != nil {
				t.Fatalf("parse canonical export: %v", err)
			}
			test.mutate(&doc)
			body, err := json.Marshal(doc)
			if err != nil {
				t.Fatalf("marshal drifted export: %v", err)
			}
			if _, err := parseMemoryRoomBook(body); err == nil || !strings.Contains(err.Error(), test.want) {
				t.Fatalf("parseMemoryRoomBook() error = %v, want containing %q", err, test.want)
			}
		})
	}
}

func TestSceneBookResponsesAreAlwaysPrivate(t *testing.T) {
	pro := memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", PlanID: "pro", SubscriptionStatus: "active",
	}}
	engine := entitlement.NewMemoryEngine(nil, []entitlement.GrantRule{{
		SourceKind: entitlement.RuleSourcePlan, SourceID: "pro",
		EntitlementKey: entitlementkit.FlagProblemScenes,
	}}, map[string]entitlement.EntitlementDef{
		entitlementkit.FlagProblemScenes: {Key: entitlementkit.FlagProblemScenes, Kind: "flag"},
	})
	tests := []struct {
		name string
		mux  http.Handler
		path string
		want int
	}{
		// The index is titles and visible problem counts only, so every tier receives it
		// — but the response must stay uncacheable regardless, because the
		// TOPIC bodies on the same prefix are per-allowance.
		{
			name: "guest 200",
			mux: sceneAllowanceMux(memoryRoomBookAuth{
				code: http.StatusUnauthorized, message: "sign in required",
			}, true),
			path: "/api/learn/scenes", want: http.StatusOK,
		},
		{
			name: "free 200",
			mux: sceneAllowanceMux(memoryRoomBookAuth{profile: &identitykit.Profile{
				ID: "11111111-1111-4111-8111-111111111111", PlanID: "free",
			}}, true),
			path: "/api/learn/scenes", want: http.StatusOK,
		},
		{
			name: "pro 200", mux: sceneAllowanceMux(pro, true),
			path: "/api/learn/scenes", want: http.StatusOK,
		},
		{
			name: "pro 404", mux: memoryRoomBookMux(pro, true, engine),
			path: "/api/learn/scenes/not-a-topic", want: http.StatusNotFound,
		},
		{
			name: "feature off 503", mux: memoryRoomBookMux(pro, false, engine),
			path: "/api/learn/scenes", want: http.StatusServiceUnavailable,
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			rec := httptest.NewRecorder()
			tc.mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, tc.path, nil))
			if rec.Code != tc.want {
				t.Fatalf("status=%d want=%d body=%s", rec.Code, tc.want, rec.Body.String())
			}
			// A refusal or failure is private too, and never cached: replayed
			// for a minute it kept the book closed after the server recovered.
			if rec.Code >= http.StatusBadRequest {
				requireUncachedMemoryRoomRefusal(t, rec)
				return
			}
			requirePrivateMemoryRoomResponse(t, rec)
		})
	}
}

func TestSceneCacheControlPreservesOriginVary(t *testing.T) {
	rec := httptest.NewRecorder()
	rec.Header().Add("Vary", "Origin")
	sceneCacheControl(rec)
	sceneCacheControl(rec)
	if got := rec.Header().Values("Vary"); len(got) != 2 || got[0] != "Origin" || got[1] != "Cookie" {
		t.Fatalf("Vary=%v", got)
	}
}

// memoryRoomItemGateStub mirrors content.Handler's ItemsLockedForProfileIDs,
// including its fail-closed answer for ids it does not know.
type memoryRoomItemGateStub map[string]bool

func (g memoryRoomItemGateStub) ItemsLockedForProfileIDs(
	_ context.Context, _ *identitykit.Profile, ids []string,
) map[string]bool {
	out := make(map[string]bool, len(ids))
	for _, id := range ids {
		unlocked, known := g[id]
		out[id] = !known || !unlocked
	}
	return out
}

func memoryRoomBookMuxWithItemGate(
	auth memoryRoomBookAuth, gate MemoryRoomItemGate,
) *http.ServeMux {
	h := NewHandler(nil, auth)
	h.SetFeatureGate(featureflags.StaticGate{featureflags.Scenes: true})
	h.SetMemoryRoomItemGate(gate)
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

// A memory room is the picture of a problem, so a viewer who may already open
// that problem may see its room — without problem_scenes. That is what lets
// /learn/memory-rooms show a guest the taste room and a free account the
// curated set instead of walling both.
func TestMemoryRoomBookOpensRoomsWhoseProblemIsAlreadyFree(t *testing.T) {
	guestAuth := memoryRoomBookAuth{code: http.StatusUnauthorized, message: "sign in required"}
	freeAuth := memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "11111111-1111-4111-8111-111111111111", PlanID: "free",
	}}
	// The guest taste window is one problem; a free account gets the curated
	// list. Both are expressed here as "which ids the catalog gate unlocks".
	guestGate := memoryRoomItemGateStub{"two-sum-sorted": true}
	freeGate := memoryRoomItemGateStub{"two-sum-sorted": true, "reverse-linked-list": true}

	for _, tc := range []struct {
		name   string
		auth   memoryRoomBookAuth
		gate   MemoryRoomItemGate
		itemID string
		want   int
	}{
		{"guest taste room", guestAuth, guestGate, "two-sum-sorted", http.StatusOK},
		{"guest past the taste window", guestAuth, guestGate, "reverse-linked-list", http.StatusUnauthorized},
		{"free account curated room", freeAuth, freeGate, "reverse-linked-list", http.StatusOK},
		{"free account past the set", freeAuth, freeGate, "three-sum-core", http.StatusPaymentRequired},
	} {
		rec := requestMemoryRoom(memoryRoomBookMuxWithItemGate(tc.auth, tc.gate), tc.itemID)
		if rec.Code != tc.want {
			t.Fatalf("%s: status=%d want %d body=%s", tc.name, rec.Code, tc.want, rec.Body.String())
		}
		requireMemoryRoomCaching(t, rec)
	}
}

// Without a wired gate the endpoint must behave exactly as it did before: a
// missed SetMemoryRoomItemGate is not a licence to serve paid rooms.
func TestMemoryRoomBookMemoryRoomsFlagStopsAPI(t *testing.T) {
	h := NewHandler(nil, memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", IsAdmin: true,
	}})
	h.SetFeatureGate(featureflags.StaticGate{
		featureflags.Scenes: true, featureflags.MemoryRooms: false,
	})
	mux := http.NewServeMux()
	h.Register(mux)
	rec := requestMemoryRoom(mux, "two-sum-sorted")
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if rec.Header().Get("Retry-After") == "" {
		t.Fatal("disabled response omitted Retry-After")
	}
}

func TestMemoryRoomBookFailsClosedWithoutAnItemGate(t *testing.T) {
	rec := requestMemoryRoom(memoryRoomBookMux(memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "11111111-1111-4111-8111-111111111111", PlanID: "free",
	}}, true), "two-sum-sorted")
	if rec.Code != http.StatusPaymentRequired {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

// Memory Rooms is its own kill switch and deliberately does not ride `scenes`.
// The registry declares `memory_rooms.dependencies: ['learn']` and the route
// and nav gates open on `learn` + `memory_rooms` alone, so a Scene Book
// takedown — an art-licensing pull, a bad plate deploy — must leave the Memory
// House serving. What survives on the scenes side is the PAYWALL
// (`entitlement.FlagProblemScenes`), a billing concern rather than a release
// flag; the third case below pins that it is still enforced with the Scene
// Book down.
func TestMemoryRoomsSurviveASceneBookTakedown(t *testing.T) {
	pro := memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", PlanID: "pro", SubscriptionStatus: "active",
	}}
	engine := entitlement.NewMemoryEngine(nil, []entitlement.GrantRule{{
		SourceKind: entitlement.RuleSourcePlan, SourceID: "pro",
		EntitlementKey: entitlementkit.FlagProblemScenes,
	}}, map[string]entitlement.EntitlementDef{
		entitlementkit.FlagProblemScenes: {Key: entitlementkit.FlagProblemScenes, Kind: "flag"},
	})

	scenesDown := requestMemoryRoom(memoryRoomBookMuxWithGate(pro, featureflags.StaticGate{
		featureflags.Scenes: false, featureflags.MemoryRooms: true,
	}, engine), "two-sum-sorted")
	if scenesDown.Code != http.StatusOK {
		t.Fatalf("scenes off closed the rooms read: status=%d body=%s",
			scenesDown.Code, scenesDown.Body.String())
	}
	// `Retry-After` is set only by requireReleaseFeature, so its absence is what
	// proves the 200 is not merely a differently-shaped refusal.
	if got := scenesDown.Header().Get("Retry-After"); got != "" {
		t.Fatalf("rooms read answered as a release refusal: Retry-After=%q", got)
	}

	roomsDown := requestMemoryRoom(memoryRoomBookMuxWithGate(pro, featureflags.StaticGate{
		featureflags.MemoryRooms: false,
	}, engine), "two-sum-sorted")
	if roomsDown.Code != http.StatusServiceUnavailable {
		t.Fatalf("memory_rooms off status=%d body=%s", roomsDown.Code, roomsDown.Body.String())
	}
	if roomsDown.Header().Get("Retry-After") == "" {
		t.Fatal("the 503 was not the release refusal")
	}

	paywalled := requestMemoryRoom(memoryRoomBookMuxWithGate(memoryRoomBookAuth{
		profile: &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111", PlanID: "free"},
	}, featureflags.StaticGate{
		featureflags.Scenes: false, featureflags.MemoryRooms: true,
	}, engine), "two-sum-sorted")
	if paywalled.Code != http.StatusPaymentRequired {
		t.Fatalf("problem_scenes paywall stopped applying: status=%d body=%s",
			paywalled.Code, paywalled.Body.String())
	}
}

func TestSelectedLexiconEntriesMatchesTrimmedIDs(t *testing.T) {
	source := []json.RawMessage{
		json.RawMessage(`{"id":" padded "}`),
		json.RawMessage(`{"id":"plain"}`),
		json.RawMessage(`{"id":"unwanted"}`),
	}
	got := selectedLexiconEntries(source, map[string]bool{"padded": true, "plain": true})
	if len(got) != 2 {
		t.Fatalf("got %d entries, want 2: %s", len(got), got)
	}
}

// problem_scenes is a Free-plan grant (migration 270) and opens the rooms of
// the free set. The Pro library (migration 306) needs premium_content as well:
// a Free account holding problem_scenes still answers to the catalog gate for a
// Pro problem's room, a Pro account does not, and a guest keeps the sign-in.
func TestMemoryRoomBookKeepsProLibraryRoomsBehindPremiumContent(t *testing.T) {
	defs := map[string]entitlement.EntitlementDef{
		entitlementkit.FlagProblemScenes:  {Key: entitlementkit.FlagProblemScenes, Kind: "flag"},
		entitlementkit.FlagPremiumContent: {Key: entitlementkit.FlagPremiumContent, Kind: "flag"},
	}
	engine := entitlement.NewMemoryEngine(nil, []entitlement.GrantRule{
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "free", EntitlementKey: entitlementkit.FlagProblemScenes},
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagProblemScenes},
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagPremiumContent},
	}, defs)
	free := memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "11111111-1111-4111-8111-111111111111", PlanID: "free",
	}}
	pro := memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", PlanID: "pro", SubscriptionStatus: "active",
	}}
	guest := memoryRoomBookAuth{code: http.StatusUnauthorized, message: "sign in required"}
	// two-sum-sorted is in the free set; valid-palindrome-core stands in for a
	// Pro-library problem the catalog gate keeps locked.
	gate := memoryRoomItemGateStub{"two-sum-sorted": true}
	mux := func(auth memoryRoomBookAuth) *http.ServeMux {
		h := NewHandler(nil, auth)
		h.SetFeatureGate(featureflags.StaticGate{featureflags.Scenes: true, featureflags.MemoryRooms: true})
		h.SetEntitlementEngine(engine)
		h.SetMemoryRoomItemGate(gate)
		m := http.NewServeMux()
		h.Register(m)
		return m
	}
	for _, tc := range []struct {
		name   string
		auth   memoryRoomBookAuth
		itemID string
		want   int
	}{
		{"free account, free room", free, "two-sum-sorted", http.StatusOK},
		{"free account, Pro room", free, "valid-palindrome-core", http.StatusPaymentRequired},
		{"pro account, Pro room", pro, "valid-palindrome-core", http.StatusOK},
		{"guest, Pro room", guest, "valid-palindrome-core", http.StatusUnauthorized},
	} {
		rec := requestMemoryRoom(mux(tc.auth), tc.itemID)
		if rec.Code != tc.want {
			t.Fatalf("%s: status=%d want %d body=%s", tc.name, rec.Code, tc.want, rec.Body.String())
		}
	}
}
