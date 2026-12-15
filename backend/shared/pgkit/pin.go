package pgkit

import (
	"context"
	"sync"

	"github.com/jackc/pgx/v5/pgxpool"
)

// PinBudget returns how many callers may safely hold a pinned connection while
// also borrowing a second connection from the same pool without deadlocking.
func PinBudget(maxConns int32) int {
	n := int(maxConns)/2 - 1
	if n < 1 {
		return 1
	}
	return n
}

// PinLimiter bounds concurrent callers that pin one pool connection while
// issuing queries against the same pool.
type PinLimiter struct {
	once  sync.Once
	slots chan struct{}
}

// Acquire reserves one pin slot against pool and returns its release function.
func (l *PinLimiter) Acquire(ctx context.Context, pool *pgxpool.Pool) (func(), error) {
	if l == nil || pool == nil {
		return func() {}, nil
	}
	l.once.Do(func() {
		l.slots = make(chan struct{}, PinBudget(pool.Config().MaxConns))
	})
	select {
	case l.slots <- struct{}{}:
		return func() { <-l.slots }, nil
	case <-ctx.Done():
		return nil, ctx.Err()
	}
}
