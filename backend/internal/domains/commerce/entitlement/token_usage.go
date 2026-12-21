package entitlement

import (
	"context"
	"sort"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

type TokenUsageAction = entitlementkit.TokenUsageAction
type TokenUsage = entitlementkit.TokenUsage

// TokenUsageFor summarises what profileID spent tokens on during periodRef.
//
// Only debits whose reason is a priced action are counted. That keeps an
// operator's negative correction (which deliberately carries no period) and any
// future bookkeeping row out of a sentence that says "you ran your code N
// times". Deactivated prices still count — switching an action off the meter
// does not un-spend what it already cost.
//
// An engine with no database (the in-memory test engine) reports no usage
// rather than an error: usage is a description, never an input to a charge.
func (e *Engine) TokenUsageFor(ctx context.Context, profileID, periodRef string) (TokenUsage, error) {
	usage := TokenUsage{Actions: []TokenUsageAction{}}
	profileID = strings.TrimSpace(profileID)
	periodRef = strings.TrimSpace(periodRef)
	if e == nil || e.db == nil || profileID == "" || periodRef == "" {
		return usage, nil
	}
	pid, err := ParseUUID(profileID)
	if err != nil {
		return usage, err
	}
	rows, err := e.db.Pool().Query(ctx, `
select l.reason, count(*)::int, coalesce(sum(-l.delta), 0)::int, min(l.created_at)
from billing.meter_ledger l
where l.profile_id = $1
  and l.meter_key = $2
  and l.period_ref = $3
  and l.delta < 0
  and exists (select 1 from billing.token_prices p where p.action_key = l.reason)
group by l.reason`, pid, entitlementkit.MeterLearnTokens, periodRef)
	if err != nil {
		return usage, err
	}
	defer rows.Close()
	for rows.Next() {
		var action TokenUsageAction
		var first time.Time
		if err := rows.Scan(&action.ActionKey, &action.Count, &action.Tokens, &first); err != nil {
			return usage, err
		}
		usage.Spent += action.Tokens
		if first = first.UTC(); usage.FirstSpendAt == nil || first.Before(*usage.FirstSpendAt) {
			at := first
			usage.FirstSpendAt = &at
		}
		usage.Actions = append(usage.Actions, action)
	}
	if err := rows.Err(); err != nil {
		return usage, err
	}
	// Biggest spend first, ties by key, so the response is stable to diff.
	sort.Slice(usage.Actions, func(i, j int) bool {
		if usage.Actions[i].Tokens != usage.Actions[j].Tokens {
			return usage.Actions[i].Tokens > usage.Actions[j].Tokens
		}
		return usage.Actions[i].ActionKey < usage.Actions[j].ActionKey
	})
	return usage, nil
}
