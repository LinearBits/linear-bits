package pgkit

import (
	"context"
	"log/slog"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// TryWithAdvisoryLock runs work on one replica. The lock session is detached from
// the pool while work runs, so work can query even a one-connection pool.
func TryWithAdvisoryLock(acquireCtx context.Context, pool *pgxpool.Pool, key string, work func()) (bool, error) {
	conn, err := pool.Acquire(acquireCtx)
	if err != nil {
		return false, err
	}
	var acquired bool
	err = conn.QueryRow(acquireCtx, `select pg_try_advisory_lock(hashtextextended($1, 0))`, key).Scan(&acquired)
	if err == nil && !acquired {
		conn.Release()
		return false, nil
	}
	session := conn.Hijack()
	defer CloseDetachedSession(session)
	if err != nil {
		return false, err
	}
	// The session sits idle while work runs. Under a pool's idle_session_timeout
	// Postgres ended it mid-work, and the lock went to the next replica.
	if _, err := session.Exec(acquireCtx, `set idle_session_timeout = 0`); err != nil {
		return false, err
	}
	work()
	return true, nil
}

// CloseDetachedSession releases session locks by ending a connection removed from its pool.
func CloseDetachedSession(session *pgx.Conn) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := session.Close(ctx); err != nil {
		slog.Warn("close detached database session", "error", err)
	}
}
