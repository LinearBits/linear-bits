package billingtest

import (
	"context"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// SeedAccountPlan upserts a disposable billing.accounts plan row for userID
// and removes it during test cleanup.
func SeedAccountPlan(t *testing.T, ctx context.Context, pool *pgxpool.Pool, userID, plan string) {
	t.Helper()
	if plan == "" {
		return
	}
	status := "none"
	if plan != "free" {
		status = "active"
	}
	if _, err := pool.Exec(ctx, `
insert into billing.accounts (user_id, plan_id, subscription_status)
values ($1::uuid, $2, $3)
on conflict (user_id) do update set plan_id = excluded.plan_id, subscription_status = excluded.subscription_status`,
		userID, plan, status); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		cleanup, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_, _ = pool.Exec(cleanup, `delete from billing.accounts where user_id=$1::uuid`, userID)
	})
}
