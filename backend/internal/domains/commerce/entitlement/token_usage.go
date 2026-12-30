package entitlement

import (
	"context"
	"log/slog"
	"slices"
	"sort"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/platform/database"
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
	if e == nil || !e.hasLedger || profileID == "" || periodRef == "" {
		return usage, nil
	}
	pid, err := ParseUUID(profileID)
	if err != nil {
		return usage, err
	}
	reads := tokenUsageReads{pid: pid, periodRef: periodRef}
	if err := database.Together(ctx, e.db.Pool(), reads.of(ctx, e)...); err != nil {
		return usage, err
	}
	return reads.usage(), nil
}

// tokenUsageReads holds the two reads behind a period's usage: the debits by
// reason, and billing's priced actions, which tell a spend from any other debit.
type tokenUsageReads struct {
	pid       pgtype.UUID
	periodRef string
	debits    []tokenDebits
	priced    []string
}

type tokenDebits struct {
	TokenUsageAction
	first time.Time
}

func (r *tokenUsageReads) of(ctx context.Context, e *Engine) []database.Read {
	return []database.Read{
		func(q database.DBTX) (err error) {
			r.debits, err = periodTokenDebits(ctx, q, r.pid, r.periodRef)
			return err
		},
		func(q database.DBTX) (err error) {
			r.priced, err = e.Registry.AllTokenPriceActionKeys(ctx, q)
			return err
		},
	}
}

func periodTokenDebits(ctx context.Context, q database.DBTX, pid pgtype.UUID, periodRef string) ([]tokenDebits, error) {
	rows, err := q.Query(ctx, `
select l.reason, count(*)::int, coalesce(sum(-l.delta), 0)::int, min(l.created_at)
from billing.meter_ledger l
where l.profile_id = $1
  and l.meter_key = $2
  and l.period_ref = $3
  and l.delta < 0
group by l.reason`, pid, entitlementkit.MeterLearnTokens, periodRef)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (tokenDebits, error) {
		var d tokenDebits
		err := row.Scan(&d.ActionKey, &d.Count, &d.Tokens, &d.first)
		return d, err
	})
}

func (r *tokenUsageReads) usage() TokenUsage {
	usage := TokenUsage{Actions: []TokenUsageAction{}}
	for _, debit := range r.debits {
		if !slices.Contains(r.priced, debit.ActionKey) {
			continue
		}
		usage.Spent += debit.Tokens
		if first := debit.first.UTC(); usage.FirstSpendAt == nil || first.Before(*usage.FirstSpendAt) {
			usage.FirstSpendAt = &first
		}
		usage.Actions = append(usage.Actions, debit.TokenUsageAction)
	}
	// Biggest spend first, ties by key, so the response is stable to diff.
	sort.Slice(usage.Actions, func(i, j int) bool {
		if usage.Actions[i].Tokens != usage.Actions[j].Tokens {
			return usage.Actions[i].Tokens > usage.Actions[j].Tokens
		}
		return usage.Actions[i].ActionKey < usage.Actions[j].ActionKey
	})
	return usage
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
	spent := tokenUsageReads{pid: pid, periodRef: periodRef}
	wallet.State, err = e.tokenStateAt(ctx, opts, now, append(spent.of(ctx, e),
		func(q database.DBTX) (err error) {
			wallet.Unlocks, err = tokenUnlocks(ctx, q, pid)
			return err
		})...)
	if err == nil && !wallet.State.Unlimited {
		usage := spent.usage()
		wallet.Usage = &usage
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
