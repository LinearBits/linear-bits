package feedback

import (
	"encoding/base64"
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

func TestImageDimensionsWebP(t *testing.T) {
	mustB64 := func(s string) []byte {
		b, err := base64.StdEncoding.DecodeString(s)
		if err != nil {
			t.Fatal(err)
		}
		return b
	}
	cases := []struct {
		name   string
		data   []byte
		width  int
		height int
		ok     bool
	}{
		{"vp8 lossy", mustB64("UklGRmoAAABXRUJQVlA4IF4AAABQBQCdASp4AFAAPtFosFMoJiSioMgBABoJaQDTjoAACWRdTfRtQ5xlAPdTfxL1CDSqLgAA+47/1qZGPoxf8UApHDR6LFBI5Pmd1khZhl0iXko0vFibZMQI+k8AAAAA"), 120, 80, true},
		{"vp8l lossless", mustB64("UklGRiQAAABXRUJQVlA4TBcAAAAvX8ARAAdQvCIXpf8BICH8v69E9D/1AgA="), 96, 72, true},
		{"vp8x extended", mustB64("UklGRpoAAABXRUJQVlA4WAoAAAAQAAAAgQAARQAAQUxQSBEAAAABB1DAiAgDkBD+75ci+p+SAgBWUDggYgAAANAFAJ0BKoIARgA+0WiwUygmJKKgyAEAGglpChbH0RAAAlkXU30bUOcchF5YB7qjs1OLtY5xcAAA/qCv/G83mta3/tswfQW/+UBQKbPDmZ7NuZbDWfRGbabxLwLIMY6oAAAA"), 130, 70, true},
		{"invalid", []byte("not-a-webp"), 0, 0, false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			w, h, ok := imageDimensions("image/webp", tc.data)
			if ok != tc.ok || w != tc.width || h != tc.height {
				t.Fatalf("got (%d, %d, %v), want (%d, %d, %v)", w, h, ok, tc.width, tc.height, tc.ok)
			}
		})
	}
}
