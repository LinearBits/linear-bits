package feedback

import (
	"context"
	"log/slog"
)

// StartWorkers declares the sweeper that expires attached screen captures. The
// reports they belong to are kept; the pictures are not, because a photograph
// of a customer's screen stops being useful the moment triage is done and never
// stops being sensitive.
func (h *Handler) StartWorkers(_ context.Context, run func(name string, fn func(ctx context.Context))) {
	if h == nil {
		return
	}
	repo, ok := h.repo.(*Repository)
	if !ok || repo == nil || repo.db == nil {
		if h.repo != nil && !ok {
			slog.Warn("feedback: screenshot retention sweeper not started: the handler's store is not the Postgres repository")
		}
		return
	}
	run("feedback-screenshot-retention", NewSweeper(repo.db).Run)
}
