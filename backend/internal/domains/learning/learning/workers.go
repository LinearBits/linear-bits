package learning

import (
	"context"
	"log/slog"
)

// StartWorkers declares the problem-stats refresh, which keeps the per-problem
// acceptance-rate and runtime percentile aggregate fresh. Without it the public
// stats surface only ever refreshes when a reader happens to nudge it, so a
// quiet catalog page serves an aggregate that stopped moving. It needs the
// Postgres repository; a handler over any other store declares nothing.
func (h *Handler) StartWorkers(_ context.Context, run func(name string, fn func(ctx context.Context))) {
	if h == nil {
		return
	}
	repo, ok := h.repo.(*Repository)
	if !ok || repo == nil || repo.db == nil {
		if h.repo != nil && !ok {
			slog.Warn("learning: problem-stats refresh not started: the handler's store is not the Postgres repository")
		}
		return
	}
	db := repo.db
	run("problem-stats", func(ctx context.Context) {
		StartProblemStatsWorker(ctx, NewRepository(db))
	})
}
