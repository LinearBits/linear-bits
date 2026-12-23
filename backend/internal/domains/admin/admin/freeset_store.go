package admin

import "context"

// resolvedFreeSetCount counts curated ids learners can still open.
func (h *Handler) resolvedFreeSetCount(ctx context.Context, ids []string) (int, error) {
	if h.h2.Content == nil {
		return 0, errH2PortsUnavailable
	}
	return h.h2.Content.CountResolvedFreeSet(ctx, ids)
}
