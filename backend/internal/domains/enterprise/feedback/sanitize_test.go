package feedback

import (
	"encoding/json"
	"strings"
	"testing"
	"unicode/utf8"
)

func TestNormalizeAllowsEmptyMessage(t *testing.T) {
	out, err := normalize(SubmitInput{Kind: "bug", Route: "workspace", PageTitle: "Two Sum"})
	if err != nil {
		t.Fatalf("normalize: %v", err)
	}
	if out.Message != "" {
		t.Fatalf("message=%q want empty", out.Message)
	}
	if out.Subject != "Two Sum" {
		t.Fatalf("subject=%q want page title fallback", out.Subject)
	}
}

func TestNormalizeAllowsShortMessage(t *testing.T) {
	out, err := normalize(SubmitInput{Kind: "bug", Message: "no"})
	if err != nil {
		t.Fatalf("normalize: %v", err)
	}
	if out.Message != "no" {
		t.Fatalf("message=%q want no", out.Message)
	}
	if out.Subject != "no" {
		t.Fatalf("subject=%q want the short message", out.Subject)
	}
}

func TestNormalizeDefaultsKindAndDerivesSubject(t *testing.T) {
	out, err := normalize(SubmitInput{Message: "The run button does nothing. It just spins forever."})
	if err != nil {
		t.Fatalf("normalize: %v", err)
	}
	if out.Kind != "idea" {
		t.Fatalf("kind=%q want idea", out.Kind)
	}
	if out.Subject != "The run button does nothing" {
		t.Fatalf("subject=%q want the first sentence", out.Subject)
	}
}

func TestNormalizeDropsSeverityForNonBugs(t *testing.T) {
	out, err := normalize(SubmitInput{Kind: "praise", Severity: "critical", Message: "Love the dojo"})
	if err != nil {
		t.Fatalf("normalize: %v", err)
	}
	if out.Severity != "" {
		t.Fatalf("severity=%q want cleared for a non-bug", out.Severity)
	}
}

func TestNormalizeRequiresEmailForContactConsent(t *testing.T) {
	out, err := normalize(SubmitInput{Kind: "bug", Message: "Editor crashes", AllowContact: true})
	if err != nil {
		t.Fatalf("normalize: %v", err)
	}
	if out.AllowContact {
		t.Fatal("consent must not survive without a reachable address")
	}
}

func TestNormalizeRejectsInvalidEmail(t *testing.T) {
	_, err := normalize(SubmitInput{Kind: "bug", Message: "Editor crashes", ContactEmail: "not-an-email"})
	if err == nil {
		t.Fatal("want error for an unparseable contact email")
	}
}

func TestNormalizeFallsBackToPadForUnknownApp(t *testing.T) {
	out, err := normalize(SubmitInput{Kind: "bug", Message: "Editor crashes", App: "evil-app"})
	if err != nil {
		t.Fatalf("normalize: %v", err)
	}
	if out.App != "pad" {
		t.Fatalf("app=%q want pad", out.App)
	}
}

func TestNormalizeStripsControlCharacters(t *testing.T) {
	out, err := normalize(SubmitInput{Kind: "bug", Message: "crash\x00 after\x07 save\nsecond line"})
	if err != nil {
		t.Fatalf("normalize: %v", err)
	}
	if strings.ContainsAny(out.Message, "\x00\x07") {
		t.Fatalf("message=%q still contains control bytes", out.Message)
	}
	if !strings.Contains(out.Message, "\nsecond line") {
		t.Fatalf("message=%q dropped the newline it should keep", out.Message)
	}
}

func TestClipPreservesUTF8Boundaries(t *testing.T) {
	got := clip(strings.Repeat("é", 200), 10)
	if utf8.RuneCountInString(got) != 10 {
		t.Fatalf("runes=%d want 10", utf8.RuneCountInString(got))
	}
	if !utf8.ValidString(got) {
		t.Fatalf("clip produced invalid UTF-8: %q", got)
	}
}

func TestNormalizeContextRejectsOversizeEnvelope(t *testing.T) {
	blob, _ := json.Marshal(map[string]string{"pad": strings.Repeat("x", maxContextBytes)})
	if _, err := normalizeContext(blob); err == nil {
		t.Fatal("want error for an oversize diagnostics envelope")
	}
}

func TestNormalizeContextDegradesNonObjectsToEmpty(t *testing.T) {
	for _, raw := range []string{"", "null", "[1,2,3]", "\"nope\"", "{oops"} {
		got, err := normalizeContext(json.RawMessage(raw))
		if err != nil {
			t.Fatalf("normalizeContext(%q): %v", raw, err)
		}
		if string(got) != "{}" {
			t.Fatalf("normalizeContext(%q)=%s want {}", raw, got)
		}
	}
}

func TestNormalizeRejectsOutOfRangeRating(t *testing.T) {
	nine := 9
	if _, err := normalize(SubmitInput{Kind: "praise", Message: "Great app", Rating: &nine}); err == nil {
		t.Fatal("want error for a rating outside 1..5")
	}
}

func TestNewReferenceIsReadableAndUnambiguous(t *testing.T) {
	ref := newReference()
	if !strings.HasPrefix(ref, "FB-") || len(ref) != 9 {
		t.Fatalf("reference=%q want FB- plus 6 characters", ref)
	}
	for _, r := range ref[3:] {
		if !strings.ContainsRune(referenceAlphabet, r) {
			t.Fatalf("reference=%q contains an ambiguous character %q", ref, r)
		}
	}
}
