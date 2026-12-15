package learning

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
)

type learningAIProblemBriefGroundingStub struct {
	*learningAIGroundingStub
	problem *content.ContentProblem
	err     error
}

func (s *learningAIProblemBriefGroundingStub) ContentProblemBriefByCanonicalID(
	context.Context,
	string,
) (*content.ContentProblem, error) {
	return s.problem, s.err
}

type learningAIProblemRevisionStub struct {
	*coachingTestStore
	revision string
}

func (s *learningAIProblemRevisionStub) LearningAIProblemRevision(context.Context, string) (string, error) {
	return s.revision, nil
}

func TestCompactLearningAIProblemBriefUsesOnlyPublicStatementFields(t *testing.T) {
	problem := &content.ContentProblem{
		Title: "Two Sum", Gist: "Find two values that add to a target.",
		Summary: "Use the input values.", Narrative: "A pair of tokens belongs together.",
		Visual: "Two positions form a pair.", Pattern: "SECRET_PATTERN",
		TimeComplexity: "SECRET_COMPLEXITY", SpaceComplexity: "SECRET_SPACE",
		Extra:     json.RawMessage(`{"referenceCode":"SECRET_EXTRA"}`),
		Solutions: []content.ContentSolution{{Code: "SECRET_SOLUTION"}},
		Quiz:      []content.ContentQuestion{{Prompt: "SECRET_QUIZ"}},
	}
	brief := compactLearningAIProblemBrief(problem)
	encoded, err := json.Marshal(brief)
	if err != nil {
		t.Fatal(err)
	}
	got := string(encoded)
	for _, wanted := range []string{"Two Sum", "Find two values", "Use the input", "pair of tokens", "Two positions"} {
		if !strings.Contains(got, wanted) {
			t.Errorf("public field %q missing from %s", wanted, got)
		}
	}
	for _, secret := range []string{"SECRET_PATTERN", "SECRET_COMPLEXITY", "SECRET_SPACE", "SECRET_EXTRA", "SECRET_SOLUTION", "SECRET_QUIZ"} {
		if strings.Contains(got, secret) {
			t.Errorf("private field %q entered grounding", secret)
		}
	}
}

func TestCompactLearningAIProblemBriefBoundsContextAndRejectsArchived(t *testing.T) {
	problem := &content.ContentProblem{Title: "Problem", Gist: strings.Repeat("x", 2000)}
	brief := compactLearningAIProblemBrief(problem)
	if brief == nil || len(brief.Statement) != 1100 {
		t.Fatalf("statement was not bounded: %+v", brief)
	}
	problem.Archived = true
	if compactLearningAIProblemBrief(problem) != nil {
		t.Fatal("archived problem entered grounding")
	}
	if compactLearningAIProblemBrief(&content.ContentProblem{Title: "Title only"}) != nil {
		t.Fatal("title-only problem was treated as a grounded brief")
	}
}

func TestLearningAIProblemGroundingIncludesPublicBriefAndInvalidatesOnEdit(t *testing.T) {
	problemID := "two-sum"
	item := publishedAIGroundingItem(&content.ContentItem{
		ID: "two-sum-item", Title: "Two Sum", Kind: "problem",
		ProblemID: &problemID, ContentVersion: "v1",
	})
	problem := &content.ContentProblem{
		Title: "Two Sum", Gist: "Find two values that add to the target.",
		Summary:   "Return their indices.",
		Solutions: []content.ContentSolution{{Code: "SECRET_SOLUTION"}},
	}
	grounding := &learningAIProblemBriefGroundingStub{
		learningAIGroundingStub: &learningAIGroundingStub{item: item},
		problem:                 problem,
	}
	h := &Handler{
		repo:        &learningAIProblemRevisionStub{coachingTestStore: &coachingTestStore{}, revision: "revision-1"},
		aiGrounding: grounding,
	}
	first, cacheable, err := h.learningAIGroundingForItem(context.Background(), item)
	if err != nil || !cacheable || !strings.Contains(first.Text, "Find two values") ||
		strings.Contains(first.Text, "SECRET_SOLUTION") {
		t.Fatalf("public grounding=%q cacheable=%t err=%v", first.Text, cacheable, err)
	}
	firstHash := learningAIContentHash(sanitizeCitations([]LearningAICitation{first}))
	problem.Gist = "Find three values that add to the target."
	second, cacheable, err := h.learningAIGroundingForItem(context.Background(), item)
	if err != nil || !cacheable || firstHash == learningAIContentHash(sanitizeCitations([]LearningAICitation{second})) {
		t.Fatalf("statement edit did not invalidate grounding: %q err=%v", second.Text, err)
	}
	grounding.err = errors.New("brief unavailable")
	_, cacheable, err = h.learningAIGroundingForItem(context.Background(), item)
	if cacheable || err == nil {
		t.Fatal("brief read failure left problem response cacheable")
	}
	item.Published = false
	_, cacheable, err = h.learningAIGroundingForItem(context.Background(), item)
	if cacheable || err != nil {
		t.Fatal("unpublished item entered public grounding")
	}
}
