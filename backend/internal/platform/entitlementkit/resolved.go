package entitlementkit

import "time"

type ResolveOptions struct {
	ProfileID          string
	PlanID             string
	SubscriptionStatus string
	CurrentPeriodEnd   *time.Time
	IsAdmin            bool
}

type Resolved struct {
	EffectivePlan string          `json:"effective_plan"`
	Flags         map[string]bool `json:"flags"`
	Limits        map[string]int  `json:"limits"`
	Content       map[string]bool `json:"content,omitempty"`
	// EarliestExpiry is the soonest expiry among the grants folded in; a
	// cached resolution is stale from then.
	EarliestExpiry *time.Time `json:"-"`
}

func (r *Resolved) HasFlag(key string) bool {
	if r == nil {
		return false
	}
	return r.Flags[key]
}

func (r *Resolved) MeterLimit(key string) int {
	if r == nil {
		return 0
	}
	return r.Limits[key]
}

func (r *Resolved) HasContent(refType, refID string) bool {
	if r == nil {
		return false
	}
	k := ContentKey(refType, refID)
	if v, ok := r.Content[k]; ok {
		return v
	}
	return false
}

// ContentKey is the Resolved.Content and paywall key for one content ref.
func ContentKey(refType, refID string) string {
	return refType + ":" + refID
}
