package voiceclone

import (
	"context"
	"errors"
	"log/slog"
	"time"
)

type RecoveryStore interface {
	ListJobsForCleanup(context.Context) ([]JobCleanup, error)
	FailInterruptedWork(context.Context) error
	ListFailedJobsPendingCleanup(context.Context) ([]JobCleanup, error)
	ClearCleanupPending(context.Context, string) error
	MarkCleanupPending(context.Context, string) error
}

func RecoverInterruptedWork(ctx context.Context, repo RecoveryStore, storage *Storage) error {
	jobs, err := repo.ListJobsForCleanup(ctx)
	if err != nil {
		return err
	}
	if err := repo.FailInterruptedWork(ctx); err != nil {
		return err
	}
	for _, job := range jobs {
		// These jobs came from ListJobsForCleanup, which never sets
		// cleanup_pending in the first place — nothing to clear.
		cleanRecoveredJob(ctx, repo, storage, job, "voiceclone: clean recovered job", false)
	}

	// Terminal 'failed' jobs are not interrupted work — ListJobsForCleanup
	// above intentionally excludes them — but a job whose disk cleanup itself
	// failed at fail-time (rather than the job) gets one more attempt here
	// each restart, instead of staying orphaned forever with no retry.
	pending, err := repo.ListFailedJobsPendingCleanup(ctx)
	if err != nil {
		return err
	}
	for _, job := range pending {
		cleanRecoveredJob(ctx, repo, storage, job, "voiceclone: retry failed-job cleanup", true)
	}
	sweepOrphanedProfiles(ctx, repo, storage, time.Now())
	return nil
}

// orphanProfileLister is the read the orphan sweep needs; *Repository
// implements it, and a store that does not simply skips the sweep.
type orphanProfileLister interface {
	ListProfileSamplePaths(context.Context) ([]string, error)
}

const (
	// orphanProfileGrace covers an upload whose files are on disk before its
	// row is committed.
	orphanProfileGrace    = time.Hour
	orphanProfileInterval = 6 * time.Hour
)

func sweepOrphanedProfiles(ctx context.Context, repo any, storage *Storage, now time.Time) {
	lister, ok := repo.(orphanProfileLister)
	if !ok || storage == nil || !storage.dedicated {
		return
	}
	// A failed read must never be mistaken for "no live profiles".
	paths, err := lister.ListProfileSamplePaths(ctx)
	if err != nil {
		slog.ErrorContext(ctx, "voiceclone: list live profiles for orphan sweep", "error", err)
		return
	}
	removed, err := storage.SweepOrphanedProfiles(paths, now.Add(-orphanProfileGrace))
	if err != nil {
		slog.ErrorContext(ctx, "voiceclone: orphan profile sweep", "removed", removed, "error", err)
		return
	}
	if removed > 0 {
		slog.InfoContext(ctx, "voiceclone: removed orphaned voice profile files", "removed", removed)
	}
}

// runOrphanSweeps repeats the sweep while the process runs, so files left by
// an account erased mid-uptime do not wait for the next restart.
func runOrphanSweeps(ctx context.Context, repo any, storage *Storage) {
	ticker := time.NewTicker(orphanProfileInterval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case now := <-ticker.C:
			sweepOrphanedProfiles(ctx, repo, storage, now)
		}
	}
}

// cleanRecoveredJob retries a job's on-disk deletion. When clearsPending is
// true (the job came from ListFailedJobsPendingCleanup), it also clears the
// cleanup_pending flag on success or on an unfixable out-of-root path; any
// other error leaves the flag set so the next restart retries it again.
func cleanRecoveredJob(ctx context.Context, repo RecoveryStore, storage *Storage, job JobCleanup, errorLog string, clearsPending bool) {
	err := storage.DeleteJob(job.SamplePath, job.ID)
	switch {
	case err == nil:
		if clearsPending {
			if clearErr := repo.ClearCleanupPending(ctx, job.ID); clearErr != nil {
				slog.ErrorContext(ctx, "voiceclone: clear cleanup pending", "job_id", job.ID, "error", clearErr)
			}
		}
	case errors.Is(err, errVoicePathOutsideDataRoot):
		slog.InfoContext(ctx, "voiceclone: stale recovery path skipped", "job_id", job.ID)
		if clearsPending {
			if clearErr := repo.ClearCleanupPending(ctx, job.ID); clearErr != nil {
				slog.ErrorContext(ctx, "voiceclone: clear cleanup pending", "job_id", job.ID, "error", clearErr)
			}
		}
	default:
		slog.ErrorContext(ctx, errorLog, "job_id", job.ID, "error", err)
		// Whether this job came from the interrupted-work loop (never marked
		// pending) or the pending-cleanup loop (already marked), a failed
		// retry here must leave — or put — it in the pending state so the
		// next restart tries again. Idempotent when it's already set.
		if markErr := repo.MarkCleanupPending(ctx, job.ID); markErr != nil {
			slog.ErrorContext(ctx, "voiceclone: mark cleanup pending", "job_id", job.ID, "error", markErr)
		}
	}
}
