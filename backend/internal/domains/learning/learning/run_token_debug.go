package learning

import (
	"context"
	"net/http"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

type debugTraceRequired struct {
	Error   string `json:"error"`
	Reason  string `json:"reason"`
	Action  string `json:"action"`
	Feature string `json:"feature"`
	MinPlan string `json:"min_plan"`
}

// requireDebugTrace reports whether the member's plan includes debug traces: 0,
// or the status and message to refuse with. A registry without the flag leaves
// the allowance alone to decide.
func (h *Handler) requireDebugTrace(ctx context.Context, p *identitykit.Profile) (int, string) {
	if h.engine == nil || !h.engine.HasRegistry() {
		return 0, ""
	}
	if _, registered := h.engine.Entitlement(ctx, entitlementkit.FlagDebugTrace); !registered {
		return 0, ""
	}
	return entitlementkit.Require(ctx, h.engine, tokenResolveOptions(p), entitlementkit.FlagDebugTrace)
}

func debugTraceSpendRef(nonce string) string {
	return "debug:" + nonce
}

// spendDebugTrace is requireCodeExecution for a debug trace. hasExecution is
// whether the plan holds code_execution.
func (h *Handler) spendDebugTrace(w http.ResponseWriter, r *http.Request, p *identitykit.Profile, nonce string, hasExecution bool) (RunQuota, *identitykit.Profile, bool) {
	const action = "debug"
	if code, msg := h.requireDebugTrace(r.Context(), p); code == http.StatusPaymentRequired {
		httputil.WriteJSON(w, code, debugTraceRequired{
			Error:   "upgrade required",
			Reason:  "pro_required",
			Action:  action,
			Feature: entitlementkit.FlagDebugTrace,
			MinPlan: minPlanFor(r.Context(), h.engine, entitlementkit.FlagDebugTrace),
		})
		return RunQuota{}, nil, false
	} else if code != 0 {
		httputil.WriteErr(w, code, msg)
		return RunQuota{}, nil, false
	}
	allowance, allowed, known, err := h.engine.SpendAllowance(r.Context(), tokenResolveOptions(p),
		entitlementkit.MeterDebugTraces, 1, reasonDebugTrace, debugTraceSpendRef(nonce), time.Now())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "debug allowance unavailable")
		return RunQuota{}, nil, false
	}
	if known && (allowance.Unlimited || allowed) {
		return RunQuota{
			Unlimited: true,
			ChargedAt: allowance.ChargedAt,
			Replayed:  allowance.Replayed,
		}, p, true
	}
	if known && (allowance.Limit > 0 || hasExecution) {
		body := entitlementkit.LimitReachedBody(r.Context(), h.engine, allowance, entitlementkit.FlagDebugTrace)
		body["action"] = action
		httputil.WriteJSON(w, http.StatusPaymentRequired, body)
		return RunQuota{}, nil, false
	}
	if hasExecution {
		return RunQuota{Unlimited: true}, p, true
	}
	h.writeProRequired(w, action)
	return RunQuota{}, nil, false
}

// addDebugQuota puts the member's debug allowance on a run-quota answer.
func (h *Handler) addDebugQuota(ctx context.Context, body map[string]any, p *identitykit.Profile, hasExecution bool, now time.Time) {
	allowed := hasExecution
	if code, _ := h.requireDebugTrace(ctx, p); code != 0 {
		allowed = false
	} else if debug, known, err := h.engine.AllowanceFor(ctx, tokenResolveOptions(p), entitlementkit.MeterDebugTraces, now); err == nil && known {
		allowed = debug.Unlimited || debug.Remaining > 0
		if debug.Unlimited || debug.Limit > 0 {
			body["debug"] = debug.Body()
		}
	} else if offered, err := h.engine.AllowanceOffered(ctx, tokenResolveOptions(p), entitlementkit.MeterDebugTraces); err == nil && offered {
		allowed = true
	}
	body["debug_allowed"] = allowed
}
