package entitlement

import (
	"context"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"
)

// AdminQueryer is satisfied by *pgxpool.Pool and pgx.Tx.
type AdminQueryer interface {
	Query(context.Context, string, ...any) (pgx.Rows, error)
	QueryRow(context.Context, string, ...any) pgx.Row
}

// AdminGrantRow is one grant row joined with meter_ledger totals (without public.profiles or billing.entitlements).
type AdminGrantRow struct {
	ID                  string
	ProfileID           string
	SourceKind          string
	Reason              string
	EntitlementKey      string
	ContentRefType      string
	ContentRefID        string
	GrantAmount         int
	MeterAmount         int
	StartsAt            time.Time
	ExpiresAt           *time.Time
	RevokedAt           *time.Time
	RevocationReason    string
	RevokedByProfileID  string
	CreatedAt           time.Time
	State               string
	HasPositiveMeterRef bool
	ReversedMeterAmount int
}

// UserHistoryGrantRow is one grant entry for a user's billing history view.
type UserHistoryGrantRow struct {
	ID             string
	SourceKind     string
	Reason         string
	EntitlementKey string
	ContentRefType string
	ContentRefID   string
	GrantAmount    *int
	StartsAt       string
	ExpiresAt      *string
	RevokedAt      *string
	State          string
}

// UserHistoryLedgerRow is one meter_ledger entry for a user's billing history view.
type UserHistoryLedgerRow struct {
	ID        int64
	MeterKey  string
	Delta     int
	Reason    string
	RefID     string
	PeriodRef string
	CreatedAt string
}

// ListAdminGrants lists billing.grants with caller-supplied safe WHERE SQL and args.
func ListAdminGrants(ctx context.Context, q AdminQueryer, whereSQL string, args []any, offset, limit int) ([]AdminGrantRow, int, error) {
	var total int
	if err := q.QueryRow(ctx, `select count(*) from billing.grants g where `+whereSQL, args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	listArgs := append(append([]any{}, args...), offset, limit)
	rows, err := q.Query(ctx, `
select g.id::text, g.profile_id::text,
       g.source_kind, coalesce(g.source_id, ''), coalesce(g.entitlement_key, ''),
       coalesce(g.content_ref_type, ''), coalesce(g.content_ref_id, ''),
       coalesce(g.amount, 0),
       coalesce((select sum(l.delta) from billing.meter_ledger l
                 where l.profile_id = g.profile_id and l.meter_key = g.entitlement_key
                   and l.reason = 'admin_grant' and l.ref_id = 'admin-grant:' || g.id::text
                   and l.delta > 0), 0)::int,
       g.starts_at, g.expires_at, g.revoked_at, coalesce(g.revocation_reason, ''),
       coalesce(g.revoked_by_profile_id::text, ''), g.created_at,
       case when g.revoked_at is not null then 'revoked'
            when g.expires_at is not null and g.expires_at <= now() then 'expired'
            when g.starts_at > now() then 'scheduled' else 'active' end,
       exists (
         select 1 from billing.meter_ledger l
         where l.profile_id = g.profile_id and l.meter_key = g.entitlement_key
           and l.reason = 'admin_grant' and l.ref_id = 'admin-grant:' || g.id::text
           and l.delta > 0
       ),
       coalesce(-(select sum(l.delta) from billing.meter_ledger l
                  where l.profile_id = g.profile_id and l.meter_key = g.entitlement_key
                    and l.reason = 'admin_grant_revoke' and l.ref_id = 'admin-grant:' || g.id::text
                    and l.delta < 0), 0)::int
from billing.grants g
where `+whereSQL+`
order by g.created_at desc, g.id desc
offset $`+strconv.Itoa(len(args)+1)+` limit $`+strconv.Itoa(len(args)+2), listArgs...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	out := make([]AdminGrantRow, 0, limit)
	for rows.Next() {
		var r AdminGrantRow
		if err := rows.Scan(
			&r.ID, &r.ProfileID, &r.SourceKind, &r.Reason, &r.EntitlementKey,
			&r.ContentRefType, &r.ContentRefID, &r.GrantAmount, &r.MeterAmount,
			&r.StartsAt, &r.ExpiresAt, &r.RevokedAt, &r.RevocationReason,
			&r.RevokedByProfileID, &r.CreatedAt, &r.State, &r.HasPositiveMeterRef,
			&r.ReversedMeterAmount,
		); err != nil {
			return nil, 0, err
		}
		out = append(out, r)
	}
	return out, total, rows.Err()
}

// ListUserGrants returns the most recent grants for profileID.
func ListUserGrants(ctx context.Context, q AdminQueryer, profileID, tsFormat string, limit int) ([]UserHistoryGrantRow, error) {
	rows, err := q.Query(ctx, `
select g.id::text, g.source_kind, coalesce(g.source_id, ''), coalesce(g.entitlement_key, ''),
       coalesce(g.content_ref_type, ''), coalesce(g.content_ref_id, ''), g.amount,
       to_char(g.starts_at at time zone 'UTC', `+tsFormat+`),
       to_char(g.expires_at at time zone 'UTC', `+tsFormat+`),
       to_char(g.revoked_at at time zone 'UTC', `+tsFormat+`),
       case when g.revoked_at is not null then 'revoked'
            when g.expires_at is not null and g.expires_at <= now() then 'expired'
            when g.starts_at > now() then 'scheduled' else 'active' end
from billing.grants g
where g.profile_id = $1::uuid
order by g.created_at desc, g.id desc
limit $2`, profileID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []UserHistoryGrantRow{}
	for rows.Next() {
		var r UserHistoryGrantRow
		if err := rows.Scan(&r.ID, &r.SourceKind, &r.Reason, &r.EntitlementKey,
			&r.ContentRefType, &r.ContentRefID, &r.GrantAmount,
			&r.StartsAt, &r.ExpiresAt, &r.RevokedAt, &r.State); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

// ListUserMeterLedger returns the most recent meter_ledger rows for profileID.
func ListUserMeterLedger(ctx context.Context, q AdminQueryer, profileID, tsFormat string, limit int) ([]UserHistoryLedgerRow, error) {
	rows, err := q.Query(ctx, `
select l.id, l.meter_key, l.delta, l.reason, l.ref_id, l.period_ref,
       to_char(l.created_at at time zone 'UTC', `+tsFormat+`)
from billing.meter_ledger l
where l.profile_id = $1::uuid
order by l.created_at desc, l.id desc
limit $2`, profileID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []UserHistoryLedgerRow{}
	for rows.Next() {
		var r UserHistoryLedgerRow
		if err := rows.Scan(&r.ID, &r.MeterKey, &r.Delta, &r.Reason, &r.RefID, &r.PeriodRef, &r.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

// HasPurchaseForProfile reports whether profileID has any row in billing.purchases.
func HasPurchaseForProfile(ctx context.Context, q AdminQueryer, profileID string) (bool, error) {
	var ok bool
	err := q.QueryRow(ctx, `select exists (select 1 from billing.purchases where profile_id = $1::uuid)`, profileID).Scan(&ok)
	return ok, err
}

// HitLimitProfileIDs returns profile IDs (from candidateIDs) that spent meterKey for reason and currently have balance <= 0.
func HitLimitProfileIDs(ctx context.Context, q AdminQueryer, candidateIDs []string, meterKey, reason string) ([]string, error) {
	if len(candidateIDs) == 0 {
		return nil, nil
	}
	rows, err := q.Query(ctx, `
select u.id
from unnest($1::uuid[]) as u(id)
where exists (
  select 1 from billing.meter_ledger l
  where l.profile_id = u.id and l.meter_key = $2 and l.reason = $3 and l.delta < 0
)
and exists (
  select 1 from billing.meter_balances b
  where b.profile_id = u.id and b.meter_key = $2 and b.balance <= 0
)`, candidateIDs, meterKey, reason)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out = append(out, id)
	}
	return out, rows.Err()
}

// RunQuotaStats aggregates daily and 7-day sandbox run metrics across memberIDs.
type RunQuotaStats struct {
	RanToday  int
	RunsToday int
	HitLimit  int
	WeekIDs   []string
}

// QueryRunQuotaStats computes sandbox run debit counts and spent-out count for memberIDs.
func QueryRunQuotaStats(ctx context.Context, q AdminQueryer, memberIDs []string, meterKey, reason string, dayStart, weekStart time.Time) (RunQuotaStats, error) {
	var out RunQuotaStats
	if len(memberIDs) == 0 {
		return out, nil
	}
	err := q.QueryRow(ctx, `
with debits as (
  select l.profile_id, l.created_at
  from billing.meter_ledger l
  where l.profile_id = any($1::uuid[])
    and l.meter_key = $2 and l.reason = $3 and l.delta < 0
    and l.created_at >= $5
),
today as (
  select profile_id, count(*)::int as runs
  from debits
  where created_at >= $4
  group by profile_id
),
spent_out as (
  select b.profile_id
  from billing.meter_balances b
  join today t on t.profile_id = b.profile_id
  where b.meter_key = $2 and b.balance <= 0
),
week as (
  select distinct profile_id from debits
)
select
  (select count(*)::int from today),
  (select coalesce(sum(runs), 0)::int from today),
  (select count(*)::int from spent_out),
  coalesce((select array_agg(profile_id::text) from week), '{}'::text[])`,
		memberIDs, meterKey, reason, dayStart, weekStart).Scan(&out.RanToday, &out.RunsToday, &out.HitLimit, &out.WeekIDs)
	return out, err
}

// WalletActionSpend is spend aggregation for one priced meter action.
type WalletActionSpend struct {
	ActionKey string
	Calls     int
	Tokens    int
	Users     int
}

// WalletPeriodStats aggregates meter balances and ledger debits for a billing period.
type WalletPeriodStats struct {
	Wallets     int
	Spenders    int
	Low         int
	Critical    int
	Empty       int
	SpendTotal  int
	SpendMedian int
	SpendP90    int
	SpendMax    int
	SpenderIDs  []string
	ByAction    []WalletActionSpend
}

// QueryWalletPeriodStats computes wallet metrics across memberIDs for pricedActions.
func QueryWalletPeriodStats(ctx context.Context, q AdminQueryer, memberIDs []string, periodRef, meterKey string, lowThresh, critThresh int, pricedActions []string) (WalletPeriodStats, error) {
	var out WalletPeriodStats
	out.ByAction = []WalletActionSpend{}
	if len(memberIDs) == 0 {
		return out, nil
	}
	err := q.QueryRow(ctx, `
with wallets as (
  select b.profile_id, b.balance
  from billing.meter_balances b
  where b.profile_id = any($1::uuid[])
    and b.meter_key = $3 and b.period_ref = $2
),
debits as (
  select l.profile_id, l.reason, -l.delta as tokens
  from billing.meter_ledger l
  where l.profile_id = any($1::uuid[])
    and l.meter_key = $3 and l.period_ref = $2 and l.delta < 0
    and l.reason = any($6::text[])
),
per_profile as (
  select profile_id, sum(tokens)::int as spent
  from debits
  group by profile_id
)
select
  (select count(*)::int from wallets),
  (select count(*)::int from per_profile),
  (select count(*)::int from wallets where balance < $4),
  (select count(*)::int from wallets where balance < $5),
  (select count(*)::int from wallets where balance <= 0),
  (select coalesce(sum(spent), 0)::int from per_profile),
  (select coalesce(percentile_disc(0.5) within group (order by spent), 0)::int from per_profile),
  (select coalesce(percentile_disc(0.9) within group (order by spent), 0)::int from per_profile),
  (select coalesce(max(spent), 0)::int from per_profile),
  coalesce((select array_agg(profile_id::text) from per_profile), '{}'::text[])`,
		memberIDs, periodRef, meterKey, lowThresh, critThresh, pricedActions,
	).Scan(&out.Wallets, &out.Spenders, &out.Low, &out.Critical, &out.Empty,
		&out.SpendTotal, &out.SpendMedian, &out.SpendP90, &out.SpendMax, &out.SpenderIDs)
	if err != nil {
		return out, err
	}
	if len(pricedActions) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select l.reason, count(*)::int, coalesce(sum(-l.delta), 0)::int, count(distinct l.profile_id)::int
from billing.meter_ledger l
where l.profile_id = any($1::uuid[])
  and l.meter_key = $3 and l.period_ref = $2 and l.delta < 0
  and l.reason = any($4::text[])
group by l.reason
order by 3 desc, 1`, memberIDs, periodRef, meterKey, pricedActions)
	if err != nil {
		return out, err
	}
	defer rows.Close()
	for rows.Next() {
		var a WalletActionSpend
		if err := rows.Scan(&a.ActionKey, &a.Calls, &a.Tokens, &a.Users); err != nil {
			return out, err
		}
		out.ByAction = append(out.ByAction, a)
	}
	return out, rows.Err()
}
