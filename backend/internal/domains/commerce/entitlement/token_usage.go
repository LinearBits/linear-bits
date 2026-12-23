package entitlement

import (
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"context"
	"log/slog"
	"sort"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/jackc/pgx/v5/pgtype"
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
	if e == nil || !e.hasLedger || profileID == "" || periodRef == "" {
		return usage, nil
	}
	pid, err := ParseUUID(profileID)
	if err != nil {
		return usage, err
	}
	return e.tokenUsage(ctx, e.db.Pool(), pid, periodRef)
}

func (e *Engine) tokenUsage(ctx context.Context, q database.DBTX, pid pgtype.UUID, periodRef string) (TokenUsage, error) {
	usage := TokenUsage{Actions: []TokenUsageAction{}}
	actionKeys, err := e.Registry.AllTokenPriceActionKeys(ctx, q)
	if err != nil {
		return usage, err
	}
	if len(actionKeys) == 0 {
		return usage, nil
	}
	rows, err := q.Query(ctx, `
select l.reason, count(*)::int, coalesce(sum(-l.delta), 0)::int, min(l.created_at)
from billing.meter_ledger l
where l.profile_id = $1
  and l.meter_key = $2
  and l.period_ref = $3
  and l.delta < 0
  and l.reason = any($4::text[])
group by l.reason`, pid, entitlementkit.MeterLearnTokens, periodRef, actionKeys)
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

// TokenWalletFor is TokenStateFor, ListTokenUnlocks and TokenUsageFor in the
// one round trip the balance takes.
func (e *Engine) TokenWalletFor(ctx context.Context, opts entitlementkit.ResolveOptions) (entitlementkit.TokenWallet, error) {
	now := time.Now().UTC()
	periodRef := TokenPeriodRef(now)
	var wallet entitlementkit.TokenWallet
	pid, err := ParseUUID(opts.ProfileID)
	if err != nil {
		return wallet, err
	}
	wallet.State, err = e.tokenStateAt(ctx, opts, now,
		func(q database.DBTX) (err error) {
			wallet.Unlocks, err = tokenUnlocks(ctx, q, pid)
			return err
		},
		func(q database.DBTX) error {
			usage, err := e.tokenUsage(ctx, q, pid, periodRef)
			wallet.Usage = &usage
			return err
		})
	if err == nil && !wallet.State.Unlimited {
		return wallet, nil
	}
	// Nothing was read for an unlimited wallet, and one failed read fails the
	// batch: read each on its own, so losing the usage costs only the usage.
	wallet.Usage = nil
	if err != nil {
		if ctx.Err() != nil {
			return wallet, err
		}
		if wallet.State, err = e.tokenStateAt(ctx, opts, now); err != nil {
			return wallet, err
		}
	}
	if wallet.Unlocks, err = e.ListTokenUnlocks(ctx, opts.ProfileID); err != nil || wallet.State.Unlimited {
		return wallet, err
	}
	usage, err := e.TokenUsageFor(ctx, opts.ProfileID, periodRef)
	if err != nil {
		slog.WarnContext(ctx, "token usage unavailable", "error", err, "profileId", opts.ProfileID)
		return wallet, nil
	}
	wallet.Usage = &usage
	return wallet, nil
}
