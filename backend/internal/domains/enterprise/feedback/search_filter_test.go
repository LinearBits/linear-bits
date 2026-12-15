package feedback

import "testing"

// TestBuildWhereEscapesLikeWildcards: the search binds into an ILIKE pattern,
// so an unescaped % or _ in the operator's query matched every row (or any
// character) instead of itself.
func TestBuildWhereEscapesLikeWildcards(t *testing.T) {
	cases := map[string]string{
		"boom":      "boom",
		"100%":      `100\%`,
		"two_sum":   `two\_sum`,
		`C:\temp`:   `C:\\temp`,
		`50%_off\\`: `50\%\_off\\\\`,
	}
	for in, want := range cases {
		_, args := buildWhere(ListFilter{Search: in})
		if len(args) != 1 || args[0] != want {
			t.Fatalf("search %q bound %v, want [%s]", in, args, want)
		}
	}
}
