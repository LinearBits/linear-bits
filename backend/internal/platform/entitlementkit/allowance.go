package entitlementkit

import "time"

// Allowance is one viewer's standing against one metered limit.
type Allowance struct {
	Key       string `json:"key"`
	Unlimited bool   `json:"unlimited"`
	Limit     int    `json:"limit"`
	Remaining int    `json:"remaining"`
	// Period is the entitlement's reset_period: day, week, month or never.
	Period string `json:"period"`
	// ResetsAt is when a fresh allowance is claimable; nil for "never".
	ResetsAt  *time.Time `json:"resets_at,omitempty"`
	ChargedAt time.Time  `json:"-"`
	Replayed  bool       `json:"-"`
}

// Body is the JSON a client paints "3 of 5 left today" from.
func (a Allowance) Body() map[string]any {
	if a.Unlimited {
		return map[string]any{"key": a.Key, "unlimited": true}
	}
	body := map[string]any{
		"key":       a.Key,
		"unlimited": false,
		"limit":     a.Limit,
		"remaining": a.Remaining,
		"period":    a.Period,
	}
	if a.ResetsAt != nil {
		body["resets_at"] = *a.ResetsAt
	}
	return body
}
