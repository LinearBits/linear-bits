//go:build integration

package learning

import (
	"context"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func TestProblemStatsRefreshRequiresVerifiedLearner(t *testing.T) {
	body, err := os.ReadFile("problem_stats_repository.go")
	if err != nil {
		t.Fatal(err)
	}
	src := string(body)
	if !strings.Contains(src, "and s.qualified") {
		t.Fatal("reported accepted stats must require a verified learner")
	}
	if !strings.Contains(src, "pp.run_passed") {
		t.Fatal("learner qualification must come from problem_progress.run_passed")
	}
}

func TestProblemStatsRefreshLockIsTransactionScopedAndNonBlocking(t *testing.T) {
	if !strings.Contains(problemStatsRefreshLockSQL, "pg_try_advisory_xact_lock") {
		t.Fatalf("refresh lock is not non-blocking: %s", problemStatsRefreshLockSQL)
	}

	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := t.Context()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}

	leader, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer leader.Rollback(context.Background()) //nolint:errcheck
	var locked bool
	if err := leader.QueryRow(ctx, problemStatsRefreshLockSQL).Scan(&locked); err != nil || !locked {
		t.Fatalf("leader lock = %v, %v", locked, err)
	}

	start := time.Now()
	n, err := TestRepository(database.NewDB(pool)).RefreshProblemStats(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if n != 0 {
		t.Fatalf("follower refreshed %d rows, want 0", n)
	}
	if elapsed := time.Since(start); elapsed > time.Second {
		t.Fatalf("follower waited %s behind leader lock", elapsed)
	}
}
