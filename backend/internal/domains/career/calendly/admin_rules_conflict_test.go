package calendly

import "testing"

// An admin save carries the rules it loaded; a host edit in between (here a
// Saturday slot) must make the save refuse instead of erasing it.
func TestSameRuleSetDetectsRulesChangedSinceLoad(t *testing.T) {
	loaded := []RuleInput{{DayOfWeek: 1, StartMinute: 540, EndMinute: 1020}}
	stored := []AvailabilityRule{{ID: "a", DayOfWeek: 1, StartMinute: 540, EndMinute: 1020}}
	if !sameRuleSet(stored, loaded) {
		t.Fatal("unchanged rules reported as changed")
	}
	stored = append(stored, AvailabilityRule{ID: "b", DayOfWeek: 6, StartMinute: 600, EndMinute: 720})
	if sameRuleSet(stored, loaded) {
		t.Fatal("a host-added Saturday slot went unnoticed")
	}
	if sameRuleSet(nil, []RuleInput{{DayOfWeek: 1, StartMinute: 540, EndMinute: 1020}}) {
		t.Fatal("a removed slot went unnoticed")
	}
	if !sameRuleSet(nil, nil) {
		t.Fatal("empty schedules should match")
	}
}
