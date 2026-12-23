package content

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// NewHandler constructs a content Handler. auth may be nil (reads still work; writes will 401).
func NewHandler(repo Store, auth identitykit.Authenticator, opts ...HandlerOption) *Handler {
	h := &Handler{repo: repo, auth: auth, cache: resolveContentCache(repo)}
	for _, opt := range opts {
		if opt != nil {
			opt(h)
		}
	}
	return h
}

// HandlerOption configures optional Handler collaborators at construction time.
type HandlerOption func(*Handler)

// WithEntitlementEngine wires catalog paywalls to resolved entitlements.
func WithEntitlementEngine(e PaywallEngine) HandlerOption {
	return func(h *Handler) {
		h.engine = e
	}
}

// WithFreeSet installs the curated free-practice list.
func WithFreeSet(set FreeSet) HandlerOption {
	return func(h *Handler) {
		h.freeSet = set
	}
}

// WithFreeSolutionLanguages wires where the free solution languages come from
// (site config). Without a source the authored solution languages are free.
func WithFreeSolutionLanguages(source func(context.Context) []string) HandlerOption {
	return func(h *Handler) {
		h.freeLanguages.mu.Lock()
		h.freeLanguages.source = source
		h.freeLanguages.at = time.Time{}
		h.freeLanguages.mu.Unlock()
	}
}
