package entitlement

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// statement_timestamp, not now(): now() is when this transaction began, which
// can be before the grant that a concurrent spend wrote while it held the lock.
const activeTokenGrantSQL = `
select expires_at from billing.grants
where profile_id = $1 and source_kind = $2 and content_ref_type = $3 and content_ref_id = $4
  and revoked_at is null and starts_at <= statement_timestamp()
  and (expires_at is null or expires_at > statement_timestamp())
order by expires_at desc nulls first
limit 1`

// debitUnlockOnTx serializes concurrent unlock spends for one profile on its
// learn_tokens meter row lock and re-checks for an active grant inside that
// lock before debiting, preventing double-debits across UTC month rollovers.
func debitUnlockOnTx(
	ctx context.Context,
	tx pgx.Tx,
	pid pgtype.UUID,
	price TokenPrice,
	targetID, periodRef string,
	expires time.Time,
) (balance int, grantExpires time.Time, alreadyUnlocked, okSpend, applied bool, err error) {
	if _, err := tx.Exec(ctx, `
insert into billing.meter_balances (profile_id, meter_key, balance, period_ref, updated_at)
values ($1, $2, 0, '', now())
on conflict (profile_id, meter_key) do nothing`, pid, entitlementkit.MeterLearnTokens); err != nil {
		return 0, time.Time{}, false, false, false, err
	}
	var lockedBal int32
	if err := tx.QueryRow(ctx, `
select balance from billing.meter_balances
where profile_id = $1 and meter_key = $2
for update`, pid, entitlementkit.MeterLearnTokens).Scan(&lockedBal); err != nil {
		return 0, time.Time{}, false, false, false, err
	}
	var existingExp *time.Time
	grantErr := tx.QueryRow(ctx, activeTokenGrantSQL, pid, GrantToken, price.TargetKind, targetID).Scan(&existingExp)
	if grantErr == nil {
		var exp time.Time
		if existingExp != nil {
			exp = *existingExp
		}
		return int(lockedBal), exp, true, true, false, nil
	}
	if !errors.Is(grantErr, pgx.ErrNoRows) {
		return 0, time.Time{}, false, false, false, grantErr
	}

	refID := price.TargetKind + ":" + targetID + ":" + periodRef
	balance, okSpend, applied, err = adjustOnTxWithGrantDetailed(
		ctx, tx, pid, entitlementkit.MeterLearnTokens, -price.Cost, price.ActionKey, refID, periodRef, 0,
	)
	if err != nil || !okSpend {
		return balance, time.Time{}, false, okSpend, false, err
	}
	if !applied {
		var replayExp *time.Time
		err := tx.QueryRow(ctx, activeTokenGrantSQL, pid, GrantToken, price.TargetKind, targetID).Scan(&replayExp)
		if errors.Is(err, pgx.ErrNoRows) {
			return balance, time.Time{}, false, true, false, ErrTokenUnlockRevoked
		}
		if err != nil {
			return 0, time.Time{}, false, false, false, err
		}
		var exp time.Time
		if replayExp != nil {
			exp = *replayExp
		}
		return balance, exp, true, true, false, nil
	}
	if _, err := tx.Exec(ctx, `
insert into billing.grants
  (profile_id, source_kind, source_id, content_ref_type, content_ref_id, starts_at, expires_at)
values ($1, $2, $3, $4, $5, now(), $6)`,
		pid, GrantToken, price.ActionKey, price.TargetKind, targetID, expires); err != nil {
		return 0, time.Time{}, false, false, false, err
	}
	return balance, expires, false, true, true, nil
}
