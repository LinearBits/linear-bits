package opsalert

import (
	"context"
	"errors"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// MemoryStore is the in-process ledger used in tests and when no database is
// available. It forgets everything on restart, which is exactly what the
// Postgres store exists to avoid.
type MemoryStore struct {
	mu         sync.Mutex
	fired      map[string]time.Time
	recovering sync.Map
}

// NewMemoryStore returns an empty ledger.
func NewMemoryStore() *MemoryStore { return &MemoryStore{fired: map[string]time.Time{}} }

// LastFired implements Store.
func (m *MemoryStore) LastFired(_ context.Context, key string) (time.Time, bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	at, ok := m.fired[key]
	return at, ok, nil
}

// LastFiredMany implements Store.
func (m *MemoryStore) LastFiredMany(_ context.Context, keys []string) (map[string]time.Time, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	out := make(map[string]time.Time, len(keys))
	for _, key := range keys {
		if at, ok := m.fired[key]; ok {
			out[key] = at
		}
	}
	return out, nil
}

const memoryStoreMaxEntries = 4096

func (m *MemoryStore) pruneExpiredLocked(cutoff time.Time) {
	if len(m.fired) < memoryStoreMaxEntries {
		return
	}
	for k, at := range m.fired {
		if !at.After(cutoff) {
			delete(m.fired, k)
		}
	}
}

// MarkFired implements Store.
func (m *MemoryStore) MarkFired(_ context.Context, key string, at time.Time, _ string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.pruneExpiredLocked(at.Add(-24 * time.Hour))
	m.fired[key] = at
	return nil
}

// MarkFiredMany implements batchMarker.
func (m *MemoryStore) MarkFiredMany(_ context.Context, keys []string, at time.Time, _ string) error {
	if len(keys) == 0 {
		return nil
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	m.pruneExpiredLocked(at.Add(-24 * time.Hour))
	for _, key := range keys {
		m.fired[key] = at
	}
	return nil
}

// Claim implements Store.
func (m *MemoryStore) Claim(_ context.Context, key string, at, notBefore time.Time, _ string) (bool, time.Time, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.pruneExpiredLocked(notBefore)
	prev, ok := m.fired[key]
	if ok && prev.After(notBefore) {
		return false, time.Time{}, nil
	}
	m.fired[key] = at
	return true, prev, nil
}

// Release implements Store.
func (m *MemoryStore) Release(_ context.Context, key string, at, prev time.Time) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if !m.fired[key].Equal(at) {
		return nil
	}
	if prev.IsZero() {
		delete(m.fired, key)
	} else {
		m.fired[key] = prev
	}
	return nil
}

func (m *MemoryStore) RecoverFiring(_ context.Context, key string, local time.Time, send func() error) (bool, error) {
	if _, busy := m.recovering.LoadOrStore(key, true); busy {
		return false, errRecoveryBusy
	}
	defer m.recovering.Delete(key)
	m.mu.Lock()
	at, ok := m.fired[key]
	m.mu.Unlock()
	if (ok && !at.After(recoveredMark)) || (!ok && local.IsZero()) {
		return false, nil
	}
	if err := send(); err != nil {
		return false, err
	}
	m.mu.Lock()
	if m.fired[key].Equal(at) {
		m.fired[key] = recoveredMark
	}
	m.mu.Unlock()
	return true, nil
}

// PostgresStore persists the debounce in platform.ops_alert_events.
type PostgresStore struct{ pool *pgxpool.Pool }

// NewPostgresStore wraps a pool. A nil pool yields a store that errors, which
// the notifier treats as "deliver anyway".
func NewPostgresStore(pool *pgxpool.Pool) *PostgresStore { return &PostgresStore{pool: pool} }

var errNoPool = errors.New("opsalert: no database pool")

// LastFired implements Store.
func (s *PostgresStore) LastFired(ctx context.Context, key string) (time.Time, bool, error) {
	if s == nil || s.pool == nil {
		return time.Time{}, false, errNoPool
	}
	var at time.Time
	err := s.pool.QueryRow(ctx,
		`select last_fired_at from platform.ops_alert_events where key = $1`, key).Scan(&at)
	if errors.Is(err, pgx.ErrNoRows) {
		return time.Time{}, false, nil
	}
	if err != nil {
		return time.Time{}, false, err
	}
	return at.UTC(), true, nil
}

// LastFiredMany implements Store.
func (s *PostgresStore) LastFiredMany(ctx context.Context, keys []string) (map[string]time.Time, error) {
	if s == nil || s.pool == nil {
		return nil, errNoPool
	}
	rows, err := s.pool.Query(ctx,
		`select key, last_fired_at from platform.ops_alert_events where key = any($1::text[])`, keys)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make(map[string]time.Time, len(keys))
	for rows.Next() {
		var (
			key string
			at  time.Time
		)
		if err := rows.Scan(&key, &at); err != nil {
			return nil, err
		}
		out[key] = at.UTC()
	}
	return out, rows.Err()
}

// MarkFired implements Store.
func (s *PostgresStore) MarkFired(ctx context.Context, key string, at time.Time, message string) error {
	if s == nil || s.pool == nil {
		return errNoPool
	}
	message = truncateMessage(message, maxStoredMessage)
	// fire_count counts firings. A recovery resets last_fired_at to
	// recoveredMark through here and is not one: counting it showed a probe
	// that paged once as fired twice.
	_, err := s.pool.Exec(ctx, `
insert into platform.ops_alert_events (key, last_fired_at, last_message, fire_count, updated_at)
values ($1, $2::timestamptz, $3, case when $2::timestamptz > $4::timestamptz then 1 else 0 end, now())
on conflict (key) do update
  set last_fired_at = excluded.last_fired_at,
      last_message = excluded.last_message,
      fire_count = platform.ops_alert_events.fire_count + excluded.fire_count,
      updated_at = now()`, key, at.UTC(), message, recoveredMark)
	return err
}

// MarkFiredMany implements batchMarker in one round trip.
func (s *PostgresStore) MarkFiredMany(ctx context.Context, keys []string, at time.Time, message string) error {
	if s == nil || s.pool == nil {
		return errNoPool
	}
	if len(keys) == 0 {
		return nil
	}
	message = truncateMessage(message, maxStoredMessage)
	_, err := s.pool.Exec(ctx, `
insert into platform.ops_alert_events (key, last_fired_at, last_message, fire_count, updated_at)
select distinct k, $2::timestamptz, $3, case when $2::timestamptz > $4::timestamptz then 1 else 0 end, now()
from unnest($1::text[]) as k
on conflict (key) do update
  set last_fired_at = excluded.last_fired_at,
      last_message = excluded.last_message,
      fire_count = platform.ops_alert_events.fire_count + excluded.fire_count,
      updated_at = now()`, keys, at.UTC(), message, recoveredMark)
	return err
}

// Claim implements Store. The conflict update only applies when the stored
// firing is at or before notBefore; otherwise no row comes back and another
// replica holds the window. prev reads the statement's snapshot, so it is the
// firing this claim replaced.
func (s *PostgresStore) Claim(ctx context.Context, key string, at, notBefore time.Time, message string) (bool, time.Time, error) {
	if s == nil || s.pool == nil {
		return false, time.Time{}, errNoPool
	}
	var prev *time.Time
	err := s.pool.QueryRow(ctx, `
with prev as (select last_fired_at from platform.ops_alert_events where key = $1)
insert into platform.ops_alert_events (key, last_fired_at, last_message, fire_count, updated_at)
values ($1, $2, $3, 1, now())
on conflict (key) do update
  set last_fired_at = excluded.last_fired_at,
      last_message = excluded.last_message,
      fire_count = platform.ops_alert_events.fire_count + 1,
      updated_at = now()
  where platform.ops_alert_events.last_fired_at <= $4
returning (select last_fired_at from prev)`,
		key, at.UTC(), truncateMessage(message, maxStoredMessage), notBefore.UTC()).Scan(&prev)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, time.Time{}, nil
	}
	if err != nil {
		return false, time.Time{}, err
	}
	if prev == nil {
		return true, time.Time{}, nil
	}
	return true, prev.UTC(), nil
}

// Release implements Store. It only touches the row while it still holds this
// claim; a new key's row is removed outright.
func (s *PostgresStore) Release(ctx context.Context, key string, at, prev time.Time) error {
	if s == nil || s.pool == nil {
		return errNoPool
	}
	if prev.IsZero() {
		_, err := s.pool.Exec(ctx,
			`delete from platform.ops_alert_events where key = $1 and last_fired_at = $2`, key, at.UTC())
		return err
	}
	_, err := s.pool.Exec(ctx, `
update platform.ops_alert_events
   set last_fired_at = $3, fire_count = greatest(fire_count - 1, 0), updated_at = now()
 where key = $1 and last_fired_at = $2`, key, at.UTC(), prev.UTC())
	return err
}

// RecoverFiring serializes recovery delivery across replicas on a single
// pooled connection so it cannot deadlock waiting for a second connection
// while holding the advisory lock.
func (s *PostgresStore) RecoverFiring(ctx context.Context, key string, local time.Time, send func() error) (bool, error) {
	if s == nil || s.pool == nil {
		return false, errNoPool
	}
	conn, err := s.pool.Acquire(ctx)
	if err != nil {
		return false, err
	}
	defer conn.Release()
	var acquired bool
	if err := conn.QueryRow(ctx, `select pg_try_advisory_lock(hashtextextended($1, 0))`, "opsalert:recovery:"+key).Scan(&acquired); err != nil {
		return false, err
	}
	if !acquired {
		return false, errRecoveryBusy
	}
	defer func() {
		unlockCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
		defer cancel()
		if _, unlockErr := conn.Exec(unlockCtx, `select pg_advisory_unlock(hashtextextended($1, 0))`, "opsalert:recovery:"+key); unlockErr != nil {
			_ = conn.Conn().Close(unlockCtx)
		}
	}()
	var fired time.Time
	found := true
	err = conn.QueryRow(ctx, `select last_fired_at from platform.ops_alert_events where key = $1`, key).Scan(&fired)
	if errors.Is(err, pgx.ErrNoRows) {
		found = false
		err = nil
	}
	if err != nil {
		return false, err
	}
	if (found && !fired.After(recoveredMark)) || (!found && local.IsZero()) {
		return false, nil
	}
	if err := send(); err != nil {
		return false, err
	}
	ack, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
	defer cancel()
	// A relapse may have fired while the recovery was in transit. Reset only the incident we actually observed.
	if found {
		_, err = conn.Exec(ack, `
			update platform.ops_alert_events set last_fired_at=$2, last_message='recovered', updated_at=now()
			where key=$1 and last_fired_at=$3`, key, recoveredMark, fired)
	} else {
		_, err = conn.Exec(ack, `
			insert into platform.ops_alert_events(key,last_fired_at,last_message,fire_count,updated_at)
			values($1,$2,'recovered',1,now()) on conflict(key) do nothing`, key, recoveredMark)
	}
	return true, err
}

// maxStoredMessage bounds last_message in bytes.
const maxStoredMessage = 2000

// truncateMessage cuts s to at most maxBytes on a character boundary. A cut
// inside a multi-byte character is invalid UTF-8, which Postgres rejects: the
// debounce row was not written, so another replica or the next deploy paged
// the same condition again.
func truncateMessage(s string, maxBytes int) string {
	if len(s) <= maxBytes {
		return strings.ToValidUTF8(s, "")
	}
	cut := maxBytes
	for cut > 0 && !utf8.RuneStart(s[cut]) {
		cut--
	}
	return strings.ToValidUTF8(s[:cut], "")
}
