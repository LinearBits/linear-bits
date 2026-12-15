package billing

import "strings"

// Acquisition campaigns that may ride Stripe Checkout metadata. Unknown
// values are dropped so a free-text UTM never lands in Stripe or logs.
var acquisitionCampaigns = map[string]struct{}{
	"deadline_v1": {},
	"shorts_v1":   {},
	"reddit_v1":   {},
	"outbound_v1": {},
	"seo":         {},
	"email_drip":  {},
	"referral_v1": {},
}

func normalizeAcquisitionCampaign(value string) string {
	campaign := strings.ToLower(strings.TrimSpace(value))
	if _, ok := acquisitionCampaigns[campaign]; ok {
		return campaign
	}
	return ""
}
