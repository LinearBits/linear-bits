//go:build integration

package calendly

import (
	"context"
	"errors"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Parallel creates used to each count the owner's active links before any of
// them inserted, so a Free owner one short of the cap ended up several over
// it. The count and the insert now share one transaction under the owner's
// lock, and a reactivation is held to the same cap.
func TestBookingLinkCapHoldsUnderParallelWrites(t *testing.T) {
	databaseURL := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if databaseURL == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	var ownerID string
	if err := pool.QueryRow(ctx, `
insert into public.profiles (display_name, is_anonymous)
values ('Calendly link cap integration', true)
returning id::text`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		cleanupCtx, cleanupCancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cleanupCancel()
		_, _ = pool.Exec(cleanupCtx, `delete from crm_ops.calendly_event_types where owner_profile_id = $1::uuid`, ownerID)
		_, _ = pool.Exec(cleanupCtx, `delete from public.profiles where id = $1::uuid`, ownerID)
	})
	repo := NewRepository(database.NewDB(pool))
	activeLinks := func() int {
		var n int
		if err := pool.QueryRow(ctx, `
select count(*)::int from crm_ops.calendly_event_types
where owner_profile_id = $1::uuid and status = 'active'`, ownerID).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}

	const limit = 2
	var (
		wg       sync.WaitGroup
		mu       sync.Mutex
		created  []string
		refusals int
	)
	for range 8 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			et, err := repo.CreateEventTypeWithinLimit(ctx, ownerID, EventTypeInput{
				Title: "Intro", DurationMinutes: 30, MaxAdvanceDays: 60, Timezone: "UTC", Kind: "meeting",
			}, limit)
			mu.Lock()
			defer mu.Unlock()
			switch {
			case errors.Is(err, ErrBookingLinkLimit):
				refusals++
			case err != nil:
				t.Error(err)
			default:
				created = append(created, et.ID)
			}
		}()
	}
	wg.Wait()
	if len(created) != limit || refusals != 8-limit || activeLinks() != limit {
		t.Fatalf("created=%d refused=%d active=%d, want exactly %d links", len(created), refusals, activeLinks(), limit)
	}

	archived := "archived"
	if _, ok, err := repo.UpdateEventType(ctx, created[0], ownerID, EventTypePatch{Status: &archived}); err != nil || !ok {
		t.Fatalf("archive: ok=%v err=%v", ok, err)
	}
	active := "active"
	var (
		reactivations sync.WaitGroup
		replacement   error
		reactivated   error
	)
	reactivations.Add(2)
	go func() {
		defer reactivations.Done()
		_, replacement = repo.CreateEventTypeWithinLimit(ctx, ownerID, EventTypeInput{
			Title: "Replacement", DurationMinutes: 30, MaxAdvanceDays: 60, Timezone: "UTC", Kind: "meeting",
		}, limit)
	}()
	go func() {
		defer reactivations.Done()
		_, _, reactivated = repo.UpdateEventTypeWithinLimit(ctx, created[0], ownerID, EventTypePatch{Status: &active}, limit)
	}()
	reactivations.Wait()
	if (replacement == nil) == (reactivated == nil) || activeLinks() != limit {
		t.Fatalf("replacement=%v reactivation=%v active=%d: exactly one may take the freed slot", replacement, reactivated, activeLinks())
	}
	// Re-activating a link that is already active changes nothing the cap counts.
	if _, ok, err := repo.UpdateEventTypeWithinLimit(ctx, created[1], ownerID, EventTypePatch{Status: &active}, limit); err != nil || !ok {
		t.Fatalf("already-active link: ok=%v err=%v", ok, err)
	}
}
