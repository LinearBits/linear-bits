package youtubestudio

import (
	"context"
	"errors"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
)

// StudioArticleStatus returns the live studio article status for slug, or
// ("", false, nil) when no non-deleted studio_article row exists.
func StudioArticleStatus(ctx context.Context, q database.DBTX, slug string) (string, bool, error) {
	var status string
	err := q.QueryRow(ctx,
		`select status from crm_ops.documents where doc_kind = 'studio_article' and slug = $1 and deleted_at is null`,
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
