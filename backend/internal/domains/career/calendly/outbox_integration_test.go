//go:build integration

package calendly

import (
	"context"
	"errors"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/career/interview"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestBookingEffectQueueLeaseRetryAndDedupe(t *testing.T) {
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
values ('Calendly outbox integration', true)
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
values ($1::uuid, $2, 'Outbox integration')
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
values ('calendly', 'confirmed', $1::uuid, $2::uuid, now() + interval '1 day', now() + interval '1 day 30 minutes', $3)
returning id::text`, eventTypeID, ownerID, manageToken).Scan(&bookingID); err != nil {
		t.Fatal(err)
	}

	booking := Booking{ID: bookingID, OwnerProfileID: ownerID, ManageToken: manageToken, UpdatedAt: time.Now().UTC()}
	effects := bookingEffects{
		EventType:    EventType{ID: eventTypeID, OwnerProfileID: ownerID},
		Notification: NotifyCreated, ProvisionInterview: true,
	}
	for attempt := 0; attempt < 2; attempt++ {
		tx, err := pool.Begin(ctx)
		if err != nil {
			t.Fatal(err)
		}
		if err := enqueueBookingEffects(ctx, tx, booking, effects); err != nil {
			_ = tx.Rollback(ctx)
			t.Fatal(err)
		}
		if err := tx.Commit(ctx); err != nil {
			t.Fatal(err)
		}
	}

	repo := NewRepository(database.NewDB(pool))
	repo.SetBoardProvisioner(func(ctx context.Context, tx pgx.Tx, bookingID, ownerID, title string, limit int) (string, error) {
		return interview.ProvisionBookingBoard(ctx, tx, bookingID, ownerID, title, limit)
	})
	claimed, err := repo.ClaimBookingEffects(ctx, "worker-one", 10, time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	if len(claimed) != 2 {
		t.Fatalf("claimed %d effects, want 2 deduplicated effects", len(claimed))
	}
	if second, err := repo.ClaimBookingEffects(ctx, "worker-two", 10, time.Minute); err != nil || len(second) != 0 {
		t.Fatalf("second worker claimed %d leased effects, err=%v", len(second), err)
	}
	if err := repo.RenewBookingEffect(ctx, claimed[0].ID, "worker-one", time.Minute); err != nil {
		t.Fatalf("owner renewal: %v", err)
	}
	if err := repo.RenewBookingEffect(ctx, claimed[0].ID, "worker-two", time.Minute); !errors.Is(err, errBookingEffectLeaseLost) {
		t.Fatalf("foreign renewal err=%v, want lease lost", err)
	}
	// The tail of a slow batch: the lease ran out before this worker reached
	// the row, and nobody reclaimed it. It is still this worker's to send,
	// without a second attempt charged for a send that never happened.
	if _, err := pool.Exec(ctx, `
update crm_ops.calendly_booking_outbox set locked_at = now() - interval '10 minutes' where id = $1`,
		claimed[0].ID); err != nil {
		t.Fatal(err)
	}
	if err := repo.RenewBookingEffect(ctx, claimed[0].ID, "worker-one", time.Minute); err != nil {
		t.Fatalf("renewal of an expired, unclaimed lease: %v", err)
	}
	if stolen, err := repo.ClaimBookingEffects(ctx, "worker-two", 10, time.Minute); err != nil || len(stolen) != 0 {
		t.Fatalf("renewed effect was reclaimed: %d effects, err=%v", len(stolen), err)
	}
	// Once another worker has reclaimed an expired row, it is theirs.
	if _, err := pool.Exec(ctx, `
update crm_ops.calendly_booking_outbox set locked_at = now() - interval '10 minutes' where id = $1`,
		claimed[0].ID); err != nil {
		t.Fatal(err)
	}
	reclaimed, err := repo.ClaimBookingEffects(ctx, "worker-three", 10, time.Minute)
	if err != nil || len(reclaimed) != 1 || reclaimed[0].ID != claimed[0].ID {
		t.Fatalf("reclaim of the expired row = %+v, err=%v", reclaimed, err)
	}
	if err := repo.RenewBookingEffect(ctx, claimed[0].ID, "worker-one", time.Minute); !errors.Is(err, errBookingEffectLeaseLost) {
		t.Fatalf("renewal after another worker reclaimed err=%v, want lease lost", err)
	}
	// Hand the row back to worker-one, as claimed, for the rest of the test.
	if _, err := pool.Exec(ctx, `
update crm_ops.calendly_booking_outbox set locked_by = 'worker-one', locked_at = now(), attempts = 1 where id = $1`,
		claimed[0].ID); err != nil {
		t.Fatal(err)
	}
	if err := repo.FailBookingEffect(ctx, claimed[0].ID, "worker-one", 0, "retry", false); err != nil {
		t.Fatal(err)
	}
	if err := repo.CompleteBookingEffect(ctx, claimed[1].ID, "worker-one"); err != nil {
		t.Fatal(err)
	}
	retried, err := repo.ClaimBookingEffects(ctx, "worker-two", 10, time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	if len(retried) != 1 || retried[0].ID != claimed[0].ID || retried[0].Attempts != 2 {
		t.Fatalf("retried effects = %+v", retried)
	}
	// The worker's board links only while the booking has none: an owner's
	// own link made in between stands.
	var ownerBoard, workerBoard string
	for _, id := range []*string{&ownerBoard, &workerBoard} {
		code, err := database.NewSessionToken()
		if err != nil {
			t.Fatal(err)
		}
		if err := pool.QueryRow(ctx, `insert into public.interview_sessions (room_code, guest_token, purpose)
values ($1, $2, 'interview') returning id::text`, code[:16], code).Scan(id); err != nil {
			t.Fatal(err)
		}
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from public.interview_sessions where id in ($1::uuid, $2::uuid)`, ownerBoard, workerBoard)
	})
	if _, err := pool.Exec(ctx, `update crm_ops.appointments set interview_session_id = $2::uuid where id = $1`, bookingID, ownerBoard); err != nil {
		t.Fatal(err)
	}
	if _, linked, err := repo.LinkProvisionedBookingInterview(ctx, bookingID, ownerID, workerBoard); err != nil || linked {
		t.Fatalf("worker link over the owner's board linked=%v err=%v", linked, err)
	}
	if _, err := pool.Exec(ctx, `update crm_ops.appointments set interview_session_id = null where id = $1`, bookingID); err != nil {
		t.Fatal(err)
	}
	if status, linked, err := repo.LinkProvisionedBookingInterview(ctx, bookingID, ownerID, workerBoard); err != nil || !linked || status != "confirmed" {
		t.Fatalf("worker link on an unlinked booking status=%q linked=%v err=%v", status, linked, err)
	}
	// A send the daily cap refused hands its attempt back.
	if err := repo.DeferBookingEffect(ctx, retried[0].ID, "worker-two", 0, "daily cap"); err != nil {
		t.Fatal(err)
	}
	if reclaimed, err := repo.ClaimBookingEffects(ctx, "worker-two", 10, time.Minute); err != nil ||
		len(reclaimed) != 1 || reclaimed[0].Attempts != 2 {
		t.Fatalf("after a cap deferral reclaimed=%+v err=%v, want attempts still 2", reclaimed, err)
	}
	if err := repo.CompleteBookingEffect(ctx, retried[0].ID, "worker-two"); err != nil {
		t.Fatal(err)
	}
	var delivered, pending int
	if err := pool.QueryRow(ctx, `
select count(*) filter (where delivered_at is not null),
       count(*) filter (where delivered_at is null and dead_lettered_at is null)
from crm_ops.calendly_booking_outbox
where booking_id = $1`, bookingID).Scan(&delivered, &pending); err != nil {
		t.Fatal(err)
	}
	if delivered != 2 || pending != 0 {
		t.Fatalf("delivered=%d pending=%d", delivered, pending)
	}
	// A delivered row is never dispatched again; the manage token it carried is
	// a bearer capability for the booking and must not stay with it.
	var withToken int
	if err := pool.QueryRow(ctx, `
select count(*) from crm_ops.calendly_booking_outbox
where booking_id = $1 and payload->'booking' ? 'manageToken'`, bookingID).Scan(&withToken); err != nil {
		t.Fatal(err)
	}
	if withToken != 0 {
		t.Fatalf("%d delivered effects still carry the manage token", withToken)
	}
}

func TestBookingReservesAndReleasesLiveBoardAtomically(t *testing.T) {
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
values ('Calendly cancel integration', true)
returning id::text`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		cleanupCtx, cleanupCancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cleanupCancel()
		_, _ = pool.Exec(cleanupCtx, `update crm_ops.appointments set interview_session_id = null where owner_profile_id = $1::uuid`, ownerID)
		_, _ = pool.Exec(cleanupCtx, `delete from public.interview_sessions where owner_profile_id = $1::uuid`, ownerID)
		_, _ = pool.Exec(cleanupCtx, `delete from crm_ops.appointments where owner_profile_id = $1::uuid`, ownerID)
		_, _ = pool.Exec(cleanupCtx, `delete from crm_ops.calendly_event_types where id = $1::uuid`, eventTypeID)
		_, _ = pool.Exec(cleanupCtx, `delete from public.profiles where id = $1::uuid`, ownerID)
	})
	token, err := database.NewSessionToken()
	if err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `
insert into crm_ops.calendly_event_types (owner_profile_id, public_token, title, kind)
values ($1::uuid, $2, 'Cancel integration', 'interview')
returning id::text`, ownerID, token).Scan(&eventTypeID); err != nil {
		t.Fatal(err)
	}
	repo := NewRepository(database.NewDB(pool))
	repo.SetBoardProvisioner(func(ctx context.Context, tx pgx.Tx, bookingID, ownerID, title string, limit int) (string, error) {
		return interview.ProvisionBookingBoard(ctx, tx, bookingID, ownerID, title, limit)
	})
	boardLimit := 1
	et := EventType{ID: eventTypeID, OwnerProfileID: ownerID, Title: "Booked interview", Kind: "interview"}
	reserve := func(start time.Time) (*Booking, error) {
		return repo.CreateBookingWithEffects(ctx, BookingInput{
			EventTypeID: eventTypeID, OwnerID: ownerID, BookerID: ownerID,
			StartsAt: start, EndsAt: start.Add(30 * time.Minute), GuardStart: start, GuardEnd: start.Add(30 * time.Minute),
			InviteeName: "Ada", InviteeEmail: "ada@example.com", InviteePhone: "+15550100000",
		}, bookingEffects{EventType: et, Notification: NotifyCreated, ProvisionInterview: true, InterviewBoardLimit: &boardLimit})
	}
	start := time.Now().UTC().Add(24 * time.Hour)
	booking, err := reserve(start)
	if err != nil || booking.InterviewSessionID == "" {
		t.Fatalf("reservation did not link its board: booking=%#v err=%v", booking, err)
	}
	if _, err := reserve(start.Add(time.Hour)); !errors.Is(err, interview.ErrBoardLimitReached) {
		t.Fatalf("another booking at the board cap: %v", err)
	}
	var bookings, deferredBoards int
	if err := pool.QueryRow(ctx, `
select (select count(*) from crm_ops.appointments where owner_profile_id = $1::uuid),
       (select count(*) from crm_ops.calendly_booking_outbox where booking_id = $2 and effect_kind = 'create_interview')`,
		ownerID, booking.ID).Scan(&bookings, &deferredBoards); err != nil || bookings != 1 || deferredBoards != 0 {
		t.Fatalf("saved bookings=%d deferred boards=%d err=%v", bookings, deferredBoards, err)
	}
	_, ok, err := repo.CancelBookingWithEffects(ctx, booking.ID, ownerID, bookingEffects{EventType: et, Notification: NotifyCanceled})
	if err != nil || !ok {
		t.Fatalf("cancel ok=%v err=%v", ok, err)
	}
	var status string
	if err := pool.QueryRow(ctx, `select status from public.interview_sessions where id = $1::uuid`, booking.InterviewSessionID).Scan(&status); err != nil {
		t.Fatal(err)
	}
	if status != "ended" {
		t.Fatalf("board status = %q after cancel, want ended", status)
	}
	if _, err := reserve(start.Add(time.Hour)); err != nil {
		t.Fatalf("cancel did not release the board slot: %v", err)
	}
	var channels []string
	if err := pool.QueryRow(ctx, `
select coalesce(array_agg(payload->>'channel' order by payload->>'channel'), '{}')
from crm_ops.calendly_booking_outbox where booking_id = $1 and effect_kind = 'notify_canceled'`,
		booking.ID).Scan(&channels); err != nil {
		t.Fatal(err)
	}
	if len(channels) != 2 || channels[0] != channelEmail || channels[1] != channelSMS {
		t.Fatalf("cancel notice channels = %v, want [email sms]", channels)
	}
}
