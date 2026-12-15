package credential

import "testing"

// An operator searching "50%_off" or "_" matched unrelated credentials: the
// text went into LIKE with its wildcards live.
func TestAdminCredentialSearchPatternMatchesWildcardsLiterally(t *testing.T) {
	for raw, want := range map[string]string{
		"":          "%%",
		" Alice ":   "%alice%",
		"50%_off":   `%50\%\_off%`,
		"_":         `%\_%`,
		`back\path`: `%back\\path%`,
	} {
		if got := adminCredentialSearchPattern(raw); got != want {
			t.Errorf("adminCredentialSearchPattern(%q) = %q, want %q", raw, got, want)
		}
	}
}
