//go:build integration

package profile

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/privacy"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
)

type testGuestPurgeFailures struct{}

func (testGuestPurgeFailures) SkippedIDs(ctx context.Context, db interface {
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
}, maxAttempts int, retryAfter time.Duration) ([]pgtype.UUID, error) {
	rows, err := db.Query(ctx, `
select profile_id from public.guest_purge_failures
 where attempts >= $1 or last_failed_at > now() - $2::int * interval '1 second'`,
		maxAttempts, int(retryAfter/time.Second))
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[pgtype.UUID])
}

func (testGuestPurgeFailures) RecordFailure(ctx context.Context, db interface {
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
}, id pgtype.UUID, cause error) error {
	_, err := db.Exec(ctx, `
insert into public.guest_purge_failures (profile_id, last_error) values ($1, $2)
on conflict (profile_id) do update
   set attempts = guest_purge_failures.attempts + 1, last_failed_at = now(), last_error = excluded.last_error`,
		id, audit.ClipUTF8(cause.Error(), 500))
	return err
}

// The purge took guests oldest first and stopped at the first failure, so a
// guest whose erasure always failed came back at the head of every batch and
// nothing behind it was ever purged. A failing guest is now recorded and
// skipped: for a day after each failure, and for good after three.
func TestGuestPurgeSkipsAGuestWhoseErasureFails(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	// Dated before any other fixture, and the cutoff sits just after them, so
	// the purge sees these two guests and nobody else.
	seed := func(created time.Time) string {
		t.Helper()
		var id string
		if err := pool.QueryRow(ctx, `insert into public.profiles (display_name, is_anonymous, created_at, updated_at)
values ('guest-purge-it', true, $1, $1) returning id::text`, created).Scan(&id); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { _, _ = pool.Exec(context.Background(), `delete from public.profiles where id = $1::uuid`, id) })
		return id
	}
	stuck := seed(time.Date(1999, 1, 1, 0, 0, 0, 0, time.UTC))
	next := seed(time.Date(1999, 1, 2, 0, 0, 0, 0, time.UTC))
	cutoff := time.Date(1999, 2, 1, 0, 0, 0, 0, time.UTC)

	plan := privacy.NewRegistry()
	if err := plan.Register(privacy.Plan{Owner: "test", ErasureRules: []privacy.ErasureRule{{
		Table: "public.profiles", Column: "id", Action: privacy.ErasureScrub, Reason: "fails for one guest",
		SQL: `select 1 / (case when $1::uuid = '` + stuck + `'::uuid then 0 else 1 end)`,
	}}}); err != nil {
		t.Fatal(err)
	}
	present := func(id string) bool {
		var n int
		if err := pool.QueryRow(ctx, `select count(*) from public.profiles where id = $1::uuid`, id).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n == 1
	}
	attempts := func() int {
		var n int
		if err := pool.QueryRow(ctx, `select coalesce((select attempts from public.guest_purge_failures
where profile_id = $1::uuid), 0)`, stuck).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}

	purged, err := PurgeAbandonedGuests(ctx, pool, plan, testGuestPurgeFailures{}, cutoff, 2)
	if err != nil || purged != 1 {
		t.Fatalf("first batch: purged=%d err=%v, want the guest behind the failing one purged", purged, err)
	}
	if !present(stuck) || present(next) || attempts() != 1 {
		t.Fatalf("after the first batch: stuck present=%v, next present=%v, attempts=%d",
			present(stuck), present(next), attempts())
	}

	// Inside the retry window the failing guest is not even selected.
	if purged, err := PurgeAbandonedGuests(ctx, pool, plan, testGuestPurgeFailures{}, cutoff, 2); err != nil || purged != 0 || attempts() != 1 {
		t.Fatalf("retry inside the window: purged=%d err=%v attempts=%d", purged, err, attempts())
	}

	// After the window it is retried; a batch in which every guest failed is an error.
	if _, err := pool.Exec(ctx, `update public.guest_purge_failures set last_failed_at = now() - interval '2 days'
where profile_id = $1::uuid`, stuck); err != nil {
		t.Fatal(err)
	}
	if _, err := PurgeAbandonedGuests(ctx, pool, plan, testGuestPurgeFailures{}, cutoff, 2); err == nil || attempts() != 2 {
		t.Fatalf("retry after the window: err=%v attempts=%d, want an error and a second attempt", err, attempts())
	}

	// After the last attempt it is left for an operator.
	if _, err := pool.Exec(ctx, `update public.guest_purge_failures
set attempts = $2, last_failed_at = now() - interval '30 days' where profile_id = $1::uuid`,
		stuck, guestPurgeMaxAttempts); err != nil {
		t.Fatal(err)
	}
	if purged, err := PurgeAbandonedGuests(ctx, pool, plan, testGuestPurgeFailures{}, cutoff, 2); err != nil || purged != 0 || attempts() != guestPurgeMaxAttempts {
		t.Fatalf("after the last attempt: purged=%d err=%v attempts=%d", purged, err, attempts())
	}
}
