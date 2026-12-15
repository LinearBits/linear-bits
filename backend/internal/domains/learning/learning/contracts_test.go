package learning

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"
	"time"
)

func boolPtr(v bool) *bool { return &v }

func TestNormalizeLearningEventAttemptDropsUnknownPrivateFields(t *testing.T) {
	eventTime := time.Date(2026, 7, 23, 12, 0, 0, 0, time.UTC)
	raw := json.RawMessage(`{
		"learningEvent": {
			"contractVersion": 1,
			"eventId": "53ca6b6a-baaa-4c85-a79d-d7eadf1cc20a",
			"sessionId": "session-1",
			"occurredAt": "2026-07-23T12:00:00Z",
			"itemId": "two-sum",
			"skillIds": ["hash-map"],
			"source": "run",
			"contentVersion": "v3",
			"correct": true,
			"scorePct": 82.5,
			"durationMs": 1200,
			"recommendationId": "deterministic-v1:weak_skill:two-sum",
			"recommendationAction": "feedback",
			"recommendationFeedback": "helpful",
			"policyVersion": "events-v1",
			"sourceCode": "do not store",
			"reflectionText": "private"
		}
	}`)
	got, err := normalizeLearningEventAttempt(AttemptDTO{
		ID: "53ca6b6a-baaa-4c85-a79d-d7eadf1cc20a", ProblemID: "two-sum",
		Kind: "learning_event", Detail: raw, CreatedAt: eventTime,
	})
	if err != nil {
		t.Fatal(err)
	}
	serialized := string(got.Detail)
	if strings.Contains(serialized, "sourceCode") || strings.Contains(serialized, "reflectionText") {
		t.Fatalf("private fields survived canonicalization: %s", serialized)
	}
	if !got.Correct || got.DurationMs == nil || *got.DurationMs != 1200 {
		t.Fatalf("attempt fields were not derived from the event: %+v", got)
	}
	if !strings.Contains(serialized, `"recommendationFeedback":"helpful"`) {
		t.Fatalf("recommendation feedback was not preserved: %s", serialized)
	}
}

func TestNormalizeLearningEventAttemptRejectsIdentityMismatch(t *testing.T) {
	event := LearningEvent{
		ContractVersion: LearningContractVersion,
		EventID:         "event-a", SessionID: "session-a", OccurredAt: time.Now().UTC(),
		ItemID: "item-a", SkillIDs: []string{}, Source: "quiz",
		ContentVersion: "1", Correct: boolPtr(true), PolicyVersion: "events-v1",
	}
	detail, err := json.Marshal(learningEventDetail{LearningEvent: event})
	if err != nil {
		t.Fatal(err)
	}
	_, err = normalizeLearningEventAttempt(AttemptDTO{
		ID: "event-b", ProblemID: "item-a", Kind: "learning_event", Detail: detail,
	})
	if err == nil {
		t.Fatal("expected event id mismatch")
	}
}

func TestNormalizeLearningEventAttemptRejectsNonUUIDID(t *testing.T) {
	event := LearningEvent{
		ContractVersion: LearningContractVersion,
		EventID:         "not-a-uuid", SessionID: "session-a", OccurredAt: time.Now().UTC(),
		ItemID: "item-a", SkillIDs: []string{}, Source: "quiz",
		ContentVersion: "1", Correct: boolPtr(true), PolicyVersion: "events-v1",
	}
	detail, err := json.Marshal(learningEventDetail{LearningEvent: event})
	if err != nil {
		t.Fatal(err)
	}
	_, err = normalizeLearningEventAttempt(AttemptDTO{
		ID: "not-a-uuid", ProblemID: "item-a", Kind: "learning_event", Detail: detail,
	})
	if err == nil || !strings.Contains(err.Error(), "must be a UUID") {
		t.Fatalf("expected UUID validation error, got %v", err)
	}
}

func TestNormalizeLearningEventAttemptRequiresCorrect(t *testing.T) {
	event := LearningEvent{
		ContractVersion: LearningContractVersion,
		EventID:         "53ca6b6a-baaa-4c85-a79d-d7eadf1cc20a",
		SessionID:       "session-a", OccurredAt: time.Now().UTC(),
		ItemID: "item-a", SkillIDs: []string{}, Source: "quiz",
		ContentVersion: "1", PolicyVersion: "events-v1",
	}
	detail, err := json.Marshal(learningEventDetail{LearningEvent: event})
	if err != nil {
		t.Fatal(err)
	}
	_, err = normalizeLearningEventAttempt(AttemptDTO{
		ID: "53ca6b6a-baaa-4c85-a79d-d7eadf1cc20a", ProblemID: "item-a",
		Kind: "learning_event", Detail: detail,
	})
	if err == nil || !strings.Contains(err.Error(), "correct is required") {
		t.Fatalf("expected correct required error, got %v", err)
	}
}

func TestNormalizeLearningEventAttemptCapsFreeFormStrings(t *testing.T) {
	long := strings.Repeat("x", maxLearningEventStringLen+1)
	for _, mutate := range []func(*LearningEvent){
		func(e *LearningEvent) { e.SessionID = long },
		func(e *LearningEvent) { e.ContentVersion = long },
		func(e *LearningEvent) { e.PolicyVersion = long },
		func(e *LearningEvent) { e.RecommendationID = long },
	} {
		event := LearningEvent{
			ContractVersion: LearningContractVersion,
			EventID:         "53ca6b6a-baaa-4c85-a79d-d7eadf1cc20a",
			SessionID:       "session-a", OccurredAt: time.Now().UTC(),
			ItemID: "item-a", SkillIDs: []string{}, Source: "quiz",
			ContentVersion: "1", Correct: boolPtr(true), PolicyVersion: "events-v1",
		}
		mutate(&event)
		detail, err := json.Marshal(learningEventDetail{LearningEvent: event})
		if err != nil {
			t.Fatal(err)
		}
		_, err = normalizeLearningEventAttempt(AttemptDTO{
			ID: event.EventID, ProblemID: "item-a", Kind: "learning_event", Detail: detail,
		})
		if err == nil || !strings.Contains(err.Error(), "too long") {
			t.Fatalf("expected oversize field rejection, got %v", err)
		}
	}
}

type learningAIProviderStub struct {
	calls int
	last  LearningAIProviderRequest
	text  string
}

func (s *learningAIProviderStub) Generate(_ context.Context, req LearningAIProviderRequest) (LearningAIProviderResult, error) {
	s.calls++
	s.last = req
	text := s.text
	if text == "" {
		text = "Trace the smallest example first."
	}
	return LearningAIProviderResult{Text: text, Provider: "stub"}, nil
}

func TestSafeLearningAIGatewayRequiresOptInAndGrounding(t *testing.T) {
	provider := &learningAIProviderStub{}
	gateway := NewSafeLearningAIGateway(provider, 2)
	base := LearningAIRequest{
		RequestID: "request-1", OwnerID: "owner-1", Mode: "socratic_hint",
		ItemID: "two-sum", Prompt: "Help me", HintLevel: 1,
	}

	optOut, err := gateway.Generate(context.Background(), base)
	if err != nil {
		t.Fatal(err)
	}
	if !optOut.Fallback || optOut.FallbackReason != "not_opted_in" || provider.calls != 0 {
		t.Fatalf("opt-out should remain deterministic: %+v calls=%d", optOut, provider.calls)
	}

	base.OptIn = true
	ungrounded, err := gateway.Generate(context.Background(), base)
	if err != nil {
		t.Fatal(err)
	}
	if !ungrounded.Fallback || ungrounded.FallbackReason != "not_grounded" || provider.calls != 0 {
		t.Fatalf("ungrounded request reached provider: %+v calls=%d", ungrounded, provider.calls)
	}
}

func TestSafeLearningAIGatewayCitesGroundingAndEnforcesQuota(t *testing.T) {
	provider := &learningAIProviderStub{}
	gateway := NewSafeLearningAIGateway(provider, 1)
	req := LearningAIRequest{
		RequestID: "request-1", OwnerID: "owner-1", OptIn: true,
		Mode: "socratic_hint", ItemID: "two-sum", Prompt: "Help me", HintLevel: 1,
		Grounding: []LearningAICitation{{ID: "lesson-1", Title: "Two pointers"}},
	}
	got, err := gateway.Generate(context.Background(), req)
	if err != nil {
		t.Fatal(err)
	}
	if got.Fallback || len(got.Citations) != 1 || got.CanPublish || got.CanCertifyMastery || got.CanGradeHighStakes {
		t.Fatalf("unexpected gateway response: %+v", got)
	}
	if provider.calls != 1 || !strings.Contains(provider.last.SystemPolicy, "Never publish") {
		t.Fatalf("provider policy missing: %+v", provider.last)
	}

	req.RequestID = "request-2"
	limited, err := gateway.Generate(context.Background(), req)
	if err != nil {
		t.Fatal(err)
	}
	if !limited.Fallback || limited.FallbackReason != "quota_exceeded" || provider.calls != 1 {
		t.Fatalf("quota did not prevent provider call: %+v calls=%d", limited, provider.calls)
	}
}

func TestSafeLearningAIGatewayEnforcesHintProgression(t *testing.T) {
	provider := &learningAIProviderStub{}
	gateway := NewSafeLearningAIGateway(provider, 3)
	req := LearningAIRequest{
		RequestID: "request-1", OwnerID: "owner-1", OptIn: true,
		Mode: "socratic_hint", ItemID: "two-sum", HintLevel: 2,
		Grounding: []LearningAICitation{{ID: "lesson-1", Title: "Two pointers"}},
	}
	if _, err := gateway.Generate(context.Background(), req); !errors.Is(err, ErrLearningAIHintProgression) {
		t.Fatalf("skipped hint error = %v", err)
	}
	if provider.calls != 0 {
		t.Fatalf("skipped hint reached provider: calls=%d", provider.calls)
	}
	req.HintLevel = 1
	if _, err := gateway.Generate(context.Background(), req); err != nil {
		t.Fatalf("first hint after rejection: %v", err)
	}
}

func TestSafeLearningAIGatewayWithholdsSolutionLeakage(t *testing.T) {
	provider := &learningAIProviderStub{text: "Here is the full solution:\n```go\nfunc solve() {}\n```"}
	gateway := NewSafeLearningAIGateway(provider, 3)
	response, err := gateway.Generate(context.Background(), LearningAIRequest{
		RequestID: "request-1", OwnerID: "owner-1", OptIn: true,
		Mode: "socratic_hint", ItemID: "two-sum", HintLevel: 1,
		Grounding: []LearningAICitation{{ID: "lesson-1", Title: "Two pointers"}},
	})
	if err != nil {
		t.Fatal(err)
	}
	if !response.Fallback || response.FallbackReason != "solution_leakage" {
		t.Fatalf("leaking response was exposed: %+v", response)
	}
	if response.Audit.Provider != "stub" {
		t.Fatalf("upstream provider was not retained in audit: %+v", response.Audit)
	}
	if strings.Contains(response.Text, "func solve") {
		t.Fatalf("solution code survived filtering: %q", response.Text)
	}
}

func TestSafeLearningAIGatewayWithholdsUnfencedImplementations(t *testing.T) {
	tests := map[string]string{
		"javascript": `const solve = (nums, target) => {
  const seen = new Map();
  for (let i = 0; i < nums.length; i++) {
    const need = target - nums[i];
    if (seen.has(need)) return [seen.get(need), i];
    seen.set(nums[i], i);
  }
  return [];
};`,
		"java": `public int[] twoSum(int[] nums, int target) {
  Map<Integer, Integer> seen = new HashMap<>();
  for (int i = 0; i < nums.length; i++) {
    int need = target - nums[i];
    if (seen.containsKey(need)) return new int[] {seen.get(need), i};
    seen.put(nums[i], i);
  }
  return new int[0];
}`,
		"python": `def two_sum(nums, target):
    seen = {}
    for index, value in enumerate(nums):
        needed = target - value
        if needed in seen:
            return [seen[needed], index]
        seen[value] = index
    return []`,
	}
	for language, implementation := range tests {
		t.Run(language, func(t *testing.T) {
			provider := &learningAIProviderStub{text: implementation}
			gateway := NewSafeLearningAIGateway(provider, 3)
			response, err := gateway.Generate(context.Background(), LearningAIRequest{
				RequestID: "request-1", OwnerID: "owner-1", OptIn: true,
				Mode: "socratic_hint", ItemID: "two-sum", HintLevel: 1,
				Grounding: []LearningAICitation{{ID: "lesson-1", Title: "Two pointers"}},
			})
			if err != nil {
				t.Fatal(err)
			}
			if !response.Fallback || response.FallbackReason != "solution_leakage" {
				t.Fatalf("unfenced %s implementation was exposed: %+v", language, response)
			}
			if strings.Contains(response.Text, implementation) {
				t.Fatalf("unfenced %s implementation survived filtering", language)
			}
		})
	}
}

func TestSafeLearningAIGatewayAllowsConceptualHint(t *testing.T) {
	provider := &learningAIProviderStub{text: `Think in terms of one invariant.
For each value, ask which complement is needed.
If that complement has appeared, what fact becomes true?
Explain why one lookup avoids revisiting earlier pairs.`}
	gateway := NewSafeLearningAIGateway(provider, 3)
	response, err := gateway.Generate(context.Background(), LearningAIRequest{
		RequestID: "request-1", OwnerID: "owner-1", OptIn: true,
		Mode: "socratic_hint", ItemID: "two-sum", HintLevel: 1,
		Grounding: []LearningAICitation{{ID: "lesson-1", Title: "Two pointers"}},
	})
	if err != nil {
		t.Fatal(err)
	}
	if response.Fallback {
		t.Fatalf("conceptual hint was incorrectly withheld: %+v", response)
	}
}

func TestSafeLearningAIGatewayPreservesTeacherDraftCode(t *testing.T) {
	implementation := `const solve = (nums, target) => {
  return nums.findIndex((value) => value === target);
};`
	provider := &learningAIProviderStub{text: implementation}
	gateway := NewSafeLearningAIGateway(provider, 3)
	response, err := gateway.Generate(context.Background(), LearningAIRequest{
		RequestID: "request-1", OwnerID: "owner-1", OptIn: true,
		Mode: "lesson_draft", ItemID: "two-sum",
		Grounding: []LearningAICitation{{ID: "lesson-1", Title: "Two pointers"}},
	})
	if err != nil {
		t.Fatal(err)
	}
	if response.Fallback || response.Text != implementation {
		t.Fatalf("teacher draft code was filtered: %+v", response)
	}
}
