package entitlementkit

// Paywall describes a billing.paywalls row gating a course, topic, item, or problem.
type Paywall struct {
	ID                  int64  `json:"id"`
	RefType             string `json:"ref_type"`
	RefID               string `json:"ref_id"`
	RequiredEntitlement string `json:"required_entitlement,omitempty"`
	RequiredOfferID     string `json:"required_offer_id,omitempty"`
	Preview             bool   `json:"preview"`
}
