package itemalias

import (
	"reflect"
	"testing"
)

func TestCanonicalResolvesRetiredIDs(t *testing.T) {
	cases := map[string]string{
		"prep-arrays-trap-rain-water":   "prep-stacks-queues-trapping-rain-water",
		"  trie  ":                      "trie-methods-core",
		"trie-methods-core":             "trie-methods-core",
		"two-sum":                       "two-sum",
		"":                              "",
		"constructor":                   "constructor",
		"prep-math-is-binary":           "prep-math-power-two",
		"prep-math-find-missing-number": "imp-52-missing-number",
	}
	for in, want := range cases {
		if got := Canonical(in); got != want {
			t.Errorf("Canonical(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestIsRetired(t *testing.T) {
	if !IsRetired(" prep-trees-print-side-view ") {
		t.Error("retired twin not reported retired")
	}
	if IsRetired("prep-trees-binary-tree-right-side-view") {
		t.Error("canonical reported retired")
	}
}

func TestCanonicalIDsDedupesTwinsInOrder(t *testing.T) {
	got := CanonicalIDs([]string{
		"two-sum",
		"prep-arrays-trap-rain-water",
		"",
		"prep-stacks-queues-trapping-rain-water",
		"trie",
		"two-sum",
	})
	want := []string{"two-sum", "prep-stacks-queues-trapping-rain-water", "trie-methods-core"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("CanonicalIDs = %v, want %v", got, want)
	}
}

func TestRetiredFor(t *testing.T) {
	if got := RetiredFor("reverse-linked-list"); !reflect.DeepEqual(got, []string{"prep-linked-lists-reverse-linked-list"}) {
		t.Fatalf("RetiredFor = %v", got)
	}
	if got := RetiredFor("two-sum"); len(got) != 0 {
		t.Fatalf("RetiredFor(two-sum) = %v, want empty", got)
	}
	want := []string{"prep-tries-implement-trie-methods", "trie"}
	got := RetiredFor("trie-methods-core")
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("RetiredFor(trie-methods-core) = %v, want %v", got, want)
	}
	got[0] = "mutated"
	if !reflect.DeepEqual(RetiredFor("trie-methods-core"), want) {
		t.Fatal("RetiredFor exposes its backing slice")
	}
}

func TestFoundationAliasesResolveWithoutChains(t *testing.T) {
	if got := Canonical("prep-design-lru-cache"); got != "lru-cache-core" {
		t.Fatalf("Canonical(prep-design-lru-cache) = %q", got)
	}
	for old, canonical := range foundation {
		if _, twin := retired[old]; twin {
			t.Errorf("%s is both a twin and a foundation alias", old)
		}
		if _, chained := Lookup(canonical); chained {
			t.Errorf("%s → %s is itself retired (chain)", old, canonical)
		}
	}
}

func TestPairsIsACopyWithoutChains(t *testing.T) {
	pairs := Pairs()
	if len(pairs) != 18 {
		t.Fatalf("len(Pairs) = %d, want 18", len(pairs))
	}
	for old, canonical := range pairs {
		if old == canonical {
			t.Errorf("%s aliases itself", old)
		}
		if _, chained := pairs[canonical]; chained {
			t.Errorf("%s → %s is itself retired (chain)", old, canonical)
		}
	}
	pairs["trie"] = "x"
	if Canonical("trie") != "trie-methods-core" {
		t.Fatal("Pairs exposes the backing map")
	}
}

func TestLookupIsExact(t *testing.T) {
	if canonical, ok := Lookup("trie"); !ok || canonical != "trie-methods-core" {
		t.Errorf("Lookup(trie) = %q, %v", canonical, ok)
	}
	if _, ok := Lookup(" trie"); ok {
		t.Error("Lookup trimmed a padded id")
	}
}
