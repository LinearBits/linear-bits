package auth

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5/pgxpool"
)

// FreePracticeConfigCurrent reports whether platform.site_config holds the
// canonical freeAccess contract matching guestTasteCount.
func FreePracticeConfigCurrent(ctx context.Context, pool *pgxpool.Pool, guestTasteCount int) (bool, error) {
	var current bool
	if err := pool.QueryRow(ctx, `
select coalesce((
  select value @> jsonb_build_object(
      'enabled', true,
      'guestTasteCount', $1::int,
      'templateId', 'free-practice',
      'keepStarterProblems', false
    )
    and value -> 'rules' -> 'difficulties' = '["Easy"]'::jsonb
    and coalesce(jsonb_array_length(value -> 'rules' -> 'courseIds'), 0) = 0
    and coalesce(value -> 'rules' -> 'courseDifficulties', '{}'::jsonb) = '{}'::jsonb
    and coalesce((value -> 'rules' ->> 'guestPreview')::boolean, false) = true
  from platform.site_config
  where key = 'freeAccess'
), false)`, guestTasteCount).Scan(&current); err != nil {
		return false, fmt.Errorf("inspect free-practice config: %w", err)
	}
	return current, nil
}
