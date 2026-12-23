package entitlement

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
)

const MaxMeterBalance = entitlementkit.MaxMeterBalance

var ErrMeterBalanceOverflow = errors.New("meter balance exceeds storage limit")

// ParseUUID returns a pgtype.UUID for billing SQL.
func ParseUUID(id string) (pgtype.UUID, error) {
	return database.ParseUUID(id)
}

func (e *Engine) Balance(ctx context.Context, profileID, meterKey string, initialGrant int) (int, error) {
	if e == nil || !e.hasLedger {
		return 0, fmt.Errorf("engine unavailable")
	}
	pid, err := ParseUUID(profileID)
	if err != nil {
		return 0, err
	}
	var balance int32
	err = e.db.Pool().QueryRow(ctx, `
select balance from billing.meter_balances where profile_id = $1 and meter_key = $2`, pid, meterKey).Scan(&balance)
	if database.IsNoRows(err) {
		if err := e.ensureBalance(ctx, profileID, meterKey, initialGrant); err != nil {
			return 0, err
		}
		return initialGrant, nil
	}
	if err != nil {
		return 0, err
	}
	return int(balance), nil
}

// Balances is Balance for several meters in one read: initial maps each wanted
// meter key to the grant a missing row starts with. Missing rows are created
// in one batched insert and reported at their initial grant, as Balance does.
func (e *Engine) Balances(ctx context.Context, profileID string, initial map[string]int) (map[string]int, error) {
	if e == nil || !e.hasLedger {
		return nil, fmt.Errorf("engine unavailable")
	}
	pid, err := ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	if len(initial) == 0 {
		return map[string]int{}, nil
	}
	keys := make([]string, 0, len(initial))
	for key := range initial {
		keys = append(keys, key)
	}
	read, err := meterBalances(ctx, e.db.Pool(), pid, keys)
	if err != nil {
		return nil, err
	}
	return e.openMissingBalances(ctx, pid, read, initial)
}

// meterBalances reads the balances that exist; a meter with no row is left out.
func meterBalances(ctx context.Context, q postgres.DBTX, pid pgtype.UUID, meterKeys []string) (map[string]int, error) {
	rows, err := q.Query(ctx, `
select meter_key, balance from billing.meter_balances
where profile_id = $1 and meter_key = any($2::text[])`, pid, meterKeys)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make(map[string]int, len(meterKeys))
	for rows.Next() {
		var key string
		var balance int32
		if err := rows.Scan(&key, &balance); err != nil {
			return nil, err
		}
		out[key] = int(balance)
	}
	return out, rows.Err()
}

// openMissingBalances reports each meter in initial from read, creating the
// rows read did not find at their initial grant.
func (e *Engine) openMissingBalances(ctx context.Context, pid pgtype.UUID, read, initial map[string]int) (map[string]int, error) {
	out := make(map[string]int, len(initial))
	var missing []string
	var grants []int32
	for key, grant := range initial {
		balance, ok := read[key]
		if !ok {
			missing = append(missing, key)
			grants = append(grants, int32(grant))
			balance = grant
		}
		out[key] = balance
	}
	if len(missing) == 0 {
		return out, nil
	}
	if _, err := e.db.Pool().Exec(ctx, `
insert into billing.meter_balances (profile_id, meter_key, balance, period_ref, updated_at)
select $1, k.meter_key, k.initial_balance, '', now()
from unnest($2::text[], $3::int[]) as k(meter_key, initial_balance)
on conflict (profile_id, meter_key) do nothing`, pid, missing, grants); err != nil {
		return nil, err
	}
	return out, nil
}

func (e *Engine) ensureBalance(ctx context.Context, profileID, meterKey string, initialGrant int) error {
	pid, err := ParseUUID(profileID)
	if err != nil {
		return err
	}
	_, err = e.db.Pool().Exec(ctx, `
insert into billing.meter_balances (profile_id, meter_key, balance, period_ref, updated_at)
values ($1, $2, $3, '', now())
on conflict (profile_id, meter_key) do nothing`, pid, meterKey, initialGrant)
	return err
}

func (e *Engine) adjust(ctx context.Context, profileID, meterKey string, delta int, reason, refID, periodRef string, initialGrant int) (balance int, ok bool, err error) {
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

	bal, ok, err := adjustOnTxWithGrant(ctx, tx, pid, meterKey, delta, reason, refID, periodRef, initialGrant)
	if err != nil {
		return 0, false, err
	}
	if err := tx.Commit(ctx); err != nil {
		return 0, false, err
	}
	return bal, ok, nil
}

// adjustOnTx applies a meter delta on an open transaction (used by FulfillOffer).
func adjustOnTx(ctx context.Context, tx pgx.Tx, pid pgtype.UUID, meterKey string, delta int, reason, refID, periodRef string) error {
	_, _, err := adjustOnTxWithGrant(ctx, tx, pid, meterKey, delta, reason, refID, periodRef, 0)
	return err
}

func adjustOnTxWithGrant(ctx context.Context, tx pgx.Tx, pid pgtype.UUID, meterKey string, delta int, reason, refID, periodRef string, initialGrant int) (balance int, ok bool, err error) {
	bal, ok, _, err := adjustOnTxWithGrantDetailed(
		ctx, tx, pid, meterKey, delta, reason, refID, periodRef, initialGrant,
	)
	return bal, ok, err
}

func adjustOnTxWithGrantDetailed(ctx context.Context, tx pgx.Tx, pid pgtype.UUID, meterKey string, delta int, reason, refID, periodRef string, initialGrant int) (balance int, ok bool, applied bool, err error) {
	if _, err := tx.Exec(ctx, `
insert into billing.meter_balances (profile_id, meter_key, balance, period_ref, updated_at)
values ($1, $2, $3, '', now())
on conflict (profile_id, meter_key) do nothing`, pid, meterKey, initialGrant); err != nil {
		return 0, false, false, err
	}

	var cur int32
	err = tx.QueryRow(ctx, `
select balance from billing.meter_balances
	where profile_id = $1 and meter_key = $2
	for update`, pid, meterKey).Scan(&cur)
	if err != nil {
		return 0, false, false, err
	}
	var alreadyMetered bool
	if err := tx.QueryRow(ctx, `
select exists (
  select 1 from billing.meter_ledger
  where profile_id = $1 and meter_key = $2 and reason = $3 and ref_id = $4
)`, pid, meterKey, reason, refID).Scan(&alreadyMetered); err != nil {
		return 0, false, false, err
	}
	if alreadyMetered {
		return int(cur), true, false, nil
	}

	if delta < 0 && int(cur)+delta < 0 {
		return int(cur), false, false, nil
	}
	if int64(delta) > int64(MaxMeterBalance)-int64(cur) {
		return int(cur), false, false, ErrMeterBalanceOverflow
	}

	var inserted bool
	err = tx.QueryRow(ctx, `
insert into billing.meter_ledger (profile_id, meter_key, delta, reason, ref_id, period_ref)
values ($1, $2, $3, $4, $5, $6)
on conflict (profile_id, meter_key, reason, ref_id) do nothing
returning true`, pid, meterKey, delta, reason, refID, periodRef).Scan(&inserted)
	// Both branches below mean "this (reason, ref_id) was already metered".
	replayedDuringInsert := errors.Is(err, pgx.ErrNoRows)
	if err != nil && !replayedDuringInsert {
		return 0, false, false, err
	}
	if replayedDuringInsert || !inserted {
		var existing int32
		if err := tx.QueryRow(ctx, `
select balance from billing.meter_balances where profile_id = $1 and meter_key = $2`,
			pid, meterKey).Scan(&existing); err != nil {
			return 0, false, false, err
		}
		return int(existing), true, false, nil
	}

	newBal := int(cur) + delta
	if _, err := tx.Exec(ctx, `
update billing.meter_balances set balance = $3, updated_at = now()
where profile_id = $1 and meter_key = $2`, pid, meterKey, newBal); err != nil {
		return 0, false, false, err
	}
	return newBal, true, true, nil
}

func (e *Engine) Spend(ctx context.Context, profileID, meterKey string, amount int, reason, refID string) (SpendResult, error) {
	if amount <= 0 {
		amount = 1
	}
	receipt, err := e.SpendWithReceipt(ctx, profileID, meterKey, amount, reason, refID)
	if err != nil {
		return SpendResult{}, err
	}
	return SpendResult{OK: receipt.OK, Balance: receipt.Balance}, nil
}

type SpendReceipt = entitlementkit.SpendReceipt

// SpendWithReceipt pins an idempotent debit to its first ledger timestamp.
// Callers minting single-use tokens can return the same token on a retry.
func (e *Engine) SpendWithReceipt(ctx context.Context, profileID, meterKey string, amount int, reason, refID string) (SpendReceipt, error) {
	if e == nil || !e.hasLedger {
		return SpendReceipt{}, fmt.Errorf("engine unavailable")
	}
	if amount <= 0 {
		amount = 1
	}
	pid, err := ParseUUID(profileID)
	if err != nil {
		return SpendReceipt{}, err
	}
	return e.debit(ctx, pid, meterKey, amount, reason, refID, "")
}

const (
	ensureMeterRowSQL = `
insert into billing.meter_balances (profile_id, meter_key, balance, period_ref, updated_at)
values ($1, $2, 0, '', now())
on conflict (profile_id, meter_key) do nothing`

	lockMeterRowSQL = `
select balance from billing.meter_balances
where profile_id = $1 and meter_key = $2
for update`
)

// queueMeterLock takes the balance row every ledger write takes first, creating
// it if the meter has none. Statements queued after it start once the lock is
// held, so they see everything its previous holder committed.
func queueMeterLock(batch *pgx.Batch, pid pgtype.UUID, meterKey string) {
	batch.Queue(ensureMeterRowSQL, pid, meterKey)
	batch.Queue(lockMeterRowSQL, pid, meterKey)
}

// debit takes amount off the meter once per (reason, refID), in one round trip
// and one transaction: lock, charge if the balance covers it and the ref is
// new, read back. OK is false, with nothing charged, when it does not cover it.
func (e *Engine) debit(ctx context.Context, pid pgtype.UUID, meterKey string, amount int, reason, refID, periodRef string) (SpendReceipt, error) {
	batch := &pgx.Batch{}
	queueMeterLock(batch, pid, meterKey)
	charged := false
	batch.Queue(`
with charge as (
  insert into billing.meter_ledger (profile_id, meter_key, delta, reason, ref_id, period_ref)
  select $1, $2, -$3::int, $4, $5, $6
  where (select balance from billing.meter_balances where profile_id = $1 and meter_key = $2) >= $7::bigint
  on conflict (profile_id, meter_key, reason, ref_id) do nothing
  returning delta
)
update billing.meter_balances b set balance = b.balance + charge.delta, updated_at = now()
from charge where b.profile_id = $1 and b.meter_key = $2`,
		pid, meterKey, min(amount, MaxMeterBalance), reason, refID, periodRef, amount,
	).Exec(func(tag pgconn.CommandTag) error {
		charged = tag.RowsAffected() > 0
		return nil
	})
	var (
		balance   int32
		chargedAt *time.Time
	)
	batch.Queue(`
select b.balance, l.created_at
from billing.meter_balances b
left join billing.meter_ledger l
  on l.profile_id = b.profile_id and l.meter_key = b.meter_key and l.reason = $3 and l.ref_id = $4
where b.profile_id = $1 and b.meter_key = $2`, pid, meterKey, reason, refID,
	).QueryRow(func(row pgx.Row) error { return row.Scan(&balance, &chargedAt) })
	if err := e.db.Pool().SendBatch(ctx, batch).Close(); err != nil {
		return SpendReceipt{}, err
	}
	receipt := SpendReceipt{Balance: int(balance)}
	if chargedAt != nil {
		// The created_at of the row that IS the idempotency key, so a replay
		// reads the original charge's time and never its own.
		receipt.OK, receipt.ChargedAt, receipt.Replayed = true, chargedAt.UTC(), !charged
	}
	return receipt, nil
}

// MeterChargedAt reports when a (reason, ref) debit first landed on the
// ledger, so a surface that mints something time-boxed against an idempotent
// spend (a run token) can pin every retry to the first charge instead of
// handing out a fresh window per replay. A ref spent through SpendAllowance
// carries a "@period" suffix; both spellings are matched. ok is false when the
// ref was never metered.
func (e *Engine) MeterChargedAt(ctx context.Context, profileID, meterKey, reason, refID string) (chargedAt time.Time, ok bool, err error) {
	if e == nil || !e.hasLedger {
		return time.Time{}, false, nil
	}
	pid, err := ParseUUID(profileID)
	if err != nil {
		return time.Time{}, false, err
	}
	var at pgtype.Timestamptz
	err = e.db.Pool().QueryRow(ctx, `
select created_at from billing.meter_ledger
where profile_id = $1 and meter_key = $2 and reason = $3
  and (ref_id = $4 or ref_id like $4 || '@%')
order by created_at asc
limit 1`, pid, meterKey, reason, refID).Scan(&at)
	if database.IsNoRows(err) {
		return time.Time{}, false, nil
	}
	if err != nil {
		return time.Time{}, false, err
	}
	return at.Time, at.Valid, nil
}

func (e *Engine) Refund(ctx context.Context, profileID, meterKey string, amount int, reason, refID string) (int, error) {
	if amount <= 0 {
		amount = 1
	}
	bal, _, err := e.adjust(ctx, profileID, meterKey, amount, reason, refID, "", 0)
	return bal, err
}

const reasonPeriodGrant = "period_grant"
