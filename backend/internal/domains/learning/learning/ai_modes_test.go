package learning

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

var newLearnerAIModes = []struct {
	mode     string
	guidance string
}{
	{"concept_explanation", "restate the rule"},
	{"worked_example", "explicit state changes"},
	{"invariant_check", "initialization"},
	{"edge_case_probe", "boundary cases"},
	{"complexity_coach", "time and space costs"},
	{"approach_compare", "two conceptual approaches"},
	{"debug_strategy", "first divergent state"},
	{"recall_drill", "wait for an attempt"},
	{"teach_back", "do not claim to assess"},
	{"study_plan", "later review"},
}

func TestNewLearnerAIModesUsePublishedGroundingAndDistinctPolicies(t *testing.T) {
	provider := &learningAIProviderStub{}
	handler := newAIEnabledHandler(&coachingTestStore{}, coachingTestAuth{profile: &identitykit.Profile{
		ID: "learner-1", IsAnonymous: false,
	}})
	handler.aiGrounding = &learningAIGroundingStub{item: publishedAIGroundingItem(&content.ContentItem{
		ID: "two-sum", Title: "Two Sum", Kind: "problem",
		LearningObjectives: []string{"Explain the complement invariant."},
	})}
	handler.aiGateway = NewSafeLearningAIGateway(provider, 20)
	handler.SetAIItemGate(stubAIItemGate{locked: false})
	mux := http.NewServeMux()
	handler.Register(mux)

	for i, tc := range newLearnerAIModes {
		t.Run(tc.mode, func(t *testing.T) {
			body := fmt.Sprintf(`{"requestId":"mode-%d","optIn":true,"mode":%q,"itemId":"two-sum"}`, i, tc.mode)
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/learning/ai", strings.NewReader(body)))
			if rec.Code != http.StatusOK {
				t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
			}
			var response LearningAIResponse
			if err := json.NewDecoder(rec.Body).Decode(&response); err != nil {
				t.Fatal(err)
			}
			if response.Fallback || response.Mode != tc.mode || len(response.Citations) != 1 ||
				response.Citations[0].ID != "two-sum" || provider.last.Mode != tc.mode ||
				len(provider.last.Grounding) != 1 || provider.last.Grounding[0].ID != "two-sum" {
				t.Fatalf("response=%+v provider=%+v", response, provider.last)
			}
			if !strings.Contains(provider.last.SystemPolicy, tc.guidance) ||
				!strings.Contains(provider.last.SystemPolicy, "Never provide complete code or a full solution") ||
				!strings.Contains(provider.last.SystemPolicy, "Never publish, certify mastery, or grade high-stakes work") {
				t.Fatalf("mode %q received an incomplete policy: %q", tc.mode, provider.last.SystemPolicy)
			}
		})
	}
}

func TestNewLearnerAIModesWithholdCompleteSolutions(t *testing.T) {
	for _, tc := range newLearnerAIModes {
		t.Run(tc.mode, func(t *testing.T) {
			provider := &learningAIProviderStub{text: "Here is the full solution:\n```go\nfunc solve() {}\n```"}
			gateway := NewSafeLearningAIGateway(provider, 1)
			response, err := gateway.Generate(context.Background(), LearningAIRequest{
				RequestID: "request-1", OwnerID: "learner-1", OptIn: true,
				Mode: tc.mode, ItemID: "two-sum",
				Grounding: []LearningAICitation{{ID: "two-sum", Title: "Two Sum"}},
			})
			if err != nil {
				t.Fatal(err)
			}
			if !response.Fallback || response.FallbackReason != "solution_leakage" ||
				strings.Contains(response.Text, "func solve") {
				t.Fatalf("mode %q exposed solution: %+v", tc.mode, response)
			}
		})
	}
}
