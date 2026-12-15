package feedback

import (
	"context"
	"log/slog"
)

// Priority support: making the Pro plan's promise real.
//
// `priority_support` has been a Pro entitlement since the plan catalog was
// written, it appears in the pricing feature matrix as "Priority support", and
// until now it did precisely nothing — the flag existed in five places and was
// consumed by none of them. Every ticket landed in the same undifferentiated
// inbox at the same 'normal' priority, so a subscriber and an anonymous visitor
// were indistinguishable to whoever was triaging.
//
// This makes it mean one concrete thing: a report filed by someone holding the
// entitlement enters the queue at 'high' instead of 'normal', which is what the
// inbox sorts and filters on. That is the whole feature. It is deliberately not
// a separate queue, an SLA timer, or a routing rule — those are promises the
// product cannot currently keep, and inventing them here would recreate the
// exact problem this file exists to fix.

// prioritySupportPriority is the queue position an entitled reporter gets.
// Not 'urgent': that is triage's word for "this is on fire", and letting a
// plan buy it would make the level useless for its actual purpose.
const prioritySupportPriority = "high"

// SupportTierResolver answers whether a reporter holds `priority_support`.
// Injected rather than imported so the feedback package stays free of the
// entitlement engine; a nil resolver means every ticket keeps the default
// priority, which is the pre-existing behaviour.
type SupportTierResolver interface {
	HasPrioritySupport(ctx context.Context, profileID string) (bool, error)
}

// SetSupportTierResolver wires entitlement-aware triage. Called once during
// app wiring.
func (h *Handler) SetSupportTierResolver(r SupportTierResolver) { h.tiers = r }

// submissionPriority returns the queue priority for a new report.
//
// Fails OPEN to the normal queue: an entitlement lookup that errors must not
// block a bug report, and quietly filing a subscriber at normal priority is a
// far smaller harm than refusing their submission. The miss is logged so a
// broken resolver is visible rather than silently downgrading every Pro ticket.
func (h *Handler) submissionPriority(ctx context.Context, profileID *string) string {
	if h.tiers == nil || profileID == nil || *profileID == "" {
		return ""
	}
	priority, err := h.tiers.HasPrioritySupport(ctx, *profileID)
	if err != nil {
		slog.Warn("feedback: priority-support lookup failed; filing at normal priority",
			"profile", *profileID, "error", err)
		return ""
	}
	if !priority {
		return ""
	}
	return prioritySupportPriority
}
