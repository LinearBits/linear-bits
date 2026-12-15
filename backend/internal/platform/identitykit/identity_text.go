package identitykit

import (
	"strings"
	"unicode"
)

// The text a person chooses to be known by. profiles.display_name and
// profiles.avatar_seed have no length limit in the database, and both are shown
// to every visitor of a public page (orbit comments, leaderboards, interview
// rooms) and interpolated into mail, so the size has to be bounded wherever one
// is written. These are the only functions that decide what a stored name or
// seed looks like; the write paths and the public reads all go through them.
const (
	// MaxDisplayNameRunes is how long a display name may be, in characters.
	MaxDisplayNameRunes = 80
	// MaxAvatarSeedRunes is how long an avatar seed may be. Seeds are short cast
	// ids or the 32-character hashes that predate them.
	MaxAvatarSeedRunes = 64
)

// NormalizeDisplayName makes a name safe to store and to show: control
// characters (newlines, NULs, escapes) and invisible format characters
// (zero-width space, BOM) are dropped, surrounding space is
// trimmed, and the rest is clipped to MaxDisplayNameRunes characters. It never
// rejects anything, so it also reads old rows that were stored without a limit.
func NormalizeDisplayName(name string) string {
	return normalizeIdentityText(name, MaxDisplayNameRunes)
}

// NormalizeAvatarSeed is NormalizeDisplayName for the avatar seed.
func NormalizeAvatarSeed(seed string) string {
	return normalizeIdentityText(seed, MaxAvatarSeedRunes)
}

// bidiControl reports the explicit embedding, override and isolate controls.
// Inside a name they reorder whatever another member's page renders after it
// ("Ada\u202Enimda" reads as "Adaadmin"), so a public name never keeps one.
// Zero-width joiners stay: emoji sequences are built from them.
func bidiControl(r rune) bool {
	return (r >= '\u202A' && r <= '\u202E') || (r >= '\u2066' && r <= '\u2069')
}

// invisibleFormat reports a format character (Unicode Cf) that renders as
// nothing, so "Admin\u200B" looks exactly like "Admin" while comparing unequal.
// The joiners scripts and emoji need stay: ZWNJ, ZWJ and the tag characters
// of subdivision flags.
func invisibleFormat(r rune) bool {
	if !unicode.Is(unicode.Cf, r) {
		return false
	}
	return r != '\u200C' && r != '\u200D' && (r < 0xE0020 || r > 0xE007F)
}

func normalizeIdentityText(s string, maxRunes int) string {
	s = strings.TrimSpace(strings.Map(func(r rune) rune {
		if unicode.IsControl(r) || bidiControl(r) || invisibleFormat(r) {
			return -1
		}
		return r
	}, s))
	if len(s) <= maxRunes {
		return s
	}
	count := 0
	for i := range s {
		if count == maxRunes {
			// The cut can leave the space that separated two words.
			return strings.TrimSpace(s[:i])
		}
		count++
	}
	return s
}
