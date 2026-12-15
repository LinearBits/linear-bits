//go:build integration

package calendly

import (
	"context"
	"errors"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestAdminCannotCancelAnEndedBooking(t *testing.T) {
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
values ('Calendly admin cancel integration', true)
returning id::text`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		cleanupCtx, cleanupCancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cleanupCancel()
		_, _ = pool.Exec(cleanupCtx, `delete from crm_ops.appointments where id = $1`, bookingID)
		_, _ = pool.Exec(cleanupCtx, `delete from crm_ops.calendly_event_types where id = $1::uuid`, eventTypeID)
		_, _ = pool.Exec(cleanupCtx, `delete from public.profiles where id = $1::uuid`, ownerID)
	})
	token, err := database.NewSessionToken()
	if err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `
insert into crm_ops.calendly_event_types (owner_profile_id, public_token, title)
values ($1::uuid, $2, 'Admin cancel integration')
returning id::text`, ownerID, token).Scan(&eventTypeID); err != nil {
		t.Fatal(err)
	}
	manageToken, err := database.NewSessionToken()
	if err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `
insert into crm_ops.appointments
  (booking_origin, status, event_type_id, owner_profile_id, appointment_start, appointment_end, manage_token)
values ('calendly', 'confirmed', $1::uuid, $2::uuid, now() - interval '2 days', now() - interval '2 days' + interval '30 minutes', $3)
returning id::text`, eventTypeID, ownerID, manageToken).Scan(&bookingID); err != nil {
		t.Fatal(err)
	}

	repo := NewRepository(database.NewDB(pool))
	_, err = repo.AdminCancelBookingWithEffects(ctx, nil, audit.RequestMeta{}, bookingID, "past meeting", bookingEffects{Notification: NotifyCanceled})
	if !errors.Is(err, errAdminConflict) {
		t.Fatalf("cancel of an ended booking err=%v, want errAdminConflict", err)
	}
	var status string
	var effects int
	if err := pool.QueryRow(ctx, `
select b.status, (select count(*) from crm_ops.calendly_booking_outbox e where e.booking_id = b.id)::int
from crm_ops.appointments b where b.id = $1`, bookingID).Scan(&status, &effects); err != nil {
		t.Fatal(err)
	}
	if status != "confirmed" || effects != 0 {
		t.Fatalf("status=%q effects=%d; want the ended booking untouched", status, effects)
	}
}
