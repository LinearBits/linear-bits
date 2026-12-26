package clienterror

import (
	"context"
	"log/slog"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/telemetry"
)

// Retention defaults. The window is a product decision (how far back triage
// needs to look); the batch and pause are a lock-hygiene decision.
const (
	defaultRetentionDays  = 7
	defaultSweepInterval  = 6 * time.Hour
	defaultSweepBatchSize = 2_000
	// A sweep pass stops after this many batches even if more rows qualify. The
	// next pass picks up where it left off, so a first run against a large
	// backlog drains over hours instead of holding one long transaction.
	maxBatchesPerPass = 50
	// Breathing room between batches. Each DELETE takes row locks on up to
	// batchSize rows; yielding between them keeps the insert path (an
	// unauthenticated beacon that must never 5xx) from queueing behind the sweep.
	batchPause = 250 * time.Millisecond
)

// RetentionConfig is the deployment-tunable half of the sweep.
type RetentionConfig struct {
	// Window is how long a report is kept, measured on received_at — the server
	// clock. occurred_at comes from the reporting browser and cannot be trusted
	// to bound anything.
	Window    time.Duration
	Interval  time.Duration
	BatchSize int
}

// RetentionConfigFromEnv reads CLIENT_ERROR_RETENTION_DAYS,
// CLIENT_ERROR_SWEEP_INTERVAL_MINUTES and CLIENT_ERROR_SWEEP_BATCH. Anything
// missing, unparseable or out of range falls back to the default rather than
// disabling retention.
func RetentionConfigFromEnv() RetentionConfig {
	return RetentionConfig{
		Window: time.Duration(
			envInt("CLIENT_ERROR_RETENTION_DAYS", defaultRetentionDays, 1, 3_650),
		) * 24 * time.Hour,
		Interval: time.Duration(
			envInt("CLIENT_ERROR_SWEEP_INTERVAL_MINUTES", int(defaultSweepInterval/time.Minute), 5, 10_080),
		) * time.Minute,
		BatchSize: envInt("CLIENT_ERROR_SWEEP_BATCH", defaultSweepBatchSize, 100, 50_000),
	}
}

// pruner is the persistence seam. *Repository implements it; tests drive the
// pass through a fake so the batching and stop conditions are asserted without
// a live Postgres.
type pruner interface {
	DeleteOlderThan(ctx context.Context, cutoff time.Time, limit int) (int64, error)
}

// sourceMapPruner drops private source maps whose release has no report left.
// Optional, so a pruner without maps (the tests' fake) still sweeps reports.
type sourceMapPruner interface {
	DeleteOrphanSourceMaps(ctx context.Context, cutoff time.Time, limit int) (int64, error)
}

// Sweeper enforces retention on platform.client_error_reports.
//
// The table is written by an unauthenticated endpoint, so it grows with traffic
// and with abuse, and nothing else ever deletes from it. Deleting is done in
// bounded batches with a pause between them: one unbounded `delete from ...
// where received_at < cutoff` would hold row locks and bloat WAL for as long as
// it ran, on a table whose insert path must not stall.
type Sweeper struct {
	store pruner
	cfg   RetentionConfig
}

func NewSweeper(db *database.DB) *Sweeper {
	return NewSweeperForRepository(NewRepository(db))
}

// NewSweeperForRepository reuses an already-wired Repository so orphan source
// map pruning also deletes objects from shared object storage.
func NewSweeperForRepository(repo *Repository) *Sweeper {
	return &Sweeper{store: repo, cfg: RetentionConfigFromEnv()}
}

func (s *Sweeper) Run(ctx context.Context) {
	if s == nil || s.store == nil {
		return
	}
	slog.Info("clienterror: retention sweeper started",
		"windowDays", int(s.cfg.Window/(24*time.Hour)),
		"intervalMinutes", int(s.cfg.Interval/time.Minute),
		"batch", s.cfg.BatchSize)
	runSweep(ctx, s.store, s.cfg, time.Now, sleep)
	ticker := time.NewTicker(s.cfg.Interval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			slog.Info("clienterror: retention sweeper stopped")
			return
		case <-ticker.C:
			runSweep(ctx, s.store, s.cfg, time.Now, sleep)
		}
	}
}

// runSweep deletes at most maxBatchesPerPass*BatchSize rows and returns how many
// it removed. It stops early on a short batch (nothing left), on a context
// cancellation, and on any error — a failing sweep must not spin.
func runSweep(
	ctx context.Context,
	store pruner,
	cfg RetentionConfig,
	now func() time.Time,
	pause func(context.Context, time.Duration),
) int64 {
	cutoff := now().UTC().Add(-cfg.Window)
	var total int64
	for batch := 0; batch < maxBatchesPerPass; batch++ {
		if ctx.Err() != nil {
			return total
		}
		removed, err := store.DeleteOlderThan(ctx, cutoff, cfg.BatchSize)
		if err != nil {
			telemetry.Failure(ctx, "client_error.retention", err, "removed", total)
			return total
		}
		total += removed
		if removed < int64(cfg.BatchSize) {
			break
		}
		pause(ctx, batchPause)
	}
	if total > 0 {
		telemetry.Event(ctx, "client_error.retention",
			"removed", total, "cutoff", cutoff.Format(time.RFC3339))
	}
	if maps, ok := store.(sourceMapPruner); ok && ctx.Err() == nil {
		if _, err := maps.DeleteOrphanSourceMaps(ctx, cutoff, cfg.BatchSize); err != nil {
			telemetry.Failure(ctx, "client_error.source_map_retention", err)
		}
	}
	return total
}

func sleep(ctx context.Context, d time.Duration) {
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
