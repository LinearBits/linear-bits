package mail

import (
	"encoding/json"
	"strings"
)

// SenderVerified reports whether the receiving mail server authenticated an
// inbound message's sender, from the top-level "authentication" object of
// Resend's Receiving API response (GET /emails/receiving/{id}).
//
// Only DMARC "pass" proves sender alignment with the RFC 5322 From domain.
// Resend's scalar "dkim": "pass" reports only that some DKIM-Signature header
// validated against its own d= domain, which can belong to an unrelated sender.
// Never accept a message when DMARC reports "fail", "quarantine", or "reject".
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
	dmarc := authVerdict(payload.Authentication.DMARC)
	if dmarc == "fail" || dmarc == "quarantine" || dmarc == "reject" {
		return false
	}
	return dmarc == "pass"
}

func authVerdict(raw json.RawMessage) string {
	var verdict string
	if json.Unmarshal(raw, &verdict) != nil {
		return ""
	}
	return strings.ToLower(strings.TrimSpace(verdict))
}
