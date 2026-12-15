package admin

import "testing"

func TestLikeContainsTakesTheSearchLiterally(t *testing.T) {
	for in, want := range map[string]string{
		"john_doe":  `%john\_doe%`,
		"50%":       `%50\%%`,
		`back\path`: `%back\\path%`,
		"plain":     "%plain%",
	} {
		if got := likeContains(in); got != want {
			t.Errorf("likeContains(%q) = %q, want %q", in, got, want)
		}
	}
}
