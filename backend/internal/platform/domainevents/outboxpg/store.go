// Package outboxpg is the Postgres store behind domainevents.Outbox: the
// platform.event_outbox table, claimed with a lease so every replica can run
// the relay.
package outboxpg

import (
	"cmp"
	"context"
	"fmt"
	"slices"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/internal/platform/privacy"
)

// Execer is what Enqueue needs of a pool or a transaction.
type Execer interface {
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
}

// Store implements domainevents.OutboxStore on a pgx pool.
type Store struct {
	pool *pgxpool.Pool
}

var _ domainevents.OutboxStore = (*Store)(nil)

// New returns a Store over pool, or nil for a nil pool so that
// domainevents.NewOutbox leaves the bus best-effort.
func New(pool *pgxpool.Pool) *Store {
	if pool == nil {
		return nil
	}
	return &Store{pool: pool}
}

// NewOutbox returns the domainevents.Outbox that stores durable events in
// platform.event_outbox, with every core durable topic registered, or nil when
// pool is nil so a deployment without a database stays best-effort. (A nil
// *Store handed to domainevents.NewOutbox would be a non-nil interface, which
// is why the check lives here.)
func NewOutbox(pool *pgxpool.Pool, opts domainevents.OutboxOptions) *domainevents.Outbox {
	store := New(pool)
	if store == nil {
		return nil
	}
	outbox := domainevents.NewOutbox(store, opts)
	domainevents.DurableTopics(outbox)
	return outbox
}

// NotifyChannel is the Postgres LISTEN/NOTIFY channel fired atomically when
// EnqueueTx inserts a durable outbox event.
const NotifyChannel = "platform_event_outbox"

const insertSQL = `
INSERT INTO platform.event_outbox (topic, profile_id, payload, occurred_at)
VALUES ($1, $2, $3::jsonb, $4)`

const notifySQL = `SELECT pg_notify($1, '')`

// Enqueue stores r on its own connection.
func (s *Store) Enqueue(ctx context.Context, r domainevents.Record) error {
	return EnqueueTx(ctx, s.pool, r)
}

// EnqueueTx stores r on q, normally the caller's open transaction, so the
// event (and its LISTEN/NOTIFY wakeup) commits or rolls back atomically with
// the business change that produced it.
func EnqueueTx(ctx context.Context, q Execer, r domainevents.Record) error {
	if _, err := q.Exec(ctx, insertSQL, r.Topic, r.ProfileID, string(r.Payload), r.OccurredAt); err != nil {
		return fmt.Errorf("outboxpg: enqueue %s: %w", r.Topic, err)
	}
	if _, err := q.Exec(ctx, notifySQL, NotifyChannel); err != nil {
		return fmt.Errorf("outboxpg: notify %s: %w", r.Topic, err)
	}
	return nil
}

// Lease claims due records. Rows that were leased maxAttempts times and never
// acknowledged are dead-lettered first, so a poison event cannot cycle forever.
func (s *Store) Lease(ctx context.Context, limit int, leaseFor time.Duration, maxAttempts int) ([]domainevents.Record, error) {
	tx, err := s.pool.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if _, err := tx.Exec(ctx, `
UPDATE platform.event_outbox
   SET dead_lettered_at = now(), last_error = COALESCE(last_error, 'exceeded max delivery attempts')
 WHERE delivered_at IS NULL AND dead_lettered_at IS NULL
   AND attempts >= $1 AND (leased_until IS NULL OR leased_until < now())`, maxAttempts); err != nil {
		return nil, err
	}
	rows, err := tx.Query(ctx, `
UPDATE platform.event_outbox o
   SET attempts = o.attempts + 1, leased_until = now() + make_interval(secs => $2)
 WHERE o.id IN (
        SELECT id FROM platform.event_outbox
         WHERE delivered_at IS NULL AND dead_lettered_at IS NULL
           AND available_at <= now() AND (leased_until IS NULL OR leased_until < now())
         ORDER BY id
         LIMIT $1
         FOR UPDATE SKIP LOCKED)
RETURNING o.id, o.topic, o.profile_id, o.payload::text, o.occurred_at, o.attempts`, limit, leaseFor.Seconds())
	if err != nil {
		return nil, err
	}
	var out []domainevents.Record
	for rows.Next() {
		var r domainevents.Record
		var payload string
		if err := rows.Scan(&r.ID, &r.Topic, &r.ProfileID, &payload, &r.OccurredAt, &r.Attempts); err != nil {
			rows.Close()
			return nil, err
		}
		r.Payload = []byte(payload)
		out = append(out, r)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	// RETURNING order is unspecified; deliver in id order.
	sortByID(out)
	return out, nil
}

func sortByID(rs []domainevents.Record) {
	slices.SortFunc(rs, func(a, b domainevents.Record) int { return cmp.Compare(a.ID, b.ID) })
}

// Ack marks id delivered.
func (s *Store) Ack(ctx context.Context, id int64) error {
	_, err := s.pool.Exec(ctx, `
UPDATE platform.event_outbox SET delivered_at = now(), leased_until = NULL, last_error = NULL
 WHERE id = $1 AND delivered_at IS NULL`, id)
	return err
}

// Release makes id due again after retryAfter.
func (s *Store) Release(ctx context.Context, id int64, retryAfter time.Duration, reason string) error {
	_, err := s.pool.Exec(ctx, `
UPDATE platform.event_outbox
   SET leased_until = NULL, available_at = now() + make_interval(secs => $2), last_error = left($3, 500)
 WHERE id = $1 AND delivered_at IS NULL AND dead_lettered_at IS NULL`, id, retryAfter.Seconds(), reason)
	return err
}

// DeadLetter parks id.
func (s *Store) DeadLetter(ctx context.Context, id int64, reason string) error {
	_, err := s.pool.Exec(ctx, `
UPDATE platform.event_outbox
   SET dead_lettered_at = now(), leased_until = NULL, last_error = left($2, 500)
 WHERE id = $1 AND delivered_at IS NULL AND dead_lettered_at IS NULL`, id, reason)
	return err
}

// Prune deletes events delivered before the cutoff.
func (s *Store) Prune(ctx context.Context, deliveredBefore time.Time) (int64, error) {
	tag, err := s.pool.Exec(ctx, `DELETE FROM platform.event_outbox WHERE delivered_at IS NOT NULL AND delivered_at < $1`, deliveredBefore)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}

// PrivacyPlan is what account erasure and the portability export do with
// platform.event_outbox.
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "platform/domainevents",
		ErasureRules: []privacy.ErasureRule{
			{Table: "platform.event_outbox", Column: "profile_id", Action: privacy.ErasureDelete},
		},
		ExportExempt: map[string]string{
			"platform.event_outbox": "Internal delivery log carrying identifiers only; every fact in it is exported from the table that owns it.",
		},
	}
}
