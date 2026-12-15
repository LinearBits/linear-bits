package learning

import (
	"context"

	"github.com/LinearBits/linear-bits/shared/padml"
)

// PadMLClient is the subset of the linearml-pad client used by learning ML
// features. It is an interface so tests can inject a stub and so the handler
// keeps working (falling back to deterministic/statistical behavior) when the
// pad service is not configured.
type PadMLClient interface {
	Available() bool
	PredictDifficulty(ctx context.Context, userID, tag, problemID string) (padml.DifficultyPrediction, error)
	Recommend(ctx context.Context, userID string, candidates []map[string]any) ([]padml.RankCandidate, error)
	PredictEchoes(ctx context.Context, code, lang string, topK int) ([]padml.EchoHit, error)
	OptimizeFsrs(ctx context.Context, userID string, reviewLog []map[string]any) (padml.FsrsParams, error)
	ModelInfo(ctx context.Context, module string) (map[string]any, error)
}

// ConfigurePadML wires a linearml-pad client into the handler. Passing a client
// whose Available() is false (or nil) leaves ML features in fallback mode.
func (h *Handler) ConfigurePadML(client PadMLClient) {
	if client == nil || !client.Available() {
		h.padML = nil
		return
	}
	h.padML = client
}
