package learning

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func codeExecutionTestEngine(active bool) *entitlement.Engine {
	defs := tokenEntitlementDefs()
	defs[entitlementkit.FlagPersonalization] = entitlement.EntitlementDef{
		Key: entitlementkit.FlagPersonalization, Kind: "flag", Active: true,
	}
	defs[entitlementkit.FlagCodeExecution] = entitlement.EntitlementDef{
		Key: entitlementkit.FlagCodeExecution, Kind: "flag", Active: active,
	}
	rules := append(tokenGrantRules(),
		entitlement.GrantRule{
			SourceKind: entitlement.RuleSourcePlan, SourceID: "pro",
			EntitlementKey: entitlementkit.FlagPersonalization,
		},
		entitlement.GrantRule{
			SourceKind: entitlement.RuleSourcePlan, SourceID: "pro",
			EntitlementKey: entitlementkit.FlagCodeExecution,
		},
	)
	return entitlement.NewMemoryEngine(nil, rules, defs)
}

func postGatedRunToken(t *testing.T, auth memoryRoomBookAuth, engine *entitlement.Engine, action string) *httptest.ResponseRecorder {
	t.Helper()
	h := NewHandler(nil, auth)
	h.applyEntitlementEngine(engine)
	h.ConfigureRunnerSessionSecret("test-secret-0123456789")
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/learning/run-token",
		strings.NewReader(`{"action":"`+action+`","nonce":"a1b2c3d4e5f60718"}`)))
	return rec
}

// Guests sign in first; a Free member without a daily allowance in the catalog
// (pre-279) gets the Pro prompt; Pro mints. The allowance itself is covered in
// run_quota_test.go.
func TestRunTokensRequireAPaidPlan(t *testing.T) {
	for _, action := range []string{"run", "debug"} {
		guest := postGatedRunToken(t, guestAuth(), codeExecutionTestEngine(true), action)
		if guest.Code != http.StatusUnauthorized ||
			!strings.Contains(guest.Body.String(), `"reason":"sign_in_required"`) ||
			strings.Contains(guest.Body.String(), `"token":`) {
			t.Fatalf("guest %s status=%d body=%s", action, guest.Code, guest.Body.String())
		}
		free := postGatedRunToken(t, freeAuth(), codeExecutionTestEngine(true), action)
		if free.Code != http.StatusPaymentRequired ||
			!strings.Contains(free.Body.String(), `"reason":"pro_required"`) ||
			!strings.Contains(free.Body.String(), `"min_plan":"pro"`) ||
			strings.Contains(free.Body.String(), `"token":`) {
			t.Fatalf("free %s status=%d body=%s", action, free.Code, free.Body.String())
		}
		pro := postGatedRunToken(t, proAuth(), codeExecutionTestEngine(true), action)
		if pro.Code != http.StatusOK || !strings.Contains(pro.Body.String(), `"cost":0`) ||
			!strings.Contains(pro.Body.String(), `"token":`) {
			t.Fatalf("pro %s status=%d body=%s", action, pro.Code, pro.Body.String())
		}
	}
}

func TestDebugTraceFlagBlocksFreeAndStarterEvenWithCodeExecution(t *testing.T) {
	defs := tokenEntitlementDefs()
	defs[entitlementkit.FlagPersonalization] = entitlement.EntitlementDef{
		Key: entitlementkit.FlagPersonalization, Kind: "flag", Active: true,
	}
	defs[entitlementkit.FlagCodeExecution] = entitlement.EntitlementDef{
		Key: entitlementkit.FlagCodeExecution, Kind: "flag", Active: true,
	}
	defs[entitlementkit.FlagDebugTrace] = entitlement.EntitlementDef{
		Key: entitlementkit.FlagDebugTrace, Kind: "flag", Active: true,
	}
	rules := append(tokenGrantRules(),
		entitlement.GrantRule{SourceKind: entitlement.RuleSourcePlan, SourceID: "starter", EntitlementKey: entitlementkit.FlagCodeExecution},
		entitlement.GrantRule{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagCodeExecution},
		entitlement.GrantRule{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagDebugTrace},
	)
	engine := entitlement.NewMemoryEngine(nil, rules, defs)
	starter := memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "00000000-0000-0000-0000-000000000003", PlanID: "starter", SubscriptionStatus: "active",
	}}
	for _, tc := range []struct {
		name string
		auth memoryRoomBookAuth
	}{
		{"free", freeAuth()},
		{"starter", starter},
	} {
		rec := postGatedRunToken(t, tc.auth, engine, "debug")
		if rec.Code != http.StatusPaymentRequired ||
			!strings.Contains(rec.Body.String(), `"feature":"debug_trace"`) ||
			!strings.Contains(rec.Body.String(), `"reason":"pro_required"`) {
			t.Fatalf("%s debug status=%d body=%s", tc.name, rec.Code, rec.Body.String())
		}
		h := NewHandler(nil, tc.auth)
		h.applyEntitlementEngine(engine)
		h.ConfigureRunnerSessionSecret("test-secret-0123456789")
		mux := http.NewServeMux()
		h.Register(mux)
		qrec := httptest.NewRecorder()
		mux.ServeHTTP(qrec, httptest.NewRequest(http.MethodGet, "/api/learning/run-quota", nil))
		if tc.name == "starter" && !strings.Contains(qrec.Body.String(), `"debug_allowed":false`) {
			t.Fatalf("starter run-quota must report debug_allowed=false, got status=%d body=%s", qrec.Code, qrec.Body.String())
		}
	}
	pro := postGatedRunToken(t, proAuth(), engine, "debug")
	if pro.Code != http.StatusOK || !strings.Contains(pro.Body.String(), `"token":`) {
		t.Fatalf("pro debug status=%d body=%s", pro.Code, pro.Body.String())
	}
}

// Deactivating the code_execution entitlement row is the operator switch that
// reopens runs to everyone without a deploy.
func TestRunTokensReopenWhenCodeExecutionIsSwitchedOff(t *testing.T) {
	rec := postGatedRunToken(t, guestAuth(), codeExecutionTestEngine(false), "run")
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"token":`) {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

// TestMintRunTokenMatchesProxyVector pins the Go minter to the JavaScript
// verifier it has to satisfy.
//
// This is a genuine cross-language contract with no shared implementation: the
// API mints (mintRunToken, here) and the learning hub's proxy verifies
// (verifyRunnerToken in web/scripts/productionServer.mjs). Nothing in
// either build would notice them drifting apart — the symptom would be every
// Run in the product answering 401, in production only, after a deploy.
//
// The vector below was produced by the JavaScript side:
//
//	node -e "import('./scripts/productionServer.mjs').then(m => \
//	  console.log(m.verifyRunnerToken('test-secret-0123456789', '<token>', 1767225600000)))"
//
// If this test fails, do not adjust the expectation — one of the two
// implementations changed and the other must be changed to match.
func TestMintRunTokenMatchesProxyVector(t *testing.T) {
	const (
		secret = "test-secret-0123456789"
		nonce  = "a1b2c3d4e5f60718"
		want   = "1767225900000.a1b2c3d4e5f60718." +
			"3fe7cb444d2fee2c3c271cd6ad1f0eaee550c9199c346e8f630095843a04c95d"
	)
	expiresAt := time.UnixMilli(1767225900000).UTC()

	if got := mintRunToken(secret, nonce, expiresAt); got != want {
		t.Fatalf("mintRunToken =\n  %s\nwant\n  %s\n"+
			"The proxy in web/scripts/productionServer.mjs verifies this exact format; "+
			"a mismatch means every code run answers 401.", got, want)
	}
}

// TestMintRunTokenIsNonceScoped guards the property the meter rests on: one
// purchase must produce one token. Two mints in the same millisecond with
// different nonces must not collide, or the proxy's single-use check would
// reject the second learner's paid run as a replay of the first's.
func TestMintRunTokenIsNonceScoped(t *testing.T) {
	expiresAt := time.UnixMilli(1767225900000).UTC()
	first := mintRunToken("s", "aaaaaaaaaaaaaaaa", expiresAt)
	second := mintRunToken("s", "bbbbbbbbbbbbbbbb", expiresAt)
	if first == second {
		t.Fatal("two nonces minted the same token; the proxy would reject one paid run as a replay")
	}
}

func TestRunTokenNoncePattern(t *testing.T) {
	valid := []string{
		"0123456789abcdef",
		"a1b2c3d4e5f60718",
		"0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
	}
	for _, nonce := range valid {
		if !runTokenNoncePattern.MatchString(nonce) {
			t.Errorf("nonce %q should be accepted", nonce)
		}
	}
	invalid := map[string]string{
		"too short":    "0123456789abcde",
		"too long":     "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0",
		"uppercase":    "0123456789ABCDEF",
		"non hex":      "0123456789abcdeg",
		"empty":        "",
		"has a dot":    "0123456789ab.def",
		"has a colon":  "0123456789ab:def",
		"path attempt": "../../etc/passwd",
	}
	for name, nonce := range invalid {
		if runTokenNoncePattern.MatchString(nonce) {
			// A dot in particular would split the token format apart and let a
			// caller forge the exp field.
			t.Errorf("%s: nonce %q should be refused", name, nonce)
		}
	}
}

// TestRunTokenActionsAreConsumables pins the two mintable actions to their
// priced keys. Adding an unlock-shaped action here would debit a learner and
// hand back a token instead of the access they paid for.
func TestRunTokenActionsAreConsumables(t *testing.T) {
	if len(runTokenActions) != 2 {
		t.Fatalf("expected exactly the run and debug actions, got %v", runTokenActions)
	}
	if runTokenActions["run"] != "code_run" {
		t.Errorf(`runTokenActions["run"] = %q, want "code_run"`, runTokenActions["run"])
	}
	if runTokenActions["debug"] != "debug_trace" {
		t.Errorf(`runTokenActions["debug"] = %q, want "debug_trace"`, runTokenActions["debug"])
	}
}

// TestRunTokenExpiryPinsAPaidNonceToItsOriginalCharge pins the rule that closes
// the replay hole. The proxy forgets a spent nonce when the token that spent it
// expires; the debit never forgets. So a token for a paid nonce must expire when
// the FIRST one did, and no token may be issued for it afterwards.
func TestRunTokenExpiryPinsAPaidNonceToItsOriginalCharge(t *testing.T) {
	// A zone other than UTC proves the expiry is a point in time, not a wall
	// clock reading: the token carries epoch milliseconds.
	charged := time.Date(2026, 10, 1, 12, 0, 0, 0, time.FixedZone("offset", 3*3600))
	wantExpiry := charged.Add(runTokenTTL)
	paid := entitlement.TokenSpendResult{ChargedAt: charged}
	replay := entitlement.TokenSpendResult{ChargedAt: charged, AlreadyUnlocked: true}

	cases := []struct {
		name   string
		result entitlement.TokenSpendResult
		after  time.Duration // how long after the charge the request arrives
		open   bool
	}{
		{"the paid mint", paid, 40 * time.Millisecond, true},
		{"a retry while the first token is live", replay, time.Minute, true},
		{"a retry in the last millisecond", replay, runTokenTTL - time.Millisecond, true},
		{"a retry at the expiry", replay, runTokenTTL, false},
		{"a retry after the expiry", replay, runTokenTTL + time.Second, false},
		{"a retry days later", replay, 72 * time.Hour, false},
		// The debit has landed, so the learner is owed the token even if the
		// database clock and this one disagree about how long ago that was.
		{"a paid mint is never refused", paid, 2 * runTokenTTL, true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			gotExpiry, open := runTokenExpiry(tc.result, charged.Add(tc.after))
			if open != tc.open {
				t.Fatalf("open = %v, want %v", open, tc.open)
			}
			if !gotExpiry.Equal(wantExpiry) {
				t.Fatalf("expiry = %s, want %s (the original charge + the token TTL, whatever the clock says)",
					gotExpiry, wantExpiry)
			}
		})
	}
}

// An unlimited plan debits nothing, so there is no purchase to pin a window to
// and every mint gets a fresh one.
func TestRunTokenExpiryGivesAnUnchargedMintAFreshWindow(t *testing.T) {
	now := time.Date(2026, 10, 1, 12, 0, 0, 0, time.UTC)
	for _, result := range []entitlement.TokenSpendResult{
		{Unlimited: true},
		{Unlimited: true, AlreadyUnlocked: true},
	} {
		gotExpiry, open := runTokenExpiry(result, now)
		if !open || !gotExpiry.Equal(now.Add(runTokenTTL)) {
			t.Fatalf("uncharged mint %+v = (%s, %v), want a fresh window", result, gotExpiry, open)
		}
	}
}

func TestRunTokenUnpricedDebugActionIncludesActionFieldAndOpensGate(t *testing.T) {
	defs := tokenEntitlementDefs()
	delete(defs, entitlementkit.FlagCodeExecution)
	engine := entitlement.NewMemoryEngine(nil, nil, defs)
	h := NewHandler(nil, freeAuth())
	h.applyEntitlementEngine(engine)
	h.ConfigureRunnerSessionSecret("test-secret-0123456789")
	mux := http.NewServeMux()
	h.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/learning/run-token",
		strings.NewReader(`{"action":"debug","nonce":"a1b2c3d4e5f60718"}`)))
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"action":"debug"`) {
		t.Fatalf("status=%d body=%s, want 200 with action field", rec.Code, rec.Body.String())
	}
}

func TestDebugTraceSpendRefIsConsistentAcrossSpendAndExpiry(t *testing.T) {
	if got := debugTraceSpendRef("abcd1234"); got != "debug:abcd1234" {
		t.Fatalf("debugTraceSpendRef = %q, want debug:abcd1234", got)
	}
}
