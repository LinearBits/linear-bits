package feedback

import (
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/cache"
	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	resumeopenai "github.com/LinearBits/linear-bits/shared/llm"
)

// HandlerOption configures optional Handler collaborators at construction time.
type HandlerOption func(*Handler)

// WithFeatureGate wires the release-flag gate for feedback endpoints.
func WithFeatureGate(flags featureflags.Gate) HandlerOption {
	return func(h *Handler) {
		h.flags = flags
	}
}

// WithMLPredictor enables the inbox's duplicate suggestions (neardup).
// A nil or unconfigured client leaves possible-duplicates answering {available:false}.
func WithMLPredictor(p MLPredictor) HandlerOption {
	return func(h *Handler) {
		if p == nil || !p.Available() {
			h.ml = nil
			return
		}
		h.ml = newMLSuggester(p, time.Now)
	}
}

// WithAIProvider wires LLM resolution (operator BYOK key or staff platform key)
// for admin feedback triage and sentiment analysis.
func WithAIProvider(profiles any, fallback *resumeopenai.Client) HandlerOption {
	return func(h *Handler) {
		h.aiMu.Lock()
		defer h.aiMu.Unlock()
		h.aiProfiles = profiles
		h.aiFallback = fallback
		if h.aiTriageCache == nil {
			h.aiTriageCache = cache.NewTTLCache[string, TriageSuggestion](mlCacheEntries)
		}
	}
}

// WithSupportTierResolver wires entitlement-aware triage priority.
func WithSupportTierResolver(r SupportTierResolver) HandlerOption {
	return func(h *Handler) {
		h.tiers = r
	}
}

// WithReplyStore wires thread persistence.
func WithReplyStore(s ReplyStore) HandlerOption {
	return func(h *Handler) {
		h.replies = s
	}
}

// WithReplyMailer wires outbound support mail.
func WithReplyMailer(m ReplyMailer) HandlerOption {
	return func(h *Handler) {
		h.replyMail = m
	}
}

// WithEventBus wires the domain event bus for support ticket reply notifications.
func WithEventBus(bus *domainevents.Bus) HandlerOption {
	return func(h *Handler) {
		h.events = bus
	}
}

// WithAppBaseURL sets the origin used to deep-link a reporter back to their
// thread from an email.
func WithAppBaseURL(u string) HandlerOption {
	return func(h *Handler) {
		h.appBaseURL = strings.TrimRight(strings.TrimSpace(u), "/")
	}
}
