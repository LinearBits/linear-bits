package entitlement

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/shared/telemetry"
	"github.com/jackc/pgx/v5"
)

// Ledger reasons for the learn_tokens meter. Spends use the action key itself
// as the reason, so the ledger reads as a list of what the tokens bought.
const reasonRolloverGrant = "monthly_rollover_grant"

// tokenUnlockMinWindow floors how long a token-funded unlock lasts. Unlocks
// otherwise expire with the token period, and without a floor a token spent
// late on the last day of the month would buy minutes of access. Set to 0 for
// strict end-of-period expiry.
const tokenUnlockMinWindow = 72 * time.Hour

var (
	// ErrTokenActionUnknown means no ACTIVE billing.token_prices row matches.
	// Deactivating a row is how an operator turns a token surface off, so this
	// is an ordinary answer rather than a misconfiguration.
	ErrTokenActionUnknown = errors.New("token action unavailable")
	// ErrInsufficientTokens means the balance would go negative.
	ErrInsufficientTokens = errors.New("insufficient tokens")
	// ErrTokenActionNotUnlock means an unlock spend named a consumable action
	// (target kind 'run'), or a consumable spend named an unlock action. Always
	// a programming error, never a viewer's doing.
	ErrTokenActionNotUnlock     = errors.New("token action is not an unlock")
	ErrTokenActionNotUsage      = errors.New("token action is not a consumable")
	ErrTokenPriceChanged        = errors.New("token price changed")
	ErrTokenExpectedCostInvalid = errors.New("expected_cost must be a non-negative integer")
	// ErrTokenUnlockRevoked means this period's unlock was paid for but its
	// grant has since been revoked (by an operator or a refund), so the
	// target stays closed until the next period.
	ErrTokenUnlockRevoked = errors.New("token unlock revoked")
)

// TokenPeriodRef is the ledger period key for the calendar month containing
// now, in UTC. Grants are claimed once per key.
func TokenPeriodRef(now time.Time) string {
	return "month:" + now.UTC().Format("2006-01")
}

// TokenPeriodEnd is the first instant of the next UTC month.
func TokenPeriodEnd(now time.Time) time.Time {
	utc := now.UTC()
	return time.Date(utc.Year(), utc.Month(), 1, 0, 0, 0, 0, time.UTC).AddDate(0, 1, 0)
}

// TokenUnlockExpiry is when an unlock bought at now stops granting access.
func TokenUnlockExpiry(now time.Time) time.Time {
	expires := TokenPeriodEnd(now)
	if floor := now.UTC().Add(tokenUnlockMinWindow); floor.After(expires) {
		return floor
	}
	return expires
}

// TokenState is the account's token standing for one period.
type TokenState struct {
	Balance   int       `json:"balance"`
	Allowance int       `json:"allowance"`
	Cap       int       `json:"cap"`
	Unlimited bool      `json:"unlimited"`
	PeriodRef string    `json:"period_ref"`
	PeriodEnd time.Time `json:"period_end"`
}

// TokenUnlock is one live token-funded unlock.
type TokenUnlock struct {
	ActionKey  string    `json:"action_key"`
	TargetKind string    `json:"target_kind"`
	TargetID   string    `json:"target_id"`
	ExpiresAt  time.Time `json:"expires_at"`
}

// TokenSpendResult reports the outcome of a spend attempt.
type TokenSpendResult struct {
	Cost    int `json:"cost"`
	Balance int `json:"balance"`
	// Allowance is the resolved monthly grant. Carried so a wallet notice can
	// say "low" against the real number instead of a hard-coded 1,000.
	Allowance       int       `json:"-"`
	Unlimited       bool      `json:"unlimited"`
	AlreadyUnlocked bool      `json:"already_unlocked"`
	ExpiresAt       time.Time `json:"expires_at,omitempty"`
	// PeriodEnd is when the next allowance lands. Carried on every result (not
	// only the unlimited/insufficient ones) so a caller that just watched the
	// balance land on zero can say when it refills without a second query.
	PeriodEnd time.Time `json:"-"`
	// ChargedAt is when the ledger first recorded this attempt's debit, read back
	// from the row that is the idempotency key. A replay therefore reports the
	// ORIGINAL charge's time, which is what lets a caller hold everything it
	// issues for one attempt to one window. Zero when nothing was debited.
	ChargedAt time.Time `json:"-"`
}

// tokenAllowance reads the resolved monthly allowance and its accumulation
// ceiling. A resolved limit of Unlimited short-circuits every token path.
func (e *Engine) tokenAllowance(ctx context.Context, res *entitlementkit.Resolved) (allowance, ceiling int, unlimited bool) {
	limit := res.MeterLimit(entitlementkit.MeterLearnTokens)
	if limit == entitlementkit.Unlimited {
		return 0, 0, true
	}
	if limit <= 0 {
		return 0, 0, false
	}
	periods := 0
	if def, ok := e.Registry.Entitlement(ctx, entitlementkit.MeterLearnTokens); ok {
		periods = def.RolloverCapPeriods
	}
	if periods > 0 {
		ceiling = limit * periods
	}
	return limit, ceiling, false
}

// TokenStateFor returns the account's token standing, claiming the current
// period's allowance first.
//
// The grant is lazy rather than scheduled, matching how the AI meter tops up
// its daily quota: the first read or spend of a period is what credits it, so
// there is no cron to fall behind and no allowance owed to an account that
// never comes back.
func (e *Engine) TokenStateFor(ctx context.Context, opts entitlementkit.ResolveOptions) (TokenState, error) {
	if e == nil || e.Registry == nil {
		return TokenState{}, fmt.Errorf("entitlement engine unavailable")
	}
	now := time.Now().UTC()
	state := TokenState{PeriodRef: TokenPeriodRef(now), PeriodEnd: TokenPeriodEnd(now)}
	if entitlementkit.Bypass(opts) {
		state.Unlimited = true
		return state, nil
	}
	res, err := e.Resolve(ctx, opts)
	if err != nil {
		return TokenState{}, err
	}
	allowance, ceiling, unlimited := e.tokenAllowance(ctx, res)
	state.Unlimited = unlimited
	if unlimited {
		return state, nil
	}
	state.Allowance = allowance
	state.Cap = ceiling
	if strings.TrimSpace(opts.ProfileID) == "" {
		return state, nil
	}
	// The wallet never goes through ClaimAllowance, so take back expired admin
	// credits here: both spend paths read this state before debiting.
	if e.db != nil {
		if pid, perr := ParseUUID(opts.ProfileID); perr == nil {
			if err := e.reverseExpiredAdminMeterGrants(ctx, pid, entitlementkit.MeterLearnTokens); err != nil {
				return TokenState{}, err
			}
		}
	}
	if allowance <= 0 {
		// No allowance to claim, but the wallet can still hold tokens: rolled
		// over before an operator set the plan's allowance to 0, or credited by
		// support. Spends debit that real balance, so reporting 0 here showed an
		// empty wallet that still paid, and support crediting it saw no change.
		if e.db == nil {
			return state, nil
		}
		balance, _, err := e.rolloverClaimedBalance(ctx, opts.ProfileID, entitlementkit.MeterLearnTokens, state.PeriodRef)
		if err != nil {
			return TokenState{}, err
		}
		state.Balance = balance
		return state, nil
	}
	// The grant changes once a period, so the common read is answered from a
	// read-only probe and only an unclaimed period opens the write transaction.
	balance, claimed, err := e.rolloverClaimedBalance(ctx, opts.ProfileID, entitlementkit.MeterLearnTokens, state.PeriodRef)
	if err != nil {
		return TokenState{}, err
	}
	if claimed {
		state.Balance = balance
		return state, nil
	}
	if _, err := e.GrantPeriodRollover(
		ctx, opts.ProfileID, entitlementkit.MeterLearnTokens, allowance, ceiling, state.PeriodRef,
	); err != nil {
		return TokenState{}, err
	}
	balance, err = e.Balance(ctx, opts.ProfileID, entitlementkit.MeterLearnTokens, 0)
	if err != nil {
		return TokenState{}, err
	}
	state.Balance = balance
	return state, nil
}

// SpendForUnlock debits the token cost of actionKey and records the unlock as
// one transaction, so a debit can never land without the access it paid for.
//
// An unlock that is still live is never charged again. That check is what makes
// the endpoint safe to retry, and it also covers the seam where
// tokenUnlockMinWindow carries an unlock past the period boundary that keys the
// ledger: without it, the first spend of the new month would bill a target the
// account can already open.
func (e *Engine) SpendForUnlock(
	ctx context.Context, opts entitlementkit.ResolveOptions, actionKey, targetID string,
	expectedCost ...int,
) (TokenSpendResult, error) {
	if len(expectedCost) > 1 || (len(expectedCost) == 1 && expectedCost[0] < 0) {
		return TokenSpendResult{}, ErrTokenExpectedCostInvalid
	}
	if e == nil || e.Registry == nil {
		return TokenSpendResult{}, fmt.Errorf("entitlement engine unavailable")
	}
	targetID = strings.TrimSpace(targetID)
	if targetID == "" {
		return TokenSpendResult{}, fmt.Errorf("target required")
	}
	price, ok, loadErr := e.Registry.TokenPriceForE(ctx, actionKey)
	if loadErr != nil {
		return TokenSpendResult{}, fmt.Errorf("token catalog unavailable: %w", loadErr)
	}
	if !ok {
		return TokenSpendResult{}, ErrTokenActionUnknown
	}
	// A consumable priced here would debit and then write a grant that hands the
	// account unlimited re-use of a per-use action for the rest of the period.
	if price.TargetKind == entitlementkit.TokenTargetRun {
		return TokenSpendResult{}, ErrTokenActionNotUnlock
	}
	profileID := strings.TrimSpace(opts.ProfileID)
	if profileID == "" {
		return TokenSpendResult{}, fmt.Errorf("profile required")
	}

	now := time.Now().UTC()
	result := TokenSpendResult{Cost: price.Cost}
	confirmCost := func(effectiveCost int) error {
		if len(expectedCost) == 1 && expectedCost[0] != effectiveCost {
			result.Cost = effectiveCost
			return ErrTokenPriceChanged
		}
		return nil
	}

	// Paid plans and admins hold unlimited tokens, so there is nothing to debit
	// and no grant row worth writing: they already clear the surfaces a token
	// buys. Callers read Unlimited as "open it". Settled before any grant read
	// so the common paid case costs no query, and so an unpriced action answers
	// "not for sale" even when the ledger is unreachable.
	state, err := e.TokenStateFor(ctx, opts)
	if err != nil {
		return TokenSpendResult{}, err
	}
	result.PeriodEnd = state.PeriodEnd
	result.Allowance = state.Allowance
	if state.Unlimited {
		result.Unlimited = true
		result.Balance = entitlementkit.Unlimited
		if err := confirmCost(0); err != nil {
			return result, err
		}
		return result, nil
	}

	if e.db == nil {
		return TokenSpendResult{}, fmt.Errorf("entitlement engine unavailable")
	}

	unlocked, expiresAt, err := e.tokenUnlockActive(ctx, profileID, price.TargetKind, targetID)
	if err != nil {
		return TokenSpendResult{}, err
	}
	if unlocked {
		result.AlreadyUnlocked = true
		result.ExpiresAt = expiresAt
		balance, berr := e.Balance(ctx, profileID, entitlementkit.MeterLearnTokens, 0)
		if berr == nil {
			result.Balance = balance
		}
		if err := confirmCost(0); err != nil {
			return result, err
		}
		return result, nil
	}
	if err := confirmCost(price.Cost); err != nil {
		return result, err
	}

	pid, err := ParseUUID(profileID)
	if err != nil {
		return TokenSpendResult{}, err
	}
	expires := TokenUnlockExpiry(now)

	tx, err := e.db.Pool().Begin(ctx)
	if err != nil {
		return TokenSpendResult{}, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	balance, grantExpires, alreadyUnlocked, okSpend, _, err := debitUnlockOnTx(
		ctx, tx, pid, price, targetID, state.PeriodRef, expires,
	)
	if errors.Is(err, ErrTokenUnlockRevoked) {
		result.Balance = balance
		return result, ErrTokenUnlockRevoked
	}
	if err != nil {
		return TokenSpendResult{}, err
	}
	if !okSpend {
		result.Balance = balance
		telemetry.EntitlementEvent(ctx, "quota_tokens_insufficient", price.ActionKey, entitlementkit.MeterLearnTokens, "denied", "cost", price.Cost, "balance", balance)
		return result, ErrInsufficientTokens
	}
	if alreadyUnlocked {
		result.Balance = balance
		result.AlreadyUnlocked = true
		result.ExpiresAt = grantExpires
		if err := confirmCost(0); err != nil {
			return result, err
		}
		if err := tx.Commit(ctx); err != nil {
			return TokenSpendResult{}, err
		}
		e.InvalidateResolveCache(profileID)
		return result, nil
	}
	if err := tx.Commit(ctx); err != nil {
		return TokenSpendResult{}, err
	}

	// The resolve cache holds the pre-unlock content set for up to its TTL, and
	// the client opens the target on the very next request.
	e.InvalidateResolveCache(profileID)

	result.Balance = balance
	result.ExpiresAt = grantExpires
	result.AlreadyUnlocked = false
	return result, nil
}

// SpendForAction debits the token cost of a CONSUMABLE action — one that buys a
// single use rather than standing access. Code runs and debug traces are the
// only such actions: each one spends a slot on a privileged sandbox and leaves
// nothing behind to re-open.
//
// usageRef makes the debit idempotent. The caller passes a per-attempt id (the
// run nonce), and the meter ledger's unique (profile, meter, reason, ref_id)
// index turns a retried or double-submitted request into a no-op that still
// reports the price. Without it a flaky network would bill a learner twice for
// one run — the failure mode a metered product can least afford.
//
// The key never expires, but what it bought does: a replay is only a retry
// while the first purchase could still be used. ChargedAt carries the original
// debit's time so the caller can say where that ends.
//
// Unlimited plans short-circuit before any write, so a Pro run costs one cached
// resolve and no ledger traffic.
func (e *Engine) SpendForAction(
	ctx context.Context, opts entitlementkit.ResolveOptions, actionKey, usageRef string,
) (TokenSpendResult, error) {
	if e == nil || e.Registry == nil {
		return TokenSpendResult{}, fmt.Errorf("entitlement engine unavailable")
	}
	usageRef = strings.TrimSpace(usageRef)
	if usageRef == "" {
		return TokenSpendResult{}, fmt.Errorf("usage reference required")
	}
	// The error form, not TokenPriceFor: the run path reads ErrTokenActionUnknown
	// as "runs are off the meter, let it through", so collapsing a catalog
	// OUTAGE into the same answer would hand out free unlimited sandbox time
	// for as long as the registry stayed down.
	price, ok, loadErr := e.Registry.TokenPriceForE(ctx, actionKey)
	if loadErr != nil {
		return TokenSpendResult{}, fmt.Errorf("token catalog unavailable: %w", loadErr)
	}
	if !ok {
		return TokenSpendResult{}, ErrTokenActionUnknown
	}
	// Refusing an unlock-shaped action here is the mirror of the guard in
	// SpendForUnlock: charging for one without writing its grant takes the
	// tokens and hands back nothing.
	if price.TargetKind != entitlementkit.TokenTargetRun {
		return TokenSpendResult{}, ErrTokenActionNotUsage
	}
	profileID := strings.TrimSpace(opts.ProfileID)
	if profileID == "" {
		return TokenSpendResult{}, fmt.Errorf("profile required")
	}

	result := TokenSpendResult{Cost: price.Cost}
	state, err := e.TokenStateFor(ctx, opts)
	if err != nil {
		return TokenSpendResult{}, err
	}
	result.PeriodEnd = state.PeriodEnd
	result.Allowance = state.Allowance
	if state.Unlimited {
		result.Unlimited = true
		result.Balance = entitlementkit.Unlimited
		return result, nil
	}
	if e.db == nil {
		return TokenSpendResult{}, fmt.Errorf("entitlement engine unavailable")
	}

	pid, err := ParseUUID(profileID)
	if err != nil {
		return TokenSpendResult{}, err
	}

	tx, err := e.db.Pool().Begin(ctx)
	if err != nil {
		return TokenSpendResult{}, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	balance, okSpend, applied, err := adjustOnTxWithGrantDetailed(
		ctx, tx, pid, entitlementkit.MeterLearnTokens, -price.Cost,
		price.ActionKey, usageRef, state.PeriodRef, 0,
	)
	if err != nil {
		return TokenSpendResult{}, err
	}
	if !okSpend {
		result.Balance = balance
		telemetry.EntitlementEvent(ctx, "quota_tokens_insufficient", price.ActionKey, entitlementkit.MeterLearnTokens, "denied", "cost", price.Cost, "balance", balance)
		return result, ErrInsufficientTokens
	}
	// Read on this transaction, after the debit is applied or recognised: the
	// row exists either way, and a failure here rolls the debit back with it.
	chargedAt, err := meterChargedAt(ctx, tx, pid, entitlementkit.MeterLearnTokens, price.ActionKey, usageRef)
	if err != nil {
		return TokenSpendResult{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return TokenSpendResult{}, err
	}

	// No grant row and so no content set to invalidate — the resolve cache is
	// untouched on purpose, which is what keeps a run off the hot path.
	result.Balance = balance
	result.ChargedAt = chargedAt
	// A replayed attempt was already paid for; saying so lets the client tell
	// "you were charged" from "you were charged twice".
	result.AlreadyUnlocked = !applied
	return result, nil
}

func (e *Engine) tokenUnlockActive(
	ctx context.Context, profileID, targetKind, targetID string,
) (bool, time.Time, error) {
	pid, err := ParseUUID(profileID)
	if err != nil {
		return false, time.Time{}, err
	}
	var expires *time.Time
	// Longest-lived grant first, and a NULL expiry sorts ahead of every dated
	// one because it never ends. Aggregating with max() would have been wrong
	// for exactly that row: max() ignores NULLs, so a permanent unlock would
	// read as "no unlock" and be charged for again.
	err = e.db.Pool().QueryRow(ctx, `
select expires_at from billing.grants
where profile_id = $1
  and source_kind = $2
  and content_ref_type = $3
  and content_ref_id = $4
  and revoked_at is null
  and starts_at <= now()
  and (expires_at is null or expires_at > now())
order by (expires_at is null) desc, expires_at desc
limit 1`,
		pid, GrantToken, targetKind, targetID).Scan(&expires)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, time.Time{}, nil
	}
	if err != nil {
		return false, time.Time{}, err
	}
	if expires == nil {
		return true, time.Time{}, nil
	}
	return true, expires.UTC(), nil
}

// ListTokenUnlocks returns the account's live token-funded unlocks.
func (e *Engine) ListTokenUnlocks(ctx context.Context, profileID string) ([]TokenUnlock, error) {
	out := make([]TokenUnlock, 0)
	if e == nil || e.db == nil || strings.TrimSpace(profileID) == "" {
		return out, nil
	}
	pid, err := ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	rows, err := e.db.Pool().Query(ctx, `
select coalesce(source_id,''), coalesce(content_ref_type,''), coalesce(content_ref_id,''), expires_at
from billing.grants
where profile_id = $1
  and source_kind = $2
  and revoked_at is null
  and starts_at <= now()
  and (expires_at is null or expires_at > now())
order by expires_at desc, content_ref_id`, pid, GrantToken)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var u TokenUnlock
		var expires *time.Time
		if err := rows.Scan(&u.ActionKey, &u.TargetKind, &u.TargetID, &expires); err != nil {
			return nil, err
		}
		if expires != nil {
			u.ExpiresAt = expires.UTC()
		}
		out = append(out, u)
	}
	return out, rows.Err()
}
