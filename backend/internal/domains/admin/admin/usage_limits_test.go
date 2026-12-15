package admin

import (
	"strings"
	"testing"
)

func strptr(s string) *string { return &s }

func TestValidateUsageLimitUpdate(t *testing.T) {
	ok := []usageLimitUpdate{
		{Period: strptr("week"), Plans: map[string]usageLimitCell{"free": {Mode: "limit", Limit: 30}, "pro": {Mode: "unlimited"}}, Reason: "weekly cap"},
		{Plans: map[string]usageLimitCell{"free": {Mode: "none"}}, Reason: "disable free taster"},
		{Offers: map[string]usageLimitCell{"runs-boost": {Mode: "limit", Limit: 20}}, Reason: strings.Repeat("ع", maxPlanFeatureReason)},
		{Period: strptr("never"), Reason: "standing limit"},
		{Plans: map[string]usageLimitCell{"free": {Mode: "limit", Limit: 5}, "pro": {Mode: "limit", Limit: 500}}, Reason: "tier parity"},
	}
	for i, body := range ok {
		if err := validateUsageLimitUpdate(body, false); err != nil {
			t.Errorf("ok[%d]: %v", i, err)
		}
	}
	bad := []usageLimitUpdate{
		{Period: strptr("week")},
		{Period: strptr("week"), Reason: "   "},
		{Period: strptr("week"), Reason: strings.Repeat("r", maxPlanFeatureReason+1)},
		{Reason: "nothing"},
		{Period: strptr("hour"), Reason: "bad period"},
		{Plans: map[string]usageLimitCell{"free": {Mode: "limit", Limit: -1}}, Reason: "negative"},
		{Plans: map[string]usageLimitCell{"free": {Mode: "limit", Limit: maxUsageLimit + 1}}, Reason: "huge"},
		{Plans: map[string]usageLimitCell{"free": {Mode: "lots"}}, Reason: "bad mode"},
		{Plans: map[string]usageLimitCell{" ": {Mode: "unlimited"}}, Reason: "blank plan"},
		{Offers: map[string]usageLimitCell{"": {Mode: "unlimited"}}, Reason: "blank offer"},
		{Plans: map[string]usageLimitCell{"free": {Mode: "limit", Limit: 10}, "pro": {Mode: "limit", Limit: 5}}, Reason: "pro lower than free"},
		{Plans: map[string]usageLimitCell{"free": {Mode: "limit", Limit: 5}, "pro": {Mode: "none"}}, Reason: "pro none while free has limit"},
		{Plans: map[string]usageLimitCell{"free": {Mode: "unlimited"}, "pro": {Mode: "limit", Limit: 500}}, Reason: "pro capped while free unlimited"},
	}
	for i, body := range bad {
		if err := validateUsageLimitUpdate(body, false); err == nil {
			t.Errorf("bad[%d] accepted", i)
		}
	}
	if err := validateUsageLimitUpdate(usageLimitUpdate{Period: strptr("day"), Reason: "reset"}, true); err == nil {
		t.Error("a countable meter accepted a resetting period")
	}
}

func TestNormalizeUsageLimitIDsRejectsWhitespaceAndDuplicates(t *testing.T) {
	body, err := normalizeUsageLimitIDs(usageLimitUpdate{
		Plans:  map[string]usageLimitCell{" free": {Mode: "limit", Limit: 10}, "pro": {Mode: "limit", Limit: 5}},
		Reason: "trim test",
	})
	if err != nil {
		t.Fatal(err)
	}
	if err := validateUsageLimitUpdate(body, false); err == nil || !strings.Contains(err.Error(), "lower allowance than free") {
		t.Fatalf("padded free plan id bypassed tier ordering check: %v", err)
	}
	if _, err := normalizeUsageLimitIDs(usageLimitUpdate{
		Plans: map[string]usageLimitCell{"free": {Mode: "none"}, " free": {Mode: "unlimited"}},
	}); err == nil {
		t.Fatal("duplicate trimmed plan ids were accepted")
	}
}
