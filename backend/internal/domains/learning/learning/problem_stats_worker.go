package learning

import (
	"context"
	"log/slog"
	"time"
)

// StartProblemStatsWorker keeps learn.problem_stats fresh on a schedule. No-op
// without a store that can aggregate. Public stats reads never start a refresh.
func StartProblemStatsWorker(ctx context.Context, store ProblemStatsStore) {
	if store == nil {
		return
	}
	run := func() {
		n, err := store.RefreshProblemStats(ctx)
		if err != nil {
			slog.WarnContext(ctx, "learning: problem stats refresh failed", "error", err)
			return
		}
		if n > 0 {
			slog.InfoContext(ctx, "learning: problem stats refreshed", "rows", n)
		}
	}
	if !sleepOrDone(ctx, problemStatsWorkerWait) {
		return
	}
	run()
	ticker := time.NewTicker(problemStatsRefreshInterval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			run()
		}
	}
}
