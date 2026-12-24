package mail

import (
	"net/url"
	"os"
	"strings"
	"testing"
)

func practiceProblemSeedID(t *testing.T, rawURL string) string {
	t.Helper()
	parsed, err := url.Parse(rawURL)
	if err != nil {
		t.Fatalf("invalid practice URL %q: %v", rawURL, err)
	}
	if parsed.Scheme+"://"+parsed.Host != "https://learn-dev.linearbits.com" {
		t.Errorf("practice URL lost deploy origin: %s", rawURL)
	}
	switch parsed.Path {
	case "/learn/memory/rooms":
		if id, ok := strings.CutPrefix(parsed.Fragment, "p/"); ok && id != "" {
			if id == "trie-methods-core" {
				return "trie"
			}
			return id
		}
	case "/learn/studio":
		if id := parsed.Query().Get("item"); id != "" && parsed.Query().Get("focus") == "problem" {
			return id
		}
	}
	t.Fatalf("unexpected canonical practice URL: %s", rawURL)
	return ""
}

func TestPracticeSuggestionsUseCanonicalProblemsAndDeployOrigin(t *testing.T) {
	seed, err := os.ReadFile("../../db/seeds/content_seed.sql")
	if err != nil {
		t.Fatal(err)
	}
	problems := StarterPracticeProblems("https://learn-dev.linearbits.com/path")
	if len(problems) != 3 {
		t.Fatalf("got %d suggestions", len(problems))
	}
	for _, p := range problems {
		id := practiceProblemSeedID(t, p.URL)
		if !strings.Contains(string(seed), "('"+id+"', '"+p.Title+"', '"+p.Difficulty+"'") {
			t.Errorf("suggestion does not match canonical seed: %s", p.Title)
		}
		if p.Summary == "" || p.InterviewFocus == "" {
			t.Error("missing problem details")
		}
	}
	parts, err := NewRenderer().RenderParts(TemplateNotification, NotificationData{Title: "Practice", Problems: problems})
	if err != nil {
		t.Fatal(err)
	}
	for _, p := range problems {
		if !strings.Contains(parts.Text, p.Title) || !strings.Contains(parts.Text, p.URL) {
			t.Errorf("text part lost problem or link: %s", p.Title)
		}
	}
	for _, base := range []string{"", "javascript:alert(1)", "https://user:pass@example.com"} {
		if PracticeSuggestionsText(base) != "" {
			t.Errorf("unsafe origin accepted: %s", base)
		}
	}
}

func TestPracticeTableEscapesContentAndRejectsScriptLinks(t *testing.T) {
	rendered := string(practiceTable([]PracticeProblem{{Title: "<script>alert(1)</script>", URL: "javascript:alert(1)"}}))
	if strings.Contains(rendered, "<script>") || strings.Contains(rendered, `href="javascript:`) {
		t.Fatal("unsafe practice markup")
	}
}
