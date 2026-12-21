package entitlement

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

const MaxMeterBalance = entitlementkit.MaxMeterBalance

var ErrMeterBalanceOverflow = errors.New("meter balance exceeds storage limit")

// ParseUUID returns a pgtype.UUID for billing SQL.
func ParseUUID(id string) (pgtype.UUID, error) {
	return database.ParseUUID(id)
}

func (e *Engine) Balance(ctx context.Context, profileID, meterKey string, initialGrant int) (int, error) {
	if e == nil || e.db == nil {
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
	if e == nil || e.db == nil {
		return nil, fmt.Errorf("engine unavailable")
	}
	pid, err := ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	out := make(map[string]int, len(initial))
	if len(initial) == 0 {
		return out, nil
	}
	keys := make([]string, 0, len(initial))
	for key := range initial {
		keys = append(keys, key)
	}
	rows, err := e.db.Pool().Query(ctx, `
select meter_key, balance from billing.meter_balances
where profile_id = $1 and meter_key = any($2::text[])`, pid, keys)
	if err != nil {
		return nil, err
	}
	for rows.Next() {
		var key string
		var balance int32
		if err := rows.Scan(&key, &balance); err != nil {
			rows.Close()
			return nil, err
		}
		out[key] = int(balance)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, err
	}
	var missing []string
	var grants []int32
	for _, key := range keys {
		if _, ok := out[key]; !ok {
			missing = append(missing, key)
			grants = append(grants, int32(initial[key]))
		}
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
	for _, key := range missing {
		out[key] = initial[key]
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
	if e == nil || e.db == nil {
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

// meterChargedAt is when the ledger first recorded the (reason, ref) debit: the
// created_at of the row that IS the idempotency key, so a replay reads the
// original charge's time and never its own. Call it on the spend's transaction
// once the debit has been applied or recognised, when that row must exist.
func meterChargedAt(
	ctx context.Context, tx pgx.Tx, pid pgtype.UUID, meterKey, reason, refID string,
) (time.Time, error) {
	var chargedAt time.Time
	err := tx.QueryRow(ctx, `
select created_at from billing.meter_ledger
where profile_id = $1 and meter_key = $2 and reason = $3 and ref_id = $4`,
		pid, meterKey, reason, refID).Scan(&chargedAt)
	return chargedAt.UTC(), err
}

func (e *Engine) Spend(ctx context.Context, profileID, meterKey string, amount int, reason, refID string) (SpendResult, error) {
	if amount <= 0 {
		amount = 1
	}
	initial := 0
	bal, ok, err := e.adjust(ctx, profileID, meterKey, -amount, reason, refID, "", initial)
	if err != nil {
		return SpendResult{}, err
	}
	return SpendResult{OK: ok, Balance: bal}, nil
}

type SpendReceipt = entitlementkit.SpendReceipt

// SpendWithReceipt pins an idempotent debit to its first ledger timestamp.
// Callers minting single-use tokens can return the same token on a retry.
func (e *Engine) SpendWithReceipt(ctx context.Context, profileID, meterKey string, amount int, reason, refID string) (SpendReceipt, error) {
	if e == nil || e.db == nil {
		return SpendReceipt{}, fmt.Errorf("engine unavailable")
	}
	if amount <= 0 {
		amount = 1
	}
	pid, err := ParseUUID(profileID)
	if err != nil {
		return SpendReceipt{}, err
	}
	tx, err := e.db.Pool().Begin(ctx)
	if err != nil {
		return SpendReceipt{}, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	balance, ok, applied, err := adjustOnTxWithGrantDetailed(
		ctx, tx, pid, meterKey, -amount, reason, refID, "", 0,
	)
	if err != nil {
		return SpendReceipt{}, err
	}
	receipt := SpendReceipt{OK: ok, Balance: balance}
	if ok {
		receipt.ChargedAt, err = meterChargedAt(ctx, tx, pid, meterKey, reason, refID)
		if err != nil {
			return SpendReceipt{}, err
		}
		receipt.Replayed = !applied
	}
	if err := tx.Commit(ctx); err != nil {
		return SpendReceipt{}, err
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
	if e == nil || e.db == nil {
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
