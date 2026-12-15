package learning

// Category data ported from web/src/content/courseGrouping.ts and
// taxonomy.ts. testdata/categoryGrouping.json (dumped from the TS content
// modules) locks this copy in step with the TS runtime.

// SessionSourceToGroup maps a courseId to its canonical session category.
var SessionSourceToGroup = map[string]string{
	"lib-graph":               "graphs",
	"lib-backtracking":        "backtracking",
	"lib-binary-search":       "binary-search",
	"lib-dynamic-programming": "dynamic-programming",
	"prep-arrays":             "arrays",
	"prep-strings":            "strings",
	"prep-hash-maps":          "hash-maps",
	"prep-linked-lists":       "linked-lists",
	"prep-stacks-queues":      "stacks-queues",
	"prep-trees":              "trees",
	"prep-tries":              "tries",
	"prep-matrices":           "matrices",
	"prep-database":           "database",
	"prep-intervals":          "intervals",
	"prep-prefix-sum":         "prefix-sum",
	"prep-sliding-window":     "sliding-window",
	"prep-sorting":            "sorting",
	"prep-math":               "math",
	"prep-streams-io":         "streams-io",
	"prep-design":             "design",
}

// SessionGroupOrder is COURSE_GROUP_ORDER: the canonical category ordering.
var SessionGroupOrder = []string{
	"arrays",
	"strings",
	"hash-maps",
	"linked-lists",
	"stacks-queues",
	"trees",
	"tries",
	"heaps",
	"matrices",
	"database",
	"backtracking",
	"graphs",
	"binary-search",
	"dynamic-programming",
	"greedy",
	"sliding-window",
	"sorting",
	"intervals",
	"prefix-sum",
	"math",
	"streams-io",
	"design",
}

// SessionRootCategories is SESSION_ROOT_CATEGORIES: COURSE_GROUP_ORDER ids
// with no incoming CATEGORY_UNLOCK_EDGES — cold-start entry points.
var SessionRootCategories = []string{
	"arrays",
	"matrices",
	"database",
	"graphs",
	"prefix-sum",
	"math",
	"streams-io",
}
