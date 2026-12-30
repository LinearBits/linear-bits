package database

import (
	"context"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/shared/pgkit"
)

func TryWithAdvisoryLock(acquireCtx context.Context, pool *pgxpool.Pool, key string, work func()) (bool, error) {
	return pgkit.TryWithAdvisoryLock(acquireCtx, pool, key, work)
}

func CloseDetachedSession(session *pgx.Conn) {
	pgkit.CloseDetachedSession(session)
}
