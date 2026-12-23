//go:build integration

package interview

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/career/calendly"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

// The unit tests drive the batching through a fake. This one proves the
// statement itself: stale rows close, a recent write stays, a recent
// participant last_seen keeps the room open, and a confirmed booking whose
// meeting has not finished is spared — reserve creates that session days or
// weeks before the slot.
//
// Run: TEST_DATABASE_URL=postgres://... go test -tags=integration ./internal/domains/career/interview/
const idleSweepTitlePrefix = "TEST-IDLE-CLOSE-"

func TestEndSessionsIdleSinceClosesOnlyAbandonedRooms(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	if err := database.Migrate(ctx, pool); err != nil {
		pool.Close()
		t.Fatal(err)
	}
	var ownerID string
	if err := pool.QueryRow(ctx, `
		insert into public.profiles (display_name, is_anonymous)
		values ('Interview idle-close integration', false)
		returning id::text`).Scan(&ownerID); err != nil {
		pool.Close()
		t.Fatal(err)
	}
	cleanup := func() {
		_, _ = pool.Exec(ctx, `
			delete from crm_ops.appointments
			where interview_session_id in (
			  select id from public.interview_sessions where title like $1
			)`, idleSweepTitlePrefix+"%")
		_, _ = pool.Exec(ctx, `
			delete from crm_ops.calendly_event_types
			where public_token like $1`, idleSweepTitlePrefix+"%")
		_, _ = pool.Exec(ctx, `
			delete from public.interview_sessions where title like $1`, idleSweepTitlePrefix+"%")
		_, _ = pool.Exec(ctx, `delete from public.profiles where id = $1::uuid`, ownerID)
	}
	t.Cleanup(pool.Close)
	t.Cleanup(cleanup)

	staleID := seedIdleSession(t, ctx, pool, ownerID, "stale", 16*24*time.Hour)
	freshID := seedIdleSession(t, ctx, pool, ownerID, "fresh", 2*24*time.Hour)
	seenID := seedIdleSession(t, ctx, pool, ownerID, "seen", 16*24*time.Hour)
	bookedID := seedIdleSession(t, ctx, pool, ownerID, "booked", 16*24*time.Hour)
	canceledID := seedIdleSession(t, ctx, pool, ownerID, "canceled-booking", 16*24*time.Hour)

	if _, err := pool.Exec(ctx, `
		insert into public.interview_participants (session_id, profile_id, role, admission_status, last_seen_at)
		values ($1::uuid, $2::uuid, 'host', 'approved', now() - interval '1 day')`,
		seenID, ownerID,
	); err != nil {
		t.Fatal(err)
	}

	var eventTypeID string
	if err := pool.QueryRow(ctx, `
		insert into crm_ops.calendly_event_types (owner_profile_id, public_token, title)
		values ($1::uuid, $2, 'Idle-close booking')
		returning id::text`, ownerID, idleSweepTitlePrefix+"token",
	).Scan(&eventTypeID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
		insert into crm_ops.appointments (
		  booking_origin, event_type_id, owner_profile_id, appointment_start, appointment_end, manage_token,
		  interview_session_id, status
		) values (
		  'calendly', $1::uuid, $2::uuid, now() + interval '14 days', now() + interval '14 days 1 hour',
		  $3, $4::uuid, 'confirmed'
		)`, eventTypeID, ownerID, idleSweepTitlePrefix+"manage-live", bookedID,
	); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
		insert into crm_ops.appointments (
		  booking_origin, event_type_id, owner_profile_id, appointment_start, appointment_end, manage_token,
		  interview_session_id, status
		) values (
		  'calendly', $1::uuid, $2::uuid, now() + interval '14 days', now() + interval '14 days 1 hour',
		  $3, $4::uuid, 'canceled'
		)`, eventTypeID, ownerID, idleSweepTitlePrefix+"manage-canceled", canceledID,
	); err != nil {
		t.Fatal(err)
	}

	store := NewRepository(database.NewDB(pool), WithBookedSessionLookup(calendly.ListConfirmedBookingSessionIDs))
	cutoff := time.Now().UTC().Add(-7 * 24 * time.Hour)

	closed, err := store.EndSessionsIdleSince(ctx, cutoff, 1)
	if err != nil {
		t.Fatal(err)
	}
	if closed != 1 {
		t.Fatalf("closed %d, want the single row the limit allowed", closed)
	}

	closed, err = store.EndSessionsIdleSince(ctx, cutoff, 500)
	if err != nil {
		t.Fatal(err)
	}
	if closed != 1 {
		t.Fatalf("closed %d, want the remaining abandoned row", closed)
	}

	got := sessionStatuses(t, ctx, pool, []string{staleID, freshID, seenID, bookedID, canceledID})
	if got[staleID] != "ended" || got[canceledID] != "ended" {
		t.Fatalf("abandoned rows = %+v, want stale and canceled-booking ended", got)
	}
	if got[freshID] != "active" || got[seenID] != "active" || got[bookedID] != "active" {
		t.Fatalf("kept rows = %+v, want fresh, recently-seen, and booked still active", got)
	}

	if closed, err = store.EndSessionsIdleSince(ctx, cutoff, 500); err != nil || closed != 0 {
		t.Fatalf("closed=%d err=%v, want a clean empty sweep", closed, err)
	}
}

func seedIdleSession(
	t *testing.T,
	ctx context.Context,
	pool *pgxpool.Pool,
	ownerID, suffix string,
	age time.Duration,
) string {
	t.Helper()
	var id string
	if err := pool.QueryRow(ctx, `
		insert into public.interview_sessions (owner_profile_id, title, guest_token, updated_at)
		values ($1::uuid, $2, $3, now() - $4::interval)
		returning id::text`,
		ownerID, idleSweepTitlePrefix+suffix, idleSweepTitlePrefix+suffix+"-token", age.String(),
	).Scan(&id); err != nil {
		t.Fatal(err)
	}
	return id
}

func sessionStatuses(
	t *testing.T,
	ctx context.Context,
	pool *pgxpool.Pool,
	ids []string,
) map[string]string {
	t.Helper()
	out := make(map[string]string, len(ids))
	for _, id := range ids {
		var status string
		if err := pool.QueryRow(ctx,
			`select status from public.interview_sessions where id = $1::uuid`, id,
		).Scan(&status); err != nil {
			t.Fatal(err)
		}
		out[id] = status
	}
	return out
}
