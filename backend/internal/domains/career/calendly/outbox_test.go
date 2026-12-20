package calendly

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/shared/mail"
)

type effectQueueStore struct {
	Store
	effects   []bookingEffect
	completed []int64
	failed    []int64
	deferred  []int64
	dead      bool
	retry     time.Duration
	booking   Booking
	linked    string
	// linkStatus, when set, is the status the link's returned row carries: a
	// cancel that committed between the provisioner's check and the link.
	linkStatus string
	// ownerLinks, when set, is a board the owner links between the worker's
	// check and its own link.
	ownerLinks string
	ended      []string
	renewErr   map[int64]error
	renewed    []int64
}

func (s *effectQueueStore) RenewBookingEffect(_ context.Context, id int64, _ string, lease time.Duration) error {
	if lease <= bookingEffectDispatchTimeout {
		return errors.New("lease does not cover a dispatch")
	}
	s.renewed = append(s.renewed, id)
	return s.renewErr[id]
}

func (s *effectQueueStore) ClaimBookingEffects(context.Context, string, int, time.Duration) ([]bookingEffect, error) {
	effects := s.effects
	s.effects = nil
	return effects, nil
}

func (s *effectQueueStore) CompleteBookingEffect(_ context.Context, id int64, _ string) error {
	s.completed = append(s.completed, id)
	return nil
}

func (s *effectQueueStore) FailBookingEffect(_ context.Context, id int64, _ string, retry time.Duration, _ string, dead bool) error {
	s.failed = append(s.failed, id)
	s.retry, s.dead = retry, dead
	return nil
}

func (s *effectQueueStore) DeferBookingEffect(_ context.Context, id int64, _ string, retry time.Duration, _ string) error {
	s.deferred = append(s.deferred, id)
	s.retry = retry
	return nil
}

func (s *effectQueueStore) GetBooking(context.Context, string, string) (*Booking, error) {
	bk := s.booking
	return &bk, nil
}

func (s *effectQueueStore) LinkProvisionedBookingInterview(_ context.Context, _, _ string, sessionID string) (string, bool, error) {
	if s.ownerLinks != "" {
		s.booking.InterviewSessionID = s.ownerLinks
		return "", false, nil
	}
	s.linked = sessionID
	if s.linkStatus != "" {
		return s.linkStatus, true, nil
	}
	return s.booking.Status, true, nil
}

func (s *effectQueueStore) EndBookingInterview(_ context.Context, bookingID string) error {
	s.ended = append(s.ended, bookingID)
	return nil
}

type effectNotifier struct {
	event NotificationEvent
	err   error
}

func (n *effectNotifier) Notify(ctx context.Context, event NotificationEvent) {
	_ = n.Deliver(ctx, event)
}

func (n *effectNotifier) Deliver(_ context.Context, event NotificationEvent) error {
	n.event = event
	return n.err
}

type effectInterviewCreator struct {
	bookingID string
}

func (*effectInterviewCreator) CreateInterviewSession(context.Context, string, string) (string, error) {
	return "legacy-session", nil
}

func (c *effectInterviewCreator) CreateInterviewSessionForBooking(_ context.Context, bookingID, _, _ string) (string, error) {
	c.bookingID = bookingID
	return "session-1", nil
}

func TestBookingEffectPassCompletesNotification(t *testing.T) {
	store := &effectQueueStore{effects: []bookingEffect{{
		ID: 42, Kind: effectNotifyCreated, Attempts: 1,
		Payload: bookingEffectPayload{
			Booking:   Booking{ID: "booking-1", ManageToken: "token"},
			EventType: EventType{Title: "Screen"},
		},
	}}, booking: Booking{ID: "booking-1", Status: "confirmed"}}
	notifier := &effectNotifier{}
	h := NewHandler(store, nil, nil, notifier)
	h.runBookingEffectPass(context.Background(), store, "worker-1")
	if len(store.completed) != 1 || store.completed[0] != 42 || len(store.failed) != 0 {
		t.Fatalf("completed=%v failed=%v", store.completed, store.failed)
	}
	if notifier.event.IdempotencyKey != "calendly-42" || notifier.event.Kind != NotifyCreated {
		t.Fatalf("notification = %+v", notifier.event)
	}
}

func TestBookingEffectPassDeadLettersAfterBoundedRetries(t *testing.T) {
	store := &effectQueueStore{effects: []bookingEffect{{
		ID: 9, Kind: effectNotifyCanceled, Attempts: bookingEffectMaxAttempts,
		Payload: bookingEffectPayload{Booking: Booking{ID: "booking-1"}},
	}}}
	h := NewHandler(store, nil, nil, &effectNotifier{err: errors.New("provider unavailable")})
	h.runBookingEffectPass(context.Background(), store, "worker-1")
	if len(store.failed) != 1 || store.failed[0] != 9 || !store.dead {
		t.Fatalf("failed=%v dead=%v", store.failed, store.dead)
	}
}

func TestBookingEffectPassHoldsCappedMailForTheNextUTCDay(t *testing.T) {
	store := &effectQueueStore{effects: []bookingEffect{{
		ID: 9, Kind: effectNotifyCreated, Attempts: bookingEffectMaxAttempts,
		Payload: bookingEffectPayload{Booking: Booking{ID: "booking-1"}},
	}}, booking: Booking{ID: "booking-1", Status: "confirmed"}}
	capped := errors.Join(mail.ErrDailySendCap, mail.ErrDailySendCap)
	h := NewHandler(store, nil, nil, &effectNotifier{err: capped})
	before := time.Now().UTC()
	h.runBookingEffectPass(context.Background(), store, "worker-1")
	if len(store.deferred) != 1 || len(store.failed) != 0 || store.dead {
		t.Fatalf("deferred=%v failed=%v dead=%v: a capped send must wait without spending an attempt", store.deferred, store.failed, store.dead)
	}
	midnight := before.Truncate(24 * time.Hour).Add(24 * time.Hour)
	if at := before.Add(store.retry); at.Before(midnight.Add(-time.Second)) || at.After(midnight.Add(time.Second)) {
		t.Fatalf("retry at %s, want the next UTC midnight %s", at, midnight)
	}
}

func TestBookingEffectRetryIsBounded(t *testing.T) {
	if got := bookingEffectRetry(1); got != 5*time.Second {
		t.Fatalf("first retry = %s", got)
	}
	if got := bookingEffectRetry(20); got != 30*time.Minute {
		t.Fatalf("capped retry = %s", got)
	}
}

func TestInterviewEffectUsesIdempotentProvisioner(t *testing.T) {
	store := &effectQueueStore{booking: Booking{ID: "booking-1", OwnerProfileID: releaseOwnerID, Status: "confirmed"}}
	creator := &effectInterviewCreator{}
	h := NewHandler(store, nil, nil, nil)
	h.SetInterviewCreator(creator)
	err := h.dispatchBookingEffect(context.Background(), bookingEffect{
		ID: 7, Kind: effectCreateInterview,
		Payload: bookingEffectPayload{
			Booking:   store.booking,
			EventType: EventType{OwnerProfileID: releaseOwnerID, Title: "Screen"},
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	if creator.bookingID != "booking-1" || store.linked != "session-1" {
		t.Fatalf("creator booking=%q linked=%q", creator.bookingID, store.linked)
	}
}

func TestBookingEffectPassSkipsEffectWhoseLeaseWasLost(t *testing.T) {
	notify := func(id int64) bookingEffect {
		return bookingEffect{ID: id, Kind: effectNotifyCreated, Attempts: 1,
			Payload: bookingEffectPayload{Booking: Booking{ID: "booking-1", ManageToken: "token"}}}
	}
	store := &effectQueueStore{
		effects:  []bookingEffect{notify(1), notify(2)},
		renewErr: map[int64]error{1: errBookingEffectLeaseLost},
		booking:  Booking{ID: "booking-1", Status: "confirmed"},
	}
	notifier := &effectNotifier{}
	h := NewHandler(store, nil, nil, notifier)
	h.runBookingEffectPass(context.Background(), store, "worker-1")
	if len(store.renewed) != 2 {
		t.Fatalf("renewed=%v, want a renewal before each dispatch", store.renewed)
	}
	if len(store.completed) != 1 || store.completed[0] != 2 || len(store.failed) != 0 {
		t.Fatalf("completed=%v failed=%v; the lost-lease effect must be neither sent nor settled", store.completed, store.failed)
	}
	if notifier.event.IdempotencyKey != "calendly-2" {
		t.Fatalf("delivered %q, want only effect 2", notifier.event.IdempotencyKey)
	}
}

func TestBookingEffectDispatchFitsInsideLease(t *testing.T) {
	if bookingEffectDispatchTimeout*2 > bookingEffectLease {
		t.Fatalf("dispatch timeout %s leaves too little of the %s lease", bookingEffectDispatchTimeout, bookingEffectLease)
	}
}

// A "Booking confirmed" retry that outlives the invitee's cancel must not land
// after the cancel notice and tell them the booking stands.
func TestBookingNoticeForACanceledBookingIsDropped(t *testing.T) {
	store := &effectQueueStore{
		effects: []bookingEffect{{ID: 5, Kind: effectNotifyCreated, Attempts: 3,
			Payload: bookingEffectPayload{Booking: Booking{ID: "booking-1", ManageToken: "token"}}}},
		booking: Booking{ID: "booking-1", Status: "canceled"},
	}
	notifier := &effectNotifier{}
	h := NewHandler(store, nil, nil, notifier)
	h.runBookingEffectPass(context.Background(), store, "worker-1")
	if len(store.completed) != 1 || len(store.failed) != 0 {
		t.Fatalf("completed=%v failed=%v; a stale notice is settled, not retried", store.completed, store.failed)
	}
	if notifier.event.Kind != "" {
		t.Fatalf("delivered %+v for a canceled booking", notifier.event)
	}
}

// Two quick reschedules: the first one's retried notice names a slot the
// booking has already left, so only the second (current) slot is announced.
func TestRescheduleNoticeForAnAbandonedSlotIsDropped(t *testing.T) {
	first := time.Date(2026, 11, 10, 9, 0, 0, 0, time.UTC)
	current := first.Add(48 * time.Hour)
	store := &effectQueueStore{booking: Booking{ID: "booking-1", Status: "confirmed",
		StartsAt: current, EndsAt: current.Add(30 * time.Minute)}}
	notifier := &effectNotifier{}
	h := NewHandler(store, nil, nil, notifier)
	stale := Booking{ID: "booking-1", StartsAt: first, EndsAt: first.Add(30 * time.Minute)}
	if err := h.dispatchBookingEffect(context.Background(), bookingEffect{ID: 6, Kind: effectNotifyRescheduled,
		Payload: bookingEffectPayload{Booking: stale}}); err != nil {
		t.Fatal(err)
	}
	if notifier.event.Kind != "" {
		t.Fatalf("announced the abandoned slot: %+v", notifier.event)
	}
	fresh := store.booking
	fresh.StartsAt = fresh.StartsAt.In(time.FixedZone("x", 3600)) // JSON round trip keeps the instant
	if err := h.dispatchBookingEffect(context.Background(), bookingEffect{ID: 7, Kind: effectNotifyRescheduled,
		Payload: bookingEffectPayload{Booking: fresh}}); err != nil {
		t.Fatal(err)
	}
	if notifier.event.Kind != NotifyRescheduled {
		t.Fatalf("current slot not announced: %+v", notifier.event)
	}
}

func TestInterviewEffectSkipsACanceledBooking(t *testing.T) {
	store := &effectQueueStore{booking: Booking{ID: "booking-1", OwnerProfileID: releaseOwnerID, Status: "canceled"}}
	creator := &effectInterviewCreator{}
	h := NewHandler(store, nil, nil, nil)
	h.SetInterviewCreator(creator)
	if err := h.dispatchBookingEffect(context.Background(), bookingEffect{ID: 8, Kind: effectCreateInterview,
		Payload: bookingEffectPayload{Booking: store.booking, EventType: EventType{OwnerProfileID: releaseOwnerID}}}); err != nil {
		t.Fatal(err)
	}
	if creator.bookingID != "" || store.linked != "" {
		t.Fatalf("provisioned a board for a canceled booking: creator=%q linked=%q", creator.bookingID, store.linked)
	}
}

// The cancel committed after the provisioner's status check, so its in-tx end
// could not see the board; the link's row shows the cancel and the worker ends it.
func TestInterviewEffectEndsABoardWhoseBookingWasCanceledMidProvision(t *testing.T) {
	store := &effectQueueStore{
		booking:    Booking{ID: "booking-1", OwnerProfileID: releaseOwnerID, Status: "confirmed"},
		linkStatus: "canceled",
	}
	h := NewHandler(store, nil, nil, nil)
	h.SetInterviewCreator(&effectInterviewCreator{})
	if err := h.dispatchBookingEffect(context.Background(), bookingEffect{ID: 9, Kind: effectCreateInterview,
		Payload: bookingEffectPayload{Booking: store.booking, EventType: EventType{OwnerProfileID: releaseOwnerID}}}); err != nil {
		t.Fatal(err)
	}
	if len(store.ended) != 1 || store.ended[0] != "booking-1" {
		t.Fatalf("ended=%v, want the canceled booking's board ended", store.ended)
	}
}

type failingMailSender struct{}

func (failingMailSender) Available() bool { return true }

func (failingMailSender) Send(context.Context, string, string, string) error {
	return errors.New("mail provider 503")
}

func (failingMailSender) SendFrom(context.Context, string, string, string, string, string, string, string, string, []mail.Attachment) (string, error) {
	return "", errors.New("mail provider 503")
}

// Twilio accepted the SMS, the mail provider failed. The email (with its .ics
// invite) must still retry, without texting the invitee a second time.
func TestFailedEmailRetriesWithoutResendingTheDeliveredSMS(t *testing.T) {
	const booker = "55555555-5555-4555-8555-555555555555"
	bk := Booking{ID: "booking-1", Status: "confirmed", ManageToken: "token", InviteeEmail: "ada@example.com",
		InviteePhone: "+1 555 010 0000", BookerProfileID: booker}
	effect := func(id int64, channel string) bookingEffect {
		return bookingEffect{ID: id, Kind: effectNotifyCreated, Attempts: 1,
			Payload: bookingEffectPayload{Booking: bk, Channel: channel}}
	}
	store := &phoneVerifyingStore{
		effectQueueStore: &effectQueueStore{booking: bk, effects: []bookingEffect{effect(1, channelEmail), effect(2, channelSMS)}},
		verified:         map[string]string{booker: "+15550100000"},
	}
	rt := &twilioRecorder{}
	notifier := multiNotifier{channels: []Notifier{
		logNotifier{},
		&emailNotifier{mail: mail.NewService(failingMailSender{}, mail.Config{From: "book@example.com"})},
		&smsNotifier{sid: "AC1", token: "t", from: "+15550000000", client: &http.Client{Transport: rt}},
	}}
	h := NewHandler(store, nil, nil, notifier)
	h.runBookingEffectPass(context.Background(), store, "worker-1")
	if len(store.failed) != 1 || store.failed[0] != 1 {
		t.Fatalf("failed=%v, want the email effect (1) left to retry", store.failed)
	}
	if len(store.completed) != 1 || store.completed[0] != 2 {
		t.Fatalf("completed=%v, want only the SMS effect (2) settled", store.completed)
	}
	if len(rt.to) != 1 {
		t.Fatalf("texted %d times, want once", len(rt.to))
	}
}

// A finished effect kept the manage token (a bearer capability for the
// booking) and the invitee's name and notes forever. The scrub names payload
// keys by their JSON spelling, so it is checked against what enqueue writes;
// the address and phone stay because the recipient cap counts by them.
func TestFinishedBookingPayloadDropsTheTokenAndKeepsWhatTheCapCounts(t *testing.T) {
	raw, err := json.Marshal(bookingEffectPayload{Booking: Booking{
		ManageToken: "token", InviteeName: "Ada", InviteeNotes: "call me", InviteeEmail: "a@example.com", InviteePhone: "+15550100",
	}})
	if err != nil {
		t.Fatal(err)
	}
	var payload struct {
		Booking map[string]any `json:"booking"`
	}
	if err := json.Unmarshal(raw, &payload); err != nil {
		t.Fatal(err)
	}
	for _, key := range []string{"manageToken", "inviteeName", "inviteeNotes"} {
		if _, ok := payload.Booking[key]; !ok {
			t.Fatalf("the payload has no %q; the scrub would remove nothing", key)
		}
		if !strings.Contains(finishedBookingPayload, "#- '{booking,"+key+"}'") {
			t.Errorf("a finished effect keeps booking.%s", key)
		}
	}
	for _, key := range []string{"inviteeEmail", "inviteePhone"} {
		if strings.Contains(finishedBookingPayload, key) {
			t.Errorf("a finished effect drops booking.%s, which enforceRecipientNotifyCap counts", key)
		}
	}
}

// An invalid number is refused by Twilio on every attempt; retrying it ten
// times only delayed the dead letter and hid the reason.
func TestBookingEffectPassDeadLettersAMessageTheProviderRejected(t *testing.T) {
	store := &effectQueueStore{effects: []bookingEffect{{
		ID: 9, Kind: effectNotifyCreated, Attempts: 1,
		Payload: bookingEffectPayload{Booking: Booking{ID: "booking-1"}},
	}}, booking: Booking{ID: "booking-1", Status: "confirmed"}}
	rejected := fmt.Errorf("%w: twilio status 400", errPermanentDelivery)
	h := NewHandler(store, nil, nil, &effectNotifier{err: rejected})
	h.runBookingEffectPass(context.Background(), store, "worker-1")
	if len(store.failed) != 1 || !store.dead {
		t.Fatalf("failed=%v dead=%v: a rejected message must dead-letter at once", store.failed, store.dead)
	}
}

func TestTwilioRejectedOnlyForMessageErrors(t *testing.T) {
	for status, want := range map[int]bool{
		http.StatusBadRequest: true, http.StatusNotFound: true,
		http.StatusUnauthorized: false, http.StatusForbidden: false, http.StatusTooManyRequests: false,
		http.StatusInternalServerError: false, http.StatusServiceUnavailable: false,
	} {
		if got := twilioRejected(status); got != want {
			t.Errorf("twilioRejected(%d) = %v, want %v", status, got, want)
		}
	}
}

// The owner linked a board of their own between the worker's check and its
// link; the unconditional link overwrote the owner's choice.
func TestInterviewEffectKeepsABoardTheOwnerLinkedMeanwhile(t *testing.T) {
	store := &effectQueueStore{
		booking:    Booking{ID: "booking-1", OwnerProfileID: releaseOwnerID, Status: "confirmed"},
		ownerLinks: "owner-board",
	}
	h := NewHandler(store, nil, nil, nil)
	h.SetInterviewCreator(&effectInterviewCreator{})
	err := h.dispatchBookingEffect(context.Background(), bookingEffect{
		ID: 7, Kind: effectCreateInterview,
		Payload: bookingEffectPayload{
			Booking:   Booking{ID: "booking-1", OwnerProfileID: releaseOwnerID, Status: "confirmed"},
			EventType: EventType{OwnerProfileID: releaseOwnerID, Title: "Screen"},
		},
	})
	if err != nil {
		t.Fatalf("a lost race to the owner's own link must finish the effect: %v", err)
	}
	if store.linked != "" || store.booking.InterviewSessionID != "owner-board" {
		t.Fatalf("worker linked %q over the owner's board", store.linked)
	}
}

func TestBookingChangeIsAnnouncedOncePerRecipientAcrossChannels(t *testing.T) {
	const owner = "44444444-4444-4444-8444-444444444444"
	const booker = "55555555-5555-4555-8555-555555555555"
	bk := Booking{ID: "booking-1", Status: "confirmed", ManageToken: "token", InviteeEmail: "ada@example.com",
		InviteePhone: "+1 555 010 0000", BookerProfileID: booker, OwnerProfileID: owner}
	effect := func(id int64, channel string) bookingEffect {
		return bookingEffect{ID: id, Kind: effectNotifyCreated, Attempts: 1,
			Payload: bookingEffectPayload{Booking: bk, EventType: EventType{OwnerProfileID: owner}, Channel: channel}}
	}
	store := &phoneVerifyingStore{
		effectQueueStore: &effectQueueStore{booking: bk, effects: []bookingEffect{effect(1, channelEmail), effect(2, channelSMS)}},
		verified:         map[string]string{booker: "+15550100000"},
	}
	bus := domainevents.New(domainevents.Options{})
	defer bus.Close(time.Second)
	var announced atomic.Int32
	domainevents.Subscribe(bus, domainevents.BookingChanged, "test", func(_ context.Context, e domainevents.Event[domainevents.BookingChangedPayload]) {
		// The same effect dispatched again must be recognisable as the same change.
		if e.Payload.ChangeID != "calendly-1" {
			t.Errorf("ChangeID = %q, want the effect's own key", e.Payload.ChangeID)
		}
		announced.Add(1)
	})
	h := NewHandler(store, nil, nil, &effectNotifier{})
	h.SetEventBus(bus)
	h.runBookingEffectPass(context.Background(), store, "worker-1")
	bus.Wait()
	if len(store.completed) != 2 {
		t.Fatalf("completed=%v, want both channel effects settled", store.completed)
	}
	if got := announced.Load(); got != 2 {
		t.Fatalf("announced %d booking changes, want one each for owner and booker", got)
	}
}
