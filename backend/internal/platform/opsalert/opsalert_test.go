package opsalert

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"
	"unicode/utf8"
)

type fakeSink struct {
	mu     sync.Mutex
	events []Event
	err    error
}

func (f *fakeSink) Send(_ context.Context, e Event) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.err != nil {
		return f.err
	}
	f.events = append(f.events, e)
	return nil
}

func (f *fakeSink) keys() []string {
	f.mu.Lock()
	defer f.mu.Unlock()
	out := make([]string, 0, len(f.events))
	for _, e := range f.events {
		out = append(out, e.Key)
	}
	return out
}

type fakeClock struct{ at time.Time }

func (c *fakeClock) now() time.Time { return c.at }
func (c *fakeClock) advance(d time.Duration) {
	c.at = c.at.Add(d)
}

func newTestNotifier(sink Sink, store Store, clock *fakeClock, production bool) *Notifier {
	return New(Options{Sink: sink, Store: store, Debounce: 30 * time.Minute, Production: production, Now: clock.now})
}

func TestNotifyDebouncesPerKeyAcrossRestarts(t *testing.T) {
	sink := &fakeSink{}
	store := NewMemoryStore()
	clock := &fakeClock{at: time.Date(2026, 10, 15, 9, 0, 0, 0, time.UTC)}
	n := newTestNotifier(sink, store, clock, true)
	ctx := context.Background()

	if sent, err := n.Notify(ctx, Event{Key: "api.5xx_rate", Title: "down"}); !sent || err != nil {
		t.Fatalf("first firing sent=%v err=%v", sent, err)
	}
	if sent, err := n.Notify(ctx, Event{Key: "api.5xx_rate", Title: "down"}); sent || !errors.Is(err, ErrDebounced) {
		t.Fatalf("second firing inside the window sent=%v err=%v", sent, err)
	}
	if sent, _ := n.Notify(ctx, Event{Key: "stripe.webhook_backlog", Title: "other"}); !sent {
		t.Fatal("a different key must not be debounced by the first")
	}

	// A fresh process sharing the store must still honour the window.
	restarted := newTestNotifier(sink, store, clock, true)
	clock.advance(29 * time.Minute)
	if sent, err := restarted.Notify(ctx, Event{Key: "api.5xx_rate", Title: "down"}); sent || !errors.Is(err, ErrDebounced) {
		t.Fatalf("restart forgot the debounce: sent=%v err=%v", sent, err)
	}
	clock.advance(2 * time.Minute)
	if sent, _ := restarted.Notify(ctx, Event{Key: "api.5xx_rate", Title: "down"}); !sent {
		t.Fatal("after the window the key must fire again")
	}
	if got := sink.keys(); len(got) != 3 {
		t.Fatalf("delivered %v, want three deliveries", got)
	}
}

func TestNotifySuppressedOutsideProductionUnlessAllowed(t *testing.T) {
	sink := &fakeSink{}
	clock := &fakeClock{at: time.Now()}
	n := newTestNotifier(sink, nil, clock, false)
	if sent, err := n.Notify(context.Background(), Event{Key: "x", Title: "x"}); sent || !errors.Is(err, ErrSuppressed) {
		t.Fatalf("non-production delivered: sent=%v err=%v", sent, err)
	}
	allowed := New(Options{Sink: sink, Production: false, AllowNonProduction: true, Now: clock.now})
	if sent, _ := allowed.Notify(context.Background(), Event{Key: "x", Title: "x"}); !sent {
		t.Fatal("OPS_ALERTS_ALLOW_NONPRODUCTION must deliver")
	}
}

func TestNotifyDeliveryFailureDoesNotConsumeTheDebounce(t *testing.T) {
	sink := &fakeSink{err: errors.New("webhook down")}
	clock := &fakeClock{at: time.Now()}
	n := newTestNotifier(sink, nil, clock, true)
	if sent, err := n.Notify(context.Background(), Event{Key: "k", Title: "t"}); sent || err == nil {
		t.Fatalf("failed delivery reported as sent=%v err=%v", sent, err)
	}
	sink.err = nil
	if sent, _ := n.Notify(context.Background(), Event{Key: "k", Title: "t"}); !sent {
		t.Fatal("a retry after a failed delivery must go out, not be debounced")
	}
}

func TestNotifyFailsOpenWhenLedgerIsUnreadable(t *testing.T) {
	sink := &fakeSink{}
	clock := &fakeClock{at: time.Now()}
	n := newTestNotifier(sink, NewPostgresStore(nil), clock, true)
	if sent, err := n.Notify(context.Background(), Event{Key: "k", Title: "t"}); !sent || err != nil {
		t.Fatalf("unreadable ledger silenced the alert: sent=%v err=%v", sent, err)
	}
}

func TestRecoverOnlyAnnouncesAfterAFiring(t *testing.T) {
	sink := &fakeSink{}
	clock := &fakeClock{at: time.Now()}
	n := newTestNotifier(sink, nil, clock, true)
	ctx := context.Background()
	if sent, _ := n.Recover(ctx, "probe.x", "back", ""); sent {
		t.Fatal("recovery without a prior firing must be silent")
	}
	_, _ = n.Notify(ctx, Event{Key: "probe.x", Title: "down"})
	if sent, _ := n.Recover(ctx, "probe.x", "back", ""); !sent {
		t.Fatal("recovery after a firing must be delivered")
	}
	// The original key is open again at once, without waiting the window.
	if sent, _ := n.Notify(ctx, Event{Key: "probe.x", Title: "down again"}); !sent {
		t.Fatal("a cleared key must fire again immediately")
	}
	if got := strings.Join(sink.keys(), ","); got != "probe.x,probe.x.recovered,probe.x" {
		t.Fatalf("delivered %s", got)
	}
	// The relapse paged at once, so its recovery must not be swallowed by the
	// first recovery's debounce window.
	clock.advance(5 * time.Minute)
	if sent, err := n.Recover(ctx, "probe.x", "back again", ""); !sent || err != nil {
		t.Fatalf("second recovery sent=%v err=%v", sent, err)
	}
	if got := strings.Join(sink.keys(), ","); got != "probe.x,probe.x.recovered,probe.x,probe.x.recovered" {
		t.Fatalf("delivered %s", got)
	}
}

// Two replicas share the debounce ledger and both watch the same probe. Only
// the first to see it come back may announce the recovery.
func TestRecoveryIsAnnouncedOnceAcrossReplicas(t *testing.T) {
	sink := &fakeSink{}
	store := NewMemoryStore()
	clock := &fakeClock{at: time.Now()}
	a := newTestNotifier(sink, store, clock, true)
	b := newTestNotifier(sink, store, clock, true)
	ctx := context.Background()

	if sent, _ := a.Notify(ctx, Event{Key: "probe.x", Title: "down"}); !sent {
		t.Fatal("first replica must page")
	}
	if sent, err := b.Notify(ctx, Event{Key: "probe.x", Title: "down"}); sent || !errors.Is(err, ErrDebounced) {
		t.Fatalf("second replica must be debounced: sent=%v err=%v", sent, err)
	}
	if sent, _ := a.Recover(ctx, "probe.x", "back", ""); !sent {
		t.Fatal("first recovery must be announced")
	}
	if sent, _ := b.Recover(ctx, "probe.x", "back", ""); sent {
		t.Fatal("a recovery another replica already announced must not be sent again")
	}
	if got := strings.Join(sink.keys(), ","); got != "probe.x,probe.x.recovered" {
		t.Fatalf("delivered %s", got)
	}
}

func TestWebhookSinkPostsSlackShapeAndHidesURLOnFailure(t *testing.T) {
	var body string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		buf := make([]byte, 4096)
		n, _ := r.Body.Read(buf)
		body = string(buf[:n])
		if r.Header.Get("Content-Type") != "application/json" {
			w.WriteHeader(http.StatusUnsupportedMediaType)
			return
		}
		w.WriteHeader(http.StatusOK)
	}))
	defer srv.Close()
	sink := NewWebhookSink(srv.URL+"/services/secret-path", srv.Client())
	if err := sink.Send(context.Background(), Event{Key: "k", Severity: SeverityCritical, Title: "Down", Message: "detail"}); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(body, `"text":"🔴 Down\ndetail\n(key: k)"`) {
		t.Fatalf("payload %s is not Slack-shaped", body)
	}
	srv.Close()
	err := sink.Send(context.Background(), Event{Key: "k", Title: "Down"})
	if err == nil || strings.Contains(err.Error(), "secret-path") {
		t.Fatalf("failure must not leak the webhook URL: %v", err)
	}
}

type fakeMailer struct {
	available bool
	to        []string
	subjects  []string
}

func (m *fakeMailer) Available() bool { return m.available }
func (m *fakeMailer) SendPlain(_ context.Context, to, subject, _ string) error {
	m.to = append(m.to, to)
	m.subjects = append(m.subjects, subject)
	return nil
}

func TestMailSinkFallsBackToContactInbox(t *testing.T) {
	m := &fakeMailer{available: true}
	sink := NewMailSink(m, "ops@example.test")
	if err := sink.Send(context.Background(), Event{Key: "k", Severity: SeverityWarning, Title: "Slow"}); err != nil {
		t.Fatal(err)
	}
	if len(m.to) != 1 || m.to[0] != "ops@example.test" || m.subjects[0] != "[ops warning] Slow" {
		t.Fatalf("mail went to %v with subjects %v", m.to, m.subjects)
	}
	if err := NewMailSink(&fakeMailer{}, "ops@example.test").Send(context.Background(), Event{Key: "k"}); err == nil {
		t.Fatal("an unavailable mailer must report failure so the log sink is not assumed")
	}
}

type fakeCounter struct{ fiveXX, total int64 }

func (c *fakeCounter) Swap() (int64, int64) {
	a, b := c.fiveXX, c.total
	c.fiveXX, c.total = 0, 0
	return a, b
}

func TestWorkerFiresOn5xxRateAndProbeStrikesWithRecovery(t *testing.T) {
	sink := &fakeSink{}
	clock := &fakeClock{at: time.Now()}
	n := newTestNotifier(sink, nil, clock, true)
	healthy := true
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if healthy {
			w.WriteHeader(http.StatusOK)
			return
		}
		w.WriteHeader(http.StatusServiceUnavailable)
	}))
	defer srv.Close()
	counter := &fakeCounter{}
	w := NewWorker(WorkerOptions{
		Notifier:   n,
		Counter:    counter,
		ProbeURLs:  []string{srv.URL + "/readyz", " "},
		Client:     srv.Client(),
		Thresholds: Thresholds{FiveXXPerMinute: 20, ProbeStrikes: 3, WebhookBacklog: 15 * time.Minute},
	})
	ctx := context.Background()

	counter.fiveXX, counter.total = 19, 100
	w.Tick(ctx)
	if len(sink.keys()) != 0 {
		t.Fatalf("below threshold fired: %v", sink.keys())
	}
	counter.fiveXX, counter.total = 20, 40
	w.Tick(ctx)
	if got := sink.keys(); len(got) != 1 || got[0] != "api.5xx_rate" {
		t.Fatalf("5xx threshold did not fire: %v", got)
	}
	if !strings.Contains(sink.events[0].Message, "20 of 40") {
		t.Fatalf("message %q lacks the counts", sink.events[0].Message)
	}

	healthy = false
	w.Tick(ctx)
	// The counter was drained, so the 5xx burst is announced as over.
	if got := sink.keys(); len(got) != 2 || got[1] != "api.5xx_rate.recovered" {
		t.Fatalf("5xx recovery not announced: %v", got)
	}
	w.Tick(ctx)
	if len(sink.keys()) != 2 {
		t.Fatalf("probe fired before three strikes: %v", sink.keys())
	}
	w.Tick(ctx)
	got := sink.keys()
	if len(got) != 3 || !strings.HasPrefix(got[2], "probe.") || strings.Contains(got[2], "http") {
		t.Fatalf("third strike did not fire a URL-free probe key: %v", got)
	}
	w.Tick(ctx)
	if len(sink.keys()) != 3 {
		t.Fatalf("a still-failing probe must be debounced: %v", sink.keys())
	}
	healthy = true
	w.Tick(ctx)
	got = sink.keys()
	if len(got) != 4 || !strings.HasSuffix(got[3], ".recovered") {
		t.Fatalf("recovery not announced: %v", got)
	}
	healthy = false
	w.Tick(ctx)
	w.Tick(ctx)
	w.Tick(ctx)
	if len(sink.keys()) != 5 {
		t.Fatalf("a relapse after recovery must page again at once: %v", sink.keys())
	}
}

func TestProbeAlertsNeverCarryURLSecrets(t *testing.T) {
	const secretURL = "https://ops:hunter2@api.example.com/readyz?token=s3cret#frag"
	if got := ProbeKey(secretURL); got != "probe.api.example.com/readyz" {
		t.Fatalf("ProbeKey = %q, want host and path only", got)
	}

	sink := &fakeSink{}
	n := newTestNotifier(sink, nil, &fakeClock{at: time.Now()}, true)
	srv := httptest.NewServer(http.NotFoundHandler())
	unreachable := srv.URL + "/readyz?token=s3cret"
	srv.Close()
	w := NewWorker(WorkerOptions{
		Notifier:   n,
		ProbeURLs:  []string{unreachable},
		Thresholds: Thresholds{FiveXXPerMinute: 20, ProbeStrikes: 1, WebhookBacklog: 15 * time.Minute},
	})
	w.Tick(context.Background())

	if len(sink.events) != 1 {
		t.Fatalf("unreachable probe did not page: %v", sink.keys())
	}
	event := sink.events[0]
	for _, field := range []string{event.Key, event.Title, event.Message} {
		if strings.Contains(field, "s3cret") || strings.Contains(field, "token=") {
			t.Fatalf("alert leaks the probe URL's query: %+v", event)
		}
	}
}

func TestThresholdsMatchThePlan(t *testing.T) {
	th := DefaultThresholds()
	if th.FiveXXPerMinute != 20 || th.ProbeStrikes != 3 || th.WebhookBacklog != 15*time.Minute {
		t.Fatalf("defaults drifted: %+v", th)
	}
	t.Setenv("OPS_ALERT_5XX_PER_MINUTE", "5")
	if got := ThresholdsFromEnv().FiveXXPerMinute; got != 5 {
		t.Fatalf("env override ignored: %d", got)
	}
	// Three replicas at 15 a minute each are 45 fleet-wide; at a whole-fleet
	// line of 20, every replica must page at ceil(20/3) = 7, not 20.
	t.Setenv("OPS_ALERT_5XX_PER_MINUTE", "20")
	t.Setenv("OPS_ALERT_REPLICAS", "3")
	if got := ThresholdsFromEnv().FiveXXPerMinute; got != 7 {
		t.Fatalf("per-replica line for 3 replicas = %d, want 7", got)
	}
	t.Setenv("OPS_ALERT_REPLICAS", "0")
	if got := ThresholdsFromEnv().FiveXXPerMinute; got != 20 {
		t.Fatalf("an invalid replica count changed the line: %d", got)
	}
	if th.WebhookBacklogExceeded(0) || !th.WebhookBacklogExceeded(1) {
		t.Fatal("backlog verdict must be any stuck webhook")
	}
}

func TestNewFromEnvPrefersWebhookThenMailThenLog(t *testing.T) {
	t.Setenv("OPS_ALERT_WEBHOOK_URL", "")
	t.Setenv("OPS_ALERT_DEBOUNCE_MINUTES", "5")
	n := NewFromEnv(nil, &fakeMailer{available: true}, "ops@example.test")
	if _, ok := n.sink.(*MailSink); !ok {
		t.Fatalf("sink = %T, want mail fallback", n.sink)
	}
	if n.debounce != 5*time.Minute {
		t.Fatalf("debounce = %s", n.debounce)
	}
	t.Setenv("OPS_ALERT_WEBHOOK_URL", "https://hooks.example.test/x")
	if _, ok := NewFromEnv(nil, nil, "").sink.(*WebhookSink); !ok {
		t.Fatal("webhook URL must win")
	}
	t.Setenv("OPS_ALERT_WEBHOOK_URL", "")
	if _, ok := NewFromEnv(nil, &fakeMailer{}, "").sink.(LogSink); !ok {
		t.Fatal("nothing configured must fall back to the log")
	}
}

// Per-id keys (billing.payment_failed.<invoice>) must not accumulate forever:
// once the map is large, entries past their debounce are dropped.
func TestNotifyDropsExpiredDebounceEntries(t *testing.T) {
	clock := &fakeClock{at: time.Date(2026, 10, 15, 9, 0, 0, 0, time.UTC)}
	n := newTestNotifier(&fakeSink{}, NewMemoryStore(), clock, true)
	ctx := context.Background()
	for i := range recentSweepAt {
		if sent, err := n.Notify(ctx, Event{Key: fmt.Sprintf("billing.payment_failed.in_%d", i), Title: "x"}); !sent || err != nil {
			t.Fatalf("firing %d sent=%v err=%v", i, sent, err)
		}
	}
	clock.advance(31 * time.Minute)
	if sent, err := n.Notify(ctx, Event{Key: "billing.dispute.dp_1", Title: "x"}); !sent || err != nil {
		t.Fatalf("fresh key sent=%v err=%v", sent, err)
	}
	n.mu.Lock()
	size := len(n.recent)
	n.mu.Unlock()
	if size != 1 {
		t.Fatalf("recent=%d want only the fresh key", size)
	}
}

// The paging replica's own memory of the firing is older than a recovery
// another replica already announced, so the order replicas notice in must not
// matter.
func TestRecoveryIsAnnouncedOnceWhicheverReplicaSeesItFirst(t *testing.T) {
	sink := &fakeSink{}
	store := NewMemoryStore()
	clock := &fakeClock{at: time.Now()}
	a := newTestNotifier(sink, store, clock, true)
	b := newTestNotifier(sink, store, clock, true)
	ctx := context.Background()

	if sent, _ := a.Notify(ctx, Event{Key: "probe.x", Title: "down"}); !sent {
		t.Fatal("first replica must page")
	}
	if sent, _ := b.Notify(ctx, Event{Key: "probe.x", Title: "down"}); sent {
		t.Fatal("second replica must be debounced")
	}
	if sent, _ := b.Recover(ctx, "probe.x", "back", ""); !sent {
		t.Fatal("the first replica to see the recovery must announce it")
	}
	if sent, _ := a.Recover(ctx, "probe.x", "back", ""); sent {
		t.Fatal("the paging replica must not announce a recovery already announced")
	}
	if got := strings.Join(sink.keys(), ","); got != "probe.x,probe.x.recovered" {
		t.Fatalf("delivered %s", got)
	}
	// The relapse still pages at once from the replica that paged first.
	if sent, _ := a.Notify(ctx, Event{Key: "probe.x", Title: "down again"}); !sent {
		t.Fatal("a recovered key must page again at once")
	}
}

type fakeBacklog struct {
	total  int
	events []StuckWebhook
}

func (f *fakeBacklog) StuckWebhooks(_ context.Context, _ time.Duration, limit int) (int, []StuckWebhook, error) {
	if len(f.events) > limit {
		return f.total, f.events[:limit], nil
	}
	return f.total, f.events, nil
}

// A webhook that failed for good used to page every debounce window (30
// minutes) until someone resent it from Stripe. Each event now pages once a
// day; a new failure still pages.
func TestStuckWebhookPagesOncePerEventPerDay(t *testing.T) {
	sink := &fakeSink{}
	clock := &fakeClock{at: time.Date(2026, 11, 1, 9, 0, 0, 0, time.UTC)}
	n := newTestNotifier(sink, NewMemoryStore(), clock, true)
	w := NewWorker(WorkerOptions{Notifier: n, Thresholds: DefaultThresholds()})
	backlog := &fakeBacklog{total: 1, events: []StuckWebhook{{ID: "evt_1", Type: "invoice.paid", Status: "failed"}}}
	w.backlog = backlog
	ctx := context.Background()
	pages := func() []Event {
		sink.mu.Lock()
		defer sink.mu.Unlock()
		return append([]Event(nil), sink.events...)
	}

	w.Tick(ctx)
	if got := pages(); len(got) != 1 || got[0].Key != "stripe.webhook_backlog" ||
		!strings.Contains(got[0].Message, "evt_1 (invoice.paid, failed)") {
		t.Fatalf("first tick pages = %+v", got)
	}

	for range 4 {
		clock.advance(31 * time.Minute)
		w.Tick(ctx)
	}
	if got := pages(); len(got) != 1 {
		t.Fatalf("an already reported event re-paged inside a day: %d pages", len(got))
	}

	backlog.total = 2
	backlog.events = append([]StuckWebhook{{ID: "evt_2", Type: "customer.subscription.updated", Status: "processing"}}, backlog.events...)
	w.Tick(ctx)
	got := pages()
	if len(got) != 2 {
		t.Fatalf("a new stuck event must page: %d pages", len(got))
	}
	if msg := got[1].Message; !strings.Contains(msg, "evt_2") || strings.Contains(msg, "evt_1") ||
		!strings.Contains(msg, "2 webhook event(s)") {
		t.Fatalf("second page must name only the new event and count both: %q", msg)
	}

	clock.advance(31 * time.Minute)
	w.Tick(ctx)
	if got := pages(); len(got) != 2 {
		t.Fatalf("re-paged inside a day: %d pages", len(got))
	}

	clock.advance(webhookEventRepage)
	w.Tick(ctx)
	got = pages()
	if len(got) != 3 || !strings.Contains(got[2].Message, "evt_1") || !strings.Contains(got[2].Message, "evt_2") {
		t.Fatalf("a day later both still-stuck events page once more: %+v", got)
	}

	backlog.total, backlog.events = 0, nil
	w.Tick(ctx)
	got = pages()
	if len(got) != 4 || got[3].Key != "stripe.webhook_backlog.recovered" {
		t.Fatalf("a cleared backlog must announce recovery: %+v", got)
	}
}

// A suppressed or failed page names nothing, so the events page once delivery works.
func TestStuckWebhookUndeliveredPageDoesNotConsumeTheDay(t *testing.T) {
	sink := &fakeSink{err: errors.New("webhook down")}
	clock := &fakeClock{at: time.Date(2026, 11, 1, 9, 0, 0, 0, time.UTC)}
	n := newTestNotifier(sink, NewMemoryStore(), clock, true)
	w := NewWorker(WorkerOptions{Notifier: n, Thresholds: DefaultThresholds()})
	w.backlog = &fakeBacklog{total: 1, events: []StuckWebhook{{ID: "evt_1", Type: "invoice.paid", Status: "failed"}}}
	ctx := context.Background()

	w.Tick(ctx)
	sink.mu.Lock()
	sink.err = nil
	sink.mu.Unlock()
	clock.advance(time.Minute)
	w.Tick(ctx)
	if got := sink.keys(); len(got) != 1 {
		t.Fatalf("the event must page once delivery works: %v", got)
	}
}

func TestStoredMessageIsCutOnACharacterBoundary(t *testing.T) {
	long := strings.Repeat("€", 1000) // 3 bytes each
	got := truncateMessage(long, maxStoredMessage)
	if !utf8.ValidString(got) || len(got) != 1998 {
		t.Fatalf("cut = %d bytes valid=%v, want 1998 valid", len(got), utf8.ValidString(got))
	}
	if got := truncateMessage("short ✓", maxStoredMessage); got != "short ✓" {
		t.Fatalf("a short message changed: %q", got)
	}
	if got := truncateMessage("bad \xff byte", maxStoredMessage); !utf8.ValidString(got) {
		t.Fatalf("invalid input must not reach Postgres: %q", got)
	}
}

type blockingSink struct {
	entered chan struct{}
	release chan struct{}
	mu      sync.Mutex
	sent    int
}

func (b *blockingSink) Send(context.Context, Event) error {
	b.entered <- struct{}{}
	<-b.release
	b.mu.Lock()
	b.sent++
	b.mu.Unlock()
	return nil
}

// Two replicas that see one failure in the same minute both read "not fired"
// and both paged while the debounce was a read, a send and a write.
func TestNotifyClaimsTheKeyBeforeSendingSoReplicasPageOnce(t *testing.T) {
	store := NewMemoryStore()
	clock := &fakeClock{at: time.Date(2026, 11, 3, 9, 0, 0, 0, time.UTC)}
	slow := &blockingSink{entered: make(chan struct{}, 2), release: make(chan struct{})}
	replicaA := newTestNotifier(slow, store, clock, true)
	replicaB := newTestNotifier(slow, store, clock, true)

	done := make(chan bool)
	go func() {
		sent, _ := replicaA.Notify(context.Background(), Event{Key: "probe.api", Title: "down"})
		done <- sent
	}()
	<-slow.entered
	if sent, err := replicaB.Notify(context.Background(), Event{Key: "probe.api", Title: "down"}); sent || !errors.Is(err, ErrDebounced) {
		t.Fatalf("second replica paged while the first was sending: sent=%v err=%v", sent, err)
	}
	close(slow.release)
	if !<-done {
		t.Fatal("first replica did not deliver")
	}
	if slow.sent != 1 {
		t.Fatalf("delivered %d pages, want 1", slow.sent)
	}
}

func TestNotifyReleasesTheClaimWhenDeliveryFailsForAnotherReplica(t *testing.T) {
	store := NewMemoryStore()
	clock := &fakeClock{at: time.Now()}
	failing := newTestNotifier(&fakeSink{err: errors.New("webhook down")}, store, clock, true)
	if sent, _ := failing.Notify(context.Background(), Event{Key: "k", Title: "t"}); sent {
		t.Fatal("failed delivery reported as sent")
	}
	other := newTestNotifier(&fakeSink{}, store, clock, true)
	if sent, err := other.Notify(context.Background(), Event{Key: "k", Title: "t"}); !sent {
		t.Fatalf("an undelivered page held the shared window: err=%v", err)
	}
}

// Probes ran one after another, so slow URLs stretched every tick by their sum.
func TestWorkerProbesRunConcurrently(t *testing.T) {
	const delay = 300 * time.Millisecond
	slow := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		time.Sleep(delay)
		w.WriteHeader(http.StatusOK)
	}))
	defer slow.Close()
	w := NewWorker(WorkerOptions{
		Notifier:  newTestNotifier(&fakeSink{}, nil, &fakeClock{at: time.Now()}, true),
		ProbeURLs: []string{slow.URL + "/a", slow.URL + "/b", slow.URL + "/c"},
		Client:    slow.Client(),
	})
	start := time.Now()
	w.Tick(context.Background())
	if took := time.Since(start); took >= 2*delay {
		t.Fatalf("three probes took %s; they ran one after another", took)
	}
}

func TestFiveXXPageNamesTheWindowItCovers(t *testing.T) {
	sink := &fakeSink{}
	clock := &fakeClock{at: time.Date(2026, 11, 3, 9, 0, 0, 0, time.UTC)}
	counter := &fakeCounter{}
	w := NewWorker(WorkerOptions{
		Notifier:   newTestNotifier(sink, nil, clock, true),
		Counter:    counter,
		Thresholds: Thresholds{FiveXXPerMinute: 20, ProbeStrikes: 3, WebhookBacklog: 15 * time.Minute},
		Now:        clock.now,
	})
	w.Tick(context.Background())
	clock.advance(90 * time.Second)
	counter.fiveXX, counter.total = 30, 60
	w.Tick(context.Background())
	if len(sink.events) != 1 || !strings.Contains(sink.events[0].Message, "in the last 1m30s") {
		t.Fatalf("5xx page = %+v, want the 90 s window it covered", sink.events)
	}
}

func TestFiveXXRecoveryIsAnnouncedWhenTheRateDrops(t *testing.T) {
	sink := &fakeSink{}
	clock := &fakeClock{at: time.Now()}
	counter := &fakeCounter{}
	w := NewWorker(WorkerOptions{
		Notifier:   newTestNotifier(sink, nil, clock, true),
		Counter:    counter,
		Thresholds: Thresholds{FiveXXPerMinute: 20, ProbeStrikes: 3, WebhookBacklog: 15 * time.Minute},
	})
	ctx := context.Background()
	w.Tick(ctx)
	counter.fiveXX, counter.total = 25, 50
	w.Tick(ctx)
	counter.fiveXX, counter.total = 1, 50
	w.Tick(ctx)
	w.Tick(ctx)
	got := sink.keys()
	if len(got) != 2 || got[0] != "api.5xx_rate" || got[1] != "api.5xx_rate.recovered" {
		t.Fatalf("delivered %v, want the 5xx page and one recovery", got)
	}
}

// A deploy restarts the replica that paged; its successor must still announce
// the recovery the shared ledger is waiting for.
func TestProbeRecoverySurvivesARestartOfTheFiringReplica(t *testing.T) {
	sink := &fakeSink{}
	store := NewMemoryStore()
	clock := &fakeClock{at: time.Now()}
	healthy := false
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		if healthy {
			w.WriteHeader(http.StatusOK)
			return
		}
		w.WriteHeader(http.StatusServiceUnavailable)
	}))
	defer srv.Close()
	newWorker := func() *Worker {
		return NewWorker(WorkerOptions{
			Notifier:   newTestNotifier(sink, store, clock, true),
			ProbeURLs:  []string{srv.URL + "/readyz"},
			Client:     srv.Client(),
			Thresholds: Thresholds{FiveXXPerMinute: 20, ProbeStrikes: 1, WebhookBacklog: 15 * time.Minute},
		})
	}
	ctx := context.Background()
	newWorker().Tick(ctx)
	if len(sink.keys()) != 1 {
		t.Fatalf("probe did not page: %v", sink.keys())
	}
	healthy = true
	restarted := newWorker()
	restarted.Tick(ctx)
	restarted.Tick(ctx)
	got := sink.keys()
	if len(got) != 2 || !strings.HasSuffix(got[1], ".recovered") {
		t.Fatalf("delivered %v, want one recovery from the restarted replica", got)
	}
}

// A Stripe webhook or an AI call raising an alert waited on the sink, and a
// request that ended first canceled the page with it.
func TestNotifyAsyncNeitherBlocksNorDiesWithTheRequest(t *testing.T) {
	slow := &blockingSink{entered: make(chan struct{}, 1), release: make(chan struct{})}
	n := newTestNotifier(slow, nil, &fakeClock{at: time.Now()}, true)
	ctx, cancel := context.WithCancel(context.Background())
	returned := make(chan struct{})
	go func() {
		n.NotifyAsync(ctx, Event{Key: "billing.webhook", Title: "t"})
		close(returned)
	}()
	select {
	case <-returned:
	case <-time.After(2 * time.Second):
		t.Fatal("NotifyAsync waited on the sink")
	}
	cancel()
	<-slow.entered
	close(slow.release)
	// Remembered only after a successful send, so this also proves delivery.
	deadline := time.Now().Add(2 * time.Second)
	for !n.firedInMemory("billing.webhook", n.now().UTC(), n.debounce) {
		if time.Now().After(deadline) {
			t.Fatal("the page was not delivered after the request ended")
		}
		time.Sleep(10 * time.Millisecond)
	}
}

// hungStore answers nothing until its caller gives up, as a ledger does while
// the pool it borrows from is exhausted.
type hungStore struct{}

func (hungStore) RecoverFiring(ctx context.Context, _ string, _ time.Time, _ func() error) (bool, error) {
	<-ctx.Done()
	return false, ctx.Err()
}

func (hungStore) LastFired(ctx context.Context, _ string) (time.Time, bool, error) {
	<-ctx.Done()
	return time.Time{}, false, ctx.Err()
}

func (hungStore) LastFiredMany(ctx context.Context, _ []string) (map[string]time.Time, error) {
	<-ctx.Done()
	return nil, ctx.Err()
}

func (hungStore) MarkFired(ctx context.Context, _ string, _ time.Time, _ string) error {
	<-ctx.Done()
	return ctx.Err()
}

func (hungStore) Claim(ctx context.Context, _ string, _, _ time.Time, _ string) (bool, time.Time, error) {
	<-ctx.Done()
	return false, time.Time{}, ctx.Err()
}

func (hungStore) Release(ctx context.Context, _ string, _, _ time.Time) error {
	<-ctx.Done()
	return ctx.Err()
}

func TestNotifyDeliversWhenTheLedgerHangs(t *testing.T) {
	sink := &fakeSink{}
	n := newTestNotifier(sink, hungStore{}, &fakeClock{at: time.Now()}, true)
	n.ledgerTimeout = 20 * time.Millisecond
	done := make(chan bool, 1)
	go func() {
		sent, _ := n.Notify(context.Background(), Event{Key: "api.5xx_rate", Title: "down"})
		done <- sent
	}()
	select {
	case sent := <-done:
		if !sent {
			t.Fatal("a hung ledger silenced the page")
		}
	case <-time.After(5 * time.Second):
		t.Fatal("Notify waited on a hung ledger instead of delivering")
	}
}

// countingStore counts the ledger reads a caller makes.
type countingStore struct {
	*MemoryStore
	mu          sync.Mutex
	single      int
	many        int
	manyKeysMax int
}

func (c *countingStore) LastFired(ctx context.Context, key string) (time.Time, bool, error) {
	c.mu.Lock()
	c.single++
	c.mu.Unlock()
	return c.MemoryStore.LastFired(ctx, key)
}

func (c *countingStore) LastFiredMany(ctx context.Context, keys []string) (map[string]time.Time, error) {
	c.mu.Lock()
	c.many++
	c.manyKeysMax = max(c.manyKeysMax, len(keys))
	c.mu.Unlock()
	return c.MemoryStore.LastFiredMany(ctx, keys)
}

// A full backlog asked the ledger once per stuck event: a hundred queries a
// tick against the pool the backlog is likely starving.
func TestStuckWebhookBacklogReadsTheLedgerOncePerTick(t *testing.T) {
	sink := &fakeSink{}
	clock := &fakeClock{at: time.Date(2026, 11, 1, 9, 0, 0, 0, time.UTC)}
	store := &countingStore{MemoryStore: NewMemoryStore()}
	n := newTestNotifier(sink, store, clock, true)
	w := NewWorker(WorkerOptions{Notifier: n, Thresholds: DefaultThresholds()})
	events := make([]StuckWebhook, stuckWebhookScan)
	for i := range events {
		events[i] = StuckWebhook{ID: fmt.Sprintf("evt_%d", i), Type: "invoice.paid", Status: "failed"}
	}
	w.backlog = &fakeBacklog{total: len(events), events: events}
	// Another replica already named evt_0 today.
	_ = store.MarkFired(context.Background(), webhookEventKey("evt_0"), clock.now().Add(-time.Hour), "")

	w.Tick(context.Background())

	store.mu.Lock()
	single, many, keys := store.single, store.many, store.manyKeysMax
	store.mu.Unlock()
	if single != 0 || many != 1 || keys != stuckWebhookScan {
		t.Fatalf("ledger reads: %d single, %d batched (largest %d keys); want 0, 1 and %d", single, many, keys, stuckWebhookScan)
	}
	got := sink.keys()
	if len(got) != 1 || got[0] != "stripe.webhook_backlog" {
		t.Fatalf("pages = %v", got)
	}
	sink.mu.Lock()
	msg := sink.events[0].Message
	sink.mu.Unlock()
	if strings.Contains(msg, "evt_0 ") || !strings.Contains(msg, fmt.Sprintf("%d not reported", stuckWebhookScan-1)) {
		t.Fatalf("the page must skip the event another replica named: %q", msg)
	}
}

// The batched read keeps the ledger deadline: a hung ledger still pages.
func TestStuckWebhookPagesWhenTheLedgerHangs(t *testing.T) {
	sink := &fakeSink{}
	n := newTestNotifier(sink, hungStore{}, &fakeClock{at: time.Now()}, true)
	n.ledgerTimeout = 20 * time.Millisecond
	w := NewWorker(WorkerOptions{Notifier: n, Thresholds: DefaultThresholds()})
	w.backlog = &fakeBacklog{total: 1, events: []StuckWebhook{{ID: "evt_1", Type: "invoice.paid", Status: "failed"}}}
	done := make(chan struct{})
	go func() {
		w.checkStripeBacklog(context.Background())
		close(done)
	}()
	select {
	case <-done:
	case <-time.After(5 * time.Second):
		t.Fatal("the backlog check waited on a hung ledger")
	}
	if got := sink.keys(); len(got) != 1 {
		t.Fatalf("a hung ledger silenced the page: %v", got)
	}
}

type resetFailingStore struct {
	*MemoryStore
	failLastFired bool
}

func (s *resetFailingStore) RecoverFiring(_ context.Context, _ string, _ time.Time, send func() error) (bool, error) {
	if s.failLastFired {
		return false, errors.New("ledger timeout")
	}
	if err := send(); err != nil {
		return false, err
	}
	return true, errors.New("ledger write failed")
}

// A recovery announced while the ledger still holds the firing used to leave
// the relapse debounced behind it: "recovered" stayed the last word for the
// rest of the window during a live outage.
func TestRelapsePagesWhenTheRecoveryResetDidNotPersist(t *testing.T) {
	for _, failLastFired := range []bool{false, true} {
		sink := &fakeSink{}
		store := &resetFailingStore{MemoryStore: NewMemoryStore()}
		clock := &fakeClock{at: time.Now()}
		n := newTestNotifier(sink, store, clock, true)
		ctx := context.Background()
		if sent, _ := n.Notify(ctx, Event{Key: "api.5xx_rate", Title: "down"}); !sent {
			t.Fatal("first firing must page")
		}
		store.failLastFired = failLastFired
		if sent, _ := n.Recover(ctx, "api.5xx_rate", "back", ""); !sent {
			t.Fatal("the paging replica must announce the recovery")
		}
		store.failLastFired = false
		clock.advance(time.Minute)
		if sent, err := n.Notify(ctx, Event{Key: "api.5xx_rate", Title: "down again"}); !sent || err != nil {
			t.Fatalf("lastFired failing=%v: relapse sent=%v err=%v, want paged", failLastFired, sent, err)
		}
		clock.advance(time.Minute)
		if sent, _ := n.Notify(ctx, Event{Key: "api.5xx_rate", Title: "still down"}); sent {
			t.Fatal("after the relapse paged, the debounce applies again")
		}
	}
}

func TestDelayedWorkerUsesPerMinuteRate(t *testing.T) {
	clock := &fakeClock{at: time.Now()}
	counter := &fakeCounter{}
	sink := &fakeSink{}
	w := NewWorker(WorkerOptions{Notifier: newTestNotifier(sink, nil, clock, true), Counter: counter, Now: clock.now, Thresholds: Thresholds{FiveXXPerMinute: 20}})
	w.Tick(t.Context())
	clock.advance(3 * time.Minute)
	counter.fiveXX, counter.total = 30, 10000
	w.Tick(t.Context())
	if len(sink.keys()) != 0 {
		t.Fatalf("ten errors per minute triggered %v", sink.keys())
	}
}

func BenchmarkRememberActiveBillingKeys(b *testing.B) {
	now := time.Now().UTC()
	n := newTestNotifier(&fakeSink{}, nil, &fakeClock{at: now}, true)
	for i := range 10000 {
		n.recent[fmt.Sprintf("invoice.%d", i)] = now
	}
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		n.rememberInMemory("current", now)
	}
}

func TestWorkerRetriesRecoveryAfterSinkReturns(t *testing.T) {
	sink := &fakeSink{}
	clock := &fakeClock{at: time.Now()}
	n := newTestNotifier(sink, NewMemoryStore(), clock, true)
	w := NewWorker(WorkerOptions{Notifier: n, Now: clock.now, Thresholds: Thresholds{ProbeStrikes: 1}})
	probe := "https://probe.test/ready"
	for range w.thresholds.ProbeStrikes {
		w.checkProbe(t.Context(), probe, false, "offline")
	}
	if got := sink.keys(); len(got) != 1 {
		t.Fatalf("missing initial firing: %v", got)
	}
	sink.err = errors.New("sink unavailable")
	w.checkProbe(t.Context(), probe, true, "")
	sink.err = nil
	w.checkProbe(t.Context(), probe, true, "")
	if got := sink.keys(); len(got) != 2 || got[1] != ProbeKey(probe)+".recovered" {
		t.Fatalf("lost recovery: %v", got)
	}
}

type slowRecoverySink struct {
	fakeSink
	started, release chan struct{}
}

func (s *slowRecoverySink) Send(ctx context.Context, event Event) error {
	if event.Severity == SeverityRecovered {
		close(s.started)
		<-s.release
	}
	return s.fakeSink.Send(ctx, event)
}

func TestIncompleteRecoveryStillHasDurableFiring(t *testing.T) {
	clock := &fakeClock{at: time.Now()}
	sink := &slowRecoverySink{started: make(chan struct{}), release: make(chan struct{})}
	store := NewMemoryStore()
	n := newTestNotifier(sink, store, clock, true)
	const key = "probe.db"
	if _, err := n.Notify(t.Context(), Event{Key: key, Title: "down"}); err != nil {
		t.Fatal(err)
	}
	done := make(chan error, 1)
	go func() { _, err := n.Recover(t.Context(), key, "back", ""); done <- err }()
	<-sink.started
	previous, ok, err := store.LastFired(t.Context(), key)
	close(sink.release)
	if complete := <-done; complete != nil {
		t.Fatal(complete)
	}
	if !ok || err != nil || !previous.After(recoveredMark) {
		t.Errorf("recovery was marked delivered before sink acknowledged: %v %v", previous, err)
	}
}
