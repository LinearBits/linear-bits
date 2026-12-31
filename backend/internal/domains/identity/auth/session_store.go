package auth

import (
	"context"
	"database/sql"
	"log/slog"
	"strings"
	"time"

	"github.com/alexedwards/scs/v2"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/stdlib"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/safe"
)

// ctxSessionStore adapts the "sessions" table (schema owned by this service's
// migrations — token/data/expiry, same layout alexedwards/scs/postgresstore
// used) to scs.CtxStore.
//
// Why this exists instead of postgresstore.PostgresStore: that store only
// implements the plain, context-less scs.Store methods (Find/Commit/Delete).
// scs type-asserts for FindCtx/CommitCtx/DeleteCtx and silently falls back to
// the plain methods when they're absent — which they were here. Every
// authenticated request therefore ran its DB round trip on context.Background(),
// immune to the request's deadline, client disconnect, or process shutdown.
// Under a slow Postgres or a saturated session pool (SessionPoolMaxOpen),
// those calls could block indefinitely and pin the pool rather than fail
// fast, since nothing could ever cancel them.
//
// Each method below still applies its own bounded timeout on top of the
// caller's context, so a request with no deadline of its own (or one far in
// the future) can't hold a session-pool connection open indefinitely either.
type ctxSessionStore struct {
	db *sql.DB
	// done is cancelled by Close. It ends the cleanup loop and cancels a
	// cleanup still running, so shutdown does not wait out its timeout.
	done    context.Context
	stop    context.CancelFunc
	stopped chan struct{}
}

var _ scs.CtxStore = (*ctxSessionStore)(nil)

// sessionStoreTimeout bounds a single session store round trip. It combines
// with (never fights) whatever deadline the caller's context already carries:
// context.WithTimeout always resolves to the earlier of the two.
const sessionStoreTimeout = 5 * time.Second

// sessionCleanupInterval matches the CleanUpInterval postgresstore.Config
// previously used, so expired rows are pruned from "sessions" on the same
// cadence as before.
const sessionCleanupInterval = 5 * time.Minute

const (
	sessionPoolConnectTimeout = 5 * time.Second
	sessionPoolMaxIdleTime    = 4 * time.Minute
)

func parseSessionConnConfig(databaseURL string) (*pgx.ConnConfig, error) {
	cfg, err := pgx.ParseConfig(databaseURL)
	if err != nil {
		return nil, err
	}
	cfg.ConnectTimeout = sessionPoolConnectTimeout
	if cfg.RuntimeParams["max_parallel_workers_per_gather"] == "" {
		cfg.RuntimeParams["max_parallel_workers_per_gather"] = "0"
	}
	if cfg.RuntimeParams["idle_in_transaction_session_timeout"] == "" {
		cfg.RuntimeParams["idle_in_transaction_session_timeout"] = "300000"
	}
	if cfg.RuntimeParams["idle_session_timeout"] == "" {
		cfg.RuntimeParams["idle_session_timeout"] = "300000"
	}
	if cfg.RuntimeParams["statement_timeout"] == "" {
		cfg.RuntimeParams["statement_timeout"] = "5000"
	}
	hasTZ := false
	for k, v := range cfg.RuntimeParams {
		if strings.EqualFold(k, "timezone") && v != "" {
			hasTZ = true
			break
		}
	}
	if !hasTZ {
		cfg.RuntimeParams["timezone"] = "UTC"
	}
	return cfg, nil
}

func openSessionDB(databaseURL string, maxOpen int) (*sql.DB, error) {
	cfg, err := parseSessionConnConfig(databaseURL)
	if err != nil {
		return nil, err
	}
	if maxOpen <= 0 {
		maxOpen = database.SessionPoolMaxOpen
	}
	maxIdle := min(database.SessionPoolMaxIdle, maxOpen)
	db := stdlib.OpenDB(*cfg)
	// Coordinated with database.SessionPoolMaxOpen / pgx pool MaxConns so the
	// two pools do not starve each other under Learn + Job traffic. Retire idle
	// connections before Postgres's 5m idle_session_timeout.
	db.SetMaxOpenConns(maxOpen)
	db.SetMaxIdleConns(maxIdle)
	db.SetConnMaxLifetime(time.Hour)
	db.SetConnMaxIdleTime(sessionPoolMaxIdleTime)
	return db, nil
}

func newCtxSessionStore(db *sql.DB) *ctxSessionStore {
	s := &ctxSessionStore{db: db, stopped: make(chan struct{})}
	s.done, s.stop = context.WithCancel(context.Background())
	safe.GoFunc("auth.session_store.cleanup", func() {
		s.runCleanup(sessionCleanupInterval)
	})
	return s
}

func (s *ctxSessionStore) Close() {
	if s == nil {
		return
	}
	s.stop()
	<-s.stopped
}

// --- scs.Store (context-less) — required by the Store interface that
// sm.Store is typed as, but scs prefers the Ctx variants below whenever a
// Store also implements CtxStore, so in practice these are not called on the
// live request path. Keep them correct (bounded, not unbounded) regardless. ---

func (s *ctxSessionStore) Find(token string) ([]byte, bool, error) {
	return s.FindCtx(context.Background(), token)
}

func (s *ctxSessionStore) Commit(token string, b []byte, expiry time.Time) error {
	return s.CommitCtx(context.Background(), token, b, expiry)
}

func (s *ctxSessionStore) Delete(token string) error {
	return s.DeleteCtx(context.Background(), token)
}

// --- scs.CtxStore ---

func (s *ctxSessionStore) FindCtx(ctx context.Context, token string) ([]byte, bool, error) {
	data, _, found, err := s.findWithExpiry(ctx, token)
	return data, found, err
}

func (s *ctxSessionStore) findWithExpiry(ctx context.Context, token string) ([]byte, time.Time, bool, error) {
	ctx, cancel := context.WithTimeout(ctx, sessionStoreTimeout)
	defer cancel()
	var data []byte
	var expiry time.Time
	err := s.db.QueryRowContext(ctx,
		`SELECT data, expiry FROM identity.sessions WHERE token = $1 AND current_timestamp < expiry`,
		token,
	).Scan(&data, &expiry)
	if err == sql.ErrNoRows {
		return nil, time.Time{}, false, nil
	}
	if err != nil {
		return nil, time.Time{}, false, err
	}
	return data, expiry, true, nil
}

func (s *ctxSessionStore) CommitCtx(ctx context.Context, token string, b []byte, expiry time.Time) error {
	ctx, cancel := context.WithTimeout(ctx, sessionStoreTimeout)
	defer cancel()
	_, err := s.db.ExecContext(ctx,
		`INSERT INTO identity.sessions (token, data, expiry) VALUES ($1, $2, $3)
		 ON CONFLICT (token) DO UPDATE SET data = EXCLUDED.data, expiry = EXCLUDED.expiry`,
		token, b, expiry,
	)
	return err
}

func (s *ctxSessionStore) DeleteCtx(ctx context.Context, token string) error {
	ctx, cancel := context.WithTimeout(ctx, sessionStoreTimeout)
	defer cancel()
	_, err := s.db.ExecContext(ctx, `DELETE FROM identity.sessions WHERE token = $1`, token)
	return err
}

// sessionCleanupBatchSize keeps each DELETE short; a tick repeats batches until
// one comes back short, up to sessionCleanupMaxBatches, so a backlog drains
// across ticks instead of growing faster than one batch per interval.
const (
	sessionCleanupBatchSize  = 5000
	sessionCleanupMaxBatches = 100
	sessionCleanupBatchSQL   = `
DELETE FROM identity.sessions
WHERE token IN (
	SELECT token FROM identity.sessions
	WHERE expiry < current_timestamp
	LIMIT 5000
)`
)

type sessionCleanupExecer interface {
	ExecContext(ctx context.Context, query string, args ...any) (sql.Result, error)
}

// cleanupExpiredSessions deletes expired sessions in batches, each under its
// own timeout, and returns how many rows it removed.
func cleanupExpiredSessions(ctx context.Context, db sessionCleanupExecer) (int64, error) {
	var total int64
	for i := 0; i < sessionCleanupMaxBatches; i++ {
		if err := ctx.Err(); err != nil {
			return total, err
		}
		batchCtx, cancel := context.WithTimeout(ctx, sessionStoreTimeout)
		res, err := db.ExecContext(batchCtx, sessionCleanupBatchSQL)
		cancel()
		if err != nil {
			return total, err
		}
		n, err := res.RowsAffected()
		if err != nil {
			return total, err
		}
		total += n
		if n < sessionCleanupBatchSize {
			return total, nil
		}
	}
	return total, nil
}

func (s *ctxSessionStore) runCleanup(interval time.Duration) {
	if interval <= 0 {
		interval = sessionCleanupInterval
	}
	ticker := time.NewTicker(interval)
	defer ticker.Stop()
	defer close(s.stopped)
	for {
		select {
		case <-s.done.Done():
			return
		case <-ticker.C:
			if _, err := cleanupExpiredSessions(s.done, s.db); err != nil && s.done.Err() == nil {
				slog.Error("session store: cleanup failed", "error", err)
			}
		}
	}
}
