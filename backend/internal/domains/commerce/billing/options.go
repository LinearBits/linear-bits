package billing

import (
	"context"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// HandlerOption configures optional Handler collaborators at construction time.
type HandlerOption func(*Handler)

// WithFeatureGate wires the billing release-flag gate.
func WithFeatureGate(flags featureflags.Gate) HandlerOption {
	return func(h *Handler) {
		h.flags = flags
	}
}

// WithAlertSink wires operator alerts. Nil disables them.
func WithAlertSink(sink AlertSink) HandlerOption {
	return func(h *Handler) {
		h.alerts = sink
	}
}

// WithSaveOfferCoupon installs the Stripe coupon id applied when a cancelling
// member accepts the discount offer. Empty hides that offer.
func WithSaveOfferCoupon(coupon string) HandlerOption {
	return func(h *Handler) {
		h.saveOfferCoupon = strings.TrimSpace(coupon)
	}
}

// WithTermsRecorder wires terms stamping from checkout consent. Nil disables.
func WithTermsRecorder(t TermsRecorder) HandlerOption {
	return func(h *Handler) {
		h.terms = t
	}
}

// WithEngine wires the entitlement engine into billing HTTP handlers.
func WithEngine(e entitlementEngine) HandlerOption {
	return func(h *Handler) {
		h.engine = e
	}
}

// WithHostedResumeDraftUsage wires the Jobs hosted resume draft allowance lookup.
func WithHostedResumeDraftUsage(usage func(context.Context, *identitykit.Profile) *entitlementkit.Allowance) HandlerOption {
	return func(h *Handler) {
		h.hostedResumeDraftUsage = usage
	}
}

// WithLifecycleMailer wires transactional billing mail. Nil disables it.
func WithLifecycleMailer(m LifecycleMailer) HandlerOption {
	return func(h *Handler) {
		h.mailer = m
	}
}

// WithPromoCodes wires the promo-code store. Nil leaves codes off.
func WithPromoCodes(store PromoCodes) HandlerOption {
	return func(h *Handler) {
		h.promos = store
	}
}

// WithSupportOpsStore wires the refund ledger.
func WithSupportOpsStore(s SupportOpsStore) HandlerOption {
	return func(h *Handler) {
		h.support = s
	}
}

// WithJobsProgress wires the Jobs half of the value summary.
func WithJobsProgress(source JobsProgressSource) HandlerOption {
	return func(h *Handler) {
		h.jobsProgress = source
	}
}

// WithValueSummaryStore wires the learning half of the value summary.
func WithValueSummaryStore(store ValueSummaryStore) HandlerOption {
	return func(h *Handler) {
		h.valueSummary = store
	}
}
