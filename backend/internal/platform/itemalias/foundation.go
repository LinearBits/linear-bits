package itemalias

// foundation maps the item ids the built-in course packs (algorithms,
// data-structures, design) retired onto the lesson or problem that replaced
// them: the packs' navigation.json aliases, which the Learn catalog exports as
// FOUNDATION_ITEM_ALIASES and the content seed stores in public.item_aliases.
// foundation_pin_test.go holds the three equal.
var foundation = map[string]string{
	"prep-strings-is-palindrome":                   "valid-palindrome-core",
	"prep-hash-maps-get-all-element-counts":        "frequency-counts-core",
	"prep-stacks-queues-validate-parentheses":      "validate-parentheses-core",
	"prep-tries-implement-trie-methods":            "trie-methods-core",
	"prep-matrices-search-in-sorted-matrix":        "sorted-matrix-search-core",
	"prep-database-department-top-three-salaries":  "department-salaries-core",
	"prep-sliding-window-minimum-window-substring": "minimum-window-substring-core",
	"prep-sorting-3sum":                            "three-sum-core",
	"prep-intervals-merge-intervals":               "merge-intervals-core",
	"prep-prefix-sum-subarray-sum-equals-k":        "subarray-sum-k-core",
	"prep-math-powx-n":                             "powx-n-core",
	"prep-streams-io-file-line-iterator":           "file-line-iterator-core",
	"prep-design-lru-cache":                        "lru-cache-core",
}
