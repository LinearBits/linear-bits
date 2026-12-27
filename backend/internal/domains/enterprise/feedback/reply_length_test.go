package feedback

import (
	"strings"
	"testing"
	"unicode/utf8"
)

// The reply box allows 8000 characters; a byte cut dropped the end of a
// non-ASCII reply that fit.
func TestNormalizeReplyBodyCountsCharacters(t *testing.T) {
	arabic := strings.Repeat("ب", 5000) // 5000 characters, 10000 bytes
	body, ok := normalizeReplyBody(arabic)
	if !ok || body != arabic {
		t.Fatalf("ok=%v kept=%d chars", ok, utf8.RuneCountInString(body))
	}
	if _, ok := normalizeReplyBody(strings.Repeat("ب", maxReplyLen+5)); ok {
		t.Fatal("an over-long reply was accepted, so it would be emailed without its end")
	}
}
