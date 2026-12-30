package admin

import (
	"context"
	"net/http"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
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

type clientErrorsDenyAuth struct{ p *identitykit.Profile }

func (a clientErrorsDenyAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return a.p, 0, ""
}

func (clientErrorsDenyAuth) StartImpersonation(context.Context, string) error { return nil }
