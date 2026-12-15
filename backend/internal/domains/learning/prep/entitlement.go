package prep

import (
	"context"
	"net/http"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func (h *Handler) requirePlansAccess(ctx context.Context, p *identitykit.Profile) (int, string) {
	if code, msg := h.requirePlansRelease(ctx); code != 0 {
		return code, msg
	}
	if code, msg := requireSignedIn(p); code != 0 {
		return code, msg
	}
	return 0, ""
}

func (h *Handler) requirePlansRelease(ctx context.Context) (int, string) {
	if !featureflags.Enabled(ctx, h.flags, featureflags.Plans) {
		return http.StatusServiceUnavailable, "study plans are temporarily unavailable"
	}
	return 0, ""
}

// reviewContinuityEnabled keeps due-review generation behind its operational
// release flag. Plan access and item access are enforced by the caller.
func (h *Handler) reviewContinuityEnabled(ctx context.Context) bool {
	return featureflags.Enabled(ctx, h.flags, featureflags.Memorization)
}
