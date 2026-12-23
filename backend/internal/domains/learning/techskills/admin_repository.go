package techskills

import (
	"errors"

	"github.com/jackc/pgx/v5/pgconn"
)

func classifyMutationError(err error) (code string, ok bool) {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		return pgErr.Code, true
	}
	return "", false
}
