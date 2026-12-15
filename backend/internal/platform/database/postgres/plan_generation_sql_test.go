package postgres

import (
	"strings"
	"testing"
)

// Arcade and memory-house rows share problem_progress; left in, they filled the
// 4000-row session read and pushed real problems out as unattempted.
func TestSessionProgressSkipsNonCatalogNamespacesBeforeTheLimit(t *testing.T) {
	limit := strings.Index(listSessionProblemProgress, "limit 4000")
	for _, required := range []string{
		"problem_id not like 'dojo:%'",
		"problem_id not like 'memory-house:%'",
	} {
		at := strings.Index(listSessionProblemProgress, required)
		if at < 0 || limit < 0 || at > limit {
			t.Fatalf("session progress read must filter %q before its limit: %s", required, listSessionProblemProgress)
		}
	}
}
