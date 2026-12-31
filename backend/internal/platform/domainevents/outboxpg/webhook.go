package outboxpg

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/shared/egress"
	"github.com/LinearBits/linear-bits/shared/logging"
	"github.com/LinearBits/linear-bits/shared/safe"
	"github.com/LinearBits/linear-bits/shared/serviceauth"
)

const (
	defaultWebhookPoll      = 5 * time.Second
	defaultWebhookBatch     = 50
	defaultWebhookLease     = time.Minute
	defaultWebhookMaxTries  = 10
	defaultWebhookLookback  = 24 * time.Hour
	defaultWebhookPath      = "/api/internal/v1/events/webhook"
	webhookDeliverAckPeriod = 5 * time.Second
)

// WebhookTarget names one isolated downstream service subscribed to Core outbox
// events via POST /api/internal/v1/events/webhook.
type WebhookTarget struct {
	Name     string
	BaseURL  string
	Audience string
}

// WebhookDeliveryRecord is one pending outbox delivery queued for a target.
type WebhookDeliveryRecord struct {
	OutboxID   int64
	Target     string
	Topic      string
	ProfileID  string
	Payload    json.RawMessage
	OccurredAt time.Time
	Attempts   int
}

// WebhookStore persists durable per-target delivery state across replicas.
type WebhookStore interface {
	EnsureTargetDeliveries(ctx context.Context, target string, lookback time.Duration) error
	LeaseTarget(ctx context.Context, target string, limit int, leaseFor time.Duration, maxAttempts int) ([]WebhookDeliveryRecord, error)
	AckTarget(ctx context.Context, outboxID int64, target string) error
	ReleaseTarget(ctx context.Context, outboxID int64, target string, retryAfter time.Duration, reason string) error
}

// WebhookOptions configures WebhookDispatcher behavior.
type WebhookOptions struct {
	PollInterval time.Duration
	BatchSize    int
	Lease        time.Duration
	MaxAttempts  int
	Lookback     time.Duration
	HTTPClient   *http.Client
	Logger       *slog.Logger
}

// WebhookDispatcher delivers durable Core domain events from
// platform.event_outbox to isolated Learn, ERP, and Jobs HTTP receivers.
type WebhookDispatcher struct {
	store   WebhookStore
	signer  *serviceauth.Signer
	targets []WebhookTarget
	client  *http.Client
	opts    WebhookOptions
	log     *slog.Logger
	wake    chan struct{}
	onceMu  sync.Mutex
}

// PostgresWebhookStore implements WebhookStore against platform.event_outbox_deliveries.
type PostgresWebhookStore struct {
	pool *pgxpool.Pool
}

// NewPostgresWebhookStore wraps pool, returning nil when pool is nil.
func NewPostgresWebhookStore(pool *pgxpool.Pool) *PostgresWebhookStore {
	if pool == nil {
		return nil
	}
	return &PostgresWebhookStore{pool: pool}
}

// NewWebhookDispatcher creates a dispatcher, or nil when store/signer/targets are empty.
func NewWebhookDispatcher(store WebhookStore, signer *serviceauth.Signer, targets []WebhookTarget, opts WebhookOptions) *WebhookDispatcher {
	clean := make([]WebhookTarget, 0, len(targets))
	for _, t := range targets {
		name := strings.ToLower(strings.TrimSpace(t.Name))
		base := strings.TrimRight(strings.TrimSpace(t.BaseURL), "/")
		aud := strings.TrimSpace(t.Audience)
		if aud == "" {
			aud = "linear-" + name
		}
		if name == "" || base == "" {
			continue
		}
		clean = append(clean, WebhookTarget{Name: name, BaseURL: base, Audience: aud})
	}
	if store == nil || signer == nil || len(clean) == 0 {
		return nil
	}
	if opts.PollInterval <= 0 {
		opts.PollInterval = defaultWebhookPoll
	}
	if opts.BatchSize <= 0 {
		opts.BatchSize = defaultWebhookBatch
	}
	if opts.Lease <= 0 {
		opts.Lease = defaultWebhookLease
	}
	if opts.MaxAttempts <= 0 {
		opts.MaxAttempts = defaultWebhookMaxTries
	}
	if opts.Lookback <= 0 {
		opts.Lookback = defaultWebhookLookback
	}
	hc := opts.HTTPClient
	if hc == nil {
		hc = egress.NewClient(egress.Options{Name: "outbox_webhook", Timeout: 10 * time.Second})
	}
	log := opts.Logger
	if log == nil {
		log = slog.Default()
	}
	return &WebhookDispatcher{
		store:   store,
		signer:  signer,
		targets: clean,
		client:  hc,
		opts:    opts,
		log:     log,
		wake:    make(chan struct{}, 1),
	}
}

// Wake nudges the background Run loop to drain newly committed events immediately.
func (d *WebhookDispatcher) Wake() {
	if d == nil {
		return
	}
	select {
	case d.wake <- struct{}{}:
	default:
	}
}

// Run polls and dispatches durable event webhooks until ctx is cancelled.
func (d *WebhookDispatcher) Run(ctx context.Context) {
	if d == nil {
		return
	}
	ticker := time.NewTicker(d.opts.PollInterval)
	defer ticker.Stop()
	d.drain(ctx)
	for {
		select {
		case <-ctx.Done():
			return
		case <-d.wake:
			d.drain(ctx)
		case <-ticker.C:
			d.drain(ctx)
		}
	}
}

func (d *WebhookDispatcher) drain(ctx context.Context) {
	for ctx.Err() == nil {
		delivered, err := d.RunOnce(ctx)
		if err != nil {
			d.log.WarnContext(ctx, "outboxpg: webhook dispatch pass failed", "error", err)
			return
		}
		if delivered < d.opts.BatchSize {
			return
		}
	}
}

// RunOnce ensures pending deliveries are queued and delivers up to BatchSize per target.
func (d *WebhookDispatcher) RunOnce(ctx context.Context) (int, error) {
	if d == nil {
		return 0, nil
	}
	d.onceMu.Lock()
	defer d.onceMu.Unlock()

	total := 0
	var errs []error
	for _, target := range d.targets {
		if err := d.store.EnsureTargetDeliveries(ctx, target.Name, d.opts.Lookback); err != nil {
			errs = append(errs, fmt.Errorf("%s enqueue: %w", target.Name, err))
			continue
		}
		records, err := d.store.LeaseTarget(ctx, target.Name, d.opts.BatchSize, d.opts.Lease, d.opts.MaxAttempts)
		if err != nil {
			errs = append(errs, fmt.Errorf("%s lease: %w", target.Name, err))
			continue
		}
		for _, rec := range records {
			total++
			d.deliverOne(ctx, target, rec)
		}
	}
	return total, errors.Join(errs...)
}

func (d *WebhookDispatcher) deliverOne(ctx context.Context, target WebhookTarget, rec WebhookDeliveryRecord) {
	err := d.sendHTTP(ctx, target, rec)
	ackCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), webhookDeliverAckPeriod)
	defer cancel()
	if err == nil {
		if ackErr := d.store.AckTarget(ackCtx, rec.OutboxID, target.Name); ackErr != nil {
			d.log.ErrorContext(ctx, "outboxpg: webhook ack failed", "target", target.Name, "outbox_id", rec.OutboxID, "error", ackErr)
		}
		return
	}
	delay := webhookRetryBackoff(rec.Attempts)
	d.log.WarnContext(ctx, "outboxpg: webhook delivery failed", "target", target.Name, "topic", rec.Topic, "outbox_id", rec.OutboxID, "attempt", rec.Attempts, "retry_in", delay, "error", err)
	if relErr := d.store.ReleaseTarget(ackCtx, rec.OutboxID, target.Name, delay, err.Error()); relErr != nil {
		d.log.ErrorContext(ctx, "outboxpg: webhook release failed", "target", target.Name, "outbox_id", rec.OutboxID, "error", relErr)
	}
}

func (d *WebhookDispatcher) sendHTTP(ctx context.Context, target WebhookTarget, rec WebhookDeliveryRecord) error {
	payload := struct {
		ID         int64           `json:"id"`
		Topic      string          `json:"topic"`
		ProfileID  string          `json:"profile_id,omitempty"`
		Payload    json.RawMessage `json:"payload"`
		OccurredAt time.Time       `json:"occurred_at"`
	}{
		ID:         rec.OutboxID,
		Topic:      rec.Topic,
		ProfileID:  rec.ProfileID,
		Payload:    rec.Payload,
		OccurredAt: rec.OccurredAt.UTC(),
	}
	encoded, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, target.BaseURL+defaultWebhookPath, bytes.NewReader(encoded))
	if err != nil {
		return err
	}
	tok, err := d.signer.Sign(serviceauth.IdentityClaims{
		Audience: target.Audience,
		Scope:    logging.ScopePlatform,
	})
	if err != nil {
		return err
	}
	eventID := strconv.FormatInt(rec.OutboxID, 10)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	req.Header.Set(serviceauth.AuthorizationHeader, serviceauth.BearerPrefix+tok)
	req.Header.Set(serviceauth.ScopeHeader, logging.ScopePlatform)
	req.Header.Set("X-Event-ID", eventID)
	req.Header.Set("X-Event-Topic", rec.Topic)
	req.Header.Set(logging.RequestIDHeader, "outbox-"+eventID)

	resp, err := d.client.Do(req)
	if err != nil {
		return err
	}
	defer func() { _ = safe.DrainAndClose(resp.Body, safe.DefaultMaxDrainBytes) }()
	if resp.StatusCode >= 200 && resp.StatusCode < 300 {
		return nil
	}
	snippet, _ := io.ReadAll(io.LimitReader(resp.Body, 512))
	return fmt.Errorf("status %d: %s", resp.StatusCode, strings.TrimSpace(string(snippet)))
}

func webhookRetryBackoff(attempts int) time.Duration {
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

// EnsureTargetDeliveries inserts delivery rows for recent un-queued outbox events.
func (s *PostgresWebhookStore) EnsureTargetDeliveries(ctx context.Context, target string, lookback time.Duration) error {
	cutoff := time.Now().UTC().Add(-lookback)
	_, err := s.pool.Exec(ctx, `
INSERT INTO platform.event_outbox_deliveries (outbox_id, target)
SELECT o.id, $1
  FROM platform.event_outbox o
  LEFT JOIN platform.event_outbox_deliveries d
    ON d.outbox_id = o.id AND d.target = $1
 WHERE d.outbox_id IS NULL
   AND o.dead_lettered_at IS NULL
   AND o.created_at >= $2
ON CONFLICT (outbox_id, target) DO NOTHING`, target, cutoff)
	return err
}

// LeaseTarget atomically claims due delivery rows for target via FOR UPDATE SKIP LOCKED.
func (s *PostgresWebhookStore) LeaseTarget(ctx context.Context, target string, limit int, leaseFor time.Duration, maxAttempts int) ([]WebhookDeliveryRecord, error) {
	tx, err := s.pool.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if _, err := tx.Exec(ctx, `
UPDATE platform.event_outbox_deliveries
   SET dead_lettered_at = now(), last_error = COALESCE(last_error, 'exceeded max webhook delivery attempts')
 WHERE target = $1
   AND delivered_at IS NULL AND dead_lettered_at IS NULL
   AND attempts >= $2 AND (leased_until IS NULL OR leased_until < now())`, target, maxAttempts); err != nil {
		return nil, err
	}
	rows, err := tx.Query(ctx, `
WITH claimed AS (
  SELECT d.outbox_id
    FROM platform.event_outbox_deliveries d
   WHERE d.target = $1
     AND d.delivered_at IS NULL AND d.dead_lettered_at IS NULL
     AND d.available_at <= now() AND (d.leased_until IS NULL OR d.leased_until < now())
   ORDER BY d.outbox_id
   LIMIT $2
   FOR UPDATE SKIP LOCKED
)
UPDATE platform.event_outbox_deliveries d
   SET attempts = d.attempts + 1, leased_until = now() + make_interval(secs => $3)
  FROM claimed, platform.event_outbox o
 WHERE d.outbox_id = claimed.outbox_id
   AND d.target = $1
   AND o.id = d.outbox_id
RETURNING d.outbox_id, d.target, o.topic, o.profile_id, o.payload, o.occurred_at, d.attempts`,
		target, limit, leaseFor.Seconds())
	if err != nil {
		return nil, err
	}
	var out []WebhookDeliveryRecord
	for rows.Next() {
		var r WebhookDeliveryRecord
		if err := rows.Scan(&r.OutboxID, &r.Target, &r.Topic, &r.ProfileID, &r.Payload, &r.OccurredAt, &r.Attempts); err != nil {
			rows.Close()
			return nil, err
		}
		out = append(out, r)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return out, nil
}

// AckTarget marks one webhook delivery completed.
func (s *PostgresWebhookStore) AckTarget(ctx context.Context, outboxID int64, target string) error {
	_, err := s.pool.Exec(ctx, `
UPDATE platform.event_outbox_deliveries
   SET delivered_at = now(), leased_until = NULL, last_error = NULL
 WHERE outbox_id = $1 AND target = $2 AND delivered_at IS NULL`, outboxID, target)
	return err
}

// ReleaseTarget reschedules a failed webhook delivery after retryAfter.
func (s *PostgresWebhookStore) ReleaseTarget(ctx context.Context, outboxID int64, target string, retryAfter time.Duration, reason string) error {
	_, err := s.pool.Exec(ctx, `
UPDATE platform.event_outbox_deliveries
   SET leased_until = NULL, available_at = now() + make_interval(secs => $3), last_error = left($4, 500)
 WHERE outbox_id = $1 AND target = $2 AND delivered_at IS NULL AND dead_lettered_at IS NULL`,
		outboxID, target, retryAfter.Seconds(), reason)
	return err
}
