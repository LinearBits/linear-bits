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
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// The token endpoints are the enforcement boundary for spending: the client
// renders a cost and a balance, but neither is authority. These tests pin the
// answers the client is built to read — 401 for a guest, 402 when short, 404
// for an action nobody priced, 503 when the engine cannot answer — because each
// one drives a different branch in tokensStore.spendTokensFor.

func tokenGrantRules() []entitlement.GrantRule {
	free := 10
	return []entitlement.GrantRule{
		{
			SourceKind: entitlement.RuleSourcePlan, SourceID: "free",
			EntitlementKey: entitlementkit.MeterLearnTokens, Amount: &free,
		},
		// A nil amount on a meter rule resolves to Unlimited.
		{
			SourceKind: entitlement.RuleSourcePlan, SourceID: "pro",
			EntitlementKey: entitlementkit.MeterLearnTokens,
		},
	}
}

func tokenEntitlementDefs() map[string]entitlement.EntitlementDef {
	return map[string]entitlement.EntitlementDef{
		entitlementkit.MeterLearnTokens: {
			Key: entitlementkit.MeterLearnTokens, Kind: "meter", Unit: "token",
			ResetPeriod: "month", Rollover: true, RolloverCapPeriods: 3,
		},
	}
}

// tokensEngine prices nothing, which is how an operator leaves a token surface
// switched off.
func tokensEngine() *entitlement.Engine {
	return entitlement.NewMemoryEngine(nil, tokenGrantRules(), tokenEntitlementDefs())
}

func tokensPricedEngine() *entitlement.Engine {
	return entitlement.NewMemoryEngineWithTokenPrices(
		tokenGrantRules(), tokenEntitlementDefs(), []entitlement.TokenPrice{{
			ActionKey: entitlementkit.TokenActionDojoSession, TargetKind: entitlementkit.TokenTargetDojo,
			Cost: 5, DisplayName: "Open a dojo session",
		}},
	)
}

// tokenProblems is the published catalog the spend tests buy from: every
// problem is locked for a viewer outside Pro, and two-sum-alias is a catalog
// alias of two-sum.
var tokenProblems = problemUnlockLoader{
	locked:  map[string]bool{"two-sum": true, "pro-problem": true, "open-problem": false},
	aliases: map[string]string{"two-sum-alias": "two-sum"},
}

// problemUnlockLoader stands in for the content handler's published-problem
// read: an id it does not name is unknown, and a locked problem opens for Pro.
type problemUnlockLoader struct {
	locked  map[string]bool
	aliases map[string]string
}

func (l problemUnlockLoader) LoadPublishedRecallDojoProblem(
	_ context.Context, p *identitykit.Profile, id string,
) (string, string, *entitlementkit.UnlockHint, error) {
	if canonical, ok := l.aliases[id]; ok {
		id = canonical
	}
	locked, known := l.locked[id]
	if !known {
		return "", "", nil, nil
	}
	if locked && (p == nil || p.PlanID != "pro") {
		return id, id, &entitlementkit.UnlockHint{Locked: true}, nil
	}
	return id, id, nil, nil
}

func tokensMux(auth memoryRoomBookAuth, engine *entitlement.Engine) http.Handler {
	h := NewHandler(nil, auth)
	if engine != nil {
		h.applyEntitlementEngine(engine)
	}
	h.recallDojoProblems = tokenProblems
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

func guestAuth() memoryRoomBookAuth {
	return memoryRoomBookAuth{code: http.StatusUnauthorized, message: "sign in required"}
}

func proAuth() memoryRoomBookAuth {
	return memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", PlanID: "pro", SubscriptionStatus: "active",
	}}
}

func freeAuth() memoryRoomBookAuth {
	return memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "11111111-1111-4111-8111-111111111111", PlanID: "free",
	}}
}

func doTokens(t *testing.T, auth memoryRoomBookAuth, engine *entitlement.Engine,
	method, path, body string,
) *httptest.ResponseRecorder {
	t.Helper()
	var reader *strings.Reader
	if body == "" {
		reader = strings.NewReader("")
	} else {
		reader = strings.NewReader(body)
	}
	rec := httptest.NewRecorder()
	tokensMux(auth, engine).ServeHTTP(rec, httptest.NewRequest(method, path, reader))
	return rec
}

func TestTokenStateRequiresASessionAndNeverCaches(t *testing.T) {
	engine := tokensEngine()

	if rec := doTokens(t, guestAuth(), engine, http.MethodGet, "/api/learning/tokens", ""); rec.Code != http.StatusUnauthorized {
		t.Fatalf("guest status=%d body=%s", rec.Code, rec.Body.String())
	}

	// An unlimited plan answers without any ledger read, which is why this
	// passes with no database wired.
	rec := doTokens(t, proAuth(), engine, http.MethodGet, "/api/learning/tokens", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("pro status=%d body=%s", rec.Code, rec.Body.String())
	}
	// A balance in a shared cache would be handed to the next caller.
	if rec.Header().Get("Cache-Control") != "private, no-store" ||
		rec.Header().Get("Vary") != "Cookie" {
		t.Fatalf("unsafe headers: %v", rec.Header())
	}

	var body struct {
		Unlimited         bool                      `json:"unlimited"`
		PeriodRef         string                    `json:"period_ref"`
		Prices            []entitlement.TokenPrice  `json:"prices"`
		Unlocks           []entitlement.TokenUnlock `json:"unlocks"`
		Balance           int                       `json:"balance"`
		PriceConfirmation bool                      `json:"price_confirmation"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if !body.Unlimited || body.PeriodRef == "" {
		t.Fatalf("pro state = %+v, want unlimited with a period", body)
	}
	if !body.PriceConfirmation {
		t.Fatal("wallet must advertise support for expected_cost")
	}
	// Absent rows must serialize as [], not null: the client iterates them.
	if body.Prices == nil || body.Unlocks == nil {
		t.Fatalf("prices/unlocks must be arrays, got %s", rec.Body.String())
	}
}

func TestTokenStateWithoutAnEngineIsUnavailableNotEmpty(t *testing.T) {
	rec := doTokens(t, proAuth(), nil, http.MethodGet, "/api/learning/tokens", "")
	// 503, never a 200 with a zero balance: "unknown" and "exhausted" are
	// different answers, and the second one silently denies paid access.
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestTokenSpendRejectsWhatItCannotPrice(t *testing.T) {
	engine := tokensEngine()
	for _, tc := range []struct {
		name string
		auth memoryRoomBookAuth
		body string
		want int
	}{
		{name: "guest", auth: guestAuth(), body: `{"action_key":"dojo_session","target_id":"vim"}`, want: http.StatusUnauthorized},
		{name: "malformed json", auth: freeAuth(), body: `{`, want: http.StatusBadRequest},
		{name: "missing action", auth: freeAuth(), body: `{"target_id":"vim"}`, want: http.StatusBadRequest},
		{name: "missing target", auth: freeAuth(), body: `{"action_key":"dojo_session"}`, want: http.StatusBadRequest},
		{name: "blank target", auth: freeAuth(), body: `{"action_key":"dojo_session","target_id":"   "}`, want: http.StatusBadRequest},
		// No active billing.token_prices row: the surface is off, and a guessed
		// cost would charge for something no operator priced.
		{name: "unpriced action", auth: freeAuth(), body: `{"action_key":"dojo_session","target_id":"vim"}`, want: http.StatusNotFound},
		{name: "unknown action", auth: freeAuth(), body: `{"action_key":"mine_bitcoin","target_id":"vim"}`, want: http.StatusNotFound},
		{name: "invalid dojo target", auth: freeAuth(), body: `{"action_key":"dojo_session","target_id":"../evil!"}`, want: http.StatusBadRequest},
		{name: "overlong target", auth: freeAuth(), body: `{"action_key":"dojo_session","target_id":"` + strings.Repeat("x", maxLearningID+1) + `"}`, want: http.StatusBadRequest},
		// A body over the cap is refused rather than read into memory.
		{name: "oversized body", auth: freeAuth(), body: `{"action_key":"dojo_session","target_id":"` + strings.Repeat("x", 1<<13) + `"}`, want: http.StatusRequestEntityTooLarge},
	} {
		t.Run(tc.name, func(t *testing.T) {
			rec := doTokens(t, tc.auth, engine, http.MethodPost, "/api/learning/tokens/spend", tc.body)
			if rec.Code != tc.want {
				t.Fatalf("status=%d want=%d body=%s", rec.Code, tc.want, rec.Body.String())
			}
		})
	}
}

func TestTokenSpendRejectsAccountChangedBeforeDebit(t *testing.T) {
	rec := doTokens(t, freeAuth(), tokensPricedEngine(), http.MethodPost, "/api/learning/tokens/spend",
		`{"action_key":"dojo_session","target_id":"vim","expected_profile_id":"22222222-2222-4222-8222-222222222222"}`)
	if rec.Code != http.StatusPreconditionFailed {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

// An unlimited plan is charged nothing and told so, so the client opens the
// target instead of pitching an upgrade to someone who already subscribes.
func TestTokenSpendIsFreeForUnlimitedPlans(t *testing.T) {
	rec := doTokens(t, proAuth(), tokensPricedEngine(), http.MethodPost, "/api/learning/tokens/spend",
		`{"action_key":"dojo_session","target_id":"vim","expected_profile_id":"22222222-2222-4222-8222-222222222222"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var body struct {
		OK        bool `json:"ok"`
		Unlimited bool `json:"unlimited"`
		Cost      int  `json:"cost"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if !body.OK || !body.Unlimited {
		t.Fatalf("spend = %+v, want an unlimited pass", body)
	}
	// The cost is still reported: it is what the surface costs, not what this
	// viewer paid.
	if body.Cost != 5 {
		t.Fatalf("cost = %d, want 5", body.Cost)
	}
}

// The action keys the client sends are a contract with billing.token_prices.
// A rename on either side turns a priced surface into a 404, which reads to the
// viewer as "this is not for sale" — so the constants are pinned here.
func TestTokenActionKeysMatchTheClientContract(t *testing.T) {
	for key, want := range map[string]string{
		entitlementkit.TokenActionProblemUnlock: "problem_unlock",
		entitlementkit.TokenActionDojoSession:   "dojo_session",
		entitlementkit.TokenTargetProblem:       "problem",
		entitlementkit.TokenTargetDojo:          "dojo",
	} {
		if key != want {
			t.Fatalf("constant %q drifted from the client contract %q", key, want)
		}
	}
}

func TestProblemUnlockIsAPricedWalletSpend(t *testing.T) {
	engine := entitlement.NewMemoryEngineWithTokenPrices(tokenGrantRules(), tokenEntitlementDefs(), []entitlement.TokenPrice{
		{ActionKey: entitlementkit.TokenActionProblemUnlock, TargetKind: entitlementkit.TokenTargetProblem, Cost: 2},
		{ActionKey: entitlementkit.TokenActionDojoSession, TargetKind: entitlementkit.TokenTargetDojo, Cost: 5},
	})
	// Paid plans settle without a ledger, matching TestTokenSpendIsFreeForUnlimitedPlans.
	rec := doTokens(t, proAuth(), engine, http.MethodPost, "/api/learning/tokens/spend",
		`{"action_key":"problem_unlock","target_id":"two-sum"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("pro problem unlock status=%d body=%s", rec.Code, rec.Body.String())
	}
	var spend struct {
		OK        bool `json:"ok"`
		Unlimited bool `json:"unlimited"`
		Cost      int  `json:"cost"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &spend); err != nil {
		t.Fatal(err)
	}
	if !spend.OK || !spend.Unlimited || spend.Cost != 2 {
		t.Fatalf("pro problem unlock = %+v, want an unlimited pass at cost 2", spend)
	}
	// A free account needs the ledger; the memory engine has none, so this is
	// 503 rather than a silent grant.
	rec = doTokens(t, freeAuth(), engine, http.MethodPost, "/api/learning/tokens/spend",
		`{"action_key":"problem_unlock","target_id":"two-sum"}`)
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("free problem unlock status=%d body=%s", rec.Code, rec.Body.String())
	}
	rec = doTokens(t, proAuth(), engine, http.MethodGet, "/api/learning/tokens", "")
	var body struct {
		Prices []entitlement.TokenPrice `json:"prices"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusOK || len(body.Prices) != 2 {
		t.Fatalf("problem unlock stays on the price list: status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestTokenSpendRequiresProForProProblemBeforeDebit(t *testing.T) {
	engine := entitlement.NewMemoryEngineWithPaywallsAndTokenPrices(
		[]entitlement.Paywall{{
			RefType: entitlementkit.TokenTargetProblem, RefID: "pro-problem",
			RequiredEntitlement: entitlementkit.FlagPremiumContent, Preview: true,
		}},
		append(tokenGrantRules(),
			entitlement.GrantRule{
				SourceKind: entitlement.RuleSourcePlan, SourceID: "starter",
				EntitlementKey: entitlementkit.MeterLearnTokens,
			},
			entitlement.GrantRule{
				SourceKind: entitlement.RuleSourcePlan, SourceID: "pro",
				EntitlementKey: entitlementkit.FlagPremiumContent,
			},
		),
		map[string]entitlement.EntitlementDef{
			entitlementkit.MeterLearnTokens:   tokenEntitlementDefs()[entitlementkit.MeterLearnTokens],
			entitlementkit.FlagPremiumContent: {Key: entitlementkit.FlagPremiumContent, Kind: "flag", Active: true},
		},
		[]entitlement.TokenPrice{{
			ActionKey:  entitlementkit.TokenActionProblemUnlock,
			TargetKind: entitlementkit.TokenTargetProblem, Cost: 2,
		}},
	)
	request := `{"action_key":"problem_unlock","target_id":"pro-problem"}`
	free := doTokens(t, freeAuth(), engine, http.MethodPost, "/api/learning/tokens/spend", request)
	if free.Code != http.StatusPaymentRequired {
		t.Fatalf("free status=%d body=%s", free.Code, free.Body.String())
	}
	starter := doTokens(t, memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "33333333-3333-4333-8333-333333333333", PlanID: "starter", SubscriptionStatus: "active",
	}}, engine, http.MethodPost, "/api/learning/tokens/spend", request)
	if starter.Code != http.StatusPaymentRequired {
		t.Fatalf("starter status=%d body=%s", starter.Code, starter.Body.String())
	}
	pro := doTokens(t, proAuth(), engine, http.MethodPost, "/api/learning/tokens/spend", request)
	if pro.Code != http.StatusOK {
		t.Fatalf("pro status=%d body=%s", pro.Code, pro.Body.String())
	}
}

func TestProblemDojoTokenTargetsKeepTheirIndependentGate(t *testing.T) {
	for _, target := range []string{"problem:binary-search", "problem-game:binary-search", "problem-arcade:two-sum"} {
		t.Run(target, func(t *testing.T) {
			request, err := json.Marshal(tokenSpendRequest{ActionKey: entitlementkit.TokenActionDojoSession, TargetID: target})
			if err != nil {
				t.Fatal(err)
			}
			for _, tc := range []struct {
				auth memoryRoomBookAuth
				want int
			}{
				{auth: freeAuth(), want: http.StatusServiceUnavailable},
				{auth: proAuth(), want: http.StatusOK},
			} {
				rec := doTokens(t, tc.auth, tokensPricedEngine(), http.MethodPost, "/api/learning/tokens/spend", string(request))
				if rec.Code != tc.want {
					t.Fatalf("problem access must not bypass dojo token verification: status=%d want=%d body=%s", rec.Code, tc.want, rec.Body.String())
				}
				if tc.want == http.StatusOK {
					var body struct {
						TargetID string `json:"target_id"`
						Cost     int    `json:"cost"`
					}
					if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
						t.Fatal(err)
					}
					if body.TargetID != target || body.Cost != 5 {
						t.Fatalf("dojo target or price changed: %+v", body)
					}
				}
			}
		})
	}
}

// The usage summary is the wallet's own copy ("this month you opened 12
// problems…"), and an unlimited plan has no spend to describe and must never be
// shown one, so the key is left off its state entirely. The metered shape
// (present, with an actions ARRAY) is pinned by the entitlement integration
// suite, which has the ledger the summary is read from.
func TestTokenStateLeavesUsageOffAnUnlimitedPlan(t *testing.T) {
	pro := doTokens(t, proAuth(), tokensPricedEngine(), http.MethodGet, "/api/learning/tokens", "")
	if pro.Code != http.StatusOK {
		t.Fatalf("pro status=%d body=%s", pro.Code, pro.Body.String())
	}
	var body map[string]json.RawMessage
	if err := json.Unmarshal(pro.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if _, present := body["usage"]; present {
		t.Fatalf("an unlimited plan must not report usage: %s", pro.Body.String())
	}
}

// planWalledGate stands in for the content handler: every problem it names
// sits in a Pro course, which only premium_content opens.
type planWalledGate struct {
	openProblemGate
	walled map[string]bool
}

func (g planWalledGate) ProblemPlanWalledForProfile(_ context.Context, p *identitykit.Profile, problemID string) bool {
	return g.walled[problemID] && (p == nil || p.PlanID != "pro")
}

// A problem in a Pro course has no problem-level row, but a held token unlock
// clears the course wall exactly as it clears the row. The spend has to refuse
// it before the debit or one token buys a Pro-library problem.
func TestTokenSpendRefusesProCourseProblemBeforeDebit(t *testing.T) {
	engine := entitlement.NewMemoryEngineWithTokenPrices(
		tokenGrantRules(), tokenEntitlementDefs(), []entitlement.TokenPrice{{
			ActionKey:  entitlementkit.TokenActionProblemUnlock,
			TargetKind: entitlementkit.TokenTargetProblem, Cost: 1,
		}},
	)
	spend := func(auth memoryRoomBookAuth, target string) *httptest.ResponseRecorder {
		h := NewHandler(nil, auth)
		h.applyEntitlementEngine(engine)
		h.problemGate = planWalledGate{walled: map[string]bool{"pro-course-problem": true}}
		h.recallDojoProblems = problemUnlockLoader{
			locked: map[string]bool{"pro-course-problem": true, "free-problem": true},
		}
		mux := http.NewServeMux()
		h.Register(mux)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/learning/tokens/spend",
			strings.NewReader(`{"action_key":"problem_unlock","target_id":"`+target+`"}`)))
		return rec
	}
	if rec := spend(freeAuth(), "pro-course-problem"); rec.Code != http.StatusPaymentRequired {
		t.Fatalf("free spend on a Pro-course problem status=%d body=%s", rec.Code, rec.Body.String())
	}
	if rec := spend(proAuth(), "pro-course-problem"); rec.Code != http.StatusOK {
		t.Fatalf("pro status=%d body=%s", rec.Code, rec.Body.String())
	}
	// A problem outside any Pro course is still for sale: it reaches the debit,
	// which this database-less engine cannot make.
	if rec := spend(freeAuth(), "free-problem"); rec.Code == http.StatusPaymentRequired {
		t.Fatalf("free problem refused as Pro: body=%s", rec.Body.String())
	}
}

// A problem_unlock is resolved through the published catalog before any
// debit. An unknown id is 404, an alias buys its canonical problem (the id the
// problem gate reads), and a problem the viewer already opens is answered as
// already unlocked with nothing debited.
func TestTokenSpendResolvesProblemBeforeDebit(t *testing.T) {
	prices := []entitlement.TokenPrice{{
		ActionKey: entitlementkit.TokenActionProblemUnlock, TargetKind: entitlementkit.TokenTargetProblem, Cost: 2,
	}}
	// This ledger-less engine answers any debit with 503, so a 404 or a 200
	// below can only come from a refusal made before it.
	engine := entitlement.NewMemoryEngineWithTokenPrices(tokenGrantRules(), tokenEntitlementDefs(), prices)
	spend := func(auth memoryRoomBookAuth, engine *entitlement.Engine, target string) *httptest.ResponseRecorder {
		return doTokens(t, auth, engine, http.MethodPost, "/api/learning/tokens/spend",
			`{"action_key":"problem_unlock","target_id":"`+target+`"}`)
	}
	if rec := spend(freeAuth(), engine, "no-such-problem"); rec.Code != http.StatusNotFound {
		t.Fatalf("unknown problem status=%d body=%s", rec.Code, rec.Body.String())
	}

	rec := spend(proAuth(), engine, "two-sum-alias")
	var replay struct {
		TargetID string `json:"target_id"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &replay); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusOK || replay.TargetID != "two-sum" {
		t.Fatalf("alias spend status=%d body=%s, want the canonical target", rec.Code, rec.Body.String())
	}

	// A wallet with no allowance reads its balance without a ledger, so the
	// already-open answer is observable here. The quote of the full price is
	// not a 409: nothing is debited.
	noAllowance := entitlement.NewMemoryEngineWithTokenPrices(nil, tokenEntitlementDefs(), prices)
	rec = doTokens(t, freeAuth(), noAllowance, http.MethodPost, "/api/learning/tokens/spend",
		`{"action_key":"problem_unlock","target_id":"open-problem","expected_cost":2}`)
	var open struct {
		OK              bool `json:"ok"`
		AlreadyUnlocked bool `json:"already_unlocked"`
		Balance         int  `json:"balance"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &open); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusOK || !open.OK || !open.AlreadyUnlocked || open.Balance != 0 {
		t.Fatalf("open problem status=%d body=%s, want already unlocked with nothing debited", rec.Code, rec.Body.String())
	}
}
