package textutil

// ClipRunes truncates s to at most maxRunes Unicode code points without
// splitting a multi-byte rune. Alias for TruncateRunes.
func ClipRunes(s string, maxRunes int) string {
	return TruncateRunes(s, maxRunes)
}
