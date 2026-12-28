package learning

import (
	"context"
	"encoding/json"
)

// PadMLClient is the subset of the linearml-pad client used by learning ML
// gateway routes. It is an interface so tests can inject a stub and so the
// handler keeps working (falling back to deterministic/statistical behavior)
// when the pad service is not configured.
type PadMLClient interface {
	Available() bool
	PredictRaw(ctx context.Context, module string, payload any) (json.RawMessage, error)
	Models(ctx context.Context) (json.RawMessage, error)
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
