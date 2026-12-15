package prep

import (
	"reflect"
	"testing"
)

func TestCanonicalPrepItemIDsCollapsesRetiredTwins(t *testing.T) {
	cases := []struct {
		in, want []string
	}{
		{nil, nil},
		{[]string{"trie", "two-sum"}, []string{"trie-methods-core", "two-sum"}},
		// Both twins of a pair, in either order, are one item at the first position.
		{[]string{"trie", "two-sum", "trie-methods-core"}, []string{"trie-methods-core", "two-sum"}},
		{[]string{"trie-methods-core", "trie"}, []string{"trie-methods-core"}},
		// Anything else is left for validatePrepItemIDs to refuse as before.
		{[]string{"two-sum", "two-sum"}, []string{"two-sum", "two-sum"}},
		{[]string{" trie"}, []string{" trie"}},
	}
	for _, tc := range cases {
		if got := canonicalPrepItemIDs(tc.in); !reflect.DeepEqual(got, tc.want) {
			t.Errorf("canonicalPrepItemIDs(%q) = %q, want %q", tc.in, got, tc.want)
		}
	}
	if _, msg := validatePrepItemIDs(canonicalPrepItemIDs([]string{"trie", "trie-methods-core"})); msg != "" {
		t.Fatalf("twins read as a duplicate: %s", msg)
	}
}
