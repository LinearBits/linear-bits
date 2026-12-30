package learning

import (
	"context"
	"fmt"
	"os"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// WithCheckpointGradeLock pins a pooled connection under a session advisory lock
// and its callback uses the same pool, so it deadlocks the pool unless the number
// of callers in it is bounded. These run the real repository against Postgres
// with a deliberately small pool, which is the only place the deadlock shows:
// the Recall Dojo test hung for 25 minutes on exactly this.

func gradeLockTestRepo(t *testing.T, maxConns int32) *Repository {
	t.Helper()
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		t.Fatal(err)
	}
	cfg.MaxConns = maxConns
	pool, err := pgxpool.NewWithConfig(context.Background(), cfg)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	return TestRepository(database.NewDB(pool))
}

const gradeLockTestOwner = "00000000-0000-4000-8000-0000000000a1"

func TestCheckpointGradeCanCompleteWithOneConnection(t *testing.T) {
	repo := gradeLockTestRepo(t, 1)
	ctx, cancel := context.WithTimeout(t.Context(), 2*time.Second)
	defer cancel()
	if err := repo.WithCheckpointGradeLock(ctx, gradeLockTestOwner, "one", func(ctx context.Context) error {
		_, err := repo.db.Pool().Exec(ctx, "select 1")
		return err
	}); err != nil {
		t.Fatalf("single-connection checkpoint grade: %v", err)
	}
}

// Many callers for ONE learner and checkpoint: one holds the lock, the rest wait
// on it, and the holder still needs a connection for its own query.
func TestWithCheckpointGradeLockDoesNotDeadlockASmallPoolOnOneKey(t *testing.T) {
	repo := gradeLockTestRepo(t, 4)
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()

	const callers = 16
	var inside, overlaps, done atomic.Int32
	var wg sync.WaitGroup
	errs := make(chan error, callers)
	for i := 0; i < callers; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			errs <- repo.WithCheckpointGradeLock(ctx, gradeLockTestOwner, "same-key", func(ctx context.Context) error {
				if inside.Add(1) > 1 {
					overlaps.Add(1)
				}
				defer inside.Add(-1)
				// The callback's own query comes from the same pool.
				if _, err := repo.db.Pool().Exec(ctx, `select pg_sleep(0.005)`); err != nil {
					return err
				}
				done.Add(1)
				return nil
			})
		}()
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		if err != nil {
			t.Fatalf("grade lock caller failed (deadlock?): %v", err)
		}
	}
	if got := done.Load(); got != callers {
		t.Fatalf("%d of %d callers ran", got, callers)
	}
	if overlaps.Load() != 0 {
		t.Fatalf("the lock admitted %d overlapping callers for one key", overlaps.Load())
	}
}

// Many callers for DIFFERENT keys never contend on the lock, yet each pins a
// connection and then wants a second: the pool deadlocks on hold-and-wait alone.
func TestWithCheckpointGradeLockDoesNotDeadlockASmallPoolOnManyKeys(t *testing.T) {
	repo := gradeLockTestRepo(t, 4)
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()

	const callers = 16
	var done atomic.Int32
	var wg sync.WaitGroup
	errs := make(chan error, callers)
	for i := 0; i < callers; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			errs <- repo.WithCheckpointGradeLock(ctx, gradeLockTestOwner, fmt.Sprintf("key-%d", i), func(ctx context.Context) error {
				if _, err := repo.db.Pool().Exec(ctx, `select pg_sleep(0.005)`); err != nil {
					return err
				}
				done.Add(1)
				return nil
			})
		}(i)
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		if err != nil {
			t.Fatalf("grade lock caller failed (deadlock?): %v", err)
		}
	}
	if got := done.Load(); got != callers {
		t.Fatalf("%d of %d callers ran", got, callers)
	}
}

// A cancelled caller waiting for a slot must give up without holding anything.
func TestWithCheckpointGradeLockQueuedCallerHonoursCancellation(t *testing.T) {
	repo := gradeLockTestRepo(t, 4) // budget 1
	hold := make(chan struct{})
	entered := make(chan struct{})
	go func() {
		_ = repo.WithCheckpointGradeLock(context.Background(), gradeLockTestOwner, "held", func(context.Context) error {
			close(entered)
			<-hold
			return nil
		})
	}()
	<-entered
	defer close(hold)

	ctx, cancel := context.WithTimeout(context.Background(), 100*time.Millisecond)
	defer cancel()
	err := repo.WithCheckpointGradeLock(ctx, gradeLockTestOwner, "queued", func(context.Context) error {
		t.Error("callback ran for a caller that should still be queued")
		return nil
	})
	if err == nil {
		t.Fatal("a queued caller returned success without running")
	}
}
