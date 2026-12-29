package learning

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/shared/httproute"
)

const (
	// runTokenTTL matches RUNNER_TOKEN_TTL_MS in productionServer.mjs. Short on
	// purpose: the token is single-use at the proxy, and a narrow window bounds
	// what a replay across proxy replicas could ever buy. It is also the whole
	// life of a paid nonce: see runTokenExpiry.
	runTokenTTL = 5 * time.Minute

	maxRunTokenReqBytes = 1 << 10

	// runTokenExpiredMessage answers a replay after the window has closed. The
	// learn client shows it verbatim and matches it (runChargeNonce.ts) to give
	// the learner a fresh charge key, so the wording is part of the contract.
	//nolint:gosec // G101: user-facing error message, not a credential.
	runTokenExpiredMessage = "This run has expired. Start a new run."
)

// runTokenNoncePattern bounds the client-supplied idempotency id. It is echoed
// into the token, so it must not carry the '.' the token format delimits with.
var runTokenNoncePattern = regexp.MustCompile(`^[0-9a-f]{16,64}$`)

// runTokenActions maps the request's action to its priced token action. Only
// consumables are mintable: an unlock-shaped action here would debit without
// granting anything.
var runTokenActions = map[string]string{
	"run":   entitlementkit.TokenActionCodeRun,
	"debug": entitlementkit.TokenActionDebugTrace,
}

// ConfigureRunnerSessionSecret installs the secret shared with the learning
// hub's sandbox proxy. Empty is a valid, rolling-deploy-safe disabled state:
// the route then answers 503 rather than minting tokens no proxy would accept.
func (h *Handler) ConfigureRunnerSessionSecret(secret string) {
	h.runnerSessionSecret = strings.TrimSpace(secret)
}

// RunnerSessionSecretConfigured reports whether metered runs can be minted.
func (h *Handler) RunnerSessionSecretConfigured() bool {
	return h.runnerSessionSecret != ""
}

// Release policy for the `code_runner` flag — a drain: stop starting runs,
// keep every record of the runs that already happened. Off means nobody runs
// code, subscriber or not; it sits above the `code_execution` entitlement that
// sells runs. failureMode is "open", so a config outage does not read as off.
// The check is the first statement of each closed handler, inside learnGated.
//
// CLOSED when `code_runner` is off (503 + Retry-After: 60):
//   - POST /api/learning/run-token        minting the token is what starts every
//     sandbox run (Run Studio, lessons, scratch, boards); no token, no run
//   - POST /api/learning/run-challenges   the trusted judge executes the code
//     server-side against the challenge (run_attestation_v2.go); also closes
//     on `run_attestation`
//
// OPEN while `code_runner` is off:
//   - GET  /api/learning/run-quota        read: the allowance stays visible
//   - POST /api/learning/verify-run-v2    verifies the result of a run that
//     already happened; refusing it would drop a correct solve mid-flight
//   - POST /api/learning/submissions, GET /api/learning/submissions,
//     GET /api/learning/submissions/{id}  records of past runs, not executions
//
// release_flags_test.go (TestCodeRunnerDrainsRunsAndKeepsRecords) pins both sides.
func (h *Handler) registerRunTokenRoutes(free httproute.Router) {
	// Both answer a caller without a session when the free-learning policy is on
	// (run-token) or no expected_profile_id is sent (run-quota), so they authenticate in the handler.
	free = httproute.With(free, httproute.Access(httproute.Delegated))
	free.HandleFunc("POST /api/learning/run-token", h.learnGated(h.handleRunToken))
	free.HandleFunc("GET /api/learning/run-quota", h.learnGated(h.handleRunQuota))
}

type runTokenRequest struct {
	// Action is "run" or "debug"; anything else is refused rather than defaulted,
	// so a client typo cannot quietly bill the cheaper of the two.
	Action string `json:"action"`
	// Nonce is the whole of it: the charge key AND the token's nonce.
	//
	// An earlier shape let the client send a separate `attempt` id to key the
	// charge, so that one Run click which fanned out into several sandbox calls
	// paid once. That was a hole, not a feature — the id was client-chosen and
	// the debit idempotent on it, so replaying one paid attempt with fresh
	// nonces minted unlimited valid single-use tokens, which is unlimited real
	// sandbox time for one token, forever.
	//
	// One debit, one token, one execution is the only shape with no such gap.
	// A retry of a run that never reached the sandbox presents the SAME nonce
	// and is free, because the debit is idempotent on it; anything else is a
	// new execution and pays for itself. The batched suite — every test case in
	// one program — is what keeps that from meaning "a token per test".
	//
	// The retry is only free while the first token could still be spent. The
	// proxy forgets a spent nonce when that token expires and the debit never
	// does, so a later retry would be a free run: it is refused instead (409)
	// and the next run pays for itself.
	Nonce string `json:"nonce"`
	// ProblemID names the problem the code belongs to, when the run happens on
	// a problem page. A problem in the Pro library (migration 306) refuses the
	// mint for a viewer who may only read it, before any allowance is spent, so
	// the API is the lock the client's Run button previews. Scratch, lesson and
	// board runs send none and are metered on the allowance alone.
	ProblemID         string `json:"problem_id,omitempty"`
	ExpectedProfileID string `json:"expected_profile_id,omitempty"`
}

// mintRunToken produces the hub's token format: `exp.nonce.hmac`, where the
// signature covers `exp.nonce`. Mirrors mintRunnerToken in productionServer.mjs
// byte for byte; runTokenParityTest pins the two together.
func mintRunToken(secret, nonce string, expiresAt time.Time) string {
	exp := strconv.FormatInt(expiresAt.UnixMilli(), 10)
	payload := exp + "." + nonce
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(payload))
	return payload + "." + hex.EncodeToString(mac.Sum(nil))
}

// runTokenExpiry is when the token for this charge stops being valid, and
// whether one may be issued at all.
//
// The sandbox proxy refuses a nonce it has already spent, but only until the
// expiry of the token that spent it — after that it has forgotten the nonce,
// while the debit has not (the ledger key never expires). A metered mint is
// therefore pinned to the moment the ledger recorded the debit: the first token
// and every retry of it carry the same expiry, so a retry is the first token
// byte for byte and cannot outlive the proxy's memory of it. Once that moment
// has passed a retry is refused, because any token minted for the nonce now
// would be a free run.
//
// A mint that charged nothing (an unlimited plan) has no purchase to pin to and
// gets a fresh window. A mint that has just charged is never refused, whatever
// the two clocks say: the debit has landed and the learner is owed the token.
func runTokenExpiry(result entitlementkit.TokenSpendResult, now time.Time) (expiresAt time.Time, open bool) {
	if result.ChargedAt.IsZero() {
		return now.Add(runTokenTTL), true
	}
	expiresAt = result.ChargedAt.UTC().Add(runTokenTTL)
	return expiresAt, !result.AlreadyUnlocked || now.Before(expiresAt)
}

// unmeteredRunToken mints without charging, for the operator kill switch above.
func (h *Handler) unmeteredRunToken(nonce string) map[string]any {
	return h.unmeteredRunTokenAt(nonce, time.Now().UTC().Add(runTokenTTL))
}

// unmeteredRunTokenAt is unmeteredRunToken with the expiry chosen by the caller.
func (h *Handler) unmeteredRunTokenAt(nonce string, expiresAt time.Time) map[string]any {
	return map[string]any{
		"token":      mintRunToken(h.runnerSessionSecret, nonce, expiresAt),
		"expires_at": expiresAt,
		"cost":       0,
		"balance":    entitlementkit.Unlimited,
		"unlimited":  true,
		"replayed":   false,
	}
}
