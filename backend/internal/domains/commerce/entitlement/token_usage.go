package entitlement

import (
	"context"
	"sort"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// TokenUsageAction is what one priced action cost an account over a period.
type TokenUsageAction struct {
	ActionKey string `json:"action_key"`
	// Count is how many times it was bought, which is the number a learner
	// recognises: nobody thinks of last week's work in tokens.
	Count  int `json:"count"`
	Tokens int `json:"tokens"`
}

// TokenUsage is one period's spending, read off the ledger.
//
// The balance cannot answer this. Rollover makes allowance-minus-balance
// meaningless (a learner carrying 2,400 against a 1,000 allowance would report
// negative use), and operator corrections move the balance without being spend.
// The ledger already records every debit with the action key as its reason, so
// the summary is a read, not new bookkeeping.
type TokenUsage struct {
	Spent int `json:"spent"`
	// FirstSpendAt is when the period's first debit landed. A burn-rate
	// projection has to be measured from here: an account that joined on the
	// 20th and spent 60 tokens in three days is spending 20 a day, not 60 over
	// twenty-three.
	FirstSpendAt *time.Time         `json:"first_spend_at,omitempty"`
	Actions      []TokenUsageAction `json:"actions"`
}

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
