//go:build integration

package calendly

import (
	"context"
	"errors"
	"fmt"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestPublicBookingCapsAreCountedInTheDatabase(t *testing.T) {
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
values ('Calendly caps integration', true)
returning id::text`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		cleanupCtx, cleanupCancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cleanupCancel()
		_, _ = pool.Exec(cleanupCtx, `delete from crm_ops.appointments where event_type_id = $1::uuid`, eventTypeID)
		_, _ = pool.Exec(cleanupCtx, `delete from crm_ops.calendly_event_types where id = $1::uuid`, eventTypeID)
		_, _ = pool.Exec(cleanupCtx, `delete from public.profiles where id = $1::uuid`, ownerID)
	})
	token, err := database.NewSessionToken()
	if err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `
insert into crm_ops.calendly_event_types (owner_profile_id, public_token, title)
values ($1::uuid, $2, 'Caps integration')
returning id::text`, ownerID, token).Scan(&eventTypeID); err != nil {
		t.Fatal(err)
	}

	// Unique recipients per run: the outbox ledger is shared with every other
	// test that ever ran against this database.
	run := time.Now().UnixNano()
	email := func(name string) string { return fmt.Sprintf("%s+%d@caps.example.com", name, run) }
	local := fmt.Sprintf("%07d", run%10_000_000)
	phone := "+1 555 " + local[:3] + " " + local[3:]
	verifiedPhone := "+1555" + local

	repo := NewRepository(database.NewDB(pool))
	caps := publicBookingCaps{FutureBookingsPerLink: 2, FutureBookingsPerInvitee: 1, NotificationsPerRecipientDay: 3}
	et := EventType{ID: eventTypeID, OwnerProfileID: ownerID}
	base := time.Now().UTC().Add(72 * time.Hour).Truncate(time.Hour)
	slot := func(n int) (time.Time, time.Time) {
		start := base.Add(time.Duration(n) * time.Hour)
		return start, start.Add(30 * time.Minute)
	}
	reserve := func(n int, inviteeEmail, inviteePhone string) (*Booking, error) {
		start, end := slot(n)
		return repo.CreateBookingWithEffects(ctx, BookingInput{
			EventTypeID: eventTypeID, OwnerID: ownerID, BookerID: ownerID,
			StartsAt: start, EndsAt: end, GuardStart: start, GuardEnd: end,
			InviteeName: "Caps", InviteeEmail: inviteeEmail, InviteePhone: inviteePhone,
		}, bookingEffects{EventType: et, Notification: NotifyCreated, Caps: caps})
	}
	reschedule := func(bk *Booking, n int) error {
		start, end := slot(n)
		_, err := repo.RescheduleBookingByTokenWithEffects(ctx, bk.ManageToken, ownerID, bk.ID, start, end, start, end,
			bookingEffects{EventType: et, Notification: NotifyRescheduled, Caps: caps})
		return err
	}

	ada, err := reserve(0, email("ada"), phone)
	if err != nil {
		t.Fatalf("first reserve: %v", err)
	}
	if _, err := reserve(1, strings.ToUpper(email("ada")), ""); !errors.Is(err, errInviteeBookingCap) {
		t.Fatalf("second upcoming booking for one email: err = %v, want invitee cap", err)
	}
	bob, err := reserve(2, email("bob"), "")
	if err != nil {
		t.Fatalf("second invitee: %v", err)
	}
	for _, wrong := range []struct{ owner, booking string }{{eventTypeID, ada.ID}, {ownerID, bob.ID}} {
		start, end := slot(4)
		changed, err := repo.RescheduleBookingByTokenWithEffects(ctx, ada.ManageToken, wrong.owner, wrong.booking, start, end, start, end,
			bookingEffects{EventType: et, Notification: NotifyRescheduled, Caps: caps})
		if err != nil || changed != nil {
			t.Fatalf("mismatched reschedule updated a booking: found=%t err=%v", changed != nil, err)
		}
	}
	if _, err := reserve(3, email("cara"), ""); !errors.Is(err, errLinkBookingCap) {
		t.Fatalf("third upcoming booking on the link: err = %v, want link cap", err)
	}

	// created + two reschedules = three notifications to ada: the cap.
	for n := 4; n <= 5; n++ {
		if err := reschedule(ada, n); err != nil {
			t.Fatalf("reschedule to slot %d: %v", n, err)
		}
	}
	moved, err := repo.GetBookingByToken(ctx, ada.ManageToken)
	if err != nil || moved == nil {
		t.Fatalf("read moved booking: %v", err)
	}
	if err := reschedule(ada, 5); err != nil {
		t.Fatalf("retry of the current time must succeed at the notification cap: %v", err)
	}
	retried, err := repo.GetBookingByToken(ctx, ada.ManageToken)
	if err != nil || retried == nil || !retried.UpdatedAt.Equal(moved.UpdatedAt) {
		t.Fatalf("retry changed the current booking: found=%t err=%v", retried != nil, err)
	}
	if err := reschedule(ada, 6); !errors.Is(err, errRecipientNotifyCap) {
		t.Fatalf("fourth notification to one email: err = %v, want notification cap", err)
	}

	// Cancel is never capped, and frees room on the link.
	if _, ok, err := repo.CancelBookingByTokenWithEffects(ctx, bob.ManageToken, bookingEffects{EventType: et, Notification: NotifyCanceled}); err != nil || !ok {
		t.Fatalf("cancel: ok=%v err=%v", ok, err)
	}
	// A fresh email cannot reset a phone's count by re-punctuating the number.
	if _, err := reserve(7, email("dan"), strings.ReplaceAll(phone, " ", "-")); !errors.Is(err, errRecipientNotifyCap) {
		t.Fatalf("fourth notification to one phone: err = %v, want notification cap", err)
	}
	if _, err := reserve(8, email("dan"), ""); err != nil {
		t.Fatalf("fresh recipient on a link with room: %v", err)
	}

	// SMS goes only to a phone the booker proved by phone sign-in.
	h := NewHandler(repo, nil, nil, nil)
	if to, err := h.verifiedSMSTo(ctx, *ada); err != nil || to != "" {
		t.Fatalf("unverified phone: to=%q err=%v, want no SMS", to, err)
	}
	if _, err := pool.Exec(ctx, `
insert into public.auth_identities (profile_id, provider, provider_subject, phone_e164, phone_verified)
values ($1::uuid, 'phone', $2, $2, true)`, ownerID, verifiedPhone); err != nil {
		t.Fatal(err)
	}
	if to, err := h.verifiedSMSTo(ctx, *ada); err != nil || to != verifiedPhone {
		t.Fatalf("verified phone: to=%q err=%v, want %q", to, err, verifiedPhone)
	}
	stranger := *ada
	stranger.BookerProfileID = ""
	if to, err := h.verifiedSMSTo(ctx, stranger); err != nil || to != "" {
		t.Fatalf("anonymous booker typing a verified number: to=%q err=%v, want no SMS", to, err)
	}
}
