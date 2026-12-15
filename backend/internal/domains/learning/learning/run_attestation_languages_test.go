package learning

// Pins the runner language accept-list to the set the trusted judge signs.
//
// The list is a cross-repo coupling with linear-learn's judge bundle
// (server/judge/generated/judge-bundle.json). Widening it here without widening
// the bundle mints challenges no judge can redeem; narrowing the bundle without
// narrowing this leaves a claim shape the API still accepts. Either direction
// starts by editing this test on purpose.

import "testing"

func TestCertifiedRunnerLanguages(t *testing.T) {
	for _, language := range []string{"go", "java", "python"} {
		if !validRunnerLanguage(language) {
			t.Errorf("%q is in the judge bundle and must be accepted", language)
		}
	}
	// These were accepted before the bundle was checked. No judge signs a
	// result in any of them, so every one was a challenge minted to be wasted.
	for _, language := range []string{"javascript", "typescript", "cpp", "rust"} {
		if validRunnerLanguage(language) {
			t.Errorf("%q is not certified by the judge bundle and must be refused", language)
		}
	}
	for _, language := range []string{"", "GO", " go", "go\x00"} {
		if validRunnerLanguage(language) {
			t.Errorf("%q must be refused: the claim carries an exact lowercase language", language)
		}
	}
}
