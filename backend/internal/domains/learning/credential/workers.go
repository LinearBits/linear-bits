package credential

import (
	"context"
	"log/slog"
)

// StartWorkers declares the anchor worker, which batches issued credentials
// into Merkle roots for on-chain anchoring. Opt-in via
// CREDENTIAL_ANCHORING_ENABLED. Without a configured ChainAnchorer it still
// computes and stores roots + inclusion proofs (status "pending"); a real
// submitter marks them "confirmed" with a tx hash.
func (h *Handler) StartWorkers(_ context.Context, run func(name string, fn func(ctx context.Context))) {
	if h == nil {
		return
	}
	repo, ok := h.repo.(*Repository)
	if !ok || repo == nil || repo.db == nil || !AnchoringEnabled() {
		if h.repo != nil && !ok {
			slog.Warn("credential: anchor worker not started: the handler's store is not the Postgres repository")
		}
		return
	}
	worker := NewAnchorWorkerFromEnv(NewRepository(repo.db), nil)
	slog.Info("app: credential anchor worker enabled")
	run("credential-anchor", worker.Run)
}
