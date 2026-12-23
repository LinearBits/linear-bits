package learning

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// POST /api/learning/run-token is the only thing standing between the sandbox
// and anyone who can load the page. The mint helper is pinned to the proxy's
// verifier elsewhere; these pin the HANDLER — every status the client is built
// to branch on, and the two fault states where the answer must be the opposite
// of the one content gates give.

const runTokenSecret = "handler-test-secret"

func runTokenEngine(prices ...entitlement.TokenPrice) *entitlement.Engine {
	if len(prices) == 0 {
		prices = []entitlement.TokenPrice{
			{
				ActionKey: entitlementkit.TokenActionCodeRun, TargetKind: entitlementkit.TokenTargetRun,
				Cost: 1, DisplayName: "Run your code",
			},
			{
				ActionKey: entitlementkit.TokenActionDebugTrace, TargetKind: entitlementkit.TokenTargetRun,
				Cost: 3, DisplayName: "Debug step-through",
			},
		}
	}
	return entitlement.NewMemoryEngineWithTokenPrices(
		tokenGrantRules(), tokenEntitlementDefs(), prices,
	)
}

func runTokenMux(auth memoryRoomBookAuth, engine *entitlement.Engine, secret string) http.Handler {
	h := NewHandler(nil, auth)
	if engine != nil {
		h.applyEntitlementEngine(engine)
	}
	h.ConfigureRunnerSessionSecret(secret)
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

func postRunToken(
	t *testing.T, auth memoryRoomBookAuth, engine *entitlement.Engine, secret, body string,
) *httptest.ResponseRecorder {
	t.Helper()
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/api/learning/run-token", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	runTokenMux(auth, engine, secret).ServeHTTP(rec, req)
	return rec
}

const validNonce = `{"action":"run","nonce":"0123456789abcdef"}`

func TestRunTokenRejectsDifferentAccountBeforeLegacySpend(t *testing.T) {
	rec := postRunToken(t, proAuth(), runTokenEngine(), runTokenSecret,
		`{"action":"run","nonce":"0123456789abcdef","expected_profile_id":"another-account"}`)
	if rec.Code != http.StatusPreconditionFailed {
		t.Fatalf("mismatched account status=%d body=%s, want 412", rec.Code, rec.Body.String())
	}
	if strings.Contains(rec.Body.String(), `"token"`) {
		t.Fatal("a mismatch must not mint a runner token")
	}
}

func TestRunTokenRefusesAGuest(t *testing.T) {
	// An anonymous visitor holds no wallet, so there is nothing to charge and
	// nothing to mint. Signing in is the free step.
	rec := postRunToken(t, guestAuth(), runTokenEngine(), runTokenSecret, validNonce)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("guest status=%d body=%s, want 401", rec.Code, rec.Body.String())
	}
	if strings.Contains(rec.Body.String(), "token") &&
		strings.Contains(rec.Body.String(), ".") &&
		len(strings.Split(rec.Body.String(), ".")) > 3 {
		t.Fatal("a refusal must not carry a mintable token")
	}
}

func TestRunTokenMintsForAnUnlimitedPlanWithoutADebit(t *testing.T) {
	rec := postRunToken(t, proAuth(), runTokenEngine(), runTokenSecret, validNonce)
	if rec.Code != http.StatusOK {
		t.Fatalf("pro status=%d body=%s", rec.Code, rec.Body.String())
	}
	var body struct {
		Token     string `json:"token"`
		Cost      int    `json:"cost"`
		Balance   int    `json:"balance"`
		Unlimited bool   `json:"unlimited"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if !body.Unlimited {
		t.Error("a subscriber must be reported unlimited, not given a balance to watch")
	}
	if body.Balance != entitlementkit.Unlimited {
		t.Errorf("balance = %d, want Unlimited (%d)", body.Balance, entitlementkit.Unlimited)
	}
	// The token still has to be real: an unlimited plan runs code like anyone
	// else, it simply is not charged for it.
	if parts := strings.Split(body.Token, "."); len(parts) != 3 {
		t.Fatalf("token %q is not exp.nonce.hmac", body.Token)
	}
	if !strings.Contains(body.Token, "0123456789abcdef") {
		t.Errorf("token %q does not carry the caller's nonce", body.Token)
	}
	// Cache-Control matters here for the same reason it does on the balance
	// endpoint: a cached run token is a free run for the next caller.
	if rec.Header().Get("Cache-Control") != "private, no-store" {
		t.Errorf("Cache-Control = %q, want private, no-store", rec.Header().Get("Cache-Control"))
	}
}

func TestRunTokenRefusesWithoutTheProxySecret(t *testing.T) {
	// Fails CLOSED, and for everyone — including a subscriber. A token minted
	// with no secret is one the proxy would reject anyway, so answering 200
	// here would only move the failure somewhere harder to diagnose.
	rec := postRunToken(t, proAuth(), runTokenEngine(), "", validNonce)
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status=%d body=%s, want 503", rec.Code, rec.Body.String())
	}
	if !strings.Contains(rec.Body.String(), "RUNNER_SESSION_SECRET") {
		t.Errorf("the 503 must name the variable an operator has to set: %s", rec.Body.String())
	}
}

func TestRunTokenRefusesAMalformedRequest(t *testing.T) {
	cases := map[string]string{
		"unknown action":      `{"action":"delete","nonce":"0123456789abcdef"}`,
		"missing action":      `{"nonce":"0123456789abcdef"}`,
		"nonce too short":     `{"action":"run","nonce":"0123456789abcde"}`,
		"nonce not hex":       `{"action":"run","nonce":"0123456789abcdeg"}`,
		"nonce with a dot":    `{"action":"run","nonce":"0123456789ab.def"}`,
		"no nonce at all":     `{"action":"run"}`,
		"an unlock action":    `{"action":"problem_unlock","nonce":"0123456789abcdef"}`,
		"empty request body":  `{}`,
		"not an object at al": `[]`,
	}
	for name, body := range cases {
		t.Run(name, func(t *testing.T) {
			rec := postRunToken(t, freeAuth(), runTokenEngine(), runTokenSecret, body)
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("status=%d body=%s, want 400", rec.Code, rec.Body.String())
			}
			// A dot in the nonce would split the token format apart and let a
			// caller forge the expiry field, so this is not merely tidiness.
			if strings.Contains(rec.Body.String(), `"token"`) {
				t.Fatal("a rejected request must not be answered with a token")
			}
		})
	}
}

// TestRunTokenBindsEveryMintToTheCallersNonce pins the invariant that makes a
// replayed charge worthless.
//
// An earlier shape keyed the charge on a separate client-chosen `attempt` id
// while letting each request carry a fresh nonce. The debit was idempotent on
// the attempt, so replaying one paid attempt minted unlimited DISTINCT valid
// single-use tokens — unlimited real sandbox time for one token, forever.
//
// Now the nonce is the charge key and the token's nonce both, so replaying a
// paid request can only ever produce a token the proxy has already spent.
func TestRunTokenBindsEveryMintToTheCallersNonce(t *testing.T) {
	const nonce = "abcdef0123456789"
	body := `{"action":"run","nonce":"` + nonce + `"}`
	engine := runTokenEngine()

	seen := map[string]bool{}
	for i := 0; i < 3; i++ {
		rec := postRunToken(t, proAuth(), engine, runTokenSecret, body)
		if rec.Code != http.StatusOK {
			t.Fatalf("attempt %d: status=%d body=%s", i, rec.Code, rec.Body.String())
		}
		var out struct {
			Token string `json:"token"`
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
			t.Fatal(err)
		}
		parts := strings.Split(out.Token, ".")
		if len(parts) != 3 {
			t.Fatalf("attempt %d: token %q is not exp.nonce.hmac", i, out.Token)
		}
		if parts[1] != nonce {
			t.Fatalf("attempt %d minted nonce %q, want the caller's %q — a mint the "+
				"proxy has not already spent is a free run", i, parts[1], nonce)
		}
		seen[parts[1]] = true
	}
	if len(seen) != 1 {
		t.Fatalf("one request nonce produced %d distinct token nonces; each is a "+
			"separate execution the proxy would allow", len(seen))
	}
}

func TestRunTokenOpensWhenTheActionIsNotPriced(t *testing.T) {
	// Deactivating a price row is how an operator takes runs off the meter.
	// That must OPEN the gate: the surface reverts to the gating it had before
	// tokens existed, which is none. Failing closed here would take the whole
	// product's Run button down on an operator's kill switch.
	engine := runTokenEngine([]entitlement.TokenPrice{{
		ActionKey: entitlementkit.TokenActionDojoSession, TargetKind: entitlementkit.TokenTargetDojo,
		Cost: 2, DisplayName: "Open a dojo session",
	}}...)
	rec := postRunToken(t, freeAuth(), engine, runTokenSecret, validNonce)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s, want 200", rec.Code, rec.Body.String())
	}
	var body struct {
		Token     string `json:"token"`
		Cost      int    `json:"cost"`
		Unlimited bool   `json:"unlimited"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body.Cost != 0 || !body.Unlimited {
		t.Errorf("unpriced run reported cost=%d unlimited=%v, want 0/true", body.Cost, body.Unlimited)
	}
	if parts := strings.Split(body.Token, "."); len(parts) != 3 {
		t.Fatalf("token %q is not mintable", body.Token)
	}
}

func TestRunTokenRefusesWithoutAnEngine(t *testing.T) {
	// The opposite direction from the case above, and deliberately so: no
	// engine means the wallet cannot be consulted AT ALL, which is not an
	// operator decision to stop charging — it is not knowing whether to.
	rec := postRunToken(t, freeAuth(), nil, runTokenSecret, validNonce)
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status=%d body=%s, want 503", rec.Code, rec.Body.String())
	}
	if strings.Contains(rec.Body.String(), `"token"`) {
		t.Fatal("no wallet to charge must never mint")
	}
}

func TestRunTokenRejectsNonPost(t *testing.T) {
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/api/learning/run-token", nil)
	runTokenMux(freeAuth(), runTokenEngine(), runTokenSecret).ServeHTTP(rec, req)
	if rec.Code == http.StatusOK {
		t.Fatalf("GET minted a run token: %s", rec.Body.String())
	}
}

func TestRunTokenRefusesLockedProProblemBeforeLegacyTokenSpend(t *testing.T) {
	const problemID = "imp-24-number-of-islands"
	// runTokenEngine has no Postgres ledger wired, so reaching SpendForAction
	// for a finite Free plan would fail with 503 ("token spend unavailable").
	// Checking the problem gate first must refuse with 402 pro_required before
	// touching the token wallet.
	engine := runTokenEngine()
	gate := &recordingGate{locked: map[string]bool{problemID: true}}
	h := NewHandler(nil, freeAuth())
	h.applyEntitlementEngine(engine)
	h.problemGate = gate
	h.ConfigureRunnerSessionSecret(runTokenSecret)
	mux := http.NewServeMux()
	h.Register(mux)

	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/api/learning/run-token",
		strings.NewReader(`{"action":"run","nonce":"0123456789abcdef","problem_id":"`+problemID+`"}`))
	req.Header.Set("Content-Type", "application/json")
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusPaymentRequired {
		t.Fatalf("status=%d body=%s, want 402 pro_required before legacy spend", rec.Code, rec.Body.String())
	}
	if !strings.Contains(rec.Body.String(), `"reason":"pro_required"`) ||
		!strings.Contains(rec.Body.String(), `"feature":"`+entitlementkit.FlagPremiumContent+`"`) {
		t.Fatalf("expected pro_required refusal for premium_content, got %s", rec.Body.String())
	}
	if strings.Contains(rec.Body.String(), `"token"`) {
		t.Fatalf("locked pro problem must not mint a runner token: %s", rec.Body.String())
	}
}

func TestRunTokenNormalizesWhitespaceAction(t *testing.T) {
	mux := runTokenMux(proAuth(), runTokenEngine(), runTokenSecret)

	for _, rawAction := range []string{" run ", "\tdebug\n"} {
		rec := httptest.NewRecorder()
		body, _ := json.Marshal(map[string]string{
			"action": rawAction,
			"nonce":  "0123456789abcdef",
		})
		req := httptest.NewRequest(http.MethodPost, "/api/learning/run-token", strings.NewReader(string(body)))
		req.Header.Set("Content-Type", "application/json")
		mux.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("action=%q status=%d body=%s, want 200 for entitled Pro user", rawAction, rec.Code, rec.Body.String())
		}
		var out map[string]any
		if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
			t.Fatal(err)
		}
		if got, _ := out["action"].(string); got != strings.TrimSpace(rawAction) {
			t.Fatalf("action=%q, want %q", got, strings.TrimSpace(rawAction))
		}
	}
}
