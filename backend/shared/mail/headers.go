package mail

import "strings"

// OneLineHeader collapses CR, LF, and other ASCII control characters to spaces
// so an untrusted subject or display name cannot inject extra mail headers.
func OneLineHeader(s string) string {
	return strings.Join(strings.Fields(strings.Map(func(r rune) rune {
		if r < 0x20 || r == 0x7f {
			return ' '
		}
		return r
	}, s)), " ")
}
