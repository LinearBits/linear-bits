package admin

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

// closedTestDB returns a non-nil *database.DB backed by a closed pgxpool.Pool.
// No network connection is opened; every query fails immediately with ErrClosed.
func closedTestDB() *database.DB {
	pool, err := pgxpool.New(context.Background(), "postgres://admin-test:admin-test@127.0.0.1:1/none?sslmode=disable")
	if err != nil {
		panic("create closed test pool: " + err.Error())
	}
	pool.Close()
	return database.NewDB(pool)
}
