package domainevents

import (
	"bytes"
	"context"
	"errors"
	"log/slog"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func newTestBus(t *testing.T, opts Options) (*Bus, *bytes.Buffer) {
	t.Helper()
	var logs bytes.Buffer
	var mu sync.Mutex
	opts.Logger = slog.New(slog.NewTextHandler(lockedWriter{&mu, &logs}, nil))
	b := New(opts)
	t.Cleanup(func() { b.Close(time.Second) })
	return b, &logs
}

type lockedWriter struct {
	mu *sync.Mutex
	w  *bytes.Buffer
}

func (l lockedWriter) Write(p []byte) (int, error) {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.w.Write(p)
}

func TestPublishDeliversTypedPayloadToEverySubscriber(t *testing.T) {
	b, _ := newTestBus(t, Options{})
	var mu sync.Mutex
	got := map[string]Event[ProblemVerifiedPayload]{}
	for _, name := range []string{"first", "second"} {
		Subscribe(b, ProblemVerified, name, func(_ context.Context, e Event[ProblemVerifiedPayload]) {
			mu.Lock()
			defer mu.Unlock()
			got[name] = e
		})
	}

	Publish(b, ProblemVerified, "profile-1", ProblemVerifiedPayload{ProblemID: "two-sum", Language: "java"})
	b.Wait()

	if len(got) != 2 {
		t.Fatalf("expected both subscribers to receive the event, got %d", len(got))
	}
	for name, e := range got {
		if e.Topic != "problem.verified" || e.ProfileID != "profile-1" || e.Payload.ProblemID != "two-sum" || e.OccurredAt.IsZero() {
			t.Fatalf("%s received %+v", name, e)
		}
	}
}

func TestSubscriberPanicIsIsolated(t *testing.T) {
	b, logs := newTestBus(t, Options{Workers: 1})
	var delivered atomic.Int32
	Subscribe(b, AccountCreated, "broken", func(context.Context, Event[AccountCreatedPayload]) { panic("boom") })
	Subscribe(b, AccountCreated, "healthy", func(context.Context, Event[AccountCreatedPayload]) { delivered.Add(1) })

	Publish(b, AccountCreated, "p", AccountCreatedPayload{Method: "password"})
	Publish(b, AccountCreated, "p", AccountCreatedPayload{Method: "provider"})
	b.Wait()

	if delivered.Load() != 2 {
		t.Fatalf("healthy subscriber should keep receiving events, got %d", delivered.Load())
	}
	if !strings.Contains(logs.String(), "subscriber=broken") {
		t.Fatalf("panic should be logged with the subscriber name: %s", logs.String())
	}
}

func TestPublishNeverBlocksWhenQueueIsFull(t *testing.T) {
	b, logs := newTestBus(t, Options{QueueSize: 1, Workers: 1})
	release := make(chan struct{})
	Subscribe(b, AttemptRecorded, "slow", func(context.Context, Event[AttemptRecordedPayload]) { <-release })

	done := make(chan struct{})
	go func() {
		for range 10 {
			Publish(b, AttemptRecorded, "p", AttemptRecordedPayload{AttemptID: "a"})
		}
		close(done)
	}()
	select {
	case <-done:
	case <-time.After(2 * time.Second):
		t.Fatal("Publish blocked on a full queue")
	}
	close(release)
	b.Wait()
	if !strings.Contains(logs.String(), "event dropped") {
		t.Fatalf("dropped events should be logged: %s", logs.String())
	}
}

func TestHandlerContextHasTimeout(t *testing.T) {
	b, _ := newTestBus(t, Options{HandlerTimeout: 20 * time.Millisecond})
	errs := make(chan error, 1)
	Subscribe(b, ProblemVerified, "waiter", func(ctx context.Context, _ Event[ProblemVerifiedPayload]) {
		<-ctx.Done()
		errs <- ctx.Err()
	})
	Publish(b, ProblemVerified, "p", ProblemVerifiedPayload{})
	select {
	case err := <-errs:
		if !errors.Is(err, context.DeadlineExceeded) {
			t.Fatalf("expected deadline exceeded, got %v", err)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("handler context never expired")
	}
}

func TestNilBusAndUnsubscribedTopicsAreNoOps(t *testing.T) {
	var nilBus *Bus
	Subscribe(nilBus, ProblemVerified, "x", func(context.Context, Event[ProblemVerifiedPayload]) {})
	Publish(nilBus, ProblemVerified, "p", ProblemVerifiedPayload{})
	nilBus.Wait()
	nilBus.Close(time.Second)

	b, _ := newTestBus(t, Options{})
	Publish(b, ProblemVerified, "p", ProblemVerifiedPayload{})
	b.Wait()
}

func TestPublishAfterCloseIsDropped(t *testing.T) {
	b, _ := newTestBus(t, Options{})
	var delivered atomic.Int32
	Subscribe(b, ProblemVerified, "late", func(context.Context, Event[ProblemVerifiedPayload]) { delivered.Add(1) })
	b.Close(time.Second)
	b.Close(time.Second)
	Publish(b, ProblemVerified, "p", ProblemVerifiedPayload{})
	b.Wait()
	if delivered.Load() != 0 {
		t.Fatal("a closed bus must not deliver")
	}
}

func TestNewTopicRejectsUndottedNames(t *testing.T) {
	defer func() {
		if recover() == nil {
			t.Fatal("expected panic for an undotted topic name")
		}
	}()
	NewTopic[struct{}]("Solved")
}

// Extension modules subscribe by these names; renaming one breaks them
// (docs/EXTENDING.md, "React to core events").
func TestCoreTopicNamesAreStable(t *testing.T) {
	for got, want := range map[string]string{
		AccountCreated.Name():  "account.created",
		AttemptRecorded.Name(): "learning.recorded",
		ProblemVerified.Name(): "problem.verified",
	} {
		if got != want {
			t.Fatalf("core topic renamed: %q, want %q", got, want)
		}
	}
}

// Once Close gives up waiting, queued events are discarded instead of reaching
// subscribers whose modules are about to close.
func TestCloseTimeoutDiscardsQueuedEvents(t *testing.T) {
	b, _ := newTestBus(t, Options{Workers: 1})
	release := make(chan struct{})
	var delivered atomic.Int32
	Subscribe(b, AttemptRecorded, "slow", func(ctx context.Context, _ Event[AttemptRecordedPayload]) {
		delivered.Add(1)
		select {
		case <-release:
		case <-ctx.Done():
		}
	})
	for range 5 {
		Publish(b, AttemptRecorded, "p", AttemptRecordedPayload{})
	}
	b.Close(20 * time.Millisecond)
	close(release)
	b.Wait()
	if got := delivered.Load(); got != 1 {
		t.Fatalf("delivered %d events, want only the one already running when Close timed out", got)
	}
}

func TestCloseReportsACleanDrain(t *testing.T) {
	b, _ := newTestBus(t, Options{Workers: 1})
	var delivered atomic.Int32
	Subscribe(b, ProblemVerified, "fast", func(context.Context, Event[ProblemVerifiedPayload]) { delivered.Add(1) })
	for range 3 {
		Publish(b, ProblemVerified, "p", ProblemVerifiedPayload{})
	}
	if !b.Close(time.Second) {
		t.Fatal("a drained queue must report a clean close")
	}
	if got := delivered.Load(); got != 3 {
		t.Fatalf("delivered %d events before Close returned, want 3", got)
	}
	if !b.Close(time.Second) {
		t.Fatal("a repeated Close must still report the clean drain")
	}
}

// A handler already running when Close cancels it used to keep going after
// Close returned, against a pool the caller was about to close.
func TestCloseWaitsForRunningHandlersAfterCancelling(t *testing.T) {
	b, _ := newTestBus(t, Options{Workers: 1})
	started := make(chan struct{})
	var finished atomic.Bool
	Subscribe(b, AttemptRecorded, "slow", func(ctx context.Context, _ Event[AttemptRecordedPayload]) {
		close(started)
		<-ctx.Done()
		// Work that ran past the context check before noticing it.
		time.Sleep(50 * time.Millisecond)
		finished.Store(true)
	})
	Publish(b, AttemptRecorded, "p", AttemptRecordedPayload{})
	<-started
	if b.Close(10 * time.Millisecond) {
		t.Fatal("a close that had to cancel a handler must not report a clean drain")
	}
	if !finished.Load() {
		t.Fatal("Close returned while a cancelled handler was still running")
	}
}

// A handler that ignores cancellation cannot hold Close past its grace.
func TestCloseIsBoundedWhenAHandlerIgnoresCancellation(t *testing.T) {
	b, logs := newTestBus(t, Options{Workers: 1})
	b.grace = 20 * time.Millisecond
	started := make(chan struct{})
	release := make(chan struct{})
	t.Cleanup(func() { close(release) })
	Subscribe(b, AttemptRecorded, "stuck", func(context.Context, Event[AttemptRecordedPayload]) {
		close(started)
		<-release
	})
	Publish(b, AttemptRecorded, "p", AttemptRecordedPayload{})
	<-started
	begin := time.Now()
	if b.Close(10 * time.Millisecond) {
		t.Fatal("a stuck handler must not report a clean drain")
	}
	if waited := time.Since(begin); waited > time.Second {
		t.Fatalf("Close waited %s on a handler that ignores cancellation", waited)
	}
	if !strings.Contains(logs.String(), "still running") {
		t.Fatalf("a handler outliving the grace must be logged: %s", logs.String())
	}
}

func TestImmediateCloseOnIdleBusDoesNotWarnTimeout(t *testing.T) {
	b, logs := newTestBus(t, Options{Workers: 2})
	Subscribe(b, ProblemVerified, "idle", func(context.Context, Event[ProblemVerifiedPayload]) {})
	if !b.Close(0) {
		t.Fatal("Close(0) on an idle bus should return true")
	}
	if strings.Contains(logs.String(), "close timed out") {
		t.Fatalf("idle Close(0) logged spurious timeout warning: %s", logs.String())
	}
}

func TestSubscribeAllReceivesEveryTopic(t *testing.T) {
	b, _ := newTestBus(t, Options{Workers: 1})
	var mu sync.Mutex
	var topics []string
	SubscribeAll(b, "all", func(_ context.Context, e AnyEvent) {
		mu.Lock()
		topics = append(topics, e.Topic)
		mu.Unlock()
	})
	Publish(b, AccountCreated, "p1", AccountCreatedPayload{Method: "password"})
	Publish(b, CourseCompleted, "p1", CourseCompletedPayload{CourseID: "arrays"})
	b.Wait()
	mu.Lock()
	defer mu.Unlock()
	if len(topics) != 2 || topics[0] != "account.created" || topics[1] != "course.completed" {
		t.Fatalf("topics = %v, want [account.created course.completed]", topics)
	}
}

func TestImmediateCloseReportsCanceledWork(t *testing.T) {
	b, _ := newTestBus(t, Options{Workers: 1})
	started := make(chan struct{})
	Subscribe(b, ProblemVerified, "writing", func(ctx context.Context, _ Event[ProblemVerifiedPayload]) { close(started); <-ctx.Done() })
	Publish(b, ProblemVerified, "p", ProblemVerifiedPayload{})
	<-started
	if b.Close(0) {
		t.Fatal("reported a clean drain after canceling the active subscriber")
	}
}

type blockedDropWriter struct{ release chan struct{} }

func (w blockedDropWriter) Write(p []byte) (int, error) { <-w.release; return len(p), nil }

func TestSlowDropLogCannotStallPublisher(t *testing.T) {
	w := blockedDropWriter{make(chan struct{})}
	b := New(Options{QueueSize: 1, Workers: 1, Logger: slog.New(slog.NewTextHandler(w, nil))})
	started := make(chan struct{})
	release := make(chan struct{})
	var once sync.Once
	Subscribe(b, ProblemVerified, "slow", func(context.Context, Event[ProblemVerifiedPayload]) { once.Do(func() { close(started) }); <-release })
	defer func() { close(w.release); close(release); b.Close(time.Second) }()
	Publish(b, ProblemVerified, "p", ProblemVerifiedPayload{})
	<-started
	Publish(b, ProblemVerified, "p", ProblemVerifiedPayload{})
	done := make(chan struct{})
	go func() { Publish(b, ProblemVerified, "p", ProblemVerifiedPayload{}); close(done) }()
	select {
	case <-done:
	case <-time.After(time.Second):
		t.Fatal("a saturated log sink blocked the publishing request")
	}
}
