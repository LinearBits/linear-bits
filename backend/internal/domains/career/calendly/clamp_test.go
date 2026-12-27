package calendly

import (
	"strings"
	"testing"
	"unicode/utf8"
)

func TestClampStrCountsCharactersNotBytes(t *testing.T) {
	arabic := strings.Repeat("م", 200)
	if got := clampStr(arabic, 200); got != arabic {
		t.Fatalf("200 Arabic characters were cut to %d", utf8.RuneCountInString(got))
	}
	if got := clampStr(arabic+"x", 200); got != arabic {
		t.Fatal("text over the limit was not cut to it")
	}
}
