package profile

import (
	"strings"
	"testing"
	"unicode/utf8"
)

// The closure reason lands in a text column, which refuses NUL and invalid
// UTF-8; either one lost the erasure's audit row.
func TestClipKeepsTheClosureReasonStorable(t *testing.T) {
	t.Parallel()
	if got := clip(" moving\x00 on ", 500); got != "moving on" {
		t.Fatalf("clip NUL = %q", got)
	}
	long := strings.Repeat("é", 300)
	got := clip(long, 501)
	if !utf8.ValidString(got) || len(got) > 501 {
		t.Fatalf("clip cut mid-rune: len=%d valid=%v", len(got), utf8.ValidString(got))
	}
}
