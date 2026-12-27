package http

import (
	"strings"
	"testing"
	"unicode/utf8"
)

func TestLongFilenamesKeepTheirExtension(t *testing.T) {
	for _, stem := range []string{strings.Repeat("a", 300), strings.Repeat("م", 200)} {
		got := SafeFilenameForPath(stem + ".pdf")
		if !strings.HasSuffix(got, ".pdf") || len(got) > maxFilenameBytes || !utf8.ValidString(got) {
			t.Fatalf("clipped name = %q (%d bytes)", got, len(got))
		}
	}
	if got := SanitizeContentDispositionFilename(strings.Repeat("b", 300) + ".png"); !strings.HasSuffix(got, ".png") || len(got) != maxFilenameBytes {
		t.Fatalf("header name = %q", got)
	}
	if got := SafeFilenameForPath("x." + strings.Repeat("e", 300)); len(got) != maxFilenameBytes {
		t.Fatalf("name without a usable extension = %d bytes", len(got))
	}
}
