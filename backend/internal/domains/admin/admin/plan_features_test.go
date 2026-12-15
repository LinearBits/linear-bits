package admin

import (
	"strings"
	"testing"
)

func boolptr(b bool) *bool { return &b }

func TestValidatePlanFeatureUpdate(t *testing.T) {
	ok := []struct {
		key  string
		body planFeatureUpdate
	}{
		{"dojo", planFeatureUpdate{Plans: map[string]bool{"free": false}, Reason: "Dojo moves to Pro"}},
		// The console caps the reason at 500 characters; multi-byte text
		// within that cap must not be refused as too long.
		{"dojo", planFeatureUpdate{Plans: map[string]bool{"free": false}, Reason: strings.Repeat("ع", maxPlanFeatureReason)}},
		{"canvas", planFeatureUpdate{Offers: map[string]bool{"boards-pack": true}, Reason: "sell boards"}},
		{"code_execution", planFeatureUpdate{Active: boolptr(false), Reason: "incident: open runs"}},
		// learn may still be granted to a paid plan, just never taken off Free.
		{"learn", planFeatureUpdate{Plans: map[string]bool{"pro": true}, Reason: "tidy"}},
	}
	for _, tc := range ok {
		if err := validatePlanFeatureUpdate(tc.key, tc.body); err != nil {
			t.Errorf("%s %+v: %v", tc.key, tc.body, err)
		}
	}
	bad := []struct {
		key  string
		body planFeatureUpdate
		want string
	}{
		{"dojo", planFeatureUpdate{Plans: map[string]bool{"free": false}}, "reason"},
		{"dojo", planFeatureUpdate{Plans: map[string]bool{"free": false}, Reason: "   "}, "reason"},
		{"dojo", planFeatureUpdate{Plans: map[string]bool{"free": false}, Reason: strings.Repeat("r", maxPlanFeatureReason+1)}, "longer"},
		{"dojo", planFeatureUpdate{Reason: "nothing"}, "nothing to change"},
		{"dojo", planFeatureUpdate{Plans: map[string]bool{" ": true}, Reason: "x"}, "plan id"},
		{"dojo", planFeatureUpdate{Offers: map[string]bool{"": true}, Reason: "x"}, "offer id"},
		{"learn", planFeatureUpdate{Plans: map[string]bool{"free": false}, Reason: "x"}, "core"},
		{"learn", planFeatureUpdate{Active: boolptr(false), Reason: "x"}, "cannot be switched"},
		{"personalization", planFeatureUpdate{Active: boolptr(false), Reason: "x"}, "free-learning policy"},
	}
	for _, tc := range bad {
		err := validatePlanFeatureUpdate(tc.key, tc.body)
		if err == nil || !strings.Contains(err.Error(), tc.want) {
			t.Errorf("%s %+v: err = %v, want it to mention %q", tc.key, tc.body, err, tc.want)
		}
	}
}

func TestNormalizePlanFeatureIDsClosesTheWhitespaceBypass(t *testing.T) {
	body, err := normalizePlanFeatureIDs(planFeatureUpdate{Plans: map[string]bool{" free": false}, Reason: "x"})
	if err != nil {
		t.Fatal(err)
	}
	if err := validatePlanFeatureUpdate("learn", body); err == nil || !strings.Contains(err.Error(), "core") {
		t.Fatalf("a padded plan id slipped past the core guard: %v", err)
	}
	if _, err := normalizePlanFeatureIDs(planFeatureUpdate{Plans: map[string]bool{"free": true, " free": false}}); err == nil {
		t.Fatal("ids that collide once trimmed were accepted")
	}
}
