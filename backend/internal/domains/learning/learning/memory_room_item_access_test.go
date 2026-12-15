package learning

import (
	"net/http"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// scenesDeniedEngine resolves problem_scenes for Pro only, and optionally hands
// the free plan a problem-scoped content grant.
//
// The grant is expressed as a rule rather than a billing.grants row because
// listActiveGrants needs a database. Both paths write the same field —
// Resolved.Content, keyed by contentKey(refType, refID) — and that field is
// what the room gate reads, so this exercises the production comparison with
// the production key.
func scenesDeniedEngine(grantedProblemIDs ...string) *entitlement.Engine {
	rules := []entitlement.GrantRule{{
		SourceKind: entitlement.RuleSourcePlan, SourceID: "pro",
		EntitlementKey: entitlementkit.FlagProblemScenes,
	}}
	for _, id := range grantedProblemIDs {
		rules = append(rules, entitlement.GrantRule{
			SourceKind: entitlement.RuleSourcePlan, SourceID: "free",
			ContentRefType: entitlementkit.TokenTargetProblem, ContentRefID: id,
		})
	}
	return entitlement.NewMemoryEngine(nil, rules, map[string]entitlement.EntitlementDef{
		entitlementkit.FlagProblemScenes: {Key: entitlementkit.FlagProblemScenes, Kind: "flag"},
	})
}

func memoryRoomBookMuxWithItemGateAndEngine(
	auth memoryRoomBookAuth, gate MemoryRoomItemGate, engine *entitlement.Engine,
) *http.ServeMux {
	h := NewHandler(nil, auth)
	h.SetFeatureGate(featureflags.StaticGate{featureflags.Scenes: true})
	h.SetMemoryRoomItemGate(gate)
	h.SetEntitlementEngine(engine)
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

// Migration 240 sells problem_unlock as the whole problem — "the statement,
// every solution and alternative approach, its scenes, and its memory room".
// The catalog gate normally carries that promise here, because it maps a
// placement back to its problem before it denies. But it fails CLOSED on any id
// it cannot resolve, so an unlisted placement or a catalog outage used to turn
// a paid token into a locked room with no way for the learner to tell why.
//
// The room is asked for by both names it answers to, and the client spends
// against the problem content id it opens the problem with — for an aliased
// problem that is the placement's plugin id, not the canonical spec id — so a
// grant under either name has to open it.
func TestMemoryRoomOpensOnATokenGrantWhenTheCatalogGateCannotAnswer(t *testing.T) {
	freeAuth := memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "11111111-1111-4111-8111-111111111111", PlanID: "free",
	}}
	// The gate knows neither name, which is how it answers during a catalog
	// outage and for a room whose placement it cannot see.
	blindGate := memoryRoomItemGateStub{}

	for _, tc := range []struct {
		name    string
		granted []string
		request string
		want    int
	}{
		{"no grant keeps the paywall", nil, "valid-palindrome-core", http.StatusPaymentRequired},
		{
			"grant under the canonical spec id", []string{"valid-palindrome-core"},
			"valid-palindrome-core", http.StatusOK,
		},
		{
			"grant under the plugin id the room aliases", []string{"prep-strings-is-palindrome"},
			"prep-strings-is-palindrome", http.StatusOK,
		},
		{
			"a grant for another problem opens nothing", []string{"three-sum-core"},
			"valid-palindrome-core", http.StatusPaymentRequired,
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			rec := requestMemoryRoom(memoryRoomBookMuxWithItemGateAndEngine(
				freeAuth, blindGate, scenesDeniedEngine(tc.granted...),
			), tc.request)
			if rec.Code != tc.want {
				t.Fatalf("status=%d want %d body=%s", rec.Code, tc.want, rec.Body.String())
			}
			requireMemoryRoomCaching(t, rec)
		})
	}
}

// A grant belongs to an account. A signed-out visitor holds none, and the
// engine would resolve the free plan's rules for an empty profile id — so the
// guest path must never reach the grant door, or the taste window would widen
// to every room the moment any content rule existed.
func TestMemoryRoomGrantDoorIsClosedToGuests(t *testing.T) {
	guestAuth := memoryRoomBookAuth{code: http.StatusUnauthorized, message: "sign in required"}
	rec := requestMemoryRoom(memoryRoomBookMuxWithItemGateAndEngine(
		guestAuth, memoryRoomItemGateStub{}, scenesDeniedEngine("valid-palindrome-core"),
	), "valid-palindrome-core")
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("status=%d want 401 body=%s", rec.Code, rec.Body.String())
	}

	anonAuth := memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "11111111-1111-4111-8111-111111111111", PlanID: "free", IsAnonymous: true,
	}}
	anon := requestMemoryRoom(memoryRoomBookMuxWithItemGateAndEngine(
		anonAuth, memoryRoomItemGateStub{}, scenesDeniedEngine("valid-palindrome-core"),
	), "valid-palindrome-core")
	if anon.Code != http.StatusUnauthorized {
		t.Fatalf("anonymous session status=%d want 401 body=%s", anon.Code, anon.Body.String())
	}
}

// Pro holds problem_scenes outright, so it never reaches either door — and an
// unwired item gate must not become a licence to serve paid rooms.
func TestMemoryRoomGrantDoorDoesNotWidenTheProOrUnwiredPaths(t *testing.T) {
	proAuth := memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", PlanID: "pro", SubscriptionStatus: "active",
	}}
	pro := requestMemoryRoom(memoryRoomBookMuxWithItemGateAndEngine(
		proAuth, memoryRoomItemGateStub{}, scenesDeniedEngine(),
	), "valid-palindrome-core")
	if pro.Code != http.StatusOK {
		t.Fatalf("pro status=%d body=%s", pro.Code, pro.Body.String())
	}

	freeAuth := memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "11111111-1111-4111-8111-111111111111", PlanID: "free",
	}}
	h := NewHandler(nil, freeAuth)
	h.SetFeatureGate(featureflags.StaticGate{featureflags.Scenes: true})
	h.SetEntitlementEngine(scenesDeniedEngine())
	mux := http.NewServeMux()
	h.Register(mux)
	if rec := requestMemoryRoom(mux, "valid-palindrome-core"); rec.Code != http.StatusPaymentRequired {
		t.Fatalf("unwired gate status=%d want 402 body=%s", rec.Code, rec.Body.String())
	}
}
