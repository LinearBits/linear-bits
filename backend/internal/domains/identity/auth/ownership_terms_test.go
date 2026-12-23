package auth

import (
	"strings"
	"testing"
)

// The learner app re-prompts until profile.terms_version equals the version
// /api/config/site publishes, which comes from siteLayout.legalTerms (the block
// the Config workbench edits). Recording any other source loops the prompt.
func TestRecordedTermsVersionIsThePublishedOne(t *testing.T) {
	layout := strings.Index(currentTermsVersionSQL, "key = 'siteLayout'")
	legacy := strings.Index(currentTermsVersionSQL, "key = 'legalTerms'")
	if layout < 0 || !strings.Contains(currentTermsVersionSQL, "value->'legalTerms'->>'version'") {
		t.Fatalf("terms version ignores the published siteLayout.legalTerms: %s", currentTermsVersionSQL)
	}
	if legacy >= 0 && legacy < layout {
		t.Fatalf("the standalone legalTerms row must only be a fallback: %s", currentTermsVersionSQL)
	}
}
