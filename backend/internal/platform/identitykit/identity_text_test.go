package identitykit

import (
	"strings"
	"testing"
	"unicode/utf8"
)

func TestNormalizeDisplayName(t *testing.T) {
	t.Parallel()
	tests := []struct{ name, in, want string }{
		{"plain", "Ada Lovelace", "Ada Lovelace"},
		{"padding", "  Ada  ", "Ada"},
		{"empty stays empty", "", ""},
		{"only padding", " \t\n ", ""},
		{"NUL, newline, tab and escape are dropped", "Ada\x00 Love\nlace\t\x1b[31m", "Ada Lovelace[31m"},
		{"DEL and the C1 range are dropped", "A\x7fd\u0085a\u009f", "Ada"},
		{"padding left by a dropped character is trimmed too", "\x00 Ada \x00", "Ada"},
		{"letters outside ASCII are kept", "Zoë Müller 田中", "Zoë Müller 田中"},
		{"emoji joined with a zero-width joiner are kept", "👩‍💻 Ada", "👩‍💻 Ada"},
		{"bidi overrides and isolates are dropped", "Ada\u202Enimda\u2066x\u2069", "Adanimdax"},
		{"invalid UTF-8 is replaced, never stored", "Ada\xff", "Ada�"},
		{"invisible format characters are dropped", "\uFEFFAdmin\u200B\u2060\u00AD\u200E", "Admin"},
		{"script joiners and flag tags are kept", "می\u200Cخواهم 🏴\U000E0067\U000E0062\U000E007F", "می\u200Cخواهم 🏴\U000E0067\U000E0062\U000E007F"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			if got := NormalizeDisplayName(tc.in); got != tc.want {
				t.Fatalf("NormalizeDisplayName(%q) = %q, want %q", tc.in, got, tc.want)
			}
		})
	}
}

func TestNormalizeDisplayNameClipsToWholeCharacters(t *testing.T) {
	t.Parallel()
	exact := strings.Repeat("é", MaxDisplayNameRunes)
	if got := NormalizeDisplayName(exact); got != exact {
		t.Fatalf("a name of exactly %d characters changed: %d runes", MaxDisplayNameRunes, utf8.RuneCountInString(got))
	}
	long := NormalizeDisplayName(strings.Repeat("é", MaxDisplayNameRunes+50))
	if utf8.RuneCountInString(long) != MaxDisplayNameRunes || !utf8.ValidString(long) {
		t.Fatalf("clipped name has %d runes (valid=%v), want %d whole characters",
			utf8.RuneCountInString(long), utf8.ValidString(long), MaxDisplayNameRunes)
	}
	// The cut can land on the space between two words; it must not be kept.
	spaced := strings.Repeat("a", MaxDisplayNameRunes-1) + " tail"
	if got := NormalizeDisplayName(spaced); got != strings.Repeat("a", MaxDisplayNameRunes-1) {
		t.Fatalf("a clipped name kept trailing space: %q", got)
	}
	if got := NormalizeDisplayName(strings.Repeat("N", 5<<20)); utf8.RuneCountInString(got) != MaxDisplayNameRunes {
		t.Fatalf("a 5 MB name came back with %d runes", utf8.RuneCountInString(got))
	}
}

func TestNormalizeAvatarSeed(t *testing.T) {
	t.Parallel()
	for _, seed := range []string{"buffer", "carry-the-one", "0123456789abcdef0123456789abcdef"} {
		if got := NormalizeAvatarSeed(seed); got != seed {
			t.Fatalf("a real seed changed: %q -> %q", seed, got)
		}
	}
	if got := NormalizeAvatarSeed(" cache\n"); got != "cache" {
		t.Fatalf("NormalizeAvatarSeed trimmed to %q", got)
	}
	if got := NormalizeAvatarSeed(strings.Repeat("s", 10_000)); utf8.RuneCountInString(got) != MaxAvatarSeedRunes {
		t.Fatalf("a long seed came back with %d runes, want %d", utf8.RuneCountInString(got), MaxAvatarSeedRunes)
	}
}
