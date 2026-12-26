package feedback

import (
	"context"
	"log/slog"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/telemetry"
)

// Retention for attached screen captures.
//
// The report is kept forever — it describes a real defect and may be reopened —
// but the picture is not the report. A capture is a photograph of whatever the
// reporter had on screen at the moment they hit the button, which is the most
// sensitive thing this product ever asks anyone for, and its usefulness expires
// with triage: nobody reproduces a bug from a screenshot of a ticket closed two
// years ago. Keeping it anyway only grows the blast radius of a database
// compromise or an over-broad inbox export.
//
// Written by an unauthenticated endpoint, so the table also grows with abuse and
// nothing else ever deletes from it. Same shape as clienterror's sweeper for the
// same reasons.
const (
	defaultScreenshotRetentionDays = 90
	defaultScreenshotSweepInterval = 12 * time.Hour
	defaultScreenshotSweepBatch    = 200
	// A pass stops after this many batches even if more rows qualify; the next
	// pass resumes, so a first run against a backlog drains over hours rather
	// than holding one long transaction.
	maxScreenshotBatchesPerPass = 25
	// Each batch takes row locks and rewrites TOAST pages for up to batchSize
	// multi-hundred-KB values. Yielding between them keeps the submit path — an
	// unauthenticated POST that must never 5xx — off the sweep's lock queue.
	screenshotBatchPause = 500 * time.Millisecond
)

// RetentionConfig is the deployment-tunable half of the sweep.
type RetentionConfig struct {
	Window    time.Duration
	Interval  time.Duration
	BatchSize int
}

// RetentionConfigFromEnv reads FEEDBACK_SCREENSHOT_RETENTION_DAYS,
// FEEDBACK_SCREENSHOT_SWEEP_INTERVAL_MINUTES and FEEDBACK_SCREENSHOT_SWEEP_BATCH.
// Anything missing, unparseable or out of range falls back to the default rather
// than disabling retention — a typo must not silently turn this off.
func RetentionConfigFromEnv() RetentionConfig {
	return RetentionConfig{
		Window: time.Duration(
			envInt("FEEDBACK_SCREENSHOT_RETENTION_DAYS", defaultScreenshotRetentionDays, 1, 3_650),
		) * 24 * time.Hour,
		Interval: time.Duration(
			envInt("FEEDBACK_SCREENSHOT_SWEEP_INTERVAL_MINUTES",
				int(defaultScreenshotSweepInterval/time.Minute), 5, 10_080),
		) * time.Minute,
		BatchSize: envInt("FEEDBACK_SCREENSHOT_SWEEP_BATCH", defaultScreenshotSweepBatch, 10, 5_000),
	}
}

// screenshotPruner is the persistence seam, so the batching and stop conditions
// are asserted without a live Postgres.
type screenshotPruner interface {
	DeleteScreenshotsOlderThan(ctx context.Context, cutoff time.Time, limit int) (int64, error)
}

// requestMetadataScrubber clears the request IP and user agent a report was
// filed with. They exist for abuse triage, which is over long before the
// screenshot window ends, so they expire on the same clock.
type requestMetadataScrubber interface {
	ScrubRequestMetadataOlderThan(ctx context.Context, cutoff time.Time, limit int) (int64, error)
}

// Sweeper expires stored captures. The reports they belonged to are untouched;
// hasScreenshot simply goes false and the admin console stops offering a picture.
type Sweeper struct {
	store    screenshotPruner
	scrubber requestMetadataScrubber
	cfg      RetentionConfig
}

func NewSweeper(db *database.DB) *Sweeper {
	return NewSweeperForRepository(NewRepository(db))
}

// NewSweeperForRepository reuses an already-wired Repository so expired
// screenshots stored in shared object storage are deleted from the bucket too.
func NewSweeperForRepository(repo *Repository) *Sweeper {
	return &Sweeper{store: repo, scrubber: repo, cfg: RetentionConfigFromEnv()}
}

func (s *Sweeper) pass(ctx context.Context) {
	runScreenshotSweep(ctx, s.store, s.cfg, time.Now, screenshotSleep)
	if s.scrubber != nil {
		runBatchedRetention(ctx, "feedback.request_metadata_retention",
			s.scrubber.ScrubRequestMetadataOlderThan, s.cfg, time.Now, screenshotSleep)
	}
}

func (s *Sweeper) Run(ctx context.Context) {
	if s == nil || s.store == nil {
		return
	}
	slog.Info("feedback: screenshot retention sweeper started",
		"windowDays", int(s.cfg.Window/(24*time.Hour)),
		"intervalMinutes", int(s.cfg.Interval/time.Minute),
		"batch", s.cfg.BatchSize)
	s.pass(ctx)
	ticker := time.NewTicker(s.cfg.Interval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			slog.Info("feedback: screenshot retention sweeper stopped")
			return
		case <-ticker.C:
			s.pass(ctx)
		}
	}
}

// runScreenshotSweep deletes at most maxScreenshotBatchesPerPass*BatchSize rows
// and returns how many it removed. It stops early on a short batch (nothing
// left), on cancellation, and on any error — a failing sweep must not spin.
func runScreenshotSweep(
	ctx context.Context,
	store screenshotPruner,
	cfg RetentionConfig,
	now func() time.Time,
	pause func(context.Context, time.Duration),
) int64 {
	return runBatchedRetention(ctx, "feedback.screenshot_retention", store.DeleteScreenshotsOlderThan, cfg, now, pause)
}

// runBatchedRetention runs one bounded retention pass of step, which handles at
// most limit rows behind cutoff per call and reports how many it touched.
func runBatchedRetention(
	ctx context.Context,
	event string,
	step func(ctx context.Context, cutoff time.Time, limit int) (int64, error),
	cfg RetentionConfig,
	now func() time.Time,
	pause func(context.Context, time.Duration),
) int64 {
	cutoff := now().UTC().Add(-cfg.Window)
	var total int64
	for batch := 0; batch < maxScreenshotBatchesPerPass; batch++ {
		if ctx.Err() != nil {
			return total
		}
		removed, err := step(ctx, cutoff, cfg.BatchSize)
		if err != nil {
			telemetry.Failure(ctx, event, err, "removed", total)
			return total
		}
		total += removed
		if removed < int64(cfg.BatchSize) {
			break
		}
		pause(ctx, screenshotBatchPause)
	}
	if total > 0 {
		telemetry.Event(ctx, event,
			"removed", total, "cutoff", cutoff.Format(time.RFC3339))
	}
	return total
}

func screenshotSleep(ctx context.Context, d time.Duration) {
	timer := time.NewTimer(d)
	defer timer.Stop()
	select {
	case <-ctx.Done():
	case <-timer.C:
	}
}

func envInt(key string, fallback, minVal, maxVal int) int {
	return config.Int(key, fallback, minVal, maxVal)
}

// DeleteScreenshotsOlderThan removes at most `limit` expired captures.
//
// The ctid subquery bounds the DELETE to a known-small set of rows. A plain
// `delete ... where created_at < $1` would be one unbounded statement holding
// locks and WAL for its whole run while rewriting TOAST pages for every value
// behind the cutoff.
func (r *Repository) DeleteScreenshotsOlderThan(
	ctx context.Context,
	cutoff time.Time,
	limit int,
) (int64, error) {
	rows, err := r.db.Pool().Query(ctx, `
delete from platform.product_feedback_screenshots
where ctid = any (array(
  select ctid from platform.product_feedback_screenshots
  where created_at < $1
  order by created_at
  limit $2
))
returning coalesce(storage_key, '')`, cutoff, limit)
	if err != nil {
		return 0, err
	}
	var (
		removed int64
		keys    []string
	)
	for rows.Next() {
		var key string
		if scanErr := rows.Scan(&key); scanErr != nil {
			rows.Close()
			return removed, scanErr
		}
		removed++
		if key != "" {
			keys = append(keys, key)
		}
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return removed, err
	}
	rows.Close()
	for _, key := range keys {
		deleteFeedbackScreenshot(ctx, r.screenshots, key)
	}
	return removed, nil
}

// ScrubRequestMetadataOlderThan blanks client_ip and user_agent on at most
// `limit` reports filed before cutoff. Bounded by ctid like the capture delete.
func (r *Repository) ScrubRequestMetadataOlderThan(
	ctx context.Context,
	cutoff time.Time,
	limit int,
) (int64, error) {
	tag, err := r.db.Pool().Exec(ctx, `
update platform.feedback_tickets set client_ip = '', user_agent = ''
where ctid = any (array(
  select ctid from platform.feedback_tickets
  where created_at < $1 and (client_ip <> '' or user_agent <> '')
  order by created_at
  limit $2
))`, cutoff, limit)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}
