package profile

import (
	"context"
	"testing"
)

// A model name reaches a text column and every provider request; a NUL or other
// control character failed the route save with a 500 instead of a 400.
func TestNormalizeAIModelRefusesControlCharacters(t *testing.T) {
	t.Parallel()
	for _, model := range []string{"gpt\x00-4o", "gpt\n4o", "gpt\x7f"} {
		if _, err := normalizeAIModel("openai", model); err == nil {
			t.Fatalf("normalizeAIModel(%q) accepted a control character", model)
		}
	}
	if got, err := normalizeAIModel("openai", " gpt-4o-mini "); err != nil || got != "gpt-4o-mini" {
		t.Fatalf("normalizeAIModel = %q, %v", got, err)
	}
}

func TestIsAIPlatformEligibleRejectsNonUUIDWithoutQuerying(t *testing.T) {
	eligible, err := (&Repository{}).IsAIPlatformEligible(context.Background(), "guest")
	if err != nil || eligible {
		t.Fatalf("non-uuid id: eligible=%v err=%v", eligible, err)
	}
}
