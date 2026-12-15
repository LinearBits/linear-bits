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
	body, _ = normalizeReplyBody(strings.Repeat("ب", maxReplyLen+5))
	if utf8.RuneCountInString(body) != maxReplyLen {
		t.Fatalf("over-long reply kept %d chars", utf8.RuneCountInString(body))
	}
}
