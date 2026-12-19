package resumekit

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	openai "github.com/LinearBits/linear-bits/shared/llm"
)

func TestQuestionCountPhrase(t *testing.T) {
	t.Parallel()
	for count, want := range map[int]string{0: "6 to 8", -2: "6 to 8", 1: "exactly 3", 6: "exactly 6", 10: "exactly 10", 25: "exactly 10"} {
		if got := questionCountPhrase(count); got != want {
			t.Errorf("questionCountPhrase(%d) = %q, want %q", count, got, want)
		}
	}
}

// The mock interview picker's count reaches the AI prompt, and a provider
// that writes more questions than asked is cut back to the count.
func TestGenerateQuestionsWithAIHonoursCount(t *testing.T) {
	var prompt string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		raw, _ := io.ReadAll(r.Body)
		prompt = string(raw)
		items := make([]map[string]string, 0, 9)
		for i := range 9 {
			items = append(items, map[string]string{"category": "technical", "question": fmt.Sprintf("Question %d?", i+1)})
		}
		content, _ := json.Marshal(items)
		_ = json.NewEncoder(w).Encode(map[string]any{
			"choices": []map[string]any{{"message": map[string]string{"content": string(content)}}},
		})
	}))
	defer srv.Close()
	t.Setenv("OPENAI_BASE_URL", srv.URL)

	svc := NewQuestionService(openai.NewClientWithKey("sk-test"))
	questions, source, err := svc.GenerateQuestions(context.Background(), GenerateQuestionsRequest{
		Resume:   &ResumeMapping{},
		JobTitle: "Backend Engineer",
		Count:    5,
	})
	if err != nil {
		t.Fatal(err)
	}
	if source != "ai" || len(questions) != 5 {
		t.Fatalf("source=%q questions=%d, want ai and 5", source, len(questions))
	}
	if !strings.Contains(prompt, "Generate exactly 5 tailored interview questions") {
		t.Fatalf("prompt does not ask for 5 questions: %s", prompt)
	}
}

func TestGenerateTailoredFallbackPadsSparseResumeToCount(t *testing.T) {
	t.Parallel()
	svc := NewTemplateQuestionService()
	questions, source, err := svc.GenerateQuestions(context.Background(), GenerateQuestionsRequest{
		Resume:   &ResumeMapping{Headline: "Backend Engineer"},
		JobTitle: "Senior Backend Engineer",
		Count:    6,
	})
	if err != nil {
		t.Fatal(err)
	}
	if source != "template" || len(questions) < 6 {
		t.Fatalf("source=%q questions=%d, want template and >= 6", source, len(questions))
	}
	seen := make(map[string]struct{}, len(questions))
	for _, q := range questions {
		key := strings.ToLower(strings.TrimSpace(q.Question))
		if _, dup := seen[key]; dup {
			t.Fatalf("duplicate fallback question: %q", q.Question)
		}
		seen[key] = struct{}{}
	}
}
