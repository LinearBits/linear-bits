package admin

import (
	"encoding/json"
	"testing"
)

// TestInterviewRecommendationEnum pins the admin registry's recommendation
// vocabulary to the product's own union, declared in the linear-learn repo at
// src/platform/api/interviewApi.ts:
//
//	export type Recommendation = 'strong_hire' | 'hire' | 'lean_hire' | 'no_hire' | ''
//
// Nothing else ties the two repos together: the SQL column is plain text and
// the interview write path only length-caps the field, so a value missing here
// makes every admin PATCH that carries it 400 — and the console's saveReview
// always sends recommendation, even when the admin only edited the notes.
// If the TS union changes, change this list in the same commit.
func TestInterviewRecommendationEnum(t *testing.T) {
	want := []string{"", "strong_hire", "hire", "lean_hire", "no_hire"}

	def, ok := adminResourceByName["interview_sessions"]
	if !ok {
		t.Fatal("interview_sessions resource missing from registry")
	}
	var field resourceField
	for _, f := range def.Fields {
		if f.Name == "recommendation" {
			field = f
			break
		}
	}
	if field.Name == "" {
		t.Fatal("interview_sessions.recommendation field missing")
	}
	if len(field.Enum) != len(want) {
		t.Fatalf("recommendation enum = %v, want %v", field.Enum, want)
	}
	for i, v := range want {
		if field.Enum[i] != v {
			t.Fatalf("recommendation enum = %v, want %v", field.Enum, want)
		}
	}

	// The gate the console actually hits on save.
	for _, v := range want {
		raw, _ := json.Marshal(v)
		if err := validateEnum(field, raw); err != nil {
			t.Errorf("validateEnum rejected product value %q: %v", v, err)
		}
	}
	// 'strong_no_hire' is written by nothing in the product; it must not be
	// accepted back into a column the product then cannot render.
	raw, _ := json.Marshal("strong_no_hire")
	if err := validateEnum(field, raw); err == nil {
		t.Error("validateEnum accepted strong_no_hire, which the product never writes")
	}
}
