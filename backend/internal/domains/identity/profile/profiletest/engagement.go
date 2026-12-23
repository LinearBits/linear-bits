package profiletest

import (
	"context"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// EngagementProfile creates a disposable profile that is counted by engagement queries.
// Register pool.Close with t.Cleanup before calling this helper.
func EngagementProfile(t *testing.T, ctx context.Context, pool *pgxpool.Pool, plan string, anonymous bool) string {
	t.Helper()
	var id string
	if err := pool.QueryRow(ctx, `
insert into public.profiles (display_name, plan_id, is_test, is_anonymous, email, email_verified_at)
values ('Engagement fixture', $1, false, $2, case when not $2 then gen_random_uuid()::text || '@example.test' end,
        case when not $2 then now() end)
returning id::text`, plan, anonymous).Scan(&id); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		cleanup, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		if _, err := pool.Exec(cleanup, `delete from public.profiles where id=$1::uuid`, id); err != nil {
			t.Errorf("clean engagement profile: %v", err)
		}
	})
	return id
}
