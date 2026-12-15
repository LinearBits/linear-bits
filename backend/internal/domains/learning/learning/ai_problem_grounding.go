package learning

import (
	"context"
	"strings"

	content "github.com/LinearBits/linear-bits/internal/platform/contentmodel"
)

type learningAIProblemBriefStore interface {
	ContentProblemBriefByCanonicalID(context.Context, string) (*content.ContentProblem, error)
}

type learningAICompactProblemBrief struct {
	Title     string `json:"title"`
	Statement string `json:"statement,omitempty"`
	Summary   string `json:"summary,omitempty"`
	Scenario  string `json:"scenario,omitempty"`
	VisualCue string `json:"visualCue,omitempty"`
}

func compactLearningAIProblemBrief(problem *content.ContentProblem) *learningAICompactProblemBrief {
	if problem == nil || problem.Archived {
		return nil
	}
	brief := &learningAICompactProblemBrief{
		Title:     clipUTF8(strings.TrimSpace(problem.Title), 120),
		Statement: clipUTF8(strings.TrimSpace(problem.Gist), 1100),
		Summary:   clipUTF8(strings.TrimSpace(problem.Summary), 320),
		Scenario:  clipUTF8(strings.TrimSpace(problem.Narrative), 320),
		VisualCue: clipUTF8(strings.TrimSpace(problem.Visual), 240),
	}
	if brief.Statement == "" && brief.Summary == "" &&
		brief.Scenario == "" && brief.VisualCue == "" {
		return nil
	}
	return brief
}

func (h *Handler) learningAIProblemBriefForItem(
	ctx context.Context,
	item *content.ContentItem,
) (*learningAICompactProblemBrief, bool, error) {
	if item == nil || item.ProblemID == nil || strings.TrimSpace(*item.ProblemID) == "" {
		return nil, true, nil
	}
	store, ok := h.aiGrounding.(learningAIProblemBriefStore)
	if !ok {
		return nil, false, nil
	}
	problem, err := store.ContentProblemBriefByCanonicalID(ctx, strings.TrimSpace(*item.ProblemID))
	if err != nil {
		return nil, false, err
	}
	brief := compactLearningAIProblemBrief(problem)
	return brief, brief != nil, nil
}
