package entitlement

import (
	"context"
	"log/slog"

	"github.com/LinearBits/linear-bits/shared/safe"
)

// StartRefresh loads the catalog immediately and refreshes it until ctx is cancelled.
func (r *Registry) StartRefresh(ctx context.Context) {
	if !r.hasSource() {
		return
	}
	if _, err := r.Load(ctx); err != nil {
		slog.WarnContext(ctx, "entitlement: load catalog failed", "error", err)
	}
	safe.GoWG(ctx, &r.refreshWG, "entitlement.registry.refresh", func(ctx context.Context) {
		for {
			if err := safe.SleepContext(ctx, jitteredRefreshDelay(r.ttl)); err != nil {
				return
			}
			if _, err := r.Load(ctx); err != nil {
				slog.WarnContext(ctx, "entitlement: refresh catalog failed", "error", err)
			}
		}
	})
}

// Wait blocks until the background refresh goroutine exits.
func (r *Registry) Wait() {
	if r == nil {
		return
	}
	r.refreshWG.Wait()
}
