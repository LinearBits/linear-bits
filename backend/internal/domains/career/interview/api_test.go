package interview

import (
	"net/http"
	"strings"
	"testing"
	"unicode/utf8"
)

func TestRegister(t *testing.T) {
	mux := http.NewServeMux()
	// This ensures the Handler struct implements the Register method and doesn't panic
	h := &Handler{}
	h.Register(mux)
}

func TestSanitizeInterviewTitleKeepsValidUTF8(t *testing.T) {
	title := strings.Repeat("a", maxInterviewTitle) + "é"
	got := sanitizeInterviewTitle(title)
	if !utf8.ValidString(got) {
		t.Fatalf("title cut mid-rune: %q", got[len(got)-4:])
	}
	if got != strings.Repeat("a", maxInterviewTitle) {
		t.Fatalf("unexpected clip: len %d", len(got))
	}
	if sanitizeInterviewTitle("Ахмед") != "Ахмед" {
		t.Fatal("short value must be unchanged")
	}
}

// The cap is 200 characters like every other interview field; clipping 200
// bytes cut a 100-character Japanese title to 66.
func TestSanitizeInterviewTitleCountsCharactersNotBytes(t *testing.T) {
	title := strings.Repeat("面", 100)
	if got := sanitizeInterviewTitle(title); got != title {
		t.Fatalf("title clipped to %d characters, want 100", utf8.RuneCountInString(got))
	}
	long := strings.Repeat("面", maxInterviewTitle+5)
	if got := utf8.RuneCountInString(sanitizeInterviewTitle(long)); got != maxInterviewTitle {
		t.Fatalf("long title kept %d characters, want %d", got, maxInterviewTitle)
	}
}

// The guest gate caps the display name at 40 characters; the server clipped 40
// bytes, so a Cyrillic or CJK name came back shorter than the gate allowed.
func TestClipRunesCountsCharactersNotBytes(t *testing.T) {
	name := strings.Repeat("Ж", 40)
	if got := clipRunes(name, 40); got != name {
		t.Fatalf("40-rune name clipped to %d runes", utf8.RuneCountInString(got))
	}
	if got := clipRunes(name+"Ж", 40); got != name {
		t.Fatalf("41-rune name clipped to %d runes", utf8.RuneCountInString(got))
	}
	if clipRunes("Ada", 40) != "Ada" {
		t.Fatal("short value must be unchanged")
	}
}
