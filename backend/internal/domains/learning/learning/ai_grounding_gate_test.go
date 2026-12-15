package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// The gate is wired from internal/app with the content handler, so the two
// signatures must stay identical.
var _ LearningAIItemGate = (*content.Handler)(nil)

type stubAIItemGate struct{ locked bool }

func (g stubAIItemGate) ItemLockedForProfile(
	context.Context,
	*identitykit.Profile,
	*content.ContentItem,
) bool {
	return g.locked
}

func (g stubAIItemGate) ItemsLockedForProfile(
	_ context.Context, _ *identitykit.Profile, kinds map[string]string,
) map[string]bool {
	out := make(map[string]bool, len(kinds))
	for id := range kinds {
		out[id] = g.locked
	}
	return out
}

func learningAIRequest(body string) *http.Request {
	return httptest.NewRequest(http.MethodPost, "/api/learning/ai", strings.NewReader(body))
}

func TestLearningAIRefusesPaywalledItem(t *testing.T) {
	provider := &learningAIProviderStub{}
	grounding := &learningAIGroundingStub{item: publishedAIGroundingItem(&content.ContentItem{
		ID: "premium-lesson", Title: "Premium Lesson",
		LessonBody: json.RawMessage(`{"sections":[{"body":"the paid explanation"}]}`),
	})}
	handler := newAIEnabledHandler(&coachingTestStore{}, coachingTestAuth{profile: &identitykit.Profile{
		ID: "free-learner", IsAnonymous: false,
	}})
	handler.aiGrounding = grounding
	handler.aiGateway = NewSafeLearningAIGateway(provider, 3)
	handler.SetAIItemGate(stubAIItemGate{locked: true})
	mux := http.NewServeMux()
	handler.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, learningAIRequest(`{
		"requestId":"request-1","optIn":true,"mode":"quiz_me","itemId":"premium-lesson"
	}`))
	if rec.Code != http.StatusPaymentRequired {
		t.Fatalf("locked item grounded the model: status=%d body=%s", rec.Code, rec.Body.String())
	}
	if provider.calls != 0 {
		t.Fatalf("locked lesson body reached the provider: calls=%d", provider.calls)
	}
}

func TestLearningAIGroundsUnlockedItem(t *testing.T) {
	provider := &learningAIProviderStub{}
	handler := newAIEnabledHandler(&coachingTestStore{}, coachingTestAuth{profile: &identitykit.Profile{
		ID: "subscriber", IsAnonymous: false,
	}})
	handler.aiGrounding = &learningAIGroundingStub{item: publishedAIGroundingItem(&content.ContentItem{
		ID: "premium-lesson", Title: "Premium Lesson",
	})}
	handler.aiGateway = NewSafeLearningAIGateway(provider, 3)
	handler.SetAIItemGate(stubAIItemGate{locked: false})
	mux := http.NewServeMux()
	handler.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, learningAIRequest(`{
		"requestId":"request-1","optIn":true,"mode":"quiz_me","itemId":"premium-lesson"
	}`))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if provider.calls != 1 {
		t.Fatalf("unlocked item did not reach the provider: calls=%d", provider.calls)
	}
}

func TestLearningAIGroundingStripsAnswerKeys(t *testing.T) {
	provider := &learningAIProviderStub{}
	handler := newAIEnabledHandler(&coachingTestStore{}, coachingTestAuth{profile: &identitykit.Profile{
		ID: "learner-1", IsAnonymous: false,
	}})
	handler.aiGrounding = &learningAIGroundingStub{item: publishedAIGroundingItem(&content.ContentItem{
		ID: "checkpoint-1", Title: "Checkpoint",
		LessonBody: json.RawMessage(`{
			"checkpoint": {
				"passPct": 80,
				"questions": [{
					"id": "q1",
					"prompt": "Which lookup is O(1)?",
					"choices": [
						{"id": "a", "label": "hash map", "isCorrect": true},
						{"id": "b", "label": "linked list", "correct": false}
					],
					"explanation": "Hash maps average O(1).",
					"expectedOutput": "[0,1]",
					"correct_answer": "a",
					"choicesCorrect": ["a"],
					"solution": "return [i, j]",
					"testCases": [{"stdin": "1 2", "stdout": "3"}],
					"hiddenTests": [{"stdin": "secret", "assertions": ["eq"]}],
					"assertions": ["len == 2"]
				}]
			},
			"answerKey": {"q1": "a"},
			"officialSolution": "use a map"
		}`),
	})}
	handler.aiGateway = NewSafeLearningAIGateway(provider, 3)
	// Grounding requires a paywall gate; these cases exercise grounding, not the paywall.
	handler.SetAIItemGate(stubAIItemGate{locked: false})
	mux := http.NewServeMux()
	handler.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, learningAIRequest(`{
		"requestId":"request-1","optIn":true,"mode":"quiz_me","itemId":"checkpoint-1"
	}`))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(provider.last.Grounding) == 0 {
		t.Fatalf("grounding missing: %+v", provider.last)
	}
	text := provider.last.Grounding[0].Text
	for _, leaked := range []string{
		"isCorrect", "answerKey", `"correct"`, "solution", "explanation",
		"expectedOutput", "correct_answer", "choicesCorrect",
		"testCases", "hiddenTests", "assertions", "stdin", "stdout",
	} {
		if strings.Contains(text, leaked) {
			t.Fatalf("answer key %q survived into grounding: %s", leaked, text)
		}
	}
	// The prompt and the choice labels are what makes the grounding useful; only
	// the key itself is redacted.
	if !strings.Contains(text, "Which lookup is O(1)?") || !strings.Contains(text, "hash map") {
		t.Fatalf("redaction removed the question text: %s", text)
	}
}

// The paywall gate was wired into the handler but never into internal/app, so
// the guard was nil in production and grounded free learners on locked bodies
// for as long as it shipped. A nil gate must now refuse grounding outright,
// which is what keeps a future missed wiring from reopening the hole silently.
func TestLearningAIWithoutItemGateRefusesGrounding(t *testing.T) {
	provider := &learningAIProviderStub{}
	handler := newAIEnabledHandler(&coachingTestStore{}, coachingTestAuth{profile: &identitykit.Profile{
		ID: "free-learner", IsAnonymous: false,
	}})
	handler.aiGrounding = &learningAIGroundingStub{item: publishedAIGroundingItem(&content.ContentItem{
		ID: "premium-lesson", Title: "Premium Lesson",
		LessonBody: json.RawMessage(`{"sections":[{"body":"the paid explanation"}]}`),
	})}
	handler.aiGateway = NewSafeLearningAIGateway(provider, 3)
	// Deliberately no SetAIItemGate.
	mux := http.NewServeMux()
	handler.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, learningAIRequest(`{
		"requestId":"request-1","optIn":true,"mode":"quiz_me","itemId":"premium-lesson"
	}`))
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("nil gate must refuse grounding: status=%d body=%s", rec.Code, rec.Body.String())
	}
	if provider.calls != 0 {
		t.Fatalf("locked body reached the provider through an unwired gate: calls=%d", provider.calls)
	}
}
