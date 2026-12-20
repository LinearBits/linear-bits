//go:build integration

package admin

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// A pass longer than the pool's idle_session_timeout keeps the lock, and the
// connection goes back to the pool with the timeout it came with.
func TestReferralRewardLockOutlivesTheIdleSessionTimeout(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		t.Fatal(err)
	}
	cfg.MaxConns = 1
	cfg.ConnConfig.RuntimeParams["idle_session_timeout"] = "100"
	pool, err := pgxpool.NewWithConfig(t.Context(), cfg)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	other, err := pgxpool.New(t.Context(), url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(other.Close)

	ran, err := (&ReferralRewardWorker{pool: pool}).withLock(t.Context(), func(ctx context.Context) {
		time.Sleep(400 * time.Millisecond)
		second, err := (&ReferralRewardWorker{pool: other}).withLock(ctx, func(context.Context) {})
		if err != nil || second {
			t.Errorf("second replica ran=%v err=%v while the first was still working", second, err)
		}
	})
	if err != nil || !ran {
		t.Fatalf("first replica ran=%v err=%v", ran, err)
	}
	var timeout string
	if err := pool.QueryRow(t.Context(), `show idle_session_timeout`).Scan(&timeout); err != nil || timeout != "100ms" {
		t.Fatalf("returned connection has idle_session_timeout %q, %v", timeout, err)
	}
	if again, err := (&ReferralRewardWorker{pool: other}).withLock(t.Context(), func(context.Context) {}); err != nil || !again {
		t.Fatalf("after release ran=%v err=%v", again, err)
	}
}
