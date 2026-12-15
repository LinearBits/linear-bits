package orbit

import "testing"

func TestNormalizeEntityResolvesRetiredItemTwins(t *testing.T) {
	cases := []struct{ kind, id, wantID string }{
		{EntityItem, "prep-math-is-binary", "prep-math-power-two"},
		{EntityMemoryRoom, " trie ", "trie-methods-core"},
		// Only catalog item ids alias; a course or topic named like a twin stays.
		{EntityTopic, "trie", "trie"},
		{EntityItem, "two-sum", "two-sum"},
	}
	for _, tc := range cases {
		_, id, err := normalizeEntity(tc.kind, tc.id)
		if err != nil || id != tc.wantID {
			t.Errorf("normalizeEntity(%q, %q) = %q, %v; want %q", tc.kind, tc.id, id, err, tc.wantID)
		}
	}
}
