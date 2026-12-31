package entitlement

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// expiredMeterGrant is an admin meter grant past its expires_at whose credit
// has not been taken back.
type expiredMeterGrant struct{ id, meterKey string }

func expiredAdminMeterGrants(ctx context.Context, q database.DBTX, pid pgtype.UUID, meterKeys []string) ([]expiredMeterGrant, error) {
	rows, err := q.Query(ctx, `
select g.id::text, g.entitlement_key from billing.grants g
where g.profile_id = $1 and g.entitlement_key = any($2::text[]) and g.source_kind = $3
  and g.revoked_at is null and g.expires_at <= now()
  and exists (
    select 1 from billing.meter_ledger l
    where l.profile_id = g.profile_id and l.meter_key = g.entitlement_key
      and l.reason = 'admin_grant' and l.ref_id = 'admin-grant:' || g.id::text and l.delta > 0)
  and not exists (
    select 1 from billing.meter_ledger l
    where l.profile_id = g.profile_id and l.meter_key = g.entitlement_key
      and l.reason = 'admin_grant_revoke' and l.ref_id = 'admin-grant:' || g.id::text)`,
		pid, meterKeys, GrantAdmin)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (expiredMeterGrant, error) {
		var g expiredMeterGrant
		err := row.Scan(&g.id, &g.meterKey)
		return g, err
	})
}

// reverseExpiredAdminMeterGrants takes back, once, what is left of each expired
// grant: the reversal a revoke makes, which the grant row's expiry alone never
// did. The allowance paths run it before they claim or spend, so an expired
// credit is never spent.
func (e *Engine) reverseExpiredAdminMeterGrants(ctx context.Context, pid pgtype.UUID, expired []expiredMeterGrant) error {
	for _, g := range expired {
		if err := e.reverseExpiredAdminMeterGrant(ctx, pid, g.meterKey, g.id); err != nil {
			return err
		}
	}
	return nil
}

func (e *Engine) reverseExpiredAdminMeterGrant(ctx context.Context, pid pgtype.UUID, meterKey, grantID string) error {
	tx, err := e.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	// Locked so a concurrent revoke and this reversal run in turn; the
	// reversal's own ledger ref makes the loser a no-op.
	var locked int
	err = tx.QueryRow(ctx, `
select 1 from billing.grants where id = $1::uuid and revoked_at is null for update`, grantID).Scan(&locked)
	if database.IsNoRows(err) {
		return nil
	}
	if err != nil {
		return err
	}
	if _, err := reverseAdminMeterGrantTx(ctx, tx, pid, lockedAdminGrant{
		ID: grantID, EntitlementKey: meterKey, EntitlementKind: "meter", UnspentOnly: true,
	}); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func reverseAdminMeterGrantTx(
	ctx context.Context,
	tx pgx.Tx,
	pid pgtype.UUID,
	grant lockedAdminGrant,
) (int, error) {
	if grant.EntitlementKind != "meter" {
		return 0, nil
	}
	ref := adminGrantOperationRef(grant.ID)
	var granted int32
	if err := tx.QueryRow(ctx, `
select coalesce(sum(delta) filter (where delta > 0), 0)::int
from billing.meter_ledger
where profile_id = $1 and meter_key = $2 and reason = 'admin_grant' and ref_id = $3`,
		pid, grant.EntitlementKey, ref).Scan(&granted); err != nil {
		return 0, err
	}
	if granted <= 0 {
		return 0, ErrAdminGrantLegacyMeter
	}
	var alreadyReversed bool
	if err := tx.QueryRow(ctx, `
select exists (
  select 1 from billing.meter_ledger
  where profile_id = $1 and meter_key = $2
    and reason = 'admin_grant_revoke' and ref_id = $3
)`, pid, grant.EntitlementKey, ref).Scan(&alreadyReversed); err != nil {
		return 0, err
	}
	if alreadyReversed {
		return 0, nil
	}
	var balance int32
	if err := tx.QueryRow(ctx, `
select balance from billing.meter_balances
where profile_id = $1 and meter_key = $2
for update`, pid, grant.EntitlementKey).Scan(&balance); err != nil {
		return 0, err
	}
	clawback := int(granted)
	if grant.UnspentOnly {
		// FIFO debit attribution across overlapping grants: debits after this
		// grant consume unspent credits that existed before it first (adjusted
		// for non-spend debits that removed earlier credits, never revokes of
		// credits added after this grant).
		var spent int64
		if err := tx.QueryRow(ctx, `
with grant_row as (
  select c.id
  from billing.meter_ledger c
  where c.profile_id = $1 and c.meter_key = $2
    and c.reason = 'admin_grant' and c.ref_id = $3 and c.delta > 0
  order by c.id
  limit 1
),
totals as (
  select
    greatest(coalesce((
      select sum(l.delta)::bigint
      from billing.meter_ledger l
      where l.profile_id = $1 and l.meter_key = $2 and l.id < g.id
    ), 0), 0) as prior_balance,
    coalesce((
      select -sum(l.delta)::bigint
      from billing.meter_ledger l
      where l.profile_id = $1 and l.meter_key = $2 and l.id > g.id
        and l.delta < 0
        and l.reason = any($4::text[])
        and not (
          l.reason in ('admin_grant_revoke', 'refund', 'dispute')
          and exists (
            select 1 from billing.meter_ledger cg
            where cg.profile_id = $1 and cg.meter_key = $2
              and cg.delta > 0 and cg.ref_id = l.ref_id and cg.id > g.id
          )
        )
    ), 0) as prior_non_spend,
    coalesce((
      select -sum(l.delta)::bigint
      from billing.meter_ledger l
      where l.profile_id = $1 and l.meter_key = $2 and l.id > g.id
        and l.delta < 0
        and l.reason <> all($4::text[])
    ), 0) as spend_after
  from grant_row g
)
select greatest(spend_after - greatest(prior_balance - prior_non_spend, 0), 0)::bigint
from totals`,
			pid, grant.EntitlementKey, ref, nonSpendDebitReasons).Scan(&spent); err != nil {
			return 0, err
		}
		clawback = int(max(int64(granted)-spent, 0))
	}
	if clawback > int(balance) {
		clawback = int(balance)
	}
	if clawback < 0 {
		clawback = 0
	}
	_, ok, err := adjustOnTxWithGrant(ctx, tx, pid, grant.EntitlementKey, -clawback,
		"admin_grant_revoke", ref, "", 0)
	if err != nil {
		return 0, err
	}
	if !ok {
		return 0, fmt.Errorf("meter reversal would make balance negative")
	}
	return clawback, nil
}
