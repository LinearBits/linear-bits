package opsalert

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	neturl "net/url"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/shared/safe"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Counter is the slice of observability.StatusCounter the worker reads.
type Counter interface {
	Swap() (fiveXX, total int64)
}

// Worker runs the periodic checks: 5xx rate, probe URLs, Stripe backlog, and
// (when an AnomalySource is set) the daily metric anomaly scan.
type Worker struct {
	notifier             *Notifier
	counter              Counter
	backlog              webhookBacklog
	errorReports         errorReportCounts
	collectorDropped     func() uint64
	lastCollectorDropped uint64
	probes               []string
	client               *http.Client
	thresholds           Thresholds
	interval             time.Duration
	now                  func() time.Time

	strikes map[string]int
	fired   map[string]bool
	// ledgerRead holds the conditions whose shared ledger row this process
	// has consulted once (see recoverIfFired).
	ledgerRead map[string]bool
	// lastSwap is when checkFiveXX last drained the counter, so the page names
	// the window the count really covers.
	lastSwap time.Time

	// The daily anomaly check (anomaly.go); off unless AnomalySource is set.
	anomalies      AnomalySource
	anomalyLock    scanLocker
	anomalyDone    string
	anomalyRetryAt time.Time
}

// WorkerOptions configures a Worker. Nil Counter skips the 5xx check; nil pool
// skips the Stripe check; no probes skips probing.
type WorkerOptions struct {
	Notifier             *Notifier
	Counter              Counter
	Pool                 *pgxpool.Pool
	ProbeURLs            []string
	Client               *http.Client
	Thresholds           Thresholds
	Interval             time.Duration
	Now                  func() time.Time
	ErrorCollectorHealth func() uint64
	AnomalySource        AnomalySource
}

// WorkerOption configures optional Worker dependencies on NewWorkerFromEnv.
type WorkerOption func(*WorkerOptions)

// WithErrorCollectorHealth wires the per-replica dropped error report counter.
func WithErrorCollectorHealth(dropped func() uint64) WorkerOption {
	return func(o *WorkerOptions) { o.ErrorCollectorHealth = dropped }
}

// WithAnomalySource enables the daily metric anomaly check.
func WithAnomalySource(source AnomalySource) WorkerOption {
	return func(o *WorkerOptions) { o.AnomalySource = source }
}

const (
	envProbeURLs    = "OPS_ALERT_PROBE_URLS"
	defaultInterval = time.Minute
	// checkTimeout bounds one database check inside a tick. The worker's
	// context has no deadline: a check waiting on an exhausted pool held the
	// tick, and with it every later 5xx check, until a connection came free.
	checkTimeout = 15 * time.Second
)

// NewWorker builds a worker.
func NewWorker(opts WorkerOptions) *Worker {
	w := &Worker{
		notifier:         opts.Notifier,
		counter:          opts.Counter,
		collectorDropped: opts.ErrorCollectorHealth,
		anomalies:        opts.AnomalySource,
		client:           opts.Client,
		thresholds:       opts.Thresholds,
		interval:         opts.Interval,
		now:              opts.Now,
		strikes:          map[string]int{},
		fired:            map[string]bool{},
		ledgerRead:       map[string]bool{},
	}
	if opts.Pool != nil {
		w.backlog = pgWebhookBacklog{pool: opts.Pool}
		w.errorReports = pgErrorReportCounts{pool: opts.Pool}
		w.anomalyLock = pgAdvisoryLock{pool: opts.Pool}
	}
	for _, raw := range opts.ProbeURLs {
		if u := strings.TrimSpace(raw); u != "" {
			w.probes = append(w.probes, u)
		}
	}
	if w.client == nil {
		w.client = &http.Client{Timeout: 10 * time.Second}
	}
	if w.thresholds.FiveXXPerMinute <= 0 {
		w.thresholds = DefaultThresholds()
	}
	if w.thresholds.ProbeStrikes <= 0 {
		w.thresholds.ProbeStrikes = DefaultThresholds().ProbeStrikes
	}
	if w.thresholds.WebhookBacklog <= 0 {
		w.thresholds.WebhookBacklog = DefaultThresholds().WebhookBacklog
	}
	if w.interval <= 0 {
		w.interval = defaultInterval
	}
	if w.now == nil {
		w.now = time.Now
	}
	return w
}

// NewWorkerFromEnv reads OPS_ALERT_PROBE_URLS (comma-separated) and the
// threshold overrides.
func NewWorkerFromEnv(notifier *Notifier, counter Counter, pool *pgxpool.Pool, extra ...WorkerOption) *Worker {
	opts := WorkerOptions{
		Notifier:   notifier,
		Counter:    counter,
		Pool:       pool,
		ProbeURLs:  config.LoadOpsAlert().ProbeURLs,
		Thresholds: ThresholdsFromEnv(),
	}
	for _, opt := range extra {
		if opt != nil {
			opt(&opts)
		}
	}
	return NewWorker(opts)
}

// Run ticks until ctx ends. The first tick waits one interval so a deploy's
// startup errors do not page.
func (w *Worker) Run(ctx context.Context) {
	if w == nil || w.notifier == nil {
		return
	}
	slog.Info("opsalert: worker started", "probes", len(w.probes), "interval", w.interval.String())
	ticker := time.NewTicker(w.interval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			w.Tick(ctx)
		}
	}
}

// Tick runs every check once. Exported so tests and a manual trigger can
// drive it without the ticker.
func (w *Worker) Tick(ctx context.Context) {
	w.checkFiveXX(ctx)
	w.checkProbes(ctx)
	w.checkStripeBacklog(ctx)
	w.checkErrorReports(ctx)
	w.checkErrorCollector(ctx)
	w.checkAnomalies(ctx)
}

func (w *Worker) checkFiveXX(ctx context.Context) {
	if w.counter == nil {
		return
	}
	fiveXX, total := w.counter.Swap()
	now := w.now()
	window := w.interval
	if elapsed := now.Sub(w.lastSwap).Round(time.Second); !w.lastSwap.IsZero() && elapsed > 0 {
		window = elapsed
	}
	w.lastSwap = now
	if float64(fiveXX) < float64(w.thresholds.FiveXXPerMinute)*window.Minutes() {
		// The count is per replica, so only the replica that saw the burst
		// may call it over; the shared ledger is not consulted here.
		if w.fired["5xx"] {
			w.recoverIfFired(ctx, "5xx", "api.5xx_rate", "API server errors back under the threshold",
				fmt.Sprintf("%d of %d responses on this replica in the last %s were 5xx.", fiveXX, total, window))
		}
		return
	}
	w.fired["5xx"] = true
	_, _ = w.notifier.Notify(ctx, Event{
		Key:      "api.5xx_rate",
		Severity: SeverityCritical,
		Title:    "API is answering server errors",
		Message:  fmt.Sprintf("%d of %d responses on one replica in the last %s were 5xx (per-replica threshold %d per minute).", fiveXX, total, window, w.thresholds.FiveXXPerMinute),
	})
}

// checkProbes runs every probe at once. One after another, three timing-out
// URLs added ~30 s to each tick, so ticks were dropped and the 5xx count
// covered far more than the window its page named.
func (w *Worker) checkProbes(ctx context.Context) {
	type result struct {
		ok     bool
		detail string
	}
	results := make([]result, len(w.probes))
	var wg sync.WaitGroup
	for i, url := range w.probes {
		safe.GoWG(ctx, &wg, "opsalert.probe", func(probeCtx context.Context) {
			defer func() {
				if r := recover(); r != nil {
					results[i] = result{ok: false, detail: fmt.Sprintf("probe panicked: %v", r)}
				}
			}()
			ok, detail := w.probe(probeCtx, url)
			results[i] = result{ok, detail}
		})
	}
	wg.Wait()
	for i, url := range w.probes {
		w.checkProbe(ctx, url, results[i].ok, results[i].detail)
	}
}

// ProbeKey is the debounce key for a probe URL. Exported for the tests that
// assert on it; the full URL is kept out of the key because the key is stored.
func ProbeKey(url string) string {
	return "probe." + probeLabel(url)
}

// probeLabel names a probe by host and path only. The key is stored and the
// label is posted to the alert channel, and a probe URL can carry a token in
// its query or credentials in its userinfo.
func probeLabel(raw string) string {
	u, err := neturl.Parse(strings.TrimSpace(raw))
	if err != nil || u.Host == "" {
		return "invalid-probe-url"
	}
	return strings.Trim(u.Host+u.EscapedPath(), "/")
}

func (w *Worker) checkProbe(ctx context.Context, url string, ok bool, detail string) {
	key := ProbeKey(url)
	if ok {
		w.strikes[url] = 0
		w.recoverIfFired(ctx, url, key, "Probe recovered: "+probeLabel(url), "The endpoint answers again.")
		return
	}
	w.strikes[url]++
	if w.strikes[url] < w.thresholds.ProbeStrikes {
		return
	}
	w.fired[url] = true
	_, _ = w.notifier.Notify(ctx, Event{
		Key:      key,
		Severity: SeverityCritical,
		Title:    "Probe failing: " + probeLabel(url),
		Message:  fmt.Sprintf("%d consecutive failures. Last: %s", w.strikes[url], detail),
	})
}

// recoverIfFired announces that a condition cleared when this process fired
// it, and also once after boot when the shared ledger says any replica did:
// the in-memory flag dies with a deploy, which left "failing" as the channel's
// last word. Recover itself stays quiet for a key the ledger never fired.
func (w *Worker) recoverIfFired(ctx context.Context, condition, key, title, message string) {
	if !w.fired[condition] && w.ledgerRead[condition] {
		return
	}
	if _, err := w.notifier.Recover(ctx, key, title, message); err == nil || errors.Is(err, ErrSuppressed) {
		w.fired[condition] = false
		w.ledgerRead[condition] = true
	}
}

func (w *Worker) probe(ctx context.Context, url string) (bool, string) {
	timeout := w.client.Timeout
	if timeout <= 0 {
		timeout = 10 * time.Second
	}
	pctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	req, err := http.NewRequestWithContext(pctx, http.MethodGet, url, nil)
	if err != nil {
		return false, "invalid probe URL"
	}
	req.Header.Set("User-Agent", "linear-pad-opsalert/1")
	res, err := w.client.Do(req)
	if err != nil {
		// The transport error quotes the full URL; keep only the cause, as the
		// webhook sink does.
		var ue *neturl.Error
		if errors.As(err, &ue) && ue.Err != nil {
			err = ue.Err
		}
		return false, "request failed: " + err.Error()
	}
	defer res.Body.Close()
	_, _ = io.Copy(io.Discard, io.LimitReader(res.Body, 4<<10))
	if res.StatusCode >= 200 && res.StatusCode < 400 {
		return true, ""
	}
	return false, fmt.Sprintf("HTTP %d", res.StatusCode)
}

// stuckWebhooksQuery lists webhook rows that are neither processed nor being
// processed inside the lease, newest first, with how many there are in all: a
// claim older than the window is a worker that died, and a failed row is a
// retry Stripe may already have given up on. Both leave a customer's
// entitlement state wrong until a person looks. A row an operator dismissed in
// Admin → System → Webhooks (migration 347) has been looked at; it stays listed
// there but no longer pages. Failing again clears the dismissal.
const stuckWebhooksQuery = `select event_id, event_type, status, count(*) over ()
 from billing.stripe_webhook_events
 where status in ('processing', 'failed') and processed_at < now() - $1::interval
   and dismissed_at is null
 order by processed_at desc
 limit $2`

// webhookEventRepage is how often one stuck Stripe webhook may page. A
// permanently failed event used to page again every debounce window (30
// minutes) until someone resent it from Stripe. Admin → System → Webhooks and
// the daily report keep listing it in between, and dismissing it there stops
// the page.
const webhookEventRepage = 24 * time.Hour

// stuckWebhookScan bounds how many stuck events one tick reads; the newest
// come first, so a new failure is never hidden behind old ones.
const stuckWebhookScan = 100

// stuckWebhookNamed bounds how many event ids one page spells out.
const stuckWebhookNamed = 5

// StuckWebhook is one Stripe webhook event the backlog check found.
type StuckWebhook struct {
	ID     string
	Type   string
	Status string
}

// webhookBacklog reads the stuck Stripe webhooks: the newest up to limit, and
// the total.
type webhookBacklog interface {
	StuckWebhooks(ctx context.Context, olderThan time.Duration, limit int) (int, []StuckWebhook, error)
}

type pgWebhookBacklog struct{ pool *pgxpool.Pool }

func (b pgWebhookBacklog) StuckWebhooks(ctx context.Context, olderThan time.Duration, limit int) (int, []StuckWebhook, error) {
	window := fmt.Sprintf("%d seconds", int(olderThan.Seconds()))
	rows, err := b.pool.Query(ctx, stuckWebhooksQuery, window, limit)
	if err != nil {
		return 0, nil, err
	}
	defer rows.Close()
	var (
		total  int
		events []StuckWebhook
	)
	for rows.Next() {
		var e StuckWebhook
		if err := rows.Scan(&e.ID, &e.Type, &e.Status, &total); err != nil {
			return 0, nil, err
		}
		events = append(events, e)
	}
	return total, events, rows.Err()
}

// webhookEventKey is the per-event debounce key. Event ids are Stripe's, not
// secrets.
func webhookEventKey(eventID string) string {
	return "stripe.webhook_event." + strings.TrimSpace(eventID)
}

func (w *Worker) checkStripeBacklog(ctx context.Context) {
	if w.backlog == nil {
		return
	}
	queryCtx, cancel := context.WithTimeout(ctx, checkTimeout)
	backlog, stuck, err := w.backlog.StuckWebhooks(queryCtx, w.thresholds.WebhookBacklog, stuckWebhookScan)
	cancel()
	if err != nil {
		slog.Warn("opsalert: stripe backlog query failed", "error", err)
		return
	}
	if !w.thresholds.WebhookBacklogExceeded(backlog) {
		w.recoverIfFired(ctx, "stripe", "stripe.webhook_backlog", "Stripe webhook backlog cleared", "No webhook is stuck past the window, apart from any dismissed in Admin → System → Webhooks.")
		return
	}
	w.fired["stripe"] = true
	// Each stuck event pages at most once a day. A backlog whose every event
	// was already named stays quiet; a new failure still pages, at most one
	// debounce window after the last page.
	keys := make([]string, len(stuck))
	for i, e := range stuck {
		keys[i] = webhookEventKey(e.ID)
	}
	reported := w.notifier.FiredWithinEach(ctx, keys, webhookEventRepage)
	var fresh []StuckWebhook
	for i, e := range stuck {
		if !reported[keys[i]] {
			fresh = append(fresh, e)
		}
	}
	if len(fresh) == 0 {
		return
	}
	named := make([]string, 0, stuckWebhookNamed)
	for _, e := range fresh {
		if len(named) == stuckWebhookNamed {
			named = append(named, fmt.Sprintf("and %d more", len(fresh)-stuckWebhookNamed))
			break
		}
		named = append(named, fmt.Sprintf("%s (%s, %s)", e.ID, firstNonEmpty(e.Type, "unknown type"), e.Status))
	}
	sent, _ := w.notifier.Notify(ctx, Event{
		Key:      "stripe.webhook_backlog",
		Severity: SeverityCritical,
		Title:    "Stripe webhooks are backing up",
		Message: fmt.Sprintf("%d webhook event(s) stuck or failed for more than %s; %d not reported in the last day: %s. "+
			"Entitlements may be stale; check Admin → System → Webhooks. Each event pages once a day until it is processed or dismissed there.",
			backlog, w.thresholds.WebhookBacklog, len(fresh), strings.Join(named, ", ")),
	})
	if !sent {
		return
	}
	freshKeys := make([]string, len(fresh))
	for i, e := range fresh {
		freshKeys[i] = webhookEventKey(e.ID)
	}
	w.notifier.MarkFiredMany(ctx, freshKeys, "paged in the Stripe webhook backlog alert")
}

func firstNonEmpty(values ...string) string {
	for _, v := range values {
		if strings.TrimSpace(v) != "" {
			return v
		}
	}
	return ""
}
