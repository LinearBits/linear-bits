package resumekit

import (
	"slices"
	"strings"
	"testing"
)

func TestExtractRTFTextKeepsParagraphDefaultsOutOfText(t *testing.T) {
	rtf := `{\rtf1\ansi{\fonttbl\f0\fswiss Helvetica;}\pard\plain Jane Doe\par\pard\tx720\tabs Senior Engineer\par}`
	got := extractRTFText(rtf)
	for _, line := range strings.Split(got, "\n") {
		if strings.HasPrefix(line, "d ") || line == "d" || strings.HasPrefix(line, "s ") {
			t.Fatalf("control word residue in %q", got)
		}
	}
	if !strings.Contains(got, "Jane Doe") || !strings.Contains(got, "Senior Engineer") {
		t.Fatalf("text lost: %q", got)
	}
}

func TestParseSkillsDetectsSymbolSuffixedLanguages(t *testing.T) {
	skills := parseSkillsSection("", "Built trading engines in C++ and services in C#, plus Go.")
	for _, want := range []string{"C++", "C#"} {
		if !slices.Contains(skills, want) {
			t.Fatalf("skills %v missing %q", skills, want)
		}
	}
}
