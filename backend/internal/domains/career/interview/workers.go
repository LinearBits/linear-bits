package interview

import (
	"context"
	"log/slog"
)

// StartWorkers declares the sweeper that ends interview sessions that have sat
// unused past INTERVIEW_IDLE_DAYS. Ending is how a leftover guest link stops
// being a live capability; the board row is kept and the host can reopen it.
func (h *Handler) StartWorkers(_ context.Context, run func(name string, fn func(ctx context.Context))) {
	if h == nil {
		return
	}
	repo, ok := h.repo.(*Repository)
	if !ok || repo == nil {
		if h.repo != nil && !ok {
			slog.Warn("interview: idle-session sweeper not started: the handler's store is not the Postgres repository")
		}
		return
	}
	run("interview-idle-close", (&Sweeper{store: repo, cfg: IdleConfigFromEnv()}).Run)
}
