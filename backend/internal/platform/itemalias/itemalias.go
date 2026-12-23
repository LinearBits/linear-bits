// Package itemalias resolves retired catalog item ids onto the item that
// replaced them.
//
// The same interview problem was imported twice under two ids. Migration
// 375_item_aliases_merge_twins retired the secondary twin of each pair: it
// stores the pairs in public.item_aliases, moves every learner row onto the
// canonical id, and unpublishes the retired item. A client that still names a
// retired id (an old link, a cached catalog, a device that has not synced since)
// must land on the canonical item, so every API edge that accepts an item or
// problem id passes it through Canonical before gating or storing it.
//
// The pairs are a compile-time constant rather than a table read so the edges
// stay free of a database round-trip. pin_test.go holds this map equal to the
// migration's insert and to SAME_PROBLEM_TWINS in
// web/src/lib/content/catalogTwins.ts.
//
// A retired twin's problems.id equals its item id, so the map also answers for
// problem ids. Two canonical items keep their content under a different
// problems.id (minimum-window-substring-core, trie-methods-core); a caller that
// needs the problems row resolves the canonical item id the way it resolves
// any other catalog item.
package itemalias

import (
	"maps"
	"sort"
	"strings"
	"sync/atomic"
)

type courseAliases struct {
	items   map[string]string
	courses map[string]string
	reverse map[string][]string
}

type courseAliasStore struct {
	current atomic.Pointer[courseAliases]
}

var installedCourses courseAliasStore

// SetCourseAliases installs the route aliases from the applied course catalog.
func SetCourseAliases(items, courses map[string]string) {
	reverse := make(map[string][]string, len(items))
	for previous, current := range items {
		reverse[current] = append(reverse[current], previous)
	}
	installedCourses.current.Store(&courseAliases{maps.Clone(items), maps.Clone(courses), reverse})
}

func CanonicalCourse(id string) string {
	id = strings.TrimSpace(id)
	if aliases := installedCourses.current.Load(); aliases != nil {
		if current, ok := aliases.courses[id]; ok {
			return current
		}
	}
	return id
}

// retired maps each retired item id to its canonical item id.
var retired = map[string]string{
	"prep-arrays-max-sum-of-subarray-size-k":     "max-subarray-sum-k",
	"prep-strings-longest-substring-with-unique": "longest-substring",
	"prep-arrays-trap-rain-water":                "prep-stacks-queues-trapping-rain-water",
	"prep-strings-min-window-substring":          "minimum-window-substring-core",
	"prep-hash-maps-find-kth-largest":            "imp-49-kth-largest-element-in-an-array",
	"prep-sorting-top-k-frequent-elements":       "prep-hash-maps-find-top-k-frequent-elements",
	"prep-linked-lists-reverse-linked-list":      "reverse-linked-list",
	"trie":                                       "trie-methods-core",
	"prep-trees-print-side-view":                 "prep-trees-binary-tree-right-side-view",
	"prep-trees-print-vertical":                  "prep-trees-binary-tree-vertical-order-traversal",
	"prep-trees-serialize-and-deserialize":       "prep-trees-serialize-and-deserialize-binary-tree",
	"prep-streams-io-find-median-in-stream":      "prep-design-find-median-from-data-stream",
	"prep-matrices-longest-increasing-path":      "prep-matrices-longest-increasing-path-in-a-matrix",
	"prep-matrices-print-matrix-in-spiral-order": "prep-matrices-spiral-matrix",
	"prep-matrices-word-search-on-board":         "imp-44-word-search",
	"prep-math-find-missing-number":              "imp-52-missing-number",
	"prep-math-multiply-string-numbers":          "prep-math-multiply-strings",
	"prep-math-is-binary":                        "prep-math-power-two",
}

var retiredByCanonical = func() map[string][]string {
	out := make(map[string][]string, len(retired)+len(foundation))
	for _, pairs := range []map[string]string{retired, foundation} {
		for old, canonical := range pairs {
			out[canonical] = append(out[canonical], old)
		}
	}
	return out
}()

// Canonical returns the canonical item id for id: the replacement when id is
// retired, otherwise id itself. Surrounding whitespace is trimmed either way,
// so callers can pass a raw path or body value.
func Canonical(id string) string {
	id = strings.TrimSpace(id)
	if canonical, ok := Lookup(id); ok {
		return canonical
	}
	return id
}

// Lookup returns the canonical item id for an exactly spelled retired id. It
// does not trim, for callers that must still refuse a padded id.
func Lookup(id string) (canonical string, retiredID bool) {
	canonical, retiredID = retired[id]
	if !retiredID {
		canonical, retiredID = foundation[id]
	}
	if !retiredID {
		if aliases := installedCourses.current.Load(); aliases != nil {
			canonical, retiredID = aliases.items[id]
		}
	}
	return canonical, retiredID
}

// IsRetired reports whether id names a retired item.
func IsRetired(id string) bool {
	_, ok := Lookup(strings.TrimSpace(id))
	return ok
}

// CanonicalIDs canonicalises every id and drops the repeats that leaves (a
// batch naming both twins of a pair keeps one entry, at the first position).
// Empty ids are dropped. The input slice is not modified.
func CanonicalIDs(ids []string) []string {
	out := make([]string, 0, len(ids))
	seen := make(map[string]struct{}, len(ids))
	for _, id := range ids {
		id = Canonical(id)
		if id == "" {
			continue
		}
		if _, dup := seen[id]; dup {
			continue
		}
		seen[id] = struct{}{}
		out = append(out, id)
	}
	return out
}

// RetiredFor returns the retired ids that resolve to canonical, sorted. It is
// empty for an id nothing retires onto.
func RetiredFor(canonical string) []string {
	canonical = strings.TrimSpace(canonical)
	out := append([]string(nil), retiredByCanonical[canonical]...)
	if aliases := installedCourses.current.Load(); aliases != nil {
		out = append(out, aliases.reverse[canonical]...)
	}
	sort.Strings(out)
	return out
}

// Pairs returns a copy of the retired → canonical twin map (migration 375's
// pairs; the built-in packs' foundation aliases are not included).
func Pairs() map[string]string {
	out := make(map[string]string, len(retired))
	for k, v := range retired {
		out[k] = v
	}
	return out
}
