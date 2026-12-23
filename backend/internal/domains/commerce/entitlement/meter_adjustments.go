package entitlement

import (
	"context"
	"errors"
	"fmt"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

func (e *Engine) GrantPeriod(ctx context.Context, profileID, meterKey string, target int, periodRef string) (bool, error) {
	if target == entitlementkit.Unlimited {
		return true, nil
	}
	return e.grantUpTo(ctx, profileID, meterKey, target, reasonPeriodGrant, periodRef)
}

// PeriodGrantRefs lists the period refs GrantPeriod already claimed for this
// meter that are refPrefix itself or extend it with ":<suffix>", whether or not
// those claims topped the balance up.
func (e *Engine) PeriodGrantRefs(ctx context.Context, profileID, meterKey, refPrefix string) ([]string, error) {
	if e == nil || !e.hasLedger {
		return nil, nil
	}
	pid, err := ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	rows, err := e.db.Pool().Query(ctx, `
select ref_id from billing.meter_ledger
where profile_id = $1 and meter_key = $2 and reason = $3
  and (ref_id = $4 or left(ref_id, length($4) + 1) = $4 || ':')`,
		pid, meterKey, reasonPeriodGrant, refPrefix)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[string])
}

// AdjustLearnTokens applies an operator correction to the learn-token wallet.
//
// The period ref is deliberately EMPTY. A spend is keyed to the month it
// happened in so the allowance accounting works; a correction is not part of
// that accounting — it reverses a charge, or extends goodwill — and stamping it
// with a period would let GrantPeriodRollover mistake it for an allowance
// already claimed and short the learner their next thousand.
//
// initialGrant is 0: the wallet is created by TokenStateFor claiming the
// period, and seeding one here would hand an allowance to an account the
// rollover ledger has no record of granting.
//
// sufficient is false only when a debit would take the balance below zero and
// was refused. It is true for an applied movement AND for an idempotent replay
// of one already on the ledger, so it does not mean "a new row was written".
func (e *Engine) AdjustLearnTokens(
	ctx context.Context, profileID string, delta int, reason, refID string,
) (balance int, sufficient bool, err error) {
	return e.adjust(ctx, profileID, entitlementkit.MeterLearnTokens, delta, reason, refID, "", 0)
}

// AdjustCredits applies delta to the job_applies meter (jobs/billing shim).
func (e *Engine) AdjustCredits(ctx context.Context, profileID string, delta int, reason, refID string, initialGrant int) (balance int, ok bool, err error) {
	return e.adjust(ctx, profileID, entitlementkit.MeterJobApplies, delta, reason, refID, "", initialGrant)
}

// AdjustCreditsWithAudit commits the ledger delta and its operator audit row as
// one transaction. The callback runs only for a newly applied delta, not an
// idempotent replay or an insufficient-balance rejection.
func (e *Engine) AdjustCreditsWithAudit(
	ctx context.Context,
	profileID string,
	delta int,
	reason, refID string,
	initialGrant int,
	audit func(context.Context, pgx.Tx, int) error,
) (balance int, ok bool, err error) {
	return e.adjustWithAudit(ctx, profileID, entitlementkit.MeterJobApplies, delta, reason, refID, initialGrant, audit)
}

// AdjustLearnTokensWithAudit is AdjustLearnTokens with its operator audit row
// written in the same transaction as the ledger movement. If the audit write
// fails the movement rolls back, so the wallet never changes without a record of
// who changed it; the callback runs only for a newly applied delta, so an
// idempotent replay or a rejected debit leaves no second record. sufficient
// has the same meaning as on AdjustLearnTokens.
//
// A replay is decided by refID within the reason's category (the text up to
// and including its first ':', e.g. "admin_adjust:"), not by the whole reason.
// The reason carries the operator's typed note, and the console keeps one
// Idempotency-Key while that note is reworded: matching on the full reason made
// a retried correction whose first response was lost land a second time.
func (e *Engine) AdjustLearnTokensWithAudit(
	ctx context.Context,
	profileID string,
	delta int,
	reason, refID string,
	auditFn func(context.Context, audit.Executor, int) error,
) (balance int, sufficient bool, err error) {
	var txAudit func(context.Context, pgx.Tx, int) error
	if auditFn != nil {
		txAudit = func(ctx context.Context, tx pgx.Tx, nextBalance int) error {
			return auditFn(ctx, tx, nextBalance)
		}
	}
	return e.adjustWithAuditReplay(ctx, profileID, entitlementkit.MeterLearnTokens, delta, reason, refID, 0, txAudit, true)
}

func (e *Engine) adjustWithAudit(
	ctx context.Context,
	profileID, meterKey string,
	delta int,
	reason, refID string,
	initialGrant int,
	audit func(context.Context, pgx.Tx, int) error,
) (balance int, ok bool, err error) {
	return e.adjustWithAuditReplay(ctx, profileID, meterKey, delta, reason, refID, initialGrant, audit, false)
}

// reasonCategory is the part of a ledger reason that names the kind of
// movement: everything up to and including the first ':'. A reason with no
// ':' is its own category.
func reasonCategory(reason string) (category string, prefix bool) {
	for i := 0; i < len(reason); i++ {
		if reason[i] == ':' {
			return reason[:i+1], true
		}
	}
	return reason, false
}

// lockedRefReplay locks the profile's balance row and reports whether refID
// has already moved this meter under reason's category. The lock is the one
// adjustOnTxWithGrantDetailed takes next, so two retries run in turn and the
// second one sees the first one's ledger row.
func lockedRefReplay(
	ctx context.Context, tx pgx.Tx, pid pgtype.UUID, meterKey, reason, refID string, initialGrant int,
) (balance int, replayed bool, err error) {
	if _, err := tx.Exec(ctx, `
insert into billing.meter_balances (profile_id, meter_key, balance, period_ref, updated_at)
values ($1, $2, $3, '', now())
on conflict (profile_id, meter_key) do nothing`, pid, meterKey, initialGrant); err != nil {
		return 0, false, err
	}
	var cur int32
	if err := tx.QueryRow(ctx, `
select balance from billing.meter_balances
	where profile_id = $1 and meter_key = $2
	for update`, pid, meterKey).Scan(&cur); err != nil {
		return 0, false, err
	}
	category, prefix := reasonCategory(reason)
	if err := tx.QueryRow(ctx, `
select exists (
  select 1 from billing.meter_ledger
  where profile_id = $1 and meter_key = $2 and ref_id = $3
    and (reason = $4 or ($5 and left(reason, length($4)) = $4))
)`, pid, meterKey, refID, category, prefix).Scan(&replayed); err != nil {
		return 0, false, err
	}
	return int(cur), replayed, nil
}

func (e *Engine) adjustWithAuditReplay(
	ctx context.Context,
	profileID, meterKey string,
	delta int,
	reason, refID string,
	initialGrant int,
	audit func(context.Context, pgx.Tx, int) error,
	replayByRef bool,
) (balance int, ok bool, err error) {
	if e == nil || !e.hasLedger {
		return 0, false, fmt.Errorf("engine unavailable")
	}
	pid, err := ParseUUID(profileID)
	if err != nil {
		return 0, false, err
	}
	tx, err := e.db.Pool().Begin(ctx)
	if err != nil {
		return 0, false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	if replayByRef && refID != "" {
		current, replayed, err := lockedRefReplay(ctx, tx, pid, meterKey, reason, refID, initialGrant)
		if err != nil {
			return 0, false, err
		}
		if replayed {
			return current, true, tx.Commit(ctx)
		}
	}
	balance, ok, applied, err := adjustOnTxWithGrantDetailed(
		ctx, tx, pid, meterKey, delta, reason, refID, "", initialGrant,
	)
	if err != nil {
		return 0, false, err
	}
	if applied && audit != nil {
		if err := audit(ctx, tx, balance); err != nil {
			return 0, false, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return 0, false, err
	}
	return balance, ok, nil
}

// GrantPeriodRollover credits allowance once per periodRef and keeps the
// unspent remainder, unlike GrantPeriod which tops up TO a target and so
// silently discards rollover.
//
// ceiling bounds accumulation (0 = uncapped): the delta is trimmed so the
// balance never exceeds it. A caller already at or over the ceiling still
// records a zero-delta ledger row, and that row is the point of this design —
// it marks the period as claimed. Without it, a capped user who then SPENT
// tokens would look under-granted on the next call and be credited a second
// time inside the same period.
func (e *Engine) GrantPeriodRollover(
	ctx context.Context, profileID, meterKey string, allowance, ceiling int, periodRef string,
) (granted int, err error) {
	if e == nil || !e.hasLedger {
		return 0, fmt.Errorf("engine unavailable")
	}
	if allowance <= 0 {
		return 0, nil
	}
	pid, err := ParseUUID(profileID)
	if err != nil {
		return 0, err
	}
	tx, err := e.db.Pool().Begin(ctx)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	if _, err := tx.Exec(ctx, `
insert into billing.meter_balances (profile_id, meter_key, balance, period_ref, updated_at)
values ($1, $2, 0, '', now())
on conflict (profile_id, meter_key) do nothing`, pid, meterKey); err != nil {
		return 0, err
	}

	var cur int32
	if err := tx.QueryRow(ctx, `
select balance from billing.meter_balances
where profile_id = $1 and meter_key = $2
for update`, pid, meterKey).Scan(&cur); err != nil {
		return 0, err
	}

	delta := rolloverDelta(int(cur), allowance, ceiling)

	var inserted bool
	err = tx.QueryRow(ctx, `
insert into billing.meter_ledger (profile_id, meter_key, delta, reason, ref_id, period_ref)
values ($1, $2, $3, $4, $5, $6)
on conflict (profile_id, meter_key, reason, ref_id) do nothing
returning true`, pid, meterKey, delta, reasonRolloverGrant, periodRef, periodRef).Scan(&inserted)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && !inserted) {
		// Already claimed for this period.
		if err := tx.Commit(ctx); err != nil {
			return 0, err
		}
		return 0, nil
	}
	if err != nil {
		return 0, err
	}
	if delta > 0 {
		if _, err := tx.Exec(ctx, `
update billing.meter_balances set balance = $3, period_ref = $4, updated_at = now()
where profile_id = $1 and meter_key = $2`, pid, meterKey, int(cur)+delta, periodRef); err != nil {
			return 0, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return 0, err
	}
	return delta, nil
}

// rolloverClaimedBalance reports, without locking or writing, whether
// GrantPeriodRollover already recorded periodRef's ledger row, plus the current
// balance. claimed=false means the caller must run GrantPeriodRollover; its
// ledger uniqueness still decides the race, so a stale "unclaimed" is harmless.
func rolloverClaimedBalance(
	ctx context.Context, q postgres.DBTX, pid pgtype.UUID, meterKey, periodRef string,
) (balance int, claimed bool, err error) {
	var cur int32
	err = q.QueryRow(ctx, `
select
  coalesce((select balance from billing.meter_balances
            where profile_id = $1 and meter_key = $2), 0),
  exists (select 1 from billing.meter_ledger
          where profile_id = $1 and meter_key = $2 and reason = $3 and ref_id = $4)`,
		pid, meterKey, reasonRolloverGrant, periodRef).Scan(&cur, &claimed)
	if err != nil {
		return 0, false, err
	}
	return int(cur), claimed, nil
}

// rolloverDelta is what a rollover period credits: the full allowance, trimmed
// to the accumulation ceiling. A balance already at or over the ceiling earns
// nothing, and never a negative correction — tokens are already banked and
// clawing them back is not what a cap means.
func rolloverDelta(current, allowance, ceiling int) int {
	delta := allowance
	if ceiling > 0 {
		if headroom := ceiling - current; headroom < delta {
			delta = headroom
		}
	}
	if maxHeadroom := int(int64(MaxMeterBalance) - int64(current)); maxHeadroom < delta {
		delta = maxHeadroom
	}
	if delta < 0 {
		return 0
	}
	return delta
}

// allowanceClaimReasons are the ledger reasons that credit a plan's period
// allowance. Every other credit — a purchase, an admin grant, a refunded spend —
// was paid for or given on purpose, and a period claim never trims it.
var allowanceClaimReasons = []string{reasonPeriodGrant, "monthly_grant", reasonRolloverGrant}

// protectedCreditSQL is the net of every ledger ref holding a non-allowance
// credit, for profile $1, meter $2 and allowanceClaimReasons $3. Spends name no
// source, so it is an upper bound: what a claim must leave alone.
const protectedCreditSQL = `
select coalesce(sum(l.delta), 0)::bigint from billing.meter_ledger l
where l.profile_id = $1 and l.meter_key = $2 and l.reason <> all($3::text[])
  and l.ref_id in (
    select c.ref_id from billing.meter_ledger c
    where c.profile_id = $1 and c.meter_key = $2 and c.delta > 0
      and c.reason <> all($3::text[]))`

func protectedCredit(ctx context.Context, tx pgx.Tx, pid pgtype.UUID, meterKey string) (int, error) {
	var net int64
	err := tx.QueryRow(ctx, protectedCreditSQL, pid, meterKey, allowanceClaimReasons).Scan(&net)
	return int(max(net, 0)), err
}

// grantUpTo tops a meter up to target inside one locked transaction so concurrent
// webhook/admin callers cannot both observe a low balance and over-grant.
//
// The period is claimed by its ledger row even when no top-up is needed: a
// caller already at or above target records a zero-delta row. Without it, a
// full balance that was then spent would look under-granted on the next call
// and be topped up a second time inside the same period.
//
// A new period's claim also brings allowance carried over from a larger plan
// down to target, never touching purchased or granted credits.
func (e *Engine) grantUpTo(ctx context.Context, profileID, meterKey string, target int, reason, periodRef string) (bool, error) {
	if e == nil || !e.hasLedger {
		return false, fmt.Errorf("engine unavailable")
	}
	pid, err := ParseUUID(profileID)
	if err != nil {
		return false, err
	}
	tx, err := e.db.Pool().Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	if _, err := tx.Exec(ctx, `
insert into billing.meter_balances (profile_id, meter_key, balance, period_ref, updated_at)
values ($1, $2, 0, '', now())
on conflict (profile_id, meter_key) do nothing`, pid, meterKey); err != nil {
		return false, err
	}

	var cur int32
	if err := tx.QueryRow(ctx, `
select balance from billing.meter_balances
where profile_id = $1 and meter_key = $2
for update`, pid, meterKey).Scan(&cur); err != nil {
		return false, err
	}
	delta := max(target-int(cur), 0)
	if int(cur) > target {
		protected, err := protectedCredit(ctx, tx, pid, meterKey)
		if err != nil {
			return false, err
		}
		if funded := int(cur) - min(protected, int(cur)); funded > target {
			delta = target - funded
		}
	}

	var inserted bool
	err = tx.QueryRow(ctx, `
insert into billing.meter_ledger (profile_id, meter_key, delta, reason, ref_id, period_ref)
values ($1, $2, $3, $4, $5, $6)
on conflict (profile_id, meter_key, reason, ref_id) do nothing
returning true`, pid, meterKey, delta, reason, periodRef, periodRef).Scan(&inserted)
	claimedBefore := errors.Is(err, pgx.ErrNoRows) || (err == nil && !inserted)
	if err != nil && !claimedBefore {
		return false, err
	}
	if !claimedBefore && delta != 0 {
		if _, err := tx.Exec(ctx, `
update billing.meter_balances set balance = $3, updated_at = now()
where profile_id = $1 and meter_key = $2`, pid, meterKey, int(cur)+delta); err != nil {
			return false, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return false, err
	}
	return !claimedBefore && delta > 0, nil
}

// GetCreditBalance returns the job_applies balance, seeding initialGrant when empty.
func (e *Engine) GetCreditBalance(ctx context.Context, profileID string, initialGrant int) (int, error) {
	return e.Balance(ctx, profileID, entitlementkit.MeterJobApplies, initialGrant)
}

func (e *Engine) ListLedger(ctx context.Context, profileID, meterKey string, limit int) ([]LedgerEntry, error) {
	if e == nil || !e.hasLedger {
		return nil, fmt.Errorf("engine unavailable")
	}
	if limit <= 0 {
		limit = 50
	}
	pid, err := ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	return meterLedger(ctx, e.db.Pool(), pid, meterKey, limit)
}

// LedgerRead is ListLedger as one read of a batch.
func (e *Engine) LedgerRead(ctx context.Context, profileID, meterKey string, limit int, ledger *[]LedgerEntry) database.Read {
	return func(q postgres.DBTX) error {
		pid, err := ParseUUID(profileID)
		if err != nil {
			return err
		}
		*ledger, err = meterLedger(ctx, q, pid, meterKey, limit)
		return err
	}
}

func meterLedger(ctx context.Context, q postgres.DBTX, pid pgtype.UUID, meterKey string, limit int) ([]LedgerEntry, error) {
	rows, err := q.Query(ctx, `
select id, delta, reason, ref_id, period_ref, created_at
from billing.meter_ledger
where profile_id = $1 and meter_key = $2
order by created_at desc
limit $3`, pid, meterKey, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]LedgerEntry, 0)
	for rows.Next() {
		var row LedgerEntry
		if err := rows.Scan(&row.ID, &row.Delta, &row.Reason, &row.RefID, &row.PeriodRef, &row.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, row)
	}
	return out, rows.Err()
}
