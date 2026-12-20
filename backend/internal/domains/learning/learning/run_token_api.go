package learning

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"log/slog"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// Run tokens authorize one proxy execution. Under the free-learning policy they
// carry no wallet debit, but sandbox execution is a paid service: guests get
// 401 and Free members 402 until they hold code_execution (requireCodeExecution).
// The proxy still enforces nonce replay and rate limits for sandbox capacity.
//
// The wire format is deliberately the hub's existing one — `exp.nonce.hmac`
// over a shared RUNNER_SESSION_SECRET — so the proxy's verifier is unchanged.
// The hub's own minting route stays off by default (RUNNER_LOCAL_TOKEN_MINT).
//
// The client contract lives in web/src/lib/run/runToken.ts.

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

func (h *Handler) handleRunToken(w http.ResponseWriter, r *http.Request) {
	if !h.requireReleaseFeature(w, r, featureflags.CodeRunner) {
		return
	}
	freeLearning := entitlement.FreeLearningPolicy(r.Context(), h.engine)
	var p *identitykit.Profile
	if !freeLearning {
		var ok bool
		p, ok = h.ownerProfile(w, r)
		if !ok {
			return
		}
	}
	if h.engine == nil && !freeLearning {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "entitlement service unavailable")
		return
	}
	if !h.RunnerSessionSecretConfigured() {
		slog.Error("learning: run-token rejected because RUNNER_SESSION_SECRET is unset")
		httputil.WriteErr(w, http.StatusServiceUnavailable,
			"code execution is not configured (RUNNER_SESSION_SECRET unset on the API)")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, maxRunTokenReqBytes)
	var req runTokenRequest
	if !decode(w, r, &req) {
		return
	}
	req.Action = strings.TrimSpace(req.Action)
	actionKey, known := runTokenActions[req.Action]
	if !known {
		httputil.WriteErr(w, http.StatusBadRequest, `action must be "run" or "debug"`)
		return
	}
	nonce := strings.ToLower(strings.TrimSpace(req.Nonce))
	if !runTokenNoncePattern.MatchString(nonce) {
		httputil.WriteErr(w, http.StatusBadRequest, "nonce must be 16-64 lowercase hex characters")
		return
	}
	if expectedProfileID := strings.TrimSpace(req.ExpectedProfileID); expectedProfileID != "" {
		if p == nil {
			var ok bool
			p, ok = h.ownerProfile(w, r)
			if !ok {
				return
			}
		}
		if p.ID != expectedProfileID {
			httputil.WriteJSON(w, http.StatusPreconditionFailed, map[string]any{
				"error":  "account changed; try the run again from the current account",
				"reason": "account_changed",
			})
			return
		}
	}
	// Cost ceilings (run_ceiling.go) sit above every plan rule below: a
	// signed-in account past its daily line, or a sandbox past the service
	// line, answers 429 before any quota or token is touched. An admitted
	// attempt that the plan gate then refuses gives its slot back, so 402s and
	// expired retries never use up the day's line for paying runs.
	denied, releaseCeiling := h.enforceRunCeiling(w, r, p)
	if denied {
		return
	}
	minted := false
	defer func() {
		if !minted {
			releaseCeiling()
		}
	}()
	if freeLearning {
		quota, viewer, ok := h.requireCodeExecution(w, r, req.Action, nonce, canonicalItemID(req.ProblemID))
		if !ok {
			return
		}
		setTokenCacheHeaders(w)
		expiresAt, open := h.meteredRunTokenExpiry(r.Context(), viewer, req.Action, nonce, quota, time.Now().UTC())
		if !open {
			httputil.WriteJSON(w, http.StatusConflict, map[string]any{
				"error":  runTokenExpiredMessage,
				"reason": "run_token_expired",
				"action": req.Action,
			})
			return
		}
		if viewer != nil && !quota.Replayed {
			h.recordActivityDay(r.Context(), viewer.ID, ActivityRun)
		}
		response := h.unmeteredRunTokenAt(nonce, expiresAt)
		response["action"] = req.Action
		if quota.Replayed {
			response["replayed"] = true
		}
		if !quota.Unlimited {
			// A metered Free run: the daily allowance moved, and the client
			// paints "N of M runs left today" from this figure in the same frame.
			response["quota"] = quota.body()
			response["replayed"] = quota.Replayed
		}
		minted = !quota.Replayed
		httputil.WriteJSON(w, http.StatusOK, response)
		return
	}
	if problemID := canonicalItemID(req.ProblemID); problemID != "" && h.problemLocked(r.Context(), p, problemID) {
		h.writeProblemProRequired(w, req.Action, problemID)
		return
	}
	// Scoped by action so a cheap run cannot be replayed as a free debug trace.
	chargeRef := actionKey + ":" + nonce

	result, err := h.engine.SpendForAction(r.Context(), tokenResolveOptions(p), actionKey, chargeRef)
	setTokenCacheHeaders(w)
	switch {
	case errors.Is(err, entitlement.ErrTokenActionUnknown):
		// Deactivating the price row is how an operator takes runs off tokens.
		// That should OPEN the gate, not close it: the surface reverts to
		// whatever gating it had before the meter existed, which is none.
		minted = true
		response := h.unmeteredRunToken(nonce)
		response["action"] = req.Action
		httputil.WriteJSON(w, http.StatusOK, response)
		return
	case errors.Is(err, entitlement.ErrInsufficientTokens):
		state, stateErr := h.engine.TokenStateFor(r.Context(), tokenResolveOptions(p))
		body := map[string]any{
			"error":    "insufficient tokens",
			"reason":   "insufficient_tokens",
			"action":   req.Action,
			"cost":     result.Cost,
			"balance":  result.Balance,
			"min_plan": entitlement.MinPlanFor(h.engine, entitlementkit.FlagDebugTrace),
		}
		if stateErr == nil {
			body["allowance"] = state.Allowance
			body["period_end"] = state.PeriodEnd
		}
		// 402 is what every other paywall in this service answers, so the
		// client's existing upgrade path handles it unchanged.
		httputil.WriteJSON(w, http.StatusPaymentRequired, body)
		return
	case err != nil:
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "run token unavailable")
		return
	}
	expiresAt, open := runTokenExpiry(result, time.Now().UTC())
	if !open {
		// 409 like every other "this request no longer matches the state" answer
		// on the token routes: nothing is wrong with the caller, the attempt it
		// names is simply over. No charge was made, and none is for a refusal.
		httputil.WriteJSON(w, http.StatusConflict, map[string]any{
			"error":  runTokenExpiredMessage,
			"reason": "run_token_expired",
			"action": req.Action,
		})
		return
	}
	h.notifyIfWalletJustEmptied(r.Context(), p, result)
	h.notifyIfWalletLow(r.Context(), p, result)
	h.recordActivityDay(r.Context(), p.ID, ActivityRun)

	minted = !result.AlreadyUnlocked
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"token":      mintRunToken(h.runnerSessionSecret, nonce, expiresAt),
		"expires_at": expiresAt,
		"action":     req.Action,
		"cost":       result.Cost,
		"balance":    result.Balance,
		"unlimited":  result.Unlimited,
		// True when this nonce was already paid for — a retry, not a second run.
		"replayed": result.AlreadyUnlocked,
	})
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
func runTokenExpiry(result entitlement.TokenSpendResult, now time.Time) (expiresAt time.Time, open bool) {
	if result.ChargedAt.IsZero() {
		return now.Add(runTokenTTL), true
	}
	expiresAt = result.ChargedAt.UTC().Add(runTokenTTL)
	return expiresAt, !result.AlreadyUnlocked || now.Before(expiresAt)
}

// meteredRunTokenExpiry pins a free-learning mint to the first time its nonce
// was debited. The allowance debit is idempotent on the nonce and never
// expires, while the sandbox proxy forgets a spent nonce once its token does;
// a fresh window per replay would therefore be a free run every five minutes
// on one paid nonce. The first token and every retry carry the same expiry,
// and a retry past it is refused (409), exactly as runTokenExpiry does for the
// legacy token wallet. A viewer whose plan never touched the ledger (an
// unlimited allowance, runs not gated) has nothing to pin to and gets a fresh
// window; so does a ledger that cannot be read, since refusing a run the
// learner just paid for is the worse failure.
func (h *Handler) meteredRunTokenExpiry(ctx context.Context, viewer *identitykit.Profile, action, nonce string, quota RunQuota, now time.Time) (time.Time, bool) {
	fresh := now.Add(runTokenTTL)
	if !quota.ChargedAt.IsZero() {
		expiresAt := quota.ChargedAt.UTC().Add(runTokenTTL)
		return expiresAt, !quota.Replayed || now.Before(expiresAt)
	}
	if quota.Replayed {
		return time.Time{}, false
	}
	if viewer == nil || h.engine == nil {
		return fresh, true
	}
	meter, reason, ref := entitlementkit.MeterSandboxRuns, reasonSandboxRun, "run:"+nonce
	if action == "debug" {
		period := "day"
		if h.engine != nil && h.engine.Registry != nil {
			if def, ok := h.engine.Registry.Entitlement(ctx, entitlementkit.MeterDebugTraces); ok && strings.TrimSpace(def.ResetPeriod) != "" {
				period = entitlement.NormalizeAllowancePeriod(def.ResetPeriod)
			}
		}
		periodRef, _ := entitlement.AllowancePeriodRef(period, now)
		meter, reason, ref = entitlementkit.MeterDebugTraces, reasonDebugTrace, "debug:"+nonce+"@"+periodRef
	}
	chargedAt, ok, err := h.engine.MeterChargedAt(ctx, viewer.ID, meter, reason, ref)
	if err != nil {
		slog.WarnContext(ctx, "run token: ledger unreadable, minting a fresh window", "error", err, "profileId", viewer.ID)
		return fresh, true
	}
	if !ok {
		return fresh, true
	}
	expiresAt := chargedAt.UTC().Add(runTokenTTL)
	return expiresAt, now.Before(expiresAt)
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

// requireCodeExecution verifies problem access and spends the applicable
// hosted run or debug allowance before issuing a token. Submit also requires
// Code execution. Denials carry a machine reason and replaying a charged
// nonce within the allowance period costs no additional use.
func (h *Handler) requireCodeExecution(w http.ResponseWriter, r *http.Request, action, nonce, problemID string) (RunQuota, *identitykit.Profile, bool) {
	unlimited := RunQuota{Unlimited: true}
	active, known := entitlement.CodeExecutionPolicyState(r.Context(), h.engine)
	if !known {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "entitlements temporarily unavailable")
		return RunQuota{}, nil, false
	}
	if !active {
		return unlimited, nil, true
	}
	p, ok := h.codeExecutionViewer(w, r, action)
	if !ok {
		return RunQuota{}, nil, false
	}
	code, msg := entitlement.Require(r.Context(), h.engine, tokenResolveOptions(p), entitlementkit.FlagCodeExecution)
	if code != 0 && code != http.StatusPaymentRequired {
		httputil.WriteErr(w, code, msg)
		return RunQuota{}, nil, false
	}
	// A Pro-library problem (migration 306) is readable at this tier but not
	// runnable: refuse before the allowance moves, so a locked Run costs nothing
	// and the client can name the problem rather than the day's runs.
	if problemID != "" && h.problemLocked(r.Context(), p, problemID) {
		h.writeProblemProRequired(w, action, problemID)
		return RunQuota{}, nil, false
	}

	if action == "submit" && code == http.StatusPaymentRequired {
		h.writeProRequired(w, action)
		return RunQuota{}, nil, false
	}
	if action == "run" || action == "submit" {
		quota, allowed, hasQuota, err := h.spendRunQuota(r.Context(), p, nonce, time.Now())
		if err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "run allowance unavailable")
			return RunQuota{}, nil, false
		}
		if hasQuota && allowed {
			return quota, p, true
		}
		if hasQuota && (quota.Limit > 0 || code == 0) {
			h.writeRunQuotaExhausted(w, action, quota)
			return RunQuota{}, nil, false
		}
		if code == 0 {
			return unlimited, p, true
		}
		h.writeProRequired(w, action)
		return RunQuota{}, nil, false
	}

	if action == "debug" {
		if h.engine != nil && h.engine.Registry != nil {
			if _, registered := h.engine.Registry.Entitlement(r.Context(), entitlementkit.FlagDebugTrace); registered {
				dbgCode, dbgMsg := entitlement.Require(r.Context(), h.engine, tokenResolveOptions(p), entitlementkit.FlagDebugTrace)
				if dbgCode != 0 {
					if dbgCode == http.StatusPaymentRequired {
						httputil.WriteJSON(w, http.StatusPaymentRequired, map[string]any{
							"error":    "upgrade required",
							"reason":   "pro_required",
							"action":   action,
							"feature":  entitlementkit.FlagDebugTrace,
							"min_plan": entitlement.MinPlanFor(h.engine, entitlementkit.FlagDebugTrace),
						})
						return RunQuota{}, nil, false
					}
					httputil.WriteErr(w, dbgCode, dbgMsg)
					return RunQuota{}, nil, false
				}
			}
		}
		allowance, allowed, known, err := h.engine.SpendAllowance(r.Context(), tokenResolveOptions(p),
			entitlementkit.MeterDebugTraces, 1, reasonDebugTrace, "debug:"+nonce, time.Now())
		if err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "debug allowance unavailable")
			return RunQuota{}, nil, false
		}
		if known && (allowance.Unlimited || allowed) {
			return RunQuota{
				Unlimited: true,
				ChargedAt: allowance.ChargedAt,
				Replayed:  allowance.Replayed,
			}, p, true
		}
		if known && (allowance.Limit > 0 || code == 0) {
			body := entitlementkit.LimitReachedBody(h.engine, allowance, entitlementkit.FlagDebugTrace)
			body["action"] = action
			httputil.WriteJSON(w, http.StatusPaymentRequired, body)
			return RunQuota{}, nil, false
		}
		if code == 0 {
			return unlimited, p, true
		}
		h.writeProRequired(w, action)
		return RunQuota{}, nil, false
	}

	h.writeProRequired(w, action)
	return RunQuota{}, nil, false
}

// codeExecutionViewer resolves the signed-in member behind a code-execution
// request, answering 401 sign_in_required for a guest.
func (h *Handler) codeExecutionViewer(w http.ResponseWriter, r *http.Request, action string) (*identitykit.Profile, bool) {
	if h.auth == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "auth unavailable")
		return nil, false
	}
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 && code != http.StatusUnauthorized {
		httputil.WriteErr(w, code, msg)
		return nil, false
	}
	if code == http.StatusUnauthorized || p == nil || p.IsAnonymous {
		httputil.WriteJSON(w, http.StatusUnauthorized, map[string]any{
			"error":  "sign in required",
			"reason": "sign_in_required",
			"action": action,
		})
		return nil, false
	}
	return p, true
}

func (h *Handler) writeProRequired(w http.ResponseWriter, action string) {
	httputil.WriteJSON(w, http.StatusPaymentRequired, map[string]any{
		"error":   "upgrade required",
		"reason":  "pro_required",
		"action":  action,
		"feature": entitlementkit.FlagCodeExecution,
		// Starter also holds runs, but only for existing subscribers; it is
		// not sold, so the upgrade always names Pro.
		"min_plan": "pro",
	})
}

// writeProblemProRequired is the 402 for a run on a problem the viewer may
// only read (the Pro library, migration 306). It names the problem so the
// client's prompt can say "this problem" rather than "running code".
func (h *Handler) writeProblemProRequired(w http.ResponseWriter, action, problemID string) {
	httputil.WriteJSON(w, http.StatusPaymentRequired, map[string]any{
		"error":      "upgrade required",
		"reason":     "pro_required",
		"action":     action,
		"feature":    entitlementkit.FlagPremiumContent,
		"min_plan":   "pro",
		"problem_id": problemID,
	})
}

// writeRunQuotaExhausted is the 402 for a member whose period's runs are gone.
// It is the shared usage-limit body (entitlement.LimitReachedBody: reason
// usage_limit_reached, key, limit, period, resets_at, min_plan), so the client
// paints it with the same "N used, refills at" state every metered surface
// shares, plus the action for the run-specific prompt.
func (h *Handler) writeRunQuotaExhausted(w http.ResponseWriter, action string, quota RunQuota) {
	body := map[string]any{
		"error":     "run allowance used",
		"reason":    entitlementkit.ReasonUsageLimitReached,
		"key":       entitlementkit.MeterSandboxRuns,
		"action":    action,
		"feature":   entitlementkit.FlagCodeExecution,
		"min_plan":  "pro",
		"limit":     quota.Limit,
		"remaining": 0,
		"period":    quota.periodOrDay(),
	}
	if !quota.ResetsAt.IsZero() {
		body["resets_at"] = quota.ResetsAt
	}
	httputil.WriteJSON(w, http.StatusPaymentRequired, body)
}

// handleRunQuota reports the viewer's run allowance without spending from it,
// so a Run button can read "3 of 5 runs left today" before the first click.
//
//	GET /api/learning/run-quota
//	  401 sign_in_required  guest
//	  200 {unlimited:true, debug_allowed:true}            paid plan, staff, or runs not gated
//	  200 {unlimited:false, limit, remaining, resets_at, debug_allowed:false}
//	  402 pro_required      a catalog with no allowance for this plan
func (h *Handler) handleRunQuota(w http.ResponseWriter, r *http.Request) {
	setTokenCacheHeaders(w)
	var p *identitykit.Profile
	if expectedProfileID := strings.TrimSpace(r.URL.Query().Get("expected_profile_id")); expectedProfileID != "" {
		var ok bool
		p, ok = h.ownerProfile(w, r)
		if !ok {
			return
		}
		if p.ID != expectedProfileID {
			httputil.WriteJSON(w, http.StatusPreconditionFailed, map[string]any{
				"error":  "account changed; try again from the current account",
				"reason": "account_changed",
			})
			return
		}
	}
	active, known := entitlement.CodeExecutionPolicyState(r.Context(), h.engine)
	if !known {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "entitlements temporarily unavailable")
		return
	}
	if !active {
		httputil.WriteJSON(w, http.StatusOK, map[string]any{"unlimited": true, "debug_allowed": true})
		return
	}
	if p == nil {
		var ok bool
		p, ok = h.codeExecutionViewer(w, r, "run")
		if !ok {
			return
		}
	}
	code, msg := entitlement.Require(r.Context(), h.engine, tokenResolveOptions(p), entitlementkit.FlagCodeExecution)
	if code != 0 && code != http.StatusPaymentRequired {
		httputil.WriteErr(w, code, msg)
		return
	}
	now := time.Now()
	quota, hasQuota, err := h.runQuotaFor(r.Context(), p, now)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "run allowance unavailable")
		return
	}
	if !hasQuota && code != 0 {
		h.writeProRequired(w, "run")
		return
	}
	if !hasQuota {
		quota.Unlimited = true
	}
	body := quota.body()
	debugAllowed := code == 0
	debugFlagOK := true
	if h.engine != nil && h.engine.Registry != nil {
		if _, registered := h.engine.Registry.Entitlement(r.Context(), entitlementkit.FlagDebugTrace); registered {
			dbgCode, _ := entitlement.Require(r.Context(), h.engine, tokenResolveOptions(p), entitlementkit.FlagDebugTrace)
			debugFlagOK = dbgCode == 0
		}
	}
	if !debugFlagOK {
		debugAllowed = false
	} else if debug, debugKnown, err := h.engine.AllowanceFor(r.Context(), tokenResolveOptions(p), entitlementkit.MeterDebugTraces, now); err == nil && debugKnown {
		debugAllowed = debug.Unlimited || debug.Remaining > 0
		if debug.Unlimited || debug.Limit > 0 {
			body["debug"] = debug.Body()
		}
	} else if offered, offErr := h.engine.AllowanceOffered(r.Context(), tokenResolveOptions(p), entitlementkit.MeterDebugTraces); offErr == nil && offered {
		debugAllowed = true
	}
	body["debug_allowed"] = debugAllowed
	// The AI coach taster rides the same Free-allowance probe so the coach can
	// offer itself without a second request. Unreadable reads as not offered:
	// the coach's own route still decides. A release flag sits above the
	// allowance: only an admin or an enabled customer can be offered AI Coach.
	if ai, aiKnown, aiErr := h.engine.AllowanceFor(r.Context(), tokenResolveOptions(p), entitlementkit.MeterAIRequests, now); aiErr == nil && aiKnown &&
		(ai.Unlimited || ai.Limit > 0) && featureflags.Enabled(r.Context(), h.flags, featureflags.AICoach) &&
		(p.IsAdminTier() || featureflags.Enabled(r.Context(), h.flags, featureflags.AICoachCustomers)) {
		body["ai_allowed"] = ai.Unlimited || ai.Remaining > 0
		body["ai"] = ai.Body()
	}
	if hasQuota {
		body["min_plan"] = "pro"
	}
	httputil.WriteJSON(w, http.StatusOK, body)
}
