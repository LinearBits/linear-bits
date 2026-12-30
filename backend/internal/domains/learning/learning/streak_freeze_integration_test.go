package learning

import (
	"context"
	"errors"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func TestStreakFreezeMonthlyAllowanceConcurrent(t *testing.T) {
	pool := openLearningLogicTestPool(t)
	ctx := context.Background()
	owner := uuid.NewString()
	if _, err := pool.Exec(ctx, `insert into identity.users(id) values ($1)`, owner); err != nil {
		t.Fatal(err)
	}
	defer func() {
		_, _ = pool.Exec(ctx, `delete from identity.users where id=$1`, owner)
	}()
	repo := TestRepository(database.NewDB(pool))
	start := time.Date(2026, 11, 1, 0, 0, 0, 0, time.UTC)
	spent := time.Date(2026, 11, 15, 12, 0, 0, 0, time.UTC)
	results := make(chan error, 12)
	var wg sync.WaitGroup
	for i := 0; i < 12; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			results <- repo.UseStreakFreeze(ctx, owner, start.AddDate(0, 0, i), "pro_monthly", 4, spent, time.UTC)
		}(i)
	}
	wg.Wait()
	close(results)
	success := 0
	for err := range results {
		if err == nil {
			success++
		} else if !errors.Is(err, errStreakFreezeLimit) {
			t.Fatal(err)
		}
	}
	freezes, err := repo.ListStreakFreezes(ctx, owner, start)
	if err != nil || success != 4 || len(freezes) != 4 {
		t.Fatalf("success=%d freezes=%v err=%v", success, freezes, err)
	}
	if err := repo.UseStreakFreeze(ctx, owner, freezes[0], "starter", 0, spent, time.UTC); err != nil {
		t.Fatalf("replay should not charge: %v", err)
	}
	// On the 1st, a freeze for last month's day is charged to the new month.
	dec1 := time.Date(2026, 12, 1, 9, 0, 0, 0, time.UTC)
	if err := repo.UseStreakFreeze(ctx, owner, dec1.AddDate(0, 0, -1), "starter", 1, dec1, time.UTC); err != nil {
		t.Fatalf("new month: %v", err)
	}
	if err := repo.UseStreakFreeze(ctx, owner, dec1.AddDate(0, 0, -2), "starter", 1, dec1, time.UTC); !errors.Is(err, errStreakFreezeLimit) {
		t.Fatalf("second freeze spent in December = %v, want the limit", err)
	}
	for _, c := range []struct {
		now  time.Time
		want int
	}{{spent, 4}, {dec1, 1}} {
		if got, err := repo.CountStreakFreezesSpent(ctx, owner, c.now, time.UTC); err != nil || got != c.want {
			t.Fatalf("spent in %s = %d, %v; want %d", c.now.Month(), got, err, c.want)
		}
	}
}

func openLearningLogicTestPool(t *testing.T) *pgxpool.Pool {
	t.Helper()
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL is not set")
	}
	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(strings.ToLower(cfg.ConnConfig.Database), "test") {
		t.Fatal("requires a test database")
	}
	cfg.MaxConns = 16
	ctx := context.Background()
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	return pool
}
