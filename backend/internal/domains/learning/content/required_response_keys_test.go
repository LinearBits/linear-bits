package content

import (
	"encoding/json"
	"testing"
)

// The Learn admin editor treats a JSON object missing `solutions`, `quiz`, or
// `animations` as a dropped response rather than a problem with none of them,
// so it does not reseed the draft (and the next save cannot delete what is
// still stored). That guard only holds if `ContentProblem` never gains
// `omitempty` on these fields — a zero-value struct is exactly the case a
// careless edit would silently start omitting. See Learn infra flaw audit
// items 197 and 200, and the fix plan's "readable-document" step.
func TestContentProblemResponseAlwaysCarriesEditorRequiredKeys(t *testing.T) {
	encoded, err := json.Marshal(ContentProblem{})
	if err != nil {
		t.Fatalf("marshal zero-value ContentProblem: %v", err)
	}
	var decoded map[string]json.RawMessage
	if err := json.Unmarshal(encoded, &decoded); err != nil {
		t.Fatalf("unmarshal into map: %v", err)
	}
	for _, key := range []string{"solutions", "quiz", "animations"} {
		if _, ok := decoded[key]; !ok {
			t.Errorf("ContentProblem JSON is missing required key %q — an admin problem "+
				"read/save response must always carry this key, even when the list is "+
				"empty, or the Learn editor cannot tell a dropped response from a "+
				"problem with none", key)
		}
	}
}
