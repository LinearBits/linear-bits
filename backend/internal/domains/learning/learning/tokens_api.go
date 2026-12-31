package learning

import (
	"context"
	"errors"
	"net/http"
	"regexp"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// Learn tokens: the monthly allowance a signed-in free account spends to unlock
// individual premium surfaces instead of subscribing.
//
// Spending is enforced here, not in the browser. The client renders the cost
// and the balance, but a render-layer gate is not an enforcement boundary — the
// debit and the unlock it buys are written together by the entitlement engine,
// and the resulting grant is what every existing paywall check reads.
//
// The client contract lives in web/src/platform/api/tokensApi.ts.

const maxTokenSpendReqBytes = 1 << 12

// dojoTargetIDPattern restricts dojo_session target IDs to canonical slugs or
// prefixed game keys (e.g., "vim", "problem-arcade:two-sum").
var dojoTargetIDPattern = regexp.MustCompile(`^[a-z0-9][a-z0-9:_-]*$`)

// Release policy for the `token_unlocks` flag — freeze spending, not holdings.
// Every route that debits the wallet for an unlock closes; the balance and
// every unlock already bought stay readable, so nobody loses sight of what
// they own. failureMode is "open". The check is the first statement of each
// closed handler, inside learnGated.
//
// CLOSED when `token_unlocks` is off (503 + Retry-After: 60):
//   - POST /api/learning/tokens/spend                   SpendForUnlock: the
//     wallet debit and the grant it buys
//   - POST /api/learning/recall-dojo/{problemId}/unlock SpendForUnlock on the
//     dojo_session action (recall_dojo_api.go): the same debit, another door
//
// OPEN while `token_unlocks` is off:
//   - GET  /api/learning/tokens                         read: balance and holdings
//   - POST /api/learning/premium-operations/{operation}/authorize   spends a
//     plan usage meter (SpendAllowance), never wallet tokens; it only READS
//     an existing token unlock via RequireFlagOrUnlock
//   - POST /api/learning/premium-operations/timed-assessments/grade  no spend
//   - POST /api/learning/run-token   its SpendForAction debit is a run, so it
//     closes on `code_runner` (registerRunTokenRoutes), not here
//
// release_flags_test.go (TestTokenUnlocksFreezesSpendingNotHoldings) pins both
// sides.
func (h *Handler) registerTokenRoutes(mux httproute.Router) {
	free := httproute.With(mux, httproute.Access(httproute.User), httproute.Free())
	free.HandleFunc("GET /api/learning/tokens", h.learnGated(h.handleTokenState))
	free.HandleFunc("POST /api/learning/tokens/spend", h.learnGated(h.handleTokenSpend))
}

// tokenResolveOptions is the entitlement view of a signed-in learner.
func tokenResolveOptions(p *identitykit.Profile) entitlementkit.ResolveOptions {
	return entitlementkit.ResolveOptions{
		ProfileID: p.ID, PlanID: p.PlanID, SubscriptionStatus: p.SubscriptionStatus,
		CurrentPeriodEnd: p.CurrentPeriodEnd, IsAdmin: p.HasStaffEntitlements(),
	}
}

// setTokenCacheHeaders keeps a balance out of shared caches. A cached response
// here would hand the next caller someone else's allowance.
func setTokenCacheHeaders(w http.ResponseWriter) {
	w.Header().Set("Cache-Control", "private, no-store")
	w.Header().Add("Vary", "Cookie")
}

func (h *Handler) handleTokenState(w http.ResponseWriter, r *http.Request) {
	p, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	if h.engine == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "entitlement service unavailable")
		return
	}
	wallet, err := h.engine.TokenWalletFor(r.Context(), tokenResolveOptions(p))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "token balance unavailable")
		return
	}
	state := wallet.State
	// Every active price ships, problem_unlock included: since migration 240 it
	// is the backbone of the economy rather than a retired row, and a client
	// that cannot see a price cannot render what a token buys.
	prices := h.engine.TokenPrices(r.Context())
	if prices == nil {
		prices = []entitlementkit.TokenPrice{}
	}
	body := map[string]any{
		"balance":            state.Balance,
		"allowance":          state.Allowance,
		"cap":                state.Cap,
		"unlimited":          state.Unlimited,
		"period_ref":         state.PeriodRef,
		"period_end":         state.PeriodEnd,
		"prices":             prices,
		"unlocks":            wallet.Unlocks,
		"price_confirmation": true,
	}
	// What the period's tokens bought. It is a description for the wallet's own
	// copy ("you ran your code 48 times"), never an input to a charge, so a
	// failed read costs the client the sentence rather than the balance: the key
	// is left off, which the client reads the same as an API that predates it.
	if wallet.Usage != nil {
		body["usage"] = wallet.Usage
	}
	setTokenCacheHeaders(w)
	httputil.WriteJSON(w, http.StatusOK, body)
}

// problemPlanWallGate is the content handler's plan-wall verdict for one
// problem: its own entitlement row or a Pro course.
type problemPlanWallGate interface {
	ProblemPlanWalledForProfile(ctx context.Context, p *identitykit.Profile, problemID string) bool
}

var errTokenEntitlementsUnavailable = errors.New("entitlement service unavailable")

// problemUnlockNeedsPlan reports whether a problem_unlock for targetID must be
// refused because only a plan opens the problem. A held token grant clears
// every wall on the problem (content.accountHoldsProblem), so a Pro problem —
// by its own row or by sitting in a Pro course — is refused here, before the
// debit. A target already unlocked stays spendable so a retry replays.
func (h *Handler) problemUnlockNeedsPlan(ctx context.Context, p *identitykit.Profile, targetID string) (bool, error) {
	paywall, found := h.engine.PaywallFor(ctx, entitlementkit.TokenTargetProblem, targetID)
	rowWall := found && paywall.RequiredOfferID == "" && paywall.RequiredEntitlement == entitlementkit.FlagPremiumContent
	gate, gated := h.problemGate.(problemPlanWallGate)
	planWall := gated && gate.ProblemPlanWalledForProfile(ctx, p, targetID)
	if !rowWall && !planWall {
		return false, nil
	}
	resolved, err := h.engine.Resolve(ctx, tokenResolveOptions(p))
	if err != nil || resolved == nil {
		return false, errTokenEntitlementsUnavailable
	}
	if resolved.HasContent(entitlementkit.TokenTargetProblem, targetID) {
		return false, nil
	}
	return planWall || !resolved.HasFlag(paywall.RequiredEntitlement), nil
}

// problemUnlockTarget resolves a problem_unlock target the way the problem
// page does: an alias maps to its canonical problem, which must be published
// and unarchived. An empty problemID means there is no such problem. open
// reports that the viewer already opens the problem without a grant of their
// own, so a debit would buy nothing. A held grant or an unlimited wallet is not
// "open" here: SpendForUnlock charges neither, and answers them as a replay or
// a paid plan.
func (h *Handler) problemUnlockTarget(ctx context.Context, p *identitykit.Profile, targetID string) (problemID string, open bool, err error) {
	if h.recallDojoProblems == nil {
		return "", false, errTokenEntitlementsUnavailable
	}
	problemID, _, unlock, err := h.recallDojoProblems.LoadPublishedRecallDojoProblem(ctx, p, targetID)
	if err != nil || problemID == "" || unlock != nil {
		return problemID, false, err
	}
	opts := tokenResolveOptions(p)
	if entitlementkit.Bypass(opts) {
		return problemID, false, nil
	}
	resolved, err := h.engine.Resolve(ctx, opts)
	if err != nil || resolved == nil {
		return "", false, errTokenEntitlementsUnavailable
	}
	held := resolved.HasContent(entitlementkit.TokenTargetProblem, problemID)
	unlimited := resolved.MeterLimit(entitlementkit.MeterLearnTokens) == entitlementkit.Unlimited
	return problemID, !held && !unlimited, nil
}

// writeProblemAlreadyOpen answers a problem_unlock for a problem the viewer
// already opens: nothing is debited, and the body is the replay shape so the
// client reloads the problem instead of reading a 409 as a price change.
func (h *Handler) writeProblemAlreadyOpen(w http.ResponseWriter, r *http.Request, p *identitykit.Profile, actionKey, problemID string) {
	setTokenCacheHeaders(w)
	price, priced, priceErr := h.engine.TokenPriceForE(r.Context(), actionKey)
	if priceErr != nil {
		httputil.LogAndWriteErrForRequest(w, r, priceErr, http.StatusServiceUnavailable, "token pricing unavailable")
		return
	}
	if !priced {
		httputil.WriteErr(w, http.StatusNotFound, "token action unavailable")
		return
	}
	state, err := h.engine.TokenStateFor(r.Context(), tokenResolveOptions(p))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "token balance unavailable")
		return
	}
	balance := state.Balance
	httputil.WriteJSON(w, http.StatusOK, tokenUnlockResponse{
		OK:              true,
		ActionKey:       actionKey,
		TargetID:        problemID,
		Cost:            price.Cost,
		Balance:         &balance,
		Unlimited:       state.Unlimited,
		AlreadyUnlocked: true,
	})
}

type tokenSpendRequest struct {
	ActionKey         string `json:"action_key"`
	TargetID          string `json:"target_id"`
	ExpectedCost      *int   `json:"expected_cost,omitempty"`
	ExpectedProfileID string `json:"expected_profile_id,omitempty"`
}

func (h *Handler) handleTokenSpend(w http.ResponseWriter, r *http.Request) {
	if !h.requireReleaseFeature(w, r, featureflags.TokenUnlocks) {
		return
	}
	p, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	if h.engine == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "entitlement service unavailable")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxTokenSpendReqBytes)
	var req tokenSpendRequest
	if !decode(w, r, &req) {
		return
	}
	req.ActionKey = strings.TrimSpace(req.ActionKey)
	req.TargetID = strings.TrimSpace(req.TargetID)
	if req.ActionKey == "" || req.TargetID == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "action_key and target_id required")
		return
	}
	if len(req.TargetID) > maxLearningID || strings.ContainsRune(req.TargetID, 0) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid target_id")
		return
	}
	if req.ExpectedProfileID != "" && req.ExpectedProfileID != p.ID {
		setTokenCacheHeaders(w)
		httputil.WriteErr(w, http.StatusPreconditionFailed, "account changed; reload and try again")
		return
	}
	switch req.ActionKey {
	case entitlementkit.TokenActionProblemUnlock,
		entitlementkit.TokenActionDojoSession,
		entitlementkit.TokenActionTimedAssessment:
	default:
		setTokenCacheHeaders(w)
		httputil.WriteErr(w, http.StatusNotFound, "token action unavailable")
		return
	}
	if req.ActionKey == entitlementkit.TokenActionDojoSession && !dojoTargetIDPattern.MatchString(req.TargetID) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid target_id")
		return
	}
	if req.ActionKey == entitlementkit.TokenActionProblemUnlock {
		// A stale, mistyped or unpublished id used to be debited for a grant
		// that opened nothing, and so did a problem the viewer already opens.
		problemID, open, err := h.problemUnlockTarget(r.Context(), p, req.TargetID)
		if err != nil {
			setTokenCacheHeaders(w)
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "entitlement service unavailable")
			return
		}
		if problemID == "" {
			setTokenCacheHeaders(w)
			httputil.WriteErr(w, http.StatusNotFound, "problem not found")
			return
		}
		// The grant is keyed by the canonical id the problem gate reads; one
		// written under an alias was paid for and never seen.
		req.TargetID = problemID
		if open {
			h.writeProblemAlreadyOpen(w, r, p, req.ActionKey, problemID)
			return
		}
		needsPlan, err := h.problemUnlockNeedsPlan(r.Context(), p, req.TargetID)
		if err != nil {
			setTokenCacheHeaders(w)
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "entitlement service unavailable")
			return
		}
		if needsPlan {
			setTokenCacheHeaders(w)
			httputil.WriteErr(w, http.StatusPaymentRequired, "Pro access required for this problem")
			return
		}
	}

	var expectedCost []int
	if req.ExpectedCost != nil {
		expectedCost = []int{*req.ExpectedCost}
	}
	result, err := h.engine.SpendForUnlock(r.Context(), tokenResolveOptions(p), req.ActionKey, req.TargetID, expectedCost...)
	setTokenCacheHeaders(w)
	switch {
	case errors.Is(err, entitlementkit.ErrTokenExpectedCostInvalid):
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	case errors.Is(err, entitlementkit.ErrTokenPriceChanged):
		httputil.WriteJSON(w, http.StatusConflict, tokenPriceChangedResponse{Error: "token price changed", Cost: result.Cost})
		return
	case errors.Is(err, entitlementkit.ErrTokenActionUnknown):
		httputil.WriteErr(w, http.StatusNotFound, "token action unavailable")
		return
	case errors.Is(err, entitlementkit.ErrTokenActionNotUnlock):
		httputil.WriteErr(w, http.StatusBadRequest, "token action is not an unlock")
		return
	case errors.Is(err, entitlementkit.ErrTokenUnlockRevoked):
		httputil.WriteErr(w, http.StatusConflict, "token unlock revoked")
		return
	case errors.Is(err, entitlementkit.ErrInsufficientTokens):
		// 402 is the same status the flag paywalls return, so the client's
		// existing upgrade path handles it; cost and balance let it say how
		// many tokens were short before pitching a subscription.
		body := map[string]any{
			"error":   "insufficient tokens",
			"cost":    result.Cost,
			"balance": result.Balance,
			"min_plan": minPlanFor(
				r.Context(), h.engine, entitlementkit.FlagPremiumContent),
		}
		if !result.PeriodEnd.IsZero() {
			body["period_end"] = result.PeriodEnd
		}
		httputil.WriteJSON(w, http.StatusPaymentRequired, body)
		return
	case err != nil:
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "token spend unavailable")
		return
	}
	h.notifyIfWalletJustEmptied(r.Context(), p, result)
	h.notifyIfWalletLow(r.Context(), p, result)

	body := map[string]any{
		"ok":               true,
		"action_key":       req.ActionKey,
		"target_id":        req.TargetID,
		"cost":             result.Cost,
		"balance":          result.Balance,
		"unlimited":        result.Unlimited,
		"already_unlocked": result.AlreadyUnlocked,
	}
	if !result.ExpiresAt.IsZero() {
		body["expires_at"] = result.ExpiresAt
	}
	httputil.WriteJSON(w, http.StatusOK, body)
}
