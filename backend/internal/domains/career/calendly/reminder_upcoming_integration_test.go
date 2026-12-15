//go:build integration

package calendly

import (
	"context"
	"errors"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Bookings whose due reminders are already claimed must not fill the batch
// cap, or a backlog of sent reminders starves the ones still owed.
func TestUpcomingBookingsReturnsOnlyBookingsOwingADueReminder(t *testing.T) {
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

	var ownerID, eventTypeID string
	if err := pool.QueryRow(ctx, `
insert into public.profiles (display_name, is_anonymous)
values ('Calendly reminder integration', true)
returning id::text`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		cleanupCtx, cleanupCancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cleanupCancel()
		_, _ = pool.Exec(cleanupCtx, `delete from crm_ops.appointments where owner_profile_id = $1::uuid`, ownerID)
		_, _ = pool.Exec(cleanupCtx, `delete from crm_ops.calendly_event_types where id = $1::uuid`, eventTypeID)
		_, _ = pool.Exec(cleanupCtx, `delete from public.profiles where id = $1::uuid`, ownerID)
	})
	token, err := database.NewSessionToken()
	if err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `
insert into crm_ops.calendly_event_types (owner_profile_id, public_token, title)
values ($1::uuid, $2, 'Reminder integration')
returning id::text`, ownerID, token).Scan(&eventTypeID); err != nil {
		t.Fatal(err)
	}
	book := func(startsIn, bookedAgo time.Duration) string {
		t.Helper()
		manageToken, err := database.NewSessionToken()
		if err != nil {
			t.Fatal(err)
		}
		var id string
		if err := pool.QueryRow(ctx, `
insert into crm_ops.appointments
  (booking_origin, status, event_type_id, owner_profile_id, appointment_start, appointment_end, manage_token, created_at, updated_at)
values ('calendly', 'confirmed', $1::uuid, $2::uuid, now() + make_interval(secs => $3), now() + make_interval(secs => $3) + interval '30 minutes', $4,
        now() - make_interval(secs => $5), now() - make_interval(secs => $5))
returning id::text`, eventTypeID, ownerID, startsIn.Seconds(), manageToken, bookedAgo.Seconds()).Scan(&id); err != nil {
			t.Fatal(err)
		}
		return id
	}
	owed := book(30*time.Minute, 48*time.Hour)         // 60-min lead due, unclaimed
	sent := book(40*time.Minute, 48*time.Hour)         // 60-min lead due, already claimed
	notYet := book(3*time.Hour, 48*time.Hour)          // no lead due yet
	bookedLate := book(20*time.Minute, 10*time.Minute) // 60-min lead elapsed before the slot was set

	repo := NewRepository(database.NewDB(pool))
	if claimed, err := repo.ClaimReminder(ctx, sent, 60); err != nil || !claimed {
		t.Fatalf("claim = %v, %v", claimed, err)
	}
	got, err := repo.UpcomingBookings(ctx, time.Now().Add(24*time.Hour), []int{60})
	if err != nil {
		t.Fatal(err)
	}
	ids := map[string]bool{}
	for _, bk := range got {
		ids[bk.ID] = true
	}
	if !ids[owed] {
		t.Fatal("a booking owing a due reminder was not returned")
	}
	for name, id := range map[string]string{"sent": sent, "notYet": notYet, "bookedLate": bookedLate} {
		if ids[id] {
			t.Fatalf("%s booking returned; it owes no due, unclaimed reminder", name)
		}
	}
}

// The claim must not outlive a send that never finished: a crash between a
// committed claim and the send lost the reminder for good. While delivery runs
// the claim is invisible to everyone else, a second instance skips it without
// blocking, and a failed send leaves the reminder owed.
func TestDeliverReminderCommitsTheClaimOnlyWithTheSend(t *testing.T) {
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
	var ownerID, eventTypeID, bookingID string
	if err := pool.QueryRow(ctx, `
insert into public.profiles (display_name, is_anonymous)
values ('Calendly reminder claim integration', true)
returning id::text`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		cleanupCtx, cleanupCancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cleanupCancel()
		_, _ = pool.Exec(cleanupCtx, `delete from crm_ops.appointments where owner_profile_id = $1::uuid`, ownerID)
		_, _ = pool.Exec(cleanupCtx, `delete from crm_ops.calendly_event_types where id = $1::uuid`, eventTypeID)
		_, _ = pool.Exec(cleanupCtx, `delete from public.profiles where id = $1::uuid`, ownerID)
	})
	token, err := database.NewSessionToken()
	if err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `
insert into crm_ops.calendly_event_types (owner_profile_id, public_token, title)
values ($1::uuid, $2, 'Reminder claim integration')
returning id::text`, ownerID, token).Scan(&eventTypeID); err != nil {
		t.Fatal(err)
	}
	manageToken, err := database.NewSessionToken()
	if err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `
insert into crm_ops.appointments (booking_origin, status, event_type_id, owner_profile_id, appointment_start, appointment_end, manage_token)
values ('calendly', 'confirmed', $1::uuid, $2::uuid, now() + interval '30 minutes', now() + interval '1 hour', $3)
returning id::text`, eventTypeID, ownerID, manageToken).Scan(&bookingID); err != nil {
		t.Fatal(err)
	}
	repo := NewRepository(database.NewDB(pool))
	ledgerRows := func() int {
		t.Helper()
		var n int
		if err := pool.QueryRow(ctx, `select count(*) from crm_ops.calendly_booking_reminders where booking_id = $1`, bookingID).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}

	sendErr := errors.New("smtp down")
	claimed, err := repo.DeliverReminder(ctx, bookingID, 60, func(context.Context) error {
		if n := ledgerRows(); n != 0 {
			t.Fatalf("claim visible (%d rows) before the send finished; a crash now would lose it", n)
		}
		other, otherErr := repo.DeliverReminder(ctx, bookingID, 60, func(context.Context) error {
			t.Fatal("a second instance delivered a reminder already in flight")
			return nil
		})
		if other || otherErr != nil {
			t.Fatalf("concurrent claim = %v, %v; want a skip", other, otherErr)
		}
		return sendErr
	})
	if !claimed || !errors.Is(err, sendErr) {
		t.Fatalf("failed send: claimed=%v err=%v", claimed, err)
	}
	if n := ledgerRows(); n != 0 {
		t.Fatalf("failed send left %d claim rows; the reminder would never retry", n)
	}
	if claimed, err := repo.DeliverReminder(ctx, bookingID, 60, func(context.Context) error { return nil }); !claimed || err != nil {
		t.Fatalf("retry: claimed=%v err=%v", claimed, err)
	}
	if n := ledgerRows(); n != 1 {
		t.Fatalf("sent reminder left %d claim rows, want 1", n)
	}
	if claimed, err := repo.DeliverReminder(ctx, bookingID, 60, func(context.Context) error {
		t.Fatal("re-sent a delivered reminder")
		return nil
	}); claimed || err != nil {
		t.Fatalf("after send: claimed=%v err=%v", claimed, err)
	}
}
