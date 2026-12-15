package learning

import (
	"strings"
	"testing"
)

// The editor limits tags by characters; counting bytes here rejected a short
// non-ASCII tag and wedged the learner's tag sync.
func TestProblemTagLengthCountsCharactersNotBytes(t *testing.T) {
	arabic := "مراجعة قبل المقابلة" // 19 characters, 36 bytes
	rows, err := normalizeProblemTagRows([]ProblemTagDTO{{ItemID: "two-sum", Tags: []string{arabic}}})
	if err != nil || len(rows) != 1 || rows[0].Tags[0] != arabic {
		t.Fatalf("rows=%+v err=%v", rows, err)
	}
	tooLong := strings.Repeat("ب", maxProblemTagLength+1)
	if _, err := normalizeProblemTagRows([]ProblemTagDTO{{ItemID: "two-sum", Tags: []string{tooLong}}}); err == nil {
		t.Fatal("a tag over the character limit must still be rejected")
	}
}
