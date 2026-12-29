package domainevents

import (
	"context"
	"errors"
	"sync"
	"testing"
	"time"
)

type memStore struct {
	mu          sync.Mutex
	next        int64
	recs        map[int64]*memRec
	enqueueErr  error
	leaseCalls  int
	pruneCutoff time.Time
}

type memRec struct {
	Record
	delivered, dead bool
	reason          string
}

func newMemStore() *memStore { return &memStore{recs: map[int64]*memRec{}} }

func (s *memStore) Enqueue(_ context.Context, r Record) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.enqueueErr != nil {
		return s.enqueueErr
	}
	s.next++
	r.ID = s.next
	s.recs[r.ID] = &memRec{Record: r}
	return nil
}

func (s *memStore) Lease(_ context.Context, limit int, _ time.Duration, maxAttempts int) ([]Record, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.leaseCalls++
	var out []Record
	for id := int64(1); id <= s.next && len(out) < limit; id++ {
		r := s.recs[id]
		if r.delivered || r.dead {
			continue
		}
		if r.Attempts >= maxAttempts {
			r.dead = true
			continue
		}
		r.Attempts++
		out = append(out, r.Record)
	}
	return out, nil
}

func (s *memStore) Ack(_ context.Context, id int64) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.recs[id].delivered = true
	return nil
}

func (s *memStore) Release(_ context.Context, id int64, _ time.Duration, reason string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.recs[id].reason = reason
	return nil
}

func (s *memStore) DeadLetter(_ context.Context, id int64, reason string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.recs[id].dead, s.recs[id].reason = true, reason
	return nil
}

func (s *memStore) Prune(_ context.Context, before time.Time) (int64, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.pruneCutoff = before
	return 0, nil
}

func (s *memStore) state(id int64) (delivered, dead bool, reason string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	r := s.recs[id]
	return r.delivered, r.dead, r.reason
}

func TestPublishDurableRelaysAfterStoreAndAcks(t *testing.T) {
	store := newMemStore()
	bus := New(Options{})
	defer bus.Close(time.Second)
	outbox := NewOutbox(store, OutboxOptions{})
	DurableTopics(outbox)
	outbox.Attach(bus)

	got := make(chan Event[AccountCreatedPayload], 1)
	Subscribe(bus, AccountCreated, "test", func(_ context.Context, e Event[AccountCreatedPayload]) { got <- e })

	if err := PublishDurable(context.Background(), bus, AccountCreated, "p1", AccountCreatedPayload{Method: "password"}); err != nil {
		t.Fatal(err)
	}
	select {
	case <-got:
		t.Fatal("PublishDurable delivered before the relay ran; it must only store")
	default:
	}
	if n, err := outbox.RunOnce(context.Background()); err != nil || n != 1 {
		t.Fatalf("RunOnce = %d, %v; want 1, nil", n, err)
	}
	bus.Wait()
	e := <-got
	if e.ProfileID != "p1" || e.Payload.Method != "password" {
		t.Fatalf("event = %+v", e)
	}
	if delivered, _, _ := store.state(1); !delivered {
		t.Fatal("record was not acknowledged after its subscribers ran")
	}
}

func TestPublishDurableFallsBackToBestEffort(t *testing.T) {
	bus := New(Options{})
	defer bus.Close(time.Second)
	got := make(chan struct{}, 4)
	Subscribe(bus, AccountCreated, "test", func(context.Context, Event[AccountCreatedPayload]) { got <- struct{}{} })

	// No outbox attached: plain Publish.
	if err := PublishDurable(context.Background(), bus, AccountCreated, "p", AccountCreatedPayload{}); err != nil {
		t.Fatal(err)
	}
	bus.Wait()
	if len(got) != 1 {
		t.Fatalf("without an outbox the event must still be published, got %d", len(got))
	}

	// Store down: error surfaces and the event is still published.
	store := newMemStore()
	store.enqueueErr = errors.New("db down")
	outbox := NewOutbox(store, OutboxOptions{})
	DurableTopics(outbox)
	outbox.Attach(bus)
	if err := PublishDurable(context.Background(), bus, AccountCreated, "p", AccountCreatedPayload{}); err == nil {
		t.Fatal("a failing store must be reported")
	}
	bus.Wait()
	if len(got) != 2 {
		t.Fatalf("a failing store must fall back to best-effort, got %d deliveries", len(got))
	}

	// A topic never registered durable is plain Publish too.
	Subscribe(bus, AttemptRecorded, "test", func(context.Context, Event[AttemptRecordedPayload]) { got <- struct{}{} })
	if err := PublishDurable(context.Background(), bus, AttemptRecorded, "p", AttemptRecordedPayload{}); err != nil {
		t.Fatal(err)
	}
	bus.Wait()
	if len(got) != 3 || len(store.recs) != 0 {
		t.Fatalf("non-durable topic: deliveries=%d stored=%d", len(got), len(store.recs))
	}
}

func TestRelayRedeliversWhenTheBusDiscardsTheEvent(t *testing.T) {
	store := newMemStore()
	bus := New(Options{})
	outbox := NewOutbox(store, OutboxOptions{})
	DurableTopics(outbox)
	outbox.Attach(bus)

	block := make(chan struct{})
	Subscribe(bus, CourseCompleted, "slow", func(ctx context.Context, _ Event[CourseCompletedPayload]) {
		select {
		case <-block:
		case <-ctx.Done():
		}
	})
	if err := PublishDurable(context.Background(), bus, CourseCompleted, "p", CourseCompletedPayload{CourseID: "c"}); err != nil {
		t.Fatal(err)
	}
	if _, err := outbox.RunOnce(context.Background()); err != nil {
		t.Fatal(err)
	}
	// Shutting down while the subscriber is running cancels it: the event was
	// not delivered, so it must not be acknowledged.
	bus.Close(0)
	if delivered, _, _ := store.state(1); delivered {
		t.Fatal("an event cancelled mid-delivery must not be acknowledged")
	}

	// A fresh bus (the next process) relays it again.
	bus2 := New(Options{})
	defer bus2.Close(time.Second)
	outbox2 := NewOutbox(store, OutboxOptions{})
	DurableTopics(outbox2)
	outbox2.Attach(bus2)
	got := make(chan string, 1)
	Subscribe(bus2, CourseCompleted, "again", func(_ context.Context, e Event[CourseCompletedPayload]) { got <- e.Payload.CourseID })
	if n, err := outbox2.RunOnce(context.Background()); err != nil || n != 1 {
		t.Fatalf("RunOnce = %d, %v", n, err)
	}
	bus2.Wait()
	if id := <-got; id != "c" {
		t.Fatalf("redelivered course = %q", id)
	}
}

func TestRelayDeadLettersWhatItCannotDecode(t *testing.T) {
	store := newMemStore()
	bus := New(Options{})
	defer bus.Close(time.Second)
	outbox := NewOutbox(store, OutboxOptions{})
	DurableTopics(outbox)
	outbox.Attach(bus)
	_ = store.Enqueue(context.Background(), Record{Topic: "unknown.topic", Payload: []byte(`{}`)})
	_ = store.Enqueue(context.Background(), Record{Topic: AccountCreated.Name(), Payload: []byte(`not json`)})
	if n, err := outbox.RunOnce(context.Background()); err != nil || n != 2 {
		t.Fatalf("RunOnce = %d, %v", n, err)
	}
	for id := int64(1); id <= 2; id++ {
		if _, dead, reason := store.state(id); !dead || reason == "" {
			t.Fatalf("record %d dead=%v reason=%q; want dead-lettered with a reason", id, dead, reason)
		}
	}
}

func TestRelayReleasesWhenTheQueueIsFull(t *testing.T) {
	store := newMemStore()
	bus := New(Options{QueueSize: 1, Workers: 1})
	defer bus.Close(0)
	outbox := NewOutbox(store, OutboxOptions{})
	DurableTopics(outbox)
	outbox.Attach(bus)

	release := make(chan struct{})
	started := make(chan struct{}, 1)
	Subscribe(bus, LessonCompleted, "blocker", func(ctx context.Context, _ Event[LessonCompletedPayload]) {
		started <- struct{}{}
		select {
		case <-release:
		case <-ctx.Done():
		}
	})
	for range 3 {
		if err := PublishDurable(context.Background(), bus, LessonCompleted, "p", LessonCompletedPayload{}); err != nil {
			t.Fatal(err)
		}
	}
	// First record occupies the only worker, the second fills the queue, the
	// third must be released rather than dropped.
	if _, err := outbox.RunOnce(context.Background()); err != nil {
		t.Fatal(err)
	}
	<-started
	released := 0
	for id := int64(1); id <= 3; id++ {
		if _, dead, reason := store.state(id); !dead && reason != "" {
			released++
		}
	}
	close(release)
	if released == 0 {
		t.Fatal("a record the full queue refused must be released for another attempt, not lost")
	}
}

func TestNilOutboxIsInert(t *testing.T) {
	var o *Outbox
	RegisterDurable(o, AccountCreated)
	o.Attach(New(Options{}))
	o.Run(context.Background())
	if NewOutbox(nil, OutboxOptions{}) != nil {
		t.Fatal("NewOutbox(nil) must be nil so a deployment without a database publishes best-effort")
	}
	if err := PublishDurable(context.Background(), nil, AccountCreated, "p", AccountCreatedPayload{}); err != nil {
		t.Fatal(err)
	}
}

func TestRelayReleasesAndRetriesWhenSubscriberPanics(t *testing.T) {
	store := newMemStore()
	bus := New(Options{})
	defer bus.Close(time.Second)
	outbox := NewOutbox(store, OutboxOptions{})
	DurableTopics(outbox)
	outbox.Attach(bus)

	var attempts int
	Subscribe(bus, AccountCreated, "flaky", func(_ context.Context, _ Event[AccountCreatedPayload]) {
		attempts++
		if attempts == 1 {
			panic("boom")
		}
	})
	if err := PublishDurable(context.Background(), bus, AccountCreated, "p1", AccountCreatedPayload{Method: "password"}); err != nil {
		t.Fatal(err)
	}
	if _, err := outbox.RunOnce(context.Background()); err != nil {
		t.Fatal(err)
	}
	bus.Wait()
	delivered, dead, reason := store.state(1)
	if delivered || dead || reason == "" {
		t.Fatalf("panicking subscriber must release for retry, not ack: delivered=%v dead=%v reason=%q", delivered, dead, reason)
	}

	// Next relay attempt succeeds and acknowledges.
	if _, err := outbox.RunOnce(context.Background()); err != nil {
		t.Fatal(err)
	}
	bus.Wait()
	if delivered, _, _ = store.state(1); !delivered {
		t.Fatal("record was not acknowledged after retry succeeded")
	}
}

func TestRelayReleasesWhenSubscriberTimesOut(t *testing.T) {
	store := newMemStore()
	bus := New(Options{HandlerTimeout: 30 * time.Millisecond})
	defer bus.Close(time.Second)
	outbox := NewOutbox(store, OutboxOptions{})
	DurableTopics(outbox)
	outbox.Attach(bus)

	Subscribe(bus, TicketReplied, "slow", func(ctx context.Context, _ Event[TicketRepliedPayload]) {
		<-ctx.Done()
	})
	if err := PublishDurable(context.Background(), bus, TicketReplied, "p1", TicketRepliedPayload{TicketID: "t1"}); err != nil {
		t.Fatal(err)
	}
	if _, err := outbox.RunOnce(context.Background()); err != nil {
		t.Fatal(err)
	}
	bus.Wait()
	delivered, dead, reason := store.state(1)
	if delivered || dead || reason == "" {
		t.Fatalf("timed-out subscriber must release for retry, not ack: delivered=%v dead=%v reason=%q", delivered, dead, reason)
	}
}
