package billing

import (
	"context"
	"maps"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type batchedSubscriptionHistory interface {
	PriorPlanSubscriptionReads(ctx context.Context, profileID string, prior *bool) []database.Read
}

// accountReads is what /me reads about an account besides its billing state.
// priorPlan is set only when the trial offer turns on the stored history.
type accountReads struct {
	balances  map[string]int
	addons    []entitlementkit.SubscriptionItem
	priorPlan *bool
}

// readAccount reads the meters, add-ons and plan history of /me in one round
// trip. ok is false when any of it failed: the caller then reads each on its
// own, so that one failure costs only what it covers.
func (h *Handler) readAccount(
	ctx context.Context, p *identitykit.Profile, state *BillingState, opts entitlementkit.ResolveOptions,
	res *entitlementkit.Resolved, periodKeys []string, wanted map[string]int, now time.Time,
) (account accountReads, ok bool) {
	reads := []database.Read{h.engine.ActiveAddonsRead(ctx, p.ID, &account.addons)}
	if history, batched := h.repo.(batchedSubscriptionHistory); batched && trialOffered(p, res.EffectivePlan) {
		if _, known := h.subscribedOnFile(p, state); !known {
			account.priorPlan = new(bool)
			reads = append(reads, history.PriorPlanSubscriptionReads(ctx, p.ID, account.priorPlan)...)
		}
	}
	allowances, balances, err := h.engine.AccountBalances(
		ctx, opts, res, periodKeys, initialGrants(wanted, periodKeys, res.Limits), now, reads...)
	if err != nil {
		return accountReads{}, false
	}
	for key, allowance := range allowances {
		balances[key] = allowanceBalance(allowance)
	}
	account.balances = balances
	return account, true
}

// initialGrants is wanted with the period meters added, for the ones that turn
// out to have no allowance and are read as plain balances.
func initialGrants(wanted map[string]int, periodKeys []string, limits map[string]int) map[string]int {
	initial := make(map[string]int, len(wanted)+len(periodKeys))
	maps.Copy(initial, wanted)
	for _, key := range periodKeys {
		initial[key] = meterInitialGrant(key, limits[key])
	}
	return initial
}

func allowanceBalance(a entitlementkit.Allowance) int {
	if a.Unlimited {
		return entitlementkit.Unlimited
	}
	return a.Remaining
}
