package calendly

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type reminderClaimStore struct {
	Store
	booking  Booking
	claimed  int
	released []int
	ledger   map[string]map[int]bool
}

func (s *reminderClaimStore) UpcomingBookings(context.Context, time.Time, []int) ([]Booking, error) {
	return []Booking{s.booking}, nil
}

func (s *reminderClaimStore) GetEventTypeByID(context.Context, string) (*EventType, error) {
	return &EventType{ID: "et-1", Title: "Intro"}, nil
}

func (s *reminderClaimStore) DeliverReminder(ctx context.Context, _ string, leadMin int, deliver func(context.Context) error) (bool, error) {
	s.claimed++
	if err := deliver(ctx); err != nil {
		s.released = append(s.released, leadMin)
		return true, err
	}
	return true, nil
}

func (s *reminderClaimStore) ClaimedReminderLeads(context.Context, []string) (map[string]map[int]bool, error) {
	return s.ledger, nil
}

type failingNotifier struct{ calls int }

func (f *failingNotifier) Notify(ctx context.Context, ev NotificationEvent) {
	_ = f.Deliver(ctx, ev)
}

func (f *failingNotifier) Deliver(context.Context, NotificationEvent) error {
	f.calls++
	return errors.New("smtp down")
}

func TestReminderClaimReleasedWhenDeliveryFails(t *testing.T) {
	now := time.Now().UTC()
	store := &reminderClaimStore{booking: Booking{
		ID:           "booking-1",
		EventTypeID:  "et-1",
		StartsAt:     now.Add(50 * time.Minute),
		UpdatedAt:    now.Add(-48 * time.Hour),
		InviteeEmail: "invitee@example.com",
	}}
	notifier := &failingNotifier{}
	h := &Handler{repo: store, notifier: notifier}

	h.runReminderPass(context.Background(), []int{60}, 60)

	if notifier.calls != 1 {
		t.Fatalf("notifier calls = %d, want 1", notifier.calls)
	}
	if len(store.released) != 1 || store.released[0] != 60 {
		t.Fatalf("released = %v, want [60] so the reminder retries", store.released)
	}
}

// A due lead stays due until the meeting starts, so a send the provider keeps
// refusing was retried every tick against the shared daily mail cap.
func TestFailedReminderBacksOffBetweenPasses(t *testing.T) {
	now := time.Now().UTC()
	store := &reminderClaimStore{booking: Booking{
		ID:           "booking-1",
		EventTypeID:  "et-1",
		StartsAt:     now.Add(50 * time.Minute),
		UpdatedAt:    now.Add(-48 * time.Hour),
		InviteeEmail: "invitee@example.com",
	}}
	notifier := &failingNotifier{}
	h := &Handler{repo: store, notifier: notifier}

	h.runReminderPass(context.Background(), []int{60}, 60)
	h.runReminderPass(context.Background(), []int{60}, 60)
	if notifier.calls != 1 {
		t.Fatalf("notifier calls = %d, want 1 inside the backoff window", notifier.calls)
	}

	key := reminderRetryKey(store.booking, 60)
	h.reminderRetry.mu.Lock()
	retry := h.reminderRetry.state[key]
	retry.next = now.Add(-time.Second)
	h.reminderRetry.state[key] = retry
	h.reminderRetry.mu.Unlock()
	h.runReminderPass(context.Background(), []int{60}, 60)
	if notifier.calls != 2 {
		t.Fatalf("notifier calls = %d, want a retry once the backoff elapsed", notifier.calls)
	}
	h.reminderRetry.mu.Lock()
	failures, next := h.reminderRetry.state[key].failures, h.reminderRetry.state[key].next
	h.reminderRetry.mu.Unlock()
	if failures != 2 || next.Sub(now) < 2*reminderTick-time.Second {
		t.Fatalf("after two failures: failures=%d next in %s, want 2 and about %s", failures, next.Sub(now), 2*reminderTick)
	}
}

func TestReminderBackoffIsCappedAndPruned(t *testing.T) {
	now := time.Now().UTC()
	var b reminderBackoff
	for i := 0; i < 20; i++ {
		b.failed("k", now.Add(time.Hour), now)
	}
	if got := b.state["k"].next.Sub(now); got != reminderRetryMax {
		t.Fatalf("backoff after 20 failures = %s, want %s", got, reminderRetryMax)
	}
	b.prune(now.Add(time.Hour))
	if len(b.state) != 0 {
		t.Fatalf("state after the meeting started = %v, want empty", b.state)
	}
}

func TestReminderClaimKeptWhenDeliverySucceeds(t *testing.T) {
	now := time.Now().UTC()
	store := &reminderClaimStore{booking: Booking{
		ID:          "booking-1",
		EventTypeID: "et-1",
		StartsAt:    now.Add(50 * time.Minute),
		UpdatedAt:   now.Add(-48 * time.Hour),
	}}
	h := &Handler{repo: store, notifier: logNotifier{}}

	h.runReminderPass(context.Background(), []int{60}, 60)

	if store.claimed != 1 {
		t.Fatalf("claims = %d, want 1", store.claimed)
	}
	if len(store.released) != 0 {
		t.Fatalf("released = %v, want none after a successful send", store.released)
	}
}

func TestReminderPassSkipsLeadsAlreadyInTheLedger(t *testing.T) {
	now := time.Now().UTC()
	store := &reminderClaimStore{
		booking: Booking{
			ID:          "booking-1",
			EventTypeID: "et-1",
			StartsAt:    now.Add(50 * time.Minute),
			UpdatedAt:   now.Add(-48 * time.Hour),
		},
		ledger: map[string]map[int]bool{"booking-1": {60: true, 1440: true}},
	}
	h := &Handler{repo: store, notifier: logNotifier{}}

	h.runReminderPass(context.Background(), []int{1440, 60}, 1440)

	if store.claimed != 0 {
		t.Fatalf("claims = %d, want 0 for leads the ledger already holds", store.claimed)
	}
}

type keyRecordingNotifier struct{ keys []string }

func (n *keyRecordingNotifier) Notify(ctx context.Context, ev NotificationEvent) {
	_ = n.Deliver(ctx, ev)
}

func (n *keyRecordingNotifier) Deliver(_ context.Context, ev NotificationEvent) error {
	n.keys = append(n.keys, ev.IdempotencyKey)
	return nil
}

func TestRescheduledReminderGetsItsOwnProviderKey(t *testing.T) {
	now := time.Now().UTC()
	store := &reminderClaimStore{booking: Booking{
		ID:          "booking-1",
		EventTypeID: "et-1",
		StartsAt:    now.Add(50 * time.Minute),
		UpdatedAt:   now.Add(-48 * time.Hour),
	}}
	notifier := &keyRecordingNotifier{}
	h := &Handler{repo: store, notifier: notifier}
	h.runReminderPass(context.Background(), []int{60}, 60)

	// Rescheduled in place: same id, cleared ledger, a new start.
	store.booking.StartsAt = now.Add(55 * time.Minute)
	store.booking.UpdatedAt = now.Add(-10 * time.Minute)
	h.runReminderPass(context.Background(), []int{60}, 60)

	if len(notifier.keys) != 2 || notifier.keys[0] == notifier.keys[1] {
		t.Fatalf("idempotency keys = %v, want two distinct keys", notifier.keys)
	}
}

type failingProfiles struct{}

func (failingProfiles) ProfileByID(context.Context, string) (*identitykit.Profile, error) {
	return nil, errors.New("db blip")
}

// A transient owner lookup used to send the invitee's reminder alone and keep
// the claim, so the host's copy was dropped for good.
func TestReminderOwnerLookupFailureReleasesTheClaim(t *testing.T) {
	now := time.Now().UTC()
	store := &reminderClaimStore{booking: Booking{
		ID:          "booking-1",
		EventTypeID: "et-1",
		StartsAt:    now.Add(50 * time.Minute),
		UpdatedAt:   now.Add(-48 * time.Hour),
	}}
	notifier := &effectNotifier{}
	h := &Handler{repo: &ownedEventTypeStore{store}, notifier: notifier, profiles: failingProfiles{}}

	h.runReminderPass(context.Background(), []int{60}, 60)

	if len(store.released) != 1 || store.released[0] != 60 {
		t.Fatalf("released = %v, want [60] so both copies retry", store.released)
	}
	if notifier.event.Booking.ID != "" {
		t.Fatal("the invitee's copy went out without the host's")
	}
}

type ownedEventTypeStore struct{ *reminderClaimStore }

func (s *ownedEventTypeStore) GetEventTypeByID(context.Context, string) (*EventType, error) {
	return &EventType{ID: "et-1", Title: "Intro", OwnerProfileID: "owner-1"}, nil
}

type twoBookingStore struct {
	*reminderClaimStore
	bookings []Booking
}

func (s *twoBookingStore) UpcomingBookings(context.Context, time.Time, []int) ([]Booking, error) {
	return s.bookings, nil
}

type slowNotifier struct {
	delay time.Duration
	sent  []string
}

func (n *slowNotifier) Notify(ctx context.Context, ev NotificationEvent) { _ = n.Deliver(ctx, ev) }

func (n *slowNotifier) Deliver(_ context.Context, ev NotificationEvent) error {
	time.Sleep(n.delay)
	n.sent = append(n.sent, ev.Booking.ID)
	return nil
}

// Reminders go out one at a time; behind a slow provider a later one came up
// after its meeting had already started.
func TestReminderPassSkipsAMeetingThatStartedDuringThePass(t *testing.T) {
	now := time.Now().UTC()
	store := &twoBookingStore{reminderClaimStore: &reminderClaimStore{}, bookings: []Booking{
		{ID: "first", EventTypeID: "et-1", StartsAt: now.Add(50 * time.Minute), UpdatedAt: now.Add(-48 * time.Hour)},
		{ID: "starting", EventTypeID: "et-1", StartsAt: now.Add(150 * time.Millisecond), UpdatedAt: now.Add(-48 * time.Hour)},
	}}
	notifier := &slowNotifier{delay: 300 * time.Millisecond}
	h := &Handler{repo: store, notifier: notifier}

	h.runReminderPass(context.Background(), []int{60}, 60)

	if len(notifier.sent) != 1 || notifier.sent[0] != "first" {
		t.Fatalf("sent %v, want only the meeting that has not started", notifier.sent)
	}
}

type changedBookingStore struct {
	*reminderClaimStore
	current *Booking
}

func (s *changedBookingStore) GetBookingByToken(context.Context, string) (*Booking, error) {
	return s.current, nil
}

// A pass sends from the snapshot it read at the start, one reminder at a time.
// A booking canceled or moved meanwhile got a reminder for a meeting that no
// longer stands, and the committed claim suppressed the moved time's reminder.
func TestReminderPassDropsABookingChangedSinceItWasRead(t *testing.T) {
	now := time.Now().UTC()
	queued := Booking{
		ID:           "booking-1",
		EventTypeID:  "et-1",
		Status:       "confirmed",
		ManageToken:  "manage-1",
		StartsAt:     now.Add(50 * time.Minute),
		UpdatedAt:    now.Add(-48 * time.Hour),
		InviteeEmail: "invitee@example.com",
	}
	canceled := queued
	canceled.Status = "canceled"
	moved := queued
	moved.StartsAt = now.Add(3 * time.Hour)
	for name, current := range map[string]*Booking{"canceled": &canceled, "moved": &moved, "gone": nil} {
		t.Run(name, func(t *testing.T) {
			store := &changedBookingStore{reminderClaimStore: &reminderClaimStore{booking: queued}, current: current}
			notifier := &keyRecordingNotifier{}
			h := &Handler{repo: store, notifier: notifier}

			h.runReminderPass(context.Background(), []int{60}, 60)

			if len(notifier.keys) != 0 {
				t.Fatalf("sent %d reminders for a booking that was %s", len(notifier.keys), name)
			}
			if len(store.released) != 1 {
				t.Fatalf("released = %v, want the claim rolled back", store.released)
			}
			if len(h.reminderRetry.state) != 0 {
				t.Fatalf("backoff state = %v, want none for a stale booking", h.reminderRetry.state)
			}
		})
	}

	unchanged := queued
	store := &changedBookingStore{reminderClaimStore: &reminderClaimStore{booking: queued}, current: &unchanged}
	notifier := &keyRecordingNotifier{}
	h := &Handler{repo: store, notifier: notifier}
	h.runReminderPass(context.Background(), []int{60}, 60)
	if len(notifier.keys) != 1 || len(store.released) != 0 {
		t.Fatalf("unchanged booking: sent %d, released %v; want one send kept", len(notifier.keys), store.released)
	}
}

type ownerLookupBookingStore struct {
	*reminderClaimStore
	current *Booking
	calls   int
}

func (s *ownerLookupBookingStore) GetBooking(_ context.Context, id, ownerID string) (*Booking, error) {
	s.calls++
	if id == s.booking.ID && ownerID == s.booking.OwnerProfileID {
		return s.current, nil
	}
	return nil, nil
}

func TestReminderStaleFallsBackToGetBookingWithoutManageToken(t *testing.T) {
	now := time.Now().UTC()
	queued := Booking{
		ID:             "booking-1",
		OwnerProfileID: "owner-1",
		EventTypeID:    "et-1",
		Status:         "confirmed",
		ManageToken:    "",
		StartsAt:       now.Add(50 * time.Minute),
		UpdatedAt:      now.Add(-48 * time.Hour),
		InviteeEmail:   "invitee@example.com",
	}
	canceled := queued
	canceled.Status = "canceled"
	moved := queued
	moved.StartsAt = now.Add(3 * time.Hour)
	for name, current := range map[string]*Booking{"canceled": &canceled, "moved": &moved, "gone": nil} {
		t.Run(name, func(t *testing.T) {
			store := &ownerLookupBookingStore{reminderClaimStore: &reminderClaimStore{booking: queued}, current: current}
			notifier := &keyRecordingNotifier{}
			h := &Handler{repo: store, notifier: notifier}

			h.runReminderPass(context.Background(), []int{60}, 60)

			if store.calls != 1 {
				t.Fatalf("GetBooking calls = %d, want 1", store.calls)
			}
			if len(notifier.keys) != 0 || len(store.released) != 1 {
				t.Fatalf("%s: sent %d, released %v; want dropped and rolled back", name, len(notifier.keys), store.released)
			}
		})
	}
	unchanged := queued
	store := &ownerLookupBookingStore{reminderClaimStore: &reminderClaimStore{booking: queued}, current: &unchanged}
	notifier := &keyRecordingNotifier{}
	h := &Handler{repo: store, notifier: notifier}
	h.runReminderPass(context.Background(), []int{60}, 60)
	if store.calls != 1 || len(notifier.keys) != 1 || len(store.released) != 0 {
		t.Fatalf("unchanged: calls=%d sent=%d released=%v", store.calls, len(notifier.keys), store.released)
	}
}
