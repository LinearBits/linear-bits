//go:build integration

package billing

import (
	"context"
	"os"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func TestCancelIntentUsesStoredIntervalAndCurrentPlan(t *testing.T) {
	dbURL := os.Getenv("TEST_DATABASE_URL")
	if dbURL == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	const profileID = "55000000-0000-4000-8000-000000000001"
	const subscriptionID = "sub_cancel_intent_regression"
	_, _ = pool.Exec(ctx, `delete from billing.subscription_events where profile_id=$1::uuid`, profileID)
	_, _ = pool.Exec(ctx, `delete from billing.accounts where user_id=$1::uuid`, profileID)
	_, _ = pool.Exec(ctx, `delete from identity.users where id=$1::uuid`, profileID)
	if _, err := pool.Exec(ctx, `
		insert into identity.users (id, email, display_name, is_anonymous)
		values ($1::uuid, 'cancel-intent-test@example.com', 'Cancel Intent', false)`, profileID); err != nil {
		t.Fatal(err)
	}
	_, err = pool.Exec(ctx, `
		insert into billing.accounts (
			user_id, plan_id, subscription_status, billing_interval, stripe_subscription_id
		) values ($1::uuid, 'starter', 'active', 'year', $2)`, profileID, subscriptionID)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(ctx, `delete from billing.subscription_events where profile_id=$1::uuid`, profileID)
		_, _ = pool.Exec(ctx, `delete from billing.accounts where user_id=$1::uuid`, profileID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id=$1::uuid`, profileID)
	})

	repo := newOwnedRepository(database.NewDB(pool))
	interval, err := repo.BillingInterval(ctx, profileID)
	if err != nil || interval != "year" {
		t.Fatalf("billing interval = %q, err = %v; want year", interval, err)
	}
	if err := repo.RecordCancelIntent(ctx, profileID, subscriptionID, "starter", "other", "", ""); err != nil {
		t.Fatal(err)
	}
	var planID string
	if err := pool.QueryRow(ctx, `
		select plan_id from billing.subscription_events
		where profile_id=$1::uuid and status='cancel_intent'
		  and stripe_subscription_id=$2`, profileID, subscriptionID).Scan(&planID); err != nil {
		t.Fatal(err)
	}
	if planID != "starter" {
		t.Fatalf("recorded plan = %q, want starter", planID)
	}
}
