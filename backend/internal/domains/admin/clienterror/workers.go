package clienterror

import (
	"context"
	"log/slog"
)

// StartWorkers declares the sweeper that enforces retention on the
// crash-report table. Nothing else deletes from it, and it is written by an
// unauthenticated beacon.
func (h *Handler) StartWorkers(_ context.Context, run func(name string, fn func(ctx context.Context))) {
	if h == nil {
		return
	}
	repo, ok := h.repo.(*Repository)
	if !ok || repo == nil || repo.db == nil {
		if h.repo != nil && !ok {
			slog.Warn("clienterror: crash-report retention sweeper not started: the handler's store is not the Postgres repository")
		}
		return
	}
	run("client-error-retention", NewSweeper(repo.db).Run)
}
