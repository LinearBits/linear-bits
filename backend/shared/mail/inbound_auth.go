package mail

import (
	"encoding/json"
	"strings"
)

// SenderVerified reports whether the receiving mail server authenticated an
// inbound message's sender, from the top-level "authentication" object of
// Resend's Receiving API response (GET /emails/receiving/{id}).
//
// Only aligned DKIM "pass" or DMARC "pass" counts; SPF alone checks only the
// envelope sender and headers are never trusted.
func SenderVerified(raw json.RawMessage) bool {
	if len(raw) == 0 {
		return false
	}
	var payload struct {
		Authentication *struct {
			DKIM  json.RawMessage `json:"dkim"`
			DMARC json.RawMessage `json:"dmarc"`
		} `json:"authentication"`
	}
	if json.Unmarshal(raw, &payload) != nil || payload.Authentication == nil {
		return false
	}
	return authVerdictPassed(payload.Authentication.DKIM) || authVerdictPassed(payload.Authentication.DMARC)
}

func authVerdictPassed(raw json.RawMessage) bool {
	var verdict string
	if json.Unmarshal(raw, &verdict) != nil {
		return false
	}
	return strings.EqualFold(strings.TrimSpace(verdict), "pass")
}
