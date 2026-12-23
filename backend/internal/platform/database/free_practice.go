package database

import (
	"slices"
)

// CanonicalFreePracticeGuestTasteCount is how many leading curated Easy problems
// a signed-out visitor may practice in the Free Practice Plan (all 24).
const CanonicalFreePracticeGuestTasteCount = 24

var canonicalFreePracticeItemIDs = []string{
	"prep-arrays-two-sum",
	"valid-palindrome-core",
	"frequency-counts-core",
	"reverse-linked-list",
	"validate-parentheses-core",
	"tree-traversals",
	"binary-search",
	"climbing-stairs",
	"max-subarray-sum-k",
	"prep-arrays-max-profit-selling-stocks",
	"prep-strings-is-anagram",
	"linked-list-cycle",
	"prep-trees-get-height",
	"prep-trees-flip-tree",
	"prep-matrices-nearest-bikes",
	"prep-arrays-merge-two-sorted-arrays",
	"imp-32-generate-binary-strings",
	"imp-0-04-graph-traversal",
	"imp-0-05-has-path-from-source-to-destination",
	"insertion-sort",
	"prep-intervals-schedule-meetings",
	"prep-math-add-binary",
	"prep-streams-io-check-palindrome-in-stream",
	"prep-design-design-parking-system",
}

// CanonicalFreePracticeItemIDs returns the ordered, frozen Free launch
// manifest. Callers receive a clone so no API surface can mutate readiness's
// source of truth.
func CanonicalFreePracticeItemIDs() []string {
	return slices.Clone(canonicalFreePracticeItemIDs)
}

var canonicalFreePracticeCourseIDs = []string{
	"arrays", "backtracking", "binary-search", "design",
	"dynamic-programming", "graphs", "hash-maps",
	"intervals", "linked-lists", "math", "matrices",
	"sorting", "stacks-queues", "streams-io", "strings",
	"trees",
}

type FreePracticeContractStatus struct {
	TemplatePublished bool     `json:"templatePublished"`
	ConfigCurrent     bool     `json:"configCurrent"`
	ItemCount         int      `json:"itemCount"`
	UniqueCount       int      `json:"uniqueCount"`
	PublishedCount    int      `json:"publishedCount"`
	ItemIDs           []string `json:"itemIds"`
	CourseIDs         []string `json:"courseIds"`
	Current           bool     `json:"current"`
}

func freePracticeContractCurrent(status FreePracticeContractStatus) bool {
	return status.TemplatePublished && status.ConfigCurrent &&
		status.ItemCount == len(canonicalFreePracticeItemIDs) &&
		status.UniqueCount == len(canonicalFreePracticeItemIDs) &&
		status.PublishedCount == len(canonicalFreePracticeItemIDs) &&
		slices.Equal(status.ItemIDs, canonicalFreePracticeItemIDs) &&
		slices.Equal(status.CourseIDs, canonicalFreePracticeCourseIDs)
}

// EvaluateFreePracticeContract sets Current based on the frozen Free Practice
// launch manifest.
func EvaluateFreePracticeContract(status FreePracticeContractStatus) FreePracticeContractStatus {
	status.Current = freePracticeContractCurrent(status)
	return status
}
