package notificationemail

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"

	sharedmail "github.com/LinearBits/linear-bits/shared/mail"
)

type fakeDeliveryStore struct {
	item          *delivery
	claimed       bool
	delivered     bool
	rescheduled   bool
	deadLettered  bool
	suppressed    bool
	deferred      bool
	disposition   deliveryDisposition
	deferredUntil time.Time
	nextAttempt   time.Time
}

func (s *fakeDeliveryStore) Claim(context.Context, time.Time) (*delivery, error) {
	if s.claimed {
		return nil, nil
	}
	s.claimed = true
	return s.item, nil
}

func (s *fakeDeliveryStore) Reevaluate(
	context.Context,
	delivery,
	time.Time,
) (deliveryDisposition, time.Time, error) {
	return s.disposition, s.deferredUntil, nil
}

func (s *fakeDeliveryStore) Defer(
	_ context.Context,
	_ delivery,
	next time.Time,
) (bool, error) {
	s.deferred = true
	s.nextAttempt = next
	return true, nil
}

func (s *fakeDeliveryStore) Suppress(context.Context, delivery) (bool, error) {
	s.suppressed = true
	return true, nil
}

func (s *fakeDeliveryStore) MarkDelivered(context.Context, delivery, string) (bool, error) {
	s.delivered = true
	return true, nil
}

func (s *fakeDeliveryStore) Reschedule(
	_ context.Context,
	item delivery,
	next time.Time,
	_ string,
) (bool, bool, error) {
	s.rescheduled = true
	s.deadLettered = item.Attempts >= maxAttempts
	s.nextAttempt = next
	return true, s.deadLettered, nil
}

type fakeSender struct {
	params   sharedmail.SendParams
	err      error
	deadline time.Time
}

func (s *fakeSender) SendFrom(
	ctx context.Context,
	params sharedmail.SendParams,
) (*sharedmail.SendResult, error) {
	s.params = params
	s.deadline, _ = ctx.Deadline()
	if s.err != nil {
		return nil, s.err
	}
	return &sharedmail.SendResult{ProviderID: "provider-1"}, nil
}

func testDelivery() *delivery {
	return &delivery{
		ID:         42,
		ToAddress:  "person@example.com",
		Subject:    "Interview scheduled",
		Body:       "Your interview is Tuesday.",
		Attempts:   1,
		LeaseToken: "lease-1",
		Workspace:  "candidate",
		Event:      "interview",
	}
}

func TestRunDeliveryPassSendsWithStableProviderIdempotencyKey(t *testing.T) {
	store := &fakeDeliveryStore{item: testDelivery()}
	sender := &fakeSender{}
	now := time.Date(2026, time.July, 28, 12, 0, 0, 0, time.UTC)

	runDeliveryPass(t.Context(), store, sender, func() time.Time { return now })

	if !store.delivered || store.rescheduled {
		t.Fatalf("delivery state: delivered=%v rescheduled=%v", store.delivered, store.rescheduled)
	}
	if sender.params.IdempotencyKey != "linear-pad-notification-email-42" {
		t.Fatalf("idempotency key = %q", sender.params.IdempotencyKey)
	}
	if sender.params.To != "person@example.com" || sender.params.Text == "" {
		t.Fatalf("send params = %+v", sender.params)
	}
	// A hung provider must give up inside the lease, before another replica
	// can re-claim the row and send it a second time.
	if sender.deadline.IsZero() || time.Until(sender.deadline) > workerSendTimeout || workerSendTimeout >= workerLease {
		t.Fatalf("send deadline %v, want within %v and shorter than the lease", sender.deadline, workerSendTimeout)
	}
}

func TestRunDeliveryPassForwardsPersistedReviewDigestUnsubscribeURL(t *testing.T) {
	item := testDelivery()
	item.Event = EventReviewDigest
	item.ListUnsubscribeURL = "https://api.example.com/api/learning-reminders/unsubscribe?token=opaque"
	store := &fakeDeliveryStore{item: item}
	sender := &fakeSender{}

	runDeliveryPass(t.Context(), store, sender, time.Now)

	if !store.delivered || store.suppressed {
		t.Fatalf("delivery state: delivered=%v suppressed=%v", store.delivered, store.suppressed)
	}
	if sender.params.ListUnsubscribeURL != item.ListUnsubscribeURL {
		t.Fatalf("list unsubscribe URL = %q, want %q", sender.params.ListUnsubscribeURL, item.ListUnsubscribeURL)
	}
}

func TestRunDeliveryPassFailsClosedWhenUnsubscribeHeadersWouldDrift(t *testing.T) {
	for _, tc := range []struct {
		name  string
		event string
		url   string
	}{
		{name: "review digest missing URL", event: EventReviewDigest},
		{
			name:  "non-review carrying URL",
			event: "interview",
			url:   "https://api.example.com/api/learning-reminders/unsubscribe?token=opaque",
		},
		{
			name:  "review digest carrying invalid URL",
			event: EventReviewDigest,
			url:   "http://api.example.com/api/learning-reminders/unsubscribe?token=opaque",
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			item := testDelivery()
			item.Event = tc.event
			item.ListUnsubscribeURL = tc.url
			store := &fakeDeliveryStore{item: item}
			sender := &fakeSender{}

			runDeliveryPass(t.Context(), store, sender, time.Now)

			if !store.suppressed || store.delivered || sender.params.To != "" {
				t.Fatalf("delivery state = %+v, send = %+v", store, sender.params)
			}
		})
	}
}

func TestRunDeliveryPassRetriesWithExponentialBackoff(t *testing.T) {
	item := testDelivery()
	item.Attempts = 3
	store := &fakeDeliveryStore{item: item}
	sender := &fakeSender{err: errors.New("provider unavailable")}
	now := time.Date(2026, time.July, 28, 12, 0, 0, 0, time.UTC)

	runDeliveryPass(t.Context(), store, sender, func() time.Time { return now })

	if store.delivered || !store.rescheduled || store.deadLettered {
		t.Fatalf(
			"delivery state: delivered=%v rescheduled=%v dead=%v",
			store.delivered, store.rescheduled, store.deadLettered,
		)
	}
	if want := now.Add(4 * time.Minute); !store.nextAttempt.Equal(want) {
		t.Fatalf("next attempt = %s, want %s", store.nextAttempt, want)
	}
}

func TestRunDeliveryPassDeadLettersExhaustedDelivery(t *testing.T) {
	item := testDelivery()
	item.Attempts = maxAttempts
	store := &fakeDeliveryStore{item: item}
	sender := &fakeSender{err: errors.New("permanent failure")}

	runDeliveryPass(t.Context(), store, sender, time.Now)

	if !store.rescheduled || !store.deadLettered {
		t.Fatalf("delivery was not dead-lettered: %+v", store)
	}
}

func TestRunDeliveryPassHonorsPreferenceSuppressionAtDeliveryTime(t *testing.T) {
	store := &fakeDeliveryStore{
		item:        testDelivery(),
		disposition: suppressDelivery,
	}
	sender := &fakeSender{}

	runDeliveryPass(t.Context(), store, sender, time.Now)

	if !store.suppressed || store.delivered || sender.params.To != "" {
		t.Fatalf("suppressed delivery state = %+v, send = %+v", store, sender.params)
	}
}

func TestRunDeliveryPassDefersNewQuietHoursWithoutSending(t *testing.T) {
	next := time.Date(2026, time.July, 29, 12, 0, 0, 0, time.UTC)
	store := &fakeDeliveryStore{
		item:          testDelivery(),
		disposition:   deferDelivery,
		deferredUntil: next,
	}
	sender := &fakeSender{}

	runDeliveryPass(t.Context(), store, sender, time.Now)

	if !store.deferred || !store.nextAttempt.Equal(next) || sender.params.To != "" {
		t.Fatalf("deferred delivery state = %+v, send = %+v", store, sender.params)
	}
}

// queueDeliveryStore hands out several rows and reports a lost lease (the
// no-row result the postgres store maps to false) for the ids in lost.
type queueDeliveryStore struct {
	fakeDeliveryStore
	queue      []*delivery
	lost       map[int64]bool
	delivered  []int64
	suppressed []int64
}

func (s *queueDeliveryStore) Claim(context.Context, time.Time) (*delivery, error) {
	if len(s.queue) == 0 {
		return nil, nil
	}
	item := s.queue[0]
	s.queue = s.queue[1:]
	return item, nil
}

func (s *queueDeliveryStore) MarkDelivered(_ context.Context, item delivery, _ string) (bool, error) {
	if s.lost[item.ID] {
		return false, nil
	}
	s.delivered = append(s.delivered, item.ID)
	return true, nil
}

func (s *queueDeliveryStore) Suppress(_ context.Context, item delivery) (bool, error) {
	if s.lost[item.ID] {
		return false, nil
	}
	s.suppressed = append(s.suppressed, item.ID)
	return true, nil
}

func TestRunDeliveryPassSkipsRowWhoseLeaseWasLost(t *testing.T) {
	for _, tc := range []struct {
		name        string
		disposition deliveryDisposition
	}{
		{name: "delivery mark", disposition: deliverNow},
		{name: "suppression mark", disposition: suppressDelivery},
	} {
		t.Run(tc.name, func(t *testing.T) {
			first, second := testDelivery(), testDelivery()
			second.ID = 43
			store := &queueDeliveryStore{
				fakeDeliveryStore: fakeDeliveryStore{disposition: tc.disposition},
				queue:             []*delivery{first, second},
				lost:              map[int64]bool{first.ID: true},
			}

			runDeliveryPass(t.Context(), store, &fakeSender{}, time.Now)

			if len(store.queue) != 0 {
				t.Fatalf("pass stopped at the lost lease; %d rows left unclaimed", len(store.queue))
			}
			marked := store.delivered
			if tc.disposition == suppressDelivery {
				marked = store.suppressed
			}
			if len(marked) != 1 || marked[0] != second.ID {
				t.Fatalf("marked rows = %v, want only the row whose lease held (%d)", marked, second.ID)
			}
		})
	}
}

func TestLeaseUpdateTreatsNoRowsAsLostLease(t *testing.T) {
	if ok, err := leaseUpdate(false, pgx.ErrNoRows); ok || err != nil {
		t.Fatalf("leaseUpdate(no rows) = (%v, %v); want (false, nil)", ok, err)
	}
	boom := errors.New("connection reset")
	if _, err := leaseUpdate(false, boom); !errors.Is(err, boom) {
		t.Fatalf("leaseUpdate dropped a real error: %v", err)
	}
	if ok, err := leaseUpdate(true, nil); !ok || err != nil {
		t.Fatalf("leaseUpdate(true, nil) = (%v, %v)", ok, err)
	}
}

func TestRunDeliveryPassHoldsCappedMailForTheNextUTCDay(t *testing.T) {
	store := &fakeDeliveryStore{item: testDelivery()}
	store.item.Attempts = maxAttempts
	sender := &fakeSender{err: sharedmail.ErrDailySendCap}
	now := time.Date(2026, time.July, 28, 12, 0, 0, 0, time.UTC)

	runDeliveryPass(t.Context(), store, sender, func() time.Time { return now })

	if store.rescheduled || store.deadLettered || !store.deferred {
		t.Fatalf("capped send: rescheduled=%v deadLettered=%v deferred=%v",
			store.rescheduled, store.deadLettered, store.deferred)
	}
	if want := time.Date(2026, time.July, 29, 0, 0, 0, 0, time.UTC); !store.nextAttempt.Equal(want) {
		t.Fatalf("held until %v, want %v", store.nextAttempt, want)
	}
}

type firstPreferenceError struct{ queueDeliveryStore }

func (s *firstPreferenceError) Reevaluate(_ context.Context, item delivery, _ time.Time) (deliveryDisposition, time.Time, error) {
	if item.ID == 1 {
		return suppressDelivery, time.Time{}, errors.New("unreadable preference")
	}
	return deliverNow, time.Time{}, nil
}

func TestBadPreferenceDoesNotBlockOtherRecipients(t *testing.T) {
	first, second := testDelivery(), testDelivery()
	first.ID, second.ID = 1, 2
	s := &firstPreferenceError{queueDeliveryStore{queue: []*delivery{first, second}}}
	runDeliveryPass(t.Context(), s, &fakeSender{}, time.Now)
	if !s.rescheduled || len(s.delivered) != 1 || s.delivered[0] != 2 {
		t.Fatalf("rescheduled=%v delivered=%v", s.rescheduled, s.delivered)
	}
}

type cancelAfterAccept struct{ cancel context.CancelFunc }

func (s cancelAfterAccept) SendFrom(context.Context, sharedmail.SendParams) (*sharedmail.SendResult, error) {
	s.cancel()
	return &sharedmail.SendResult{ProviderID: "accepted"}, nil
}

type checkAckContext struct{ fakeDeliveryStore }

func (s *checkAckContext) MarkDelivered(ctx context.Context, _ delivery, id string) (bool, error) {
	_, bounded := ctx.Deadline()
	s.delivered = ctx.Err() == nil && bounded && id == "accepted"
	return s.delivered, ctx.Err()
}

func TestAcceptedNotificationIsRecordedOnWorkerCancellation(t *testing.T) {
	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	s := &checkAckContext{fakeDeliveryStore{item: testDelivery()}}
	runDeliveryPass(ctx, s, cancelAfterAccept{cancel}, time.Now)
	if !s.delivered {
		t.Fatal("provider acknowledgment lost during shutdown")
	}
}
