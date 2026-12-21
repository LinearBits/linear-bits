package aispend

import (
	"context"
	"errors"
	"math"
	"sync"
	"time"
)

type AccountReservationLedger interface {
	ReserveAccountDay(context.Context, string, time.Time, float64, int64) error
	AdjustAccountDay(context.Context, string, time.Time, float64) error
}

// IdempotentAccountReservationLedger stores per-call reservations keyed by ID
// so settling a reservation can be retried safely without double-refunding.
type IdempotentAccountReservationLedger interface {
	ReserveAccountReservation(ctx context.Context, account string, day time.Time, cost float64, ceiling int64) (string, error)
	SettleAccountReservation(ctx context.Context, id string, cost float64, known bool) error
}

func (g *AccountGuard) ReserveSpend(ctx context.Context, account, model string, input, output int) (func(context.Context, int, int, bool) error, error) {
	if g == nil {
		return func(context.Context, int, int, bool) error { return nil }, nil
	}
	if input < 0 || output < 0 || (input == 0 && output == 0) {
		return nil, ErrSpendUnavailable
	}
	price, day := g.prices.Price(model), dayStart(g.now())
	reserved := math.Ceil(price.Cost(input, output)*1e6) / 1e6

	if idempotent, ok := g.ledger.(IdempotentAccountReservationLedger); ok {
		resID, err := idempotent.ReserveAccountReservation(ctx, account, day, reserved, g.ceiling)
		if err != nil {
			if errors.Is(err, ErrAccountDailyCeiling) {
				return nil, err
			}
			return nil, ErrSpendUnavailable
		}
		var mu sync.Mutex
		var settled bool
		return func(ctx context.Context, input, output int, known bool) error {
			mu.Lock()
			defer mu.Unlock()
			if settled {
				return nil
			}
			actual := price.Cost(max(input, 0), max(output, 0))
			writeCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), ledgerWriteTimeout)
			defer cancel()
			err := idempotent.SettleAccountReservation(writeCtx, resID, actual, known)
			if err != nil && writeCtx.Err() == nil {
				// Settle writes an absolute amount once per reservation ID, so retrying is idempotent.
				err = idempotent.SettleAccountReservation(writeCtx, resID, actual, known)
			}
			if err == nil && known {
				settled = true
			}
			return err
		}, nil
	}

	ledger, ok := g.ledger.(AccountReservationLedger)
	if !ok {
		return nil, ErrSpendUnavailable
	}
	if err := ledger.ReserveAccountDay(ctx, account, day, reserved, g.ceiling); err != nil {
		if errors.Is(err, ErrAccountDailyCeiling) {
			return nil, err
		}
		return nil, ErrSpendUnavailable
	}
	var mu sync.Mutex
	var adjusted bool
	return func(ctx context.Context, input, output int, known bool) error {
		if !known {
			return nil
		}
		mu.Lock()
		defer mu.Unlock()
		if adjusted {
			return nil
		}
		writeCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), ledgerWriteTimeout)
		defer cancel()
		// Do not retry relative delta updates: a lost commit ACK would double-refund.
		err := ledger.AdjustAccountDay(writeCtx, account, day, price.Cost(max(input, 0), max(output, 0))-reserved)
		if err == nil {
			adjusted = true
		}
		return err
	}, nil
}

func (m *MemoryAccountLedger) ReserveAccountDay(_ context.Context, account string, day time.Time, cost float64, ceiling int64) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.days == nil {
		m.days = map[string]float64{}
	}
	key := memoryAccountKey(account, day)
	if ceiling > 0 && m.days[key]+cost > float64(ceiling) {
		return ErrAccountDailyCeiling
	}
	m.days[key] += cost
	return nil
}

func (m *MemoryAccountLedger) AdjustAccountDay(_ context.Context, account string, day time.Time, delta float64) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	key := memoryAccountKey(account, day)
	m.days[key] = max(0, m.days[key]+delta)
	return nil
}
