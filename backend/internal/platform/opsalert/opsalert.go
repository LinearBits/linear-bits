// Package opsalert pages an operator when the platform needs a person.
//
// Before this package the only operational signal was a daily 08:00 report
// mail: a runner that died at 09:00 was discovered the next morning, and a
// Stripe webhook backlog meant paying customers lost Pro for a day. An alert
// here is a short message to one Slack-compatible webhook (OPS_ALERT_WEBHOOK_URL),
// falling back to a plain mail at CONTACT_TO_EMAIL, falling back to the log,
// where slog.Error already fans into Sentry.
//
// Two rules keep it from becoming noise:
//
//   - Per-key debounce, persisted (migration 285). A condition that stays true
//     fires once per OPS_ALERT_DEBOUNCE_MINUTES, across restarts and replicas.
//   - Non-production is silent unless OPS_ALERTS_ALLOW_NONPRODUCTION=true, so a
//     development deploy with a broken probe URL cannot page anyone.
package opsalert

import (
	"context"
	"errors"
	"log/slog"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/shared/safe"
)

// Severity orders alerts for the sink. A sink may render it; the notifier
// treats every severity the same way.
type Severity string

const (
	SeverityWarning  Severity = "warning"
	SeverityCritical Severity = "critical"
	// SeverityRecovered announces that a previously fired condition cleared.
	SeverityRecovered Severity = "recovered"
)

// Event is one alert. Key is the debounce identity: the same key fired twice
// inside the debounce window is delivered once.
type Event struct {
	Key      string
	Severity Severity
	Title    string
	Message  string
}

// Sink delivers an event somewhere a person will see it.
type Sink interface {
	Send(ctx context.Context, event Event) error
}

// Store is the debounce ledger. LastFired reports the most recent firing of a
// key; MarkFired records one.
type Store interface {
	LastFired(ctx context.Context, key string) (time.Time, bool, error)
	// LastFiredMany is LastFired for several keys in one round trip. A key
	// that never fired is absent from the map.
	LastFiredMany(ctx context.Context, keys []string) (map[string]time.Time, error)
	MarkFired(ctx context.Context, key string, at time.Time, message string) error
	// Claim records a firing of key at `at` unless the key last fired after
	// notBefore, in one atomic step: two replicas that see the same failure
	// both read "not fired" and both paged when this was a read, a send and a
	// write. prev is the firing the claim replaced (zero for a new key).
	Claim(ctx context.Context, key string, at, notBefore time.Time, message string) (claimed bool, prev time.Time, err error)
	// Release undoes a Claim whose delivery failed, so the next attempt pages
	// instead of being debounced by an alert nobody saw.
	Release(ctx context.Context, key string, at, prev time.Time) error
	// RecoverFiring serializes recovery for this firing and clears it only after send succeeds.
	RecoverFiring(ctx context.Context, key string, local time.Time, send func() error) (bool, error)
}

// Notifier applies suppression and debounce in front of a Sink.
type Notifier struct {
	sink      Sink
	store     Store
	debounce  time.Duration
	now       func() time.Time
	allowSend bool

	mu         sync.Mutex
	recent     map[string]time.Time
	nextSweep  time.Time
	recovering sync.Map
	// unreset holds keys whose recovery was announced while the ledger still
	// held the firing (unreadable, or the reset write failed): their next
	// Notify claims past the debounce, or a relapse would stay silent.
	unreset map[string]bool

	// inflight bounds NotifyAsync's deliveries in progress.
	inflight chan struct{}

	// ledgerTimeout bounds each debounce-ledger round trip (see ledgerContext).
	ledgerTimeout time.Duration
}

// Options configures a Notifier. Zero values take the environment defaults.
type Options struct {
	Sink  Sink
	Store Store
	// Debounce is the minimum gap between two deliveries of one key.
	Debounce time.Duration
	// Production reports whether this process serves production. Non-production
	// is suppressed unless AllowNonProduction.
	Production         bool
	AllowNonProduction bool
	Now                func() time.Time
}

const (
	defaultDebounce = 30 * time.Minute
	envWebhookURL   = "OPS_ALERT_WEBHOOK_URL"
	envDebounce     = "OPS_ALERT_DEBOUNCE_MINUTES"
	envAllowNonProd = "OPS_ALERTS_ALLOW_NONPRODUCTION"
)

// New builds a Notifier. A nil Sink logs; a nil Store debounces in memory only.
func New(opts Options) *Notifier {
	n := &Notifier{
		sink:      opts.Sink,
		store:     opts.Store,
		debounce:  opts.Debounce,
		now:       opts.Now,
		allowSend: opts.Production || opts.AllowNonProduction,
		recent:    map[string]time.Time{},
		unreset:   map[string]bool{},
		inflight:  make(chan struct{}, asyncInflightCap),

		ledgerTimeout: defaultLedgerTimeout,
	}
	if n.sink == nil {
		n.sink = LogSink{}
	}
	if n.store == nil {
		n.store = NewMemoryStore()
	}
	if n.debounce <= 0 {
		n.debounce = defaultDebounce
	}
	if n.now == nil {
		n.now = time.Now
	}
	return n
}

// NewFromEnv wires the production notifier: webhook when OPS_ALERT_WEBHOOK_URL
// is set, else mail to the contact inbox when a mailer is available, else the
// log. The store persists the debounce; pass nil to keep it in memory.
func NewFromEnv(store Store, mailer Mailer, contactTo string) *Notifier {
	oa := config.LoadOpsAlert()
	var sink Sink
	if url := oa.WebhookURL; url != "" {
		sink = NewWebhookSink(url, nil)
		slog.Info("opsalert: alerts go to the configured webhook")
	} else if mailer != nil && mailer.Available() && strings.TrimSpace(contactTo) != "" {
		sink = NewMailSink(mailer, contactTo)
		slog.Info("opsalert: alerts go to the contact inbox (no " + envWebhookURL + ")")
	} else {
		slog.Warn("opsalert: no webhook or mail configured; alerts only reach the log")
	}
	debounce := defaultDebounce
	if raw := oa.DebounceMinutesRaw; raw != "" {
		if minutes, err := strconv.Atoi(raw); err == nil && minutes > 0 {
			debounce = time.Duration(minutes) * time.Minute
		} else {
			slog.Warn("opsalert: ignoring invalid " + envDebounce)
		}
	}
	return New(Options{
		Sink:               sink,
		Store:              store,
		Debounce:           debounce,
		Production:         config.IsProduction(),
		AllowNonProduction: oa.AllowNonProduction,
	})
}

// defaultLedgerTimeout bounds one debounce-ledger read or write.
const defaultLedgerTimeout = 5 * time.Second

// ledgerContext bounds one ledger round trip. The worker's context has no
// deadline, so with the pool exhausted (the very outage a 5xx page is for) a
// Claim waited for a connection indefinitely and the page never went out; a
// ledger that does not answer in time is now treated like an unreadable one.
func (n *Notifier) ledgerContext(ctx context.Context) (context.Context, context.CancelFunc) {
	return context.WithTimeout(ctx, n.ledgerTimeout)
}

// ErrSuppressed reports an event dropped because this is not production.
var ErrSuppressed = errors.New("opsalert: suppressed outside production")

// ErrDebounced reports an event dropped because its key fired recently.
var ErrDebounced = errors.New("opsalert: debounced")

// Notify delivers the event unless suppressed or debounced. The returned bool
// is true only when the sink was called and did not fail. Delivery failures
// are logged and returned; callers on request paths must not surface them.
func (n *Notifier) Notify(ctx context.Context, event Event) (bool, error) {
	if n == nil {
		return false, nil
	}
	event.Key = strings.TrimSpace(event.Key)
	if event.Key == "" {
		event.Key = strings.ToLower(strings.ReplaceAll(strings.TrimSpace(event.Title), " ", "_"))
	}
	if event.Severity == "" {
		event.Severity = SeverityWarning
	}
	if !n.allowSend {
		slog.InfoContext(ctx, "opsalert: suppressed outside production", "key", event.Key, "title", event.Title)
		return false, ErrSuppressed
	}
	now := n.now().UTC()
	if n.firedInMemory(event.Key, now, n.debounce) {
		return false, ErrDebounced
	}
	notBefore := now.Add(-n.debounce)
	n.mu.Lock()
	unreset := n.unreset[event.Key]
	n.mu.Unlock()
	if unreset {
		notBefore = now
	}
	claimCtx, cancelClaim := n.ledgerContext(ctx)
	claimed, prev, err := n.store.Claim(claimCtx, event.Key, now, notBefore, event.Message)
	cancelClaim()
	ledgerDown := err != nil
	if ledgerDown {
		// An unreadable ledger must not silence an alert: deliver, and let the
		// in-memory copy debounce the rest of this process's life.
		slog.WarnContext(ctx, "opsalert: debounce ledger unreadable; delivering", "key", event.Key, "error", err)
	} else if !claimed {
		return false, ErrDebounced
	}
	if err := n.sink.Send(ctx, event); err != nil {
		slog.ErrorContext(ctx, "opsalert: delivery failed", "key", event.Key, "error", err, "sentry", true)
		if !ledgerDown {
			releaseCtx, cancelRelease := n.ledgerContext(context.WithoutCancel(ctx))
			if err := n.store.Release(releaseCtx, event.Key, now, prev); err != nil {
				slog.WarnContext(ctx, "opsalert: debounce ledger release failed", "key", event.Key, "error", err)
			}
			cancelRelease()
		}
		return false, err
	}
	n.rememberInMemory(event.Key, now)
	if unreset {
		n.mu.Lock()
		delete(n.unreset, event.Key)
		n.mu.Unlock()
	}
	return true, nil
}

const (
	// asyncInflightCap bounds NotifyAsync's deliveries in progress; past it an
	// alert goes to the log instead of piling goroutines on a hung sink.
	asyncInflightCap = 16
	// asyncSendTimeout covers the ledger claim and the sink's own 10 s budget.
	asyncSendTimeout = 30 * time.Second
)

// NotifyAsync delivers like Notify without making the caller wait. Request
// paths (a Stripe webhook, an AI call at its spend ceiling) stalled for up to
// the sink's 10 s on a hung webhook, and a page raised by a request that then
// ended was canceled with it and never remembered.
func (n *Notifier) NotifyAsync(ctx context.Context, event Event) {
	if n == nil {
		return
	}
	select {
	case n.inflight <- struct{}{}:
	default:
		slog.ErrorContext(ctx, "opsalert: too many alerts in flight; logged instead", "key", event.Key,
			"title", event.Title, "message", event.Message, "sentry", true)
		return
	}
	safe.Go(context.WithoutCancel(ctx), "opsalert.notify_async", func(ctx context.Context) {
		defer func() { <-n.inflight }()
		sendCtx, cancel := context.WithTimeout(ctx, asyncSendTimeout)
		defer cancel()
		_, _ = n.Notify(sendCtx, event)
	})
}

// Recover clears a key's debounce so the next firing is delivered at once,
// and delivers a recovery notice when the key had fired. Used by the worker
// when a probe comes back.
func (n *Notifier) Recover(ctx context.Context, key, title, message string) (bool, error) {
	if n == nil {
		return false, nil
	}
	if !n.allowSend {
		return false, ErrSuppressed
	}
	if _, busy := n.recovering.LoadOrStore(key, true); busy {
		return false, errRecoveryBusy
	}
	defer n.recovering.Delete(key)
	n.mu.Lock()
	local := n.recent[key]
	n.mu.Unlock()
	event := Event{Key: key + ".recovered", Severity: SeverityRecovered, Title: title, Message: message}
	attempted := false
	send := func() error {
		attempted = true
		sendCtx, cancel := context.WithTimeout(ctx, asyncSendTimeout)
		defer cancel()
		return n.sink.Send(sendCtx, event)
	}
	ledgerCtx, cancel := n.ledgerContext(ctx)
	sent, err := n.store.RecoverFiring(ledgerCtx, key, local, send)
	cancel()
	if err != nil && !attempted && !local.IsZero() && !errors.Is(err, errRecoveryBusy) && ctx.Err() == nil {
		// The firing was delivered locally while the ledger was unavailable.
		if sendErr := send(); sendErr != nil {
			return false, sendErr
		}
		sent = true
	}
	if sent || err == nil {
		n.mu.Lock()
		if n.recent[key].Equal(local) {
			delete(n.recent, key)
		}
		if sent && err != nil {
			n.unreset[key] = true
		}
		n.mu.Unlock()
	}
	if sent {
		n.remember(context.WithoutCancel(ctx), event.Key, n.now().UTC(), message)
		if err != nil {
			slog.WarnContext(ctx, "opsalert: recovery delivered while ledger unavailable", "key", key, "error", err)
		}
		return true, nil
	}
	return false, err
}

// FiredWithin reports whether key was delivered within window, by this process
// or, through the shared ledger, by any replica. An alert that covers several
// items uses it to name only the items it has not named recently. An
// unreadable ledger answers false, as Notify's debounce does.
func (n *Notifier) FiredWithin(ctx context.Context, key string, window time.Duration) bool {
	key = strings.TrimSpace(key)
	return n.FiredWithinEach(ctx, []string{key}, window)[key]
}

// FiredWithinEach is FiredWithin for several keys with one ledger read: it
// returns the keys that were delivered within window. A Stripe backlog asked
// the ledger once per stuck event, up to a hundred queries a tick.
func (n *Notifier) FiredWithinEach(ctx context.Context, keys []string, window time.Duration) map[string]bool {
	if n == nil {
		return nil
	}
	now := n.now().UTC()
	fired := make(map[string]bool, len(keys))
	var ask []string
	for _, key := range keys {
		key = strings.TrimSpace(key)
		if n.firedInMemory(key, now, window) {
			fired[key] = true
		} else {
			ask = append(ask, key)
		}
	}
	if len(ask) == 0 {
		return fired
	}
	ctx, cancel := n.ledgerContext(ctx)
	defer cancel()
	last, err := n.store.LastFiredMany(ctx, ask)
	if err != nil {
		// An unreadable ledger must not silence an alert: deliver, and let the
		// in-memory copy debounce the rest of this process's life.
		slog.WarnContext(ctx, "opsalert: debounce ledger unreadable; delivering", "keys", len(ask), "error", err)
		return fired
	}
	for _, key := range ask {
		if at, ok := last[key]; ok && now.Sub(at) < window {
			fired[key] = true
		}
	}
	return fired
}

// batchMarker is an optional Store extension that records several keys in one round trip.
type batchMarker interface {
	MarkFiredMany(ctx context.Context, keys []string, at time.Time, message string) error
}

// MarkFired records key as delivered now without sending anything: each item
// a delivered multi-item alert named, so FiredWithin keeps it quiet.
func (n *Notifier) MarkFired(ctx context.Context, key, message string) {
	if n == nil {
		return
	}
	n.remember(ctx, strings.TrimSpace(key), n.now().UTC(), message)
}

// MarkFiredMany records all keys as delivered now in a single store round trip
// when the store supports batching.
func (n *Notifier) MarkFiredMany(ctx context.Context, keys []string, message string) {
	if n == nil || len(keys) == 0 {
		return
	}
	now := n.now().UTC()
	cleaned := make([]string, 0, len(keys))
	seen := make(map[string]struct{}, len(keys))
	for _, raw := range keys {
		key := strings.TrimSpace(raw)
		if key == "" {
			continue
		}
		if _, dup := seen[key]; dup {
			continue
		}
		seen[key] = struct{}{}
		cleaned = append(cleaned, key)
		n.rememberInMemory(key, now)
	}
	if len(cleaned) == 0 {
		return
	}
	if bm, ok := n.store.(batchMarker); ok {
		ledgerCtx, cancel := n.ledgerContext(ctx)
		defer cancel()
		if err := bm.MarkFiredMany(ledgerCtx, cleaned, now, message); err != nil {
			slog.WarnContext(ctx, "opsalert: batch debounce ledger write failed", "count", len(cleaned), "error", err)
		}
		return
	}
	for _, key := range cleaned {
		ledgerCtx, cancel := n.ledgerContext(ctx)
		if err := n.store.MarkFired(ledgerCtx, key, now, message); err != nil {
			slog.WarnContext(ctx, "opsalert: debounce ledger write failed", "key", key, "error", err)
		}
		cancel()
	}
}

func (n *Notifier) firedInMemory(key string, now time.Time, window time.Duration) bool {
	n.mu.Lock()
	defer n.mu.Unlock()
	at, ok := n.recent[key]
	return ok && now.Sub(at) < window
}

// recentSweepAt is the size at which remember drops expired debounce entries.
// Billing keys carry an invoice or dispute id, so without a sweep the map grew
// by one entry per payment failure for the life of the process.
const recentSweepAt = 512

func (n *Notifier) remember(ctx context.Context, key string, now time.Time, message string) {
	n.rememberInMemory(key, now)
	ctx, cancel := n.ledgerContext(ctx)
	defer cancel()
	if err := n.store.MarkFired(ctx, key, now, message); err != nil {
		slog.WarnContext(ctx, "opsalert: debounce ledger write failed", "key", key, "error", err)
	}
}

func (n *Notifier) rememberInMemory(key string, now time.Time) {
	n.mu.Lock()
	defer n.mu.Unlock()
	n.recent[key] = now
	if len(n.recent) >= recentSweepAt && !now.Before(n.nextSweep) {
		n.nextSweep = now.Add(n.debounce)
		for k, at := range n.recent {
			if now.Sub(at) >= n.debounce {
				delete(n.recent, k)
			}
		}
	}
}

var errRecoveryBusy = errors.New("opsalert: recovery in progress")

// recoveredMark is the last_fired_at a recovered key is reset to.
var recoveredMark = time.Unix(0, 0).UTC()
