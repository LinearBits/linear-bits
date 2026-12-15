package billing

import (
	"context"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// addonProfileLease is a held cross-replica add-on lock for one profile. Its
// WithSubscriptionEvent runs the serialized write on the lease's own
// connection, so a lease never needs a second serializing connection.
type addonProfileLease interface {
	subscriptionEventSerializer
	Release()
}

// addonProfileLeaser serializes add-on Stripe mutations for one profile across
// every replica. The in-process profileLockSet only covers one instance.
type addonProfileLeaser interface {
	AcquireAddonProfileLease(ctx context.Context, profileID string) (addonProfileLease, error)
}

// AcquireAddonProfileLease takes a session advisory lock keyed by the profile
// on a dedicated pooled connection. It is held across the Stripe call without
// opening a transaction, so slow Stripe I/O holds no row locks; the local write
// then runs as a transaction on that same connection.
//
// The lease takes a subscription-event slot rather than a pin slot: like a
// WithSubscriptionEvent transaction it is one connection that serializes the
// profile and may need one more for entitlement effects. Sharing that budget
// (half the pool) with webhook serializers means a removal needs at most two
// connections and all such holders together can pin at most half the pool.
// A nil lease means there is no database to lock.
func (r *Repository) AcquireAddonProfileLease(ctx context.Context, profileID string) (addonProfileLease, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return nil, nil
	}
	key := "billing_addon:" + strings.TrimSpace(profileID)
	lockCtx, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()
	releaseSlot, err := r.acquireSubscriptionEventSlot(lockCtx)
	if err != nil {
		return nil, err
	}
	conn, err := r.db.Pool().Acquire(lockCtx)
	if err != nil {
		releaseSlot()
		return nil, err
	}
	if _, err := conn.Exec(lockCtx, `select pg_advisory_lock(hashtextextended($1, 0))`, key); err != nil {
		dropLeaseConn(ctx, conn)
		releaseSlot()
		return nil, err
	}
	return &connAddonLease{repo: r, conn: conn, key: key, releaseSlot: releaseSlot}, nil
}

type connAddonLease struct {
	repo        *Repository
	conn        *pgxpool.Conn
	key         string
	releaseSlot func()
	once        sync.Once
}

// WithSubscriptionEvent runs under the slot the lease already holds.
func (l *connAddonLease) WithSubscriptionEvent(ctx context.Context, profileID, subscriptionID string, eventAt time.Time, apply func(Store) error) (bool, error) {
	return l.repo.subscriptionEventTx(ctx, l.conn, profileID, subscriptionID, eventAt, apply)
}

func (l *connAddonLease) Release() {
	l.once.Do(func() {
		defer l.releaseSlot()
		unlockCtx, unlockCancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer unlockCancel()
		if _, err := l.conn.Exec(unlockCtx, `select pg_advisory_unlock(hashtextextended($1, 0))`, l.key); err != nil {
			dropLeaseConn(context.Background(), l.conn)
			return
		}
		l.conn.Release()
	})
}

// dropLeaseConn closes a connection whose session lock state is unknown rather
// than returning it to the pool with the lock possibly still held.
func dropLeaseConn(ctx context.Context, conn *pgxpool.Conn) {
	closeCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
	defer cancel()
	_ = conn.Hijack().Close(closeCtx)
}
