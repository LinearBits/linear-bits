package orbit

import (
	"context"

	"github.com/jackc/pgx/v5/pgconn"
)

// auditExecutor is what audit.Record needs; *pgxpool.Pool satisfies it.
type auditExecutor interface {
	Exec(context.Context, string, ...any) (pgconn.CommandTag, error)
}
