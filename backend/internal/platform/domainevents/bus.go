// Package domainevents is the in-process event bus that lets backend extension
// modules react to core activity without editing core handlers.
//
// Core publishes a typed Topic after the work that produced it has committed.
// Delivery is asynchronous and best-effort: a slow, failing, or panicking
// subscriber never delays, fails, or crashes the request that published the
// event, and a full queue drops the event (with a log line) instead of blocking.
// Subscribers needing exactly-once processing must reconcile from the database.
//
// An event a business process depends on is published with PublishDurable
// instead: it is stored first and relayed by an Outbox, so a full queue or a
// crash delays it rather than losing it (see outbox.go). Delivery is then
// at-least-once and the subscriber must be idempotent.
//
// The package depends only on the standard library so any core package can
// publish without import cycles.
package domainevents

import (
	"context"
	"fmt"
	"log/slog"
	"regexp"
	"sync"
	"sync/atomic"
	"time"
)

const (
	// A max-size attempts batch publishes 500 events at once; the queue holds
	// many such bursts while the workers catch up.
	defaultQueueSize      = 16384
	defaultWorkers        = 4
	defaultHandlerTimeout = 10 * time.Second
)

// CancelGrace bounds how long Close waits, after cancelling, for handlers that
// were already running to return. Close can therefore take its timeout plus
// CancelGrace.
const CancelGrace = 2 * time.Second

var topicNamePattern = regexp.MustCompile(`^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$`)

// Topic names one event and fixes its payload type.
type Topic[T any] struct{ name string }

// NewTopic declares a topic. Names are dotted lowercase, for example
// "problem.verified"; core topics are declared in topics.go.
func NewTopic[T any](name string) Topic[T] {
	if !topicNamePattern.MatchString(name) {
		panic(fmt.Sprintf("domainevents.NewTopic(%q): use dotted lowercase names such as \"problem.verified\"", name))
	}
	return Topic[T]{name: name}
}

// Name returns the topic's wire name.
func (t Topic[T]) Name() string { return t.name }

// Event is what a subscriber receives. The payload is a copy; mutating it does
// not affect other subscribers.
type Event[T any] struct {
	Topic      string
	ProfileID  string
	OccurredAt time.Time
	Payload    T
}

// AnyEvent is delivered to wildcard SubscribeAll subscribers across all topics.
type AnyEvent struct {
	Topic      string
	ProfileID  string
	OccurredAt time.Time
	Payload    any
}

const wildcardTopic = "*"

// Options tunes a Bus. Zero values select the defaults.
type Options struct {
	QueueSize      int
	Workers        int
	HandlerTimeout time.Duration
	Logger         *slog.Logger
}

type subscription struct {
	subscriber string
	deliver    func(ctx context.Context, env envelope)
}

type envelope struct {
	topic      string
	profileID  string
	occurredAt time.Time
	payload    any
	// ack, when set, runs after every subscriber finishes cleanly for the event.
	// nack, when set, runs when a subscriber panics or exceeds HandlerTimeout,
	// so the outbox releases the row for backoff retry instead of falsely
	// marking it delivered. An event discarded by Close calls neither.
	ack  func()
	nack func(reason string)
}

// Bus fans published events out to subscribers on a bounded worker pool.
// A nil *Bus is valid: publishing is a no-op and subscribing is ignored.
type Bus struct {
	mu      sync.RWMutex
	subs    map[string][]subscription
	closed  bool
	queue   chan envelope
	timeout time.Duration
	log     *slog.Logger

	ctx      context.Context
	cancel   context.CancelFunc
	inflight sync.WaitGroup
	workers  sync.WaitGroup
	// stopped closes once every worker has returned (after Close).
	stopped  chan struct{}
	grace    time.Duration
	timedOut atomic.Bool
	dropped  atomic.Int64

	// outbox, when attached, makes PublishDurable store events before they are
	// relayed (see outbox.go).
	outbox *Outbox
}

// New starts a Bus with its worker pool. Call Close to stop it.
func New(opts Options) *Bus {
	if opts.QueueSize <= 0 {
		opts.QueueSize = defaultQueueSize
	}
	if opts.Workers <= 0 {
		opts.Workers = defaultWorkers
	}
	if opts.HandlerTimeout <= 0 {
		opts.HandlerTimeout = defaultHandlerTimeout
	}
	if opts.Logger == nil {
		opts.Logger = slog.Default()
	}
	ctx, cancel := context.WithCancel(context.Background())
	b := &Bus{
		subs:    map[string][]subscription{},
		queue:   make(chan envelope, opts.QueueSize),
		timeout: opts.HandlerTimeout,
		log:     opts.Logger,
		ctx:     ctx,
		cancel:  cancel,
		stopped: make(chan struct{}),
		grace:   CancelGrace,
	}
	for range opts.Workers {
		b.workers.Add(1)
		go func() {
			defer func() {
				if r := recover(); r != nil {
					slog.Error("domainevents: worker panicked", "panic", r)
				}
			}()
			b.run()
		}()
	}
	return b
}

// Subscribe registers fn for topic. subscriber names the owner (usually the
// module name) in logs. Subscribe at startup, from a module factory.
func Subscribe[T any](b *Bus, topic Topic[T], subscriber string, fn func(ctx context.Context, e Event[T])) {
	if b == nil || fn == nil {
		return
	}
	if topic.name == "" {
		panic("domainevents.Subscribe: zero Topic; declare it with NewTopic")
	}
	sub := subscription{
		subscriber: subscriber,
		deliver: func(ctx context.Context, env envelope) {
			payload, ok := env.payload.(T)
			if !ok {
				b.log.Error("domainevents: payload type mismatch", "topic", env.topic, "subscriber", subscriber)
				return
			}
			fn(ctx, Event[T]{Topic: env.topic, ProfileID: env.profileID, OccurredAt: env.occurredAt, Payload: payload})
		},
	}
	b.mu.Lock()
	defer b.mu.Unlock()
	b.subs[topic.name] = append(b.subs[topic.name], sub)
}

// SubscribeAll registers fn for every published topic on b. Used to bridge
// domain events across subsystems (such as Pad -> ERP) without hardcoding each
// topic name in the bridge.
func SubscribeAll(b *Bus, subscriber string, fn func(ctx context.Context, e AnyEvent)) {
	if b == nil || fn == nil {
		return
	}
	sub := subscription{
		subscriber: subscriber,
		deliver: func(ctx context.Context, env envelope) {
			fn(ctx, AnyEvent{
				Topic:      env.topic,
				ProfileID:  env.profileID,
				OccurredAt: env.occurredAt,
				Payload:    env.payload,
			})
		},
	}
	b.mu.Lock()
	defer b.mu.Unlock()
	b.subs[wildcardTopic] = append(b.subs[wildcardTopic], sub)
}

// Publish queues one event. It never blocks: when the queue is full the event
// is dropped and logged, and after Close it is dropped. Publish only after the
// work the event describes has committed.
func Publish[T any](b *Bus, topic Topic[T], profileID string, payload T) {
	if b == nil || topic.name == "" {
		return
	}
	b.mu.RLock()
	defer b.mu.RUnlock()
	if b.closed || (len(b.subs[topic.name]) == 0 && len(b.subs[wildcardTopic]) == 0) {
		return
	}
	b.inflight.Add(1)
	select {
	case b.queue <- envelope{topic: topic.name, profileID: profileID, occurredAt: time.Now().UTC(), payload: payload}:
	default:
		b.inflight.Done()
		b.dropped.Add(1)
	}
}

// enqueueAcked queues env for the relay and reports whether it was accepted.
// A full or closed queue refuses it, and the caller releases the record to be
// leased again. With no subscriber there is nothing to run, so env is
// acknowledged at once.
func (b *Bus) enqueueAcked(env envelope) bool {
	b.mu.RLock()
	defer b.mu.RUnlock()
	if b.closed {
		return false
	}
	if len(b.subs[env.topic]) == 0 && len(b.subs[wildcardTopic]) == 0 {
		if env.ack != nil {
			env.ack()
		}
		return true
	}
	b.inflight.Add(1)
	select {
	case b.queue <- env:
		return true
	default:
		b.inflight.Done()
		return false
	}
}

// Wait blocks until every queued event has been delivered. Intended for tests:
// call it after the publishes it waits for, not concurrently with them.
func (b *Bus) Wait() {
	if b != nil {
		b.inflight.Wait()
	}
}

// Close stops accepting events and delivers what is queued for up to timeout.
// It reports whether that drain finished cleanly. Otherwise it cancels running
// handlers, discards the rest of the queue, and waits a bounded grace for the
// handlers already running to return, so a subscriber past its context check
// does not run on after Close against resources the caller is about to close.
func (b *Bus) Close(timeout time.Duration) bool {
	if b == nil {
		return true
	}
	b.mu.Lock()
	if !b.closed {
		b.closed = true
		close(b.queue)
		go func() {
			defer close(b.stopped)
			defer func() {
				if r := recover(); r != nil {
					slog.Error("domainevents: close waiter panicked", "panic", r)
				}
			}()
			b.workers.Wait()
		}()
	}
	b.mu.Unlock()

	if timeout <= 0 {
		b.cancel()
		graceTimer := time.NewTimer(b.grace)
		defer graceTimer.Stop()
		select {
		case <-b.stopped:
			return !b.timedOut.Load()
		case <-graceTimer.C:
			b.timedOut.Store(true)
			b.log.Error("domainevents: a subscriber ignored cancellation and is still running")
			return false
		}
	}

	drainBudget := timeout
	graceBudget := b.grace
	if drainBudget > graceBudget {
		drainBudget -= graceBudget
	}
	drainTimer := time.NewTimer(drainBudget)
	defer drainTimer.Stop()
	select {
	case <-b.stopped:
		b.cancel()
		return !b.timedOut.Load()
	case <-drainTimer.C:
	}
	b.timedOut.Store(true)
	b.log.Warn("domainevents: close timed out; cancelling subscribers")
	b.cancel()
	graceTimer := time.NewTimer(graceBudget)
	defer graceTimer.Stop()
	select {
	case <-b.stopped:
	case <-graceTimer.C:
		b.log.Error("domainevents: a subscriber ignored cancellation and is still running")
	}
	return false
}

func (b *Bus) run() {
	defer b.workers.Done()
	defer func() {
		if n := b.dropped.Swap(0); n > 0 {
			b.log.Warn("domainevents: queue full, event dropped", "count", n)
		}
	}()
	for env := range b.queue {
		delivered, reason := b.dispatch(env)
		if b.ctx.Err() != nil {
			b.timedOut.Store(true)
		} else if delivered && env.ack != nil {
			env.ack()
		} else if !delivered && reason != "" && env.nack != nil {
			env.nack(reason)
		}
		if n := b.dropped.Swap(0); n > 0 {
			b.log.Warn("domainevents: queue full, event dropped", "count", n)
		}
		b.inflight.Done()
	}
}

// dispatch calls every subscriber for env and reports whether every one
// completed without panicking, timing out, or seeing the Bus cancelled.
func (b *Bus) dispatch(env envelope) (bool, string) {
	if b.ctx.Err() != nil {
		return false, ""
	}
	b.mu.RLock()
	exact := b.subs[env.topic]
	wild := b.subs[wildcardTopic]
	subs := make([]subscription, 0, len(exact)+len(wild))
	subs = append(subs, exact...)
	subs = append(subs, wild...)
	b.mu.RUnlock()
	var firstFailure string
	for _, sub := range subs {
		if b.ctx.Err() != nil {
			return false, ""
		}
		if ok, reason := b.deliver(sub, env); !ok && firstFailure == "" {
			firstFailure = reason
		}
	}
	if b.ctx.Err() != nil {
		return false, ""
	}
	if firstFailure != "" {
		return false, firstFailure
	}
	return true, ""
}

func (b *Bus) deliver(sub subscription, env envelope) (ok bool, reason string) {
	ctx, cancel := context.WithTimeout(b.ctx, b.timeout)
	defer cancel()
	ok = true
	defer func() {
		if v := recover(); v != nil {
			b.log.Error("domainevents: subscriber panic", "topic", env.topic, "subscriber", sub.subscriber, "panic", v)
			ok = false
			reason = fmt.Sprintf("subscriber %s panicked: %v", sub.subscriber, v)
		}
	}()
	sub.deliver(ctx, env)
	if ctx.Err() != nil && b.ctx.Err() == nil {
		b.log.Warn("domainevents: subscriber timed out", "topic", env.topic, "subscriber", sub.subscriber, "timeout", b.timeout)
		return false, fmt.Sprintf("subscriber %s timed out after %s", sub.subscriber, b.timeout)
	}
	return true, ""
}
