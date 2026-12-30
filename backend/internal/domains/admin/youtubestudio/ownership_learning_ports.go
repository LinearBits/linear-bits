package youtubestudio

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// StudioArticleStatus returns the live studio article status for slug, or
// ("", false, nil) when no non-deleted studio_article row exists.
func StudioArticleStatus(ctx context.Context, q database.DBTX, slug string) (string, bool, error) {
	var status string
	err := q.QueryRow(ctx,
		`select status from learn.articles where slug = $1 and deleted_at is null`,
		slug,
	).Scan(&status)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", false, nil
	}
	if err != nil {
		return "", false, err
	}
	return status, true, nil
}
