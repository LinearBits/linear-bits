package aispend

import (
	"context"
	"errors"
	"math"
	"sync"
	"time"
)

type ReservationLedger interface {
	Reserve(context.Context, Usage, float64, int64, time.Time) (int64, error)
	Settle(context.Context, int64, Usage, float64, bool) error
}

// ReserveSpend holds the full estimated cost before dispatch, across replicas.
// Unknown outcomes retain the hold: a disconnected caller does not prove the
// provider stopped generating or did not charge for the request.
func (g *Guard) ReserveSpend(ctx context.Context, model, kind, source string, input, output int) (func(context.Context, int, int, bool) error, error) {
	if g == nil {
		return nil, ErrSpendUnavailable
	}
	if g.killed() {
		return nil, ErrKillSwitch
	}
	ledger, ok := g.ledger.(ReservationLedger)
	if !ok {
		return nil, ErrSpendUnavailable
	}
	if input < 0 || output < 0 || (input == 0 && output == 0) {
		return nil, ErrSpendUnavailable
	}
	u := Usage{Provider: "openai", Model: model, Kind: kind, Source: source, PromptTokens: input, CompletionTokens: output}
	price := g.prices.Price(model)
	// Round the hold up to the ledger's precision, never below the estimate.
	holdCost := math.Ceil(price.Cost(input, output)*1e6) / 1e6
	reserveAt := g.now().UTC()
	id, err := ledger.Reserve(ctx, u, holdCost, g.ceiling, reserveAt)
	if err != nil {
		if errors.Is(err, ErrSpendCeiling) {
			return nil, err
		}
		return nil, ErrSpendUnavailable
	}
	g.addCachedSpend(reserveAt, holdCost)
	var mu sync.Mutex
	var heldAsUncertain, recorded bool
	return func(ctx context.Context, input, output int, known bool) error {
		mu.Lock()
		defer mu.Unlock()
		if recorded || (heldAsUncertain && !known) {
			return nil
		}

		actual := u
		actual.PromptTokens, actual.CompletionTokens = max(input, 0), max(output, 0)
		actualCost := price.Cost(actual.PromptTokens, actual.CompletionTokens)
		writeCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), ledgerWriteTimeout)
		defer cancel()
		err := ledger.Settle(writeCtx, id, actual, actualCost, known)
		if err != nil && writeCtx.Err() == nil {
			// Settle writes an absolute amount to one reservation, so a lost commit acknowledgment can be retried.
			err = ledger.Settle(writeCtx, id, actual, actualCost, known)
		}
		if err != nil {
			g.invalidateSpendCache()
			return err
		}
		if known {
			g.addCachedSpend(reserveAt, actualCost-holdCost)
		}
		recorded, heldAsUncertain = known, !known
		alertCtx, alertCancel := context.WithTimeout(context.WithoutCancel(ctx), ledgerWriteTimeout)
		g.checkLevels(alertCtx, g.now().UTC())
		alertCancel()
		return nil
	}, nil
}

func (g *Guard) addCachedSpend(at time.Time, delta float64) {
	g.mu.Lock()
	g.recordSeq++
	if !g.cachedAt.IsZero() && monthStart(g.cachedAt).Equal(monthStart(at)) {
		g.cached = max(g.cached+delta, 0)
	}
	g.mu.Unlock()
}

func (g *Guard) invalidateSpendCache() {
	g.mu.Lock()
	g.recordSeq++
	g.cachedAt = time.Time{}
	g.mu.Unlock()
}
