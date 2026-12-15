package learning

import (
	"slices"
	"testing"
)

func TestMergeKeepingLockedRowsHonorsCapAndKeepsLockedRows(t *testing.T) {
	id := func(s string) string { return s }
	locked := map[string]bool{"paid-1": true, "paid-2": true, "paid-new": true}
	got := mergeKeepingLockedRows(
		[]string{"a", "paid-new", "b", "a", "c", "d"},
		[]string{"paid-1", "x", "paid-2"},
		id, locked, 4,
	)
	want := []string{"a", "b", "paid-1", "paid-2"}
	if !slices.Equal(got, want) {
		t.Fatalf("merged = %v, want %v", got, want)
	}
}
