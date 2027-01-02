package techskills

import (
	"regexp"
	"slices"
	"strings"
	"testing"
)

func TestSkillTokenBoundaries(t *testing.T) {
	t.Parallel()
	original := regexp.MustCompile(`(?i)[a-z0-9+#./-]+`)
	for _, text := range []string{
		"", "  • —— ", "C# + C++/CLI, .NET, node.js, /gRPC/, CI/CD and T-SQL.",
		"Kafka, ſcript, Go→Python, naïve, 中文Redis, Go_日本語", "abc\xffXYZ",
	} {
		got := slices.Collect(strings.FieldsFuncSeq(text, skillTokenSeparator))
		want := original.FindAllString(text, -1)
		if !slices.Equal(got, want) {
			t.Errorf("tokenizing %q gave %q, want %q", text, got, want)
		}
	}
}
