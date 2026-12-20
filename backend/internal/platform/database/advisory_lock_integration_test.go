//go:build integration

package database

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// Work longer than the pool's idle_session_timeout used to lose the lock
// half-way: Postgres ended the idle lock session and another replica ran too.
func TestAdvisoryLockOutlivesTheIdleSessionTimeout(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		t.Fatal(err)
	}
	cfg.ConnConfig.RuntimeParams["idle_session_timeout"] = "100"
	pool, err := pgxpool.NewWithConfig(t.Context(), cfg)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)

	const key = "test:advisory-lock-idle"
	ran, err := TryWithAdvisoryLock(t.Context(), pool, key, func() {
		time.Sleep(400 * time.Millisecond)
		second, err := TryWithAdvisoryLock(context.Background(), pool, key, func() {})
		if err != nil || second {
			t.Errorf("second holder ran=%v err=%v while the first was still working", second, err)
		}
	})
	if err != nil || !ran {
		t.Fatalf("first holder ran=%v err=%v", ran, err)
	}
	if again, err := TryWithAdvisoryLock(t.Context(), pool, key, func() {}); err != nil || !again {
		t.Fatalf("after release ran=%v err=%v", again, err)
	}
}
