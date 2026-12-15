package entitlement

import (
	"context"
	"errors"
	"sync"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

func tokenLedgerRows(t *testing.T, e *Engine, ctx context.Context, profileID string) int {
	t.Helper()
	var count int
	if err := e.db.Pool().QueryRow(ctx, `select count(*) from billing.meter_ledger where profile_id = $1 and meter_key = $2`, profileID, entitlementkit.MeterLearnTokens).Scan(&count); err != nil {
		t.Fatal(err)
	}
	return count
}

func TestSpendForUnlockConfirmedPriceRejectsRepriceWithoutDebit(t *testing.T) {
	e, ownerID, ctx := legacyPricedTokenEngine(t)
	opts := freeTokenOptions(ownerID)
	state, err := e.TokenStateFor(ctx, opts)
	if err != nil {
		t.Fatal(err)
	}
	price, ok := e.Registry.TokenPriceFor(ctx, entitlementkit.TokenActionProblemUnlock)
	if !ok {
		t.Fatal("problem unlock must be priced")
	}
	quoted := price.Cost
	price.Cost++
	e.Registry.mu.Lock()
	e.Registry.cache.TokenPrices[price.ActionKey] = price
	e.Registry.mu.Unlock()
	beforeRows := tokenLedgerRows(t, e, ctx, ownerID)
	result, err := e.SpendForUnlock(ctx, opts, price.ActionKey, "repriced-problem", quoted)
	if !errors.Is(err, ErrTokenPriceChanged) || result.Cost != price.Cost {
		t.Fatalf("repriced spend=%+v error=%v", result, err)
	}
	if balance, err := e.Balance(ctx, ownerID, entitlementkit.MeterLearnTokens, 0); err != nil || balance != state.Balance {
		t.Fatalf("rejected quote changed balance: %d error=%v want=%d", balance, err, state.Balance)
	}
	if tokenLedgerRows(t, e, ctx, ownerID) != beforeRows || countTokenGrants(t, e, ctx, ownerID, "repriced-problem") != 0 {
		t.Fatal("rejected quote wrote a debit or grant")
	}
	accepted, err := e.SpendForUnlock(ctx, opts, price.ActionKey, "repriced-problem", price.Cost)
	if err != nil || accepted.Cost != price.Cost || accepted.Balance != state.Balance-price.Cost {
		t.Fatalf("confirmed price was not the debit price: %+v error=%v", accepted, err)
	}
}

func TestSpendForUnlockConfirmedPriceExistingGrantUsesZero(t *testing.T) {
	e, ownerID, ctx := legacyPricedTokenEngine(t)
	opts := freeTokenOptions(ownerID)
	price, ok := e.Registry.TokenPriceFor(ctx, entitlementkit.TokenActionProblemUnlock)
	if !ok {
		t.Fatal("problem unlock must be priced")
	}
	first, err := e.SpendForUnlock(ctx, opts, price.ActionKey, "confirmed-replay", price.Cost)
	if err != nil {
		t.Fatal(err)
	}
	beforeRows := tokenLedgerRows(t, e, ctx, ownerID)
	rejected, err := e.SpendForUnlock(ctx, opts, price.ActionKey, "confirmed-replay", price.Cost)
	if !errors.Is(err, ErrTokenPriceChanged) || rejected.Cost != 0 || !rejected.AlreadyUnlocked {
		t.Fatalf("stale paid quote must report effective zero: %+v error=%v", rejected, err)
	}
	replay, err := e.SpendForUnlock(ctx, opts, price.ActionKey, "confirmed-replay", 0)
	if err != nil || !replay.AlreadyUnlocked || replay.Balance != first.Balance || replay.Cost != price.Cost {
		t.Fatalf("zero-cost retry=%+v error=%v", replay, err)
	}
	if tokenLedgerRows(t, e, ctx, ownerID) != beforeRows || countTokenGrants(t, e, ctx, ownerID, "confirmed-replay") != 1 {
		t.Fatal("idempotent retry wrote another debit or grant")
	}
}

func TestSpendForUnlockConfirmedPriceConcurrentRequestsChargeOnce(t *testing.T) {
	e, ownerID, ctx := legacyPricedTokenEngine(t)
	opts := freeTokenOptions(ownerID)
	state, err := e.TokenStateFor(ctx, opts)
	if err != nil {
		t.Fatal(err)
	}
	price, ok := e.Registry.TokenPriceFor(ctx, entitlementkit.TokenActionProblemUnlock)
	if !ok {
		t.Fatal("problem unlock must be priced")
	}
	var wg sync.WaitGroup
	failures := make(chan error, 8)
	for range 8 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, err := e.SpendForUnlock(ctx, opts, price.ActionKey, "confirmed-concurrent", price.Cost)
			if err != nil && !errors.Is(err, ErrTokenPriceChanged) {
				failures <- err
			}
		}()
	}
	wg.Wait()
	close(failures)
	for err := range failures {
		t.Fatal(err)
	}
	if balance, err := e.Balance(ctx, ownerID, entitlementkit.MeterLearnTokens, 0); err != nil || balance != state.Balance-price.Cost {
		t.Fatalf("concurrent balance=%d error=%v want=%d", balance, err, state.Balance-price.Cost)
	}
	if countTokenGrants(t, e, ctx, ownerID, "confirmed-concurrent") != 1 {
		t.Fatal("concurrent confirmations must create exactly one grant")
	}
}
