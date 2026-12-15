package database

import (
	"context"

	"github.com/LinearBits/linear-bits/shared/pgkit"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TryWithAdvisoryLock(acquireCtx context.Context, pool *pgxpool.Pool, key string, work func()) (bool, error) {
	return pgkit.TryWithAdvisoryLock(acquireCtx, pool, key, work)
}

func CloseDetachedSession(session *pgx.Conn) {
	pgkit.CloseDetachedSession(session)
}
