package admin

import (
	"strings"
	"testing"
)

func TestAnalyticsInputsNameTheFaultyField(t *testing.T) {
	rule := createAlertRuleInput{RuleKey: "low-signups", Title: "Low signups", MetricKey: "signups", Comparator: "lt", Severity: "warn", WindowHours: 24}
	if fault := rule.normalize(); fault != "" {
		t.Fatalf("valid rule refused: %s", fault)
	}
	rule.WindowHours = 0
	if fault := rule.normalize(); !strings.Contains(fault, "window_hours") {
		t.Fatalf("fault = %q", fault)
	}
	integration := updateAnalyticsIntegrationInput{SampleRate: 1, Notes: strings.Repeat("م", 400)}
	if fault := integration.normalize(); fault != "" {
		t.Fatalf("400 Arabic characters of notes refused: %s", fault)
	}
	integration.SampleRate = 2
	if fault := integration.normalize(); !strings.Contains(fault, "sample_rate") {
		t.Fatalf("fault = %q", fault)
	}
}
