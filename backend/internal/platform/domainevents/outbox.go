package domainevents

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"sync"
	"time"
)

// The in-memory Bus is best-effort: a full queue drops an event and a crash
// loses whatever was queued. Events a business process depends on (a new
// account, an issued credential, a ticket reply) are published durably
// instead: PublishDurable writes the event to a store first, and the Outbox
// relay delivers it to the Bus's subscribers afterwards, retrying until a
// subscriber pass completes. Delivery is at-least-once, so a subscriber of a
// durable topic must be idempotent (dedupe on a payload id or the event ID).
//
// The store is a port: this package stays standard-library only, and
// internal/platform/domainevents/outboxpg implements it on Postgres.

const (
	defaultOutboxPoll      = 5 * time.Second
	defaultOutboxBatch     = 50
	defaultOutboxLease     = 2 * time.Minute
	defaultOutboxMaxTries  = 10
	defaultOutboxRetention = 7 * 24 * time.Hour
	outboxAckTimeout       = 5 * time.Second
)

// Record is one durable event as the store holds it.
type Record struct {
	ID         int64
	Topic      string
	ProfileID  string
	Payload    []byte
	OccurredAt time.Time
	// Attempts counts the leases the record has had, this one included.
	Attempts int
}

// OutboxStore persists durable events. Every method must be safe for
// concurrent use by several relay replicas: Lease must hand one record to one
// caller at a time.
type OutboxStore interface {
	// Enqueue stores the record for delivery.
	Enqueue(ctx context.Context, r Record) error
	// Lease claims up to limit undelivered records whose lease has lapsed,
	// holding them for leaseFor, and counts the attempt. A record that has
	// already been leased maxAttempts times is dead-lettered, not returned.
	Lease(ctx context.Context, limit int, leaseFor time.Duration, maxAttempts int) ([]Record, error)
	// Ack marks the record delivered.
	Ack(ctx context.Context, id int64) error
	// Release frees the record to be leased again after retryAfter and keeps
	// reason for operators.
	Release(ctx context.Context, id int64, retryAfter time.Duration, reason string) error
	// DeadLetter parks a record that can never be delivered (an unknown topic
	// or a payload that no longer decodes).
	DeadLetter(ctx context.Context, id int64, reason string) error
	// Prune deletes records delivered before the cutoff and reports how many.
	Prune(ctx context.Context, deliveredBefore time.Time) (int64, error)
}

// OutboxOptions tunes an Outbox. Zero values select the defaults.
type OutboxOptions struct {
	PollInterval time.Duration
	BatchSize    int
	Lease        time.Duration
	MaxAttempts  int
	// Retention is how long a delivered record is kept before the relay
	// prunes it.
	Retention time.Duration
	Logger    *slog.Logger
	Now       func() time.Time
}

type codec struct {
	decode func(data []byte) (any, error)
}

// Outbox is the durable half of the event system: PublishDurable writes to it
// and Run relays what it holds to the Bus.
type Outbox struct {
	store OutboxStore
	opts  OutboxOptions
	log   *slog.Logger

	mu     sync.RWMutex
	codecs map[string]codec
	bus    *Bus
	wake   chan struct{}
}

// NewOutbox returns an Outbox over store, or nil when store is nil (so a
// deployment without a database publishes best-effort as before).
func NewOutbox(store OutboxStore, opts OutboxOptions) *Outbox {
	if store == nil {
		return nil
	}
	if opts.PollInterval <= 0 {
		opts.PollInterval = defaultOutboxPoll
	}
	if opts.BatchSize <= 0 {
		opts.BatchSize = defaultOutboxBatch
	}
	if opts.Lease <= 0 {
		opts.Lease = defaultOutboxLease
	}
	if opts.MaxAttempts <= 0 {
		opts.MaxAttempts = defaultOutboxMaxTries
	}
	if opts.Retention <= 0 {
		opts.Retention = defaultOutboxRetention
	}
	if opts.Logger == nil {
		opts.Logger = slog.Default()
	}
	if opts.Now == nil {
		opts.Now = time.Now
	}
	return &Outbox{
		store:  store,
		opts:   opts,
		log:    opts.Logger,
		codecs: map[string]codec{},
		wake:   make(chan struct{}, 1),
	}
}

// RegisterDurable declares topic durable on o: PublishDurable stores its
// events and the relay can decode them back into T. Call it at startup.
func RegisterDurable[T any](o *Outbox, topic Topic[T]) {
	if o == nil {
		return
	}
	if topic.name == "" {
		panic("domainevents.RegisterDurable: zero Topic; declare it with NewTopic")
	}
	o.mu.Lock()
	defer o.mu.Unlock()
	o.codecs[topic.name] = codec{decode: func(data []byte) (any, error) {
		var payload T
		if err := json.Unmarshal(data, &payload); err != nil {
			return nil, err
		}
		return payload, nil
	}}
}

func (o *Outbox) durable(topic string) bool {
	o.mu.RLock()
	defer o.mu.RUnlock()
	_, ok := o.codecs[topic]
	return ok
}

// Attach makes b relay durable events published with PublishDurable. It is
// called once at startup, before any publish.
func (o *Outbox) Attach(b *Bus) {
	if o == nil || b == nil {
		return
	}
	o.mu.Lock()
	o.bus = b
	o.mu.Unlock()
	b.mu.Lock()
	b.outbox = o
	b.mu.Unlock()
}

// EncodeRecord builds the record PublishDurable would store, for a store that
// takes part in the caller's own transaction (outboxpg.EnqueueTx).
func EncodeRecord[T any](topic Topic[T], profileID string, payload T, at time.Time) (Record, error) {
	if topic.name == "" {
		return Record{}, errors.New("domainevents: zero Topic")
	}
	data, err := json.Marshal(payload)
	if err != nil {
		return Record{}, fmt.Errorf("domainevents: encode %s payload: %w", topic.name, err)
	}
	return Record{Topic: topic.name, ProfileID: profileID, Payload: data, OccurredAt: at.UTC()}, nil
}

// PublishDurable stores the event so it survives a full queue and a crash,
// then wakes the relay. When b has no outbox, or topic was not registered
// durable, it is Publish. When the store write fails it logs, publishes
// best-effort so the event is no worse off than before, and returns the
// error for a caller that wants to surface it.
func PublishDurable[T any](ctx context.Context, b *Bus, topic Topic[T], profileID string, payload T) error {
	if b == nil || topic.name == "" {
		return nil
	}
	b.mu.RLock()
	o := b.outbox
	b.mu.RUnlock()
	if o == nil || !o.durable(topic.name) {
		Publish(b, topic, profileID, payload)
		return nil
	}
	rec, err := EncodeRecord(topic, profileID, payload, o.opts.Now())
	if err == nil {
		err = o.store.Enqueue(context.WithoutCancel(ctx), rec)
	}
	if err != nil {
		o.log.ErrorContext(ctx, "domainevents: durable publish failed; publishing best-effort", "topic", topic.name, "error", err)
		Publish(b, topic, profileID, payload)
		return err
	}
	o.nudge()
	return nil
}

// Wake nudges the relay loop immediately (for example from a Postgres
// LISTEN/NOTIFY subscriber) without waiting for the next poll interval.
func (o *Outbox) Wake() {
	if o == nil {
		return
	}
	o.nudge()
}

func (o *Outbox) nudge() {
	select {
	case o.wake <- struct{}{}:
	default:
	}
}

// Run relays stored events until ctx ends: it polls on the interval, and
// immediately after PublishDurable. It returns when ctx is done.
func (o *Outbox) Run(ctx context.Context) {
	if o == nil {
		return
	}
	o.log.InfoContext(ctx, "domainevents: outbox relay started")
	ticker := time.NewTicker(o.opts.PollInterval)
	defer ticker.Stop()
	pruneAt := o.opts.Now()
	for {
		o.drain(ctx)
		if now := o.opts.Now(); !now.Before(pruneAt) {
			o.prune(ctx, now)
			pruneAt = now.Add(time.Hour)
		}
		select {
		case <-ctx.Done():
			o.log.InfoContext(ctx, "domainevents: outbox relay stopped")
			return
		case <-ticker.C:
		case <-o.wake:
		}
	}
}

// drain relays batches until the store has nothing due or a batch makes no
// progress (a full queue), so a backlog clears without waiting a poll
// interval per batch.
func (o *Outbox) drain(ctx context.Context) {
	for ctx.Err() == nil {
		handed, err := o.RunOnce(ctx)
		if err != nil {
			o.log.ErrorContext(ctx, "domainevents: outbox relay pass failed", "error", err)
			return
		}
		if handed < o.opts.BatchSize {
			return
		}
	}
}

func (o *Outbox) prune(ctx context.Context, now time.Time) {
	n, err := o.store.Prune(ctx, now.Add(-o.opts.Retention))
	if err != nil {
		o.log.WarnContext(ctx, "domainevents: outbox prune failed", "error", err)
		return
	}
	if n > 0 {
		o.log.InfoContext(ctx, "domainevents: outbox pruned delivered events", "count", n)
	}
}

// RunOnce leases one batch and hands each record to the Bus. It reports how
// many records it leased. A record is acknowledged only after the Bus has run
// every subscriber for it, so a crash in between delivers it again.
func (o *Outbox) RunOnce(ctx context.Context) (int, error) {
	o.mu.RLock()
	bus := o.bus
	o.mu.RUnlock()
	if bus == nil {
		return 0, errors.New("domainevents: outbox has no bus; call Attach")
	}
	records, err := o.store.Lease(ctx, o.opts.BatchSize, o.opts.Lease, o.opts.MaxAttempts)
	if err != nil {
		return 0, err
	}
	for _, rec := range records {
		o.relay(ctx, bus, rec)
	}
	return len(records), nil
}

func (o *Outbox) relay(ctx context.Context, bus *Bus, rec Record) {
	o.mu.RLock()
	c, ok := o.codecs[rec.Topic]
	o.mu.RUnlock()
	detached := func() (context.Context, context.CancelFunc) {
		return context.WithTimeout(context.WithoutCancel(ctx), outboxAckTimeout)
	}
	if !ok {
		sctx, cancel := detached()
		defer cancel()
		o.logStoreErr(ctx, "dead-letter", rec, o.store.DeadLetter(sctx, rec.ID, "no durable codec registered for topic"))
		return
	}
	payload, err := c.decode(rec.Payload)
	if err != nil {
		sctx, cancel := detached()
		defer cancel()
		o.logStoreErr(ctx, "dead-letter", rec, o.store.DeadLetter(sctx, rec.ID, "payload does not decode: "+err.Error()))
		return
	}
	env := envelope{topic: rec.Topic, profileID: rec.ProfileID, occurredAt: rec.OccurredAt, payload: payload}
	env.ack = func() {
		sctx, cancel := detached()
		defer cancel()
		o.logStoreErr(ctx, "ack", rec, o.store.Ack(sctx, rec.ID))
	}
	env.nack = func(reason string) {
		sctx, cancel := detached()
		defer cancel()
		o.logStoreErr(ctx, "release", rec, o.store.Release(sctx, rec.ID, retryBackoff(rec.Attempts), reason))
	}
	if !bus.enqueueAcked(env) {
		sctx, cancel := detached()
		defer cancel()
		o.logStoreErr(ctx, "release", rec, o.store.Release(sctx, rec.ID, time.Second, "bus queue full or closed"))
	}
}

func retryBackoff(attempts int) time.Duration {
	shift := max(attempts-1, 0)
	if shift > 6 {
		shift = 6
	}
	delay := 5 * time.Second << shift
	const maxBackoff = 5 * time.Minute
	if delay > maxBackoff {
		return maxBackoff
	}
	return delay
}

func (o *Outbox) logStoreErr(ctx context.Context, op string, rec Record, err error) {
	if err != nil {
		o.log.ErrorContext(ctx, "domainevents: outbox store call failed", "op", op, "topic", rec.Topic, "id", rec.ID, "error", err)
	}
}
