package engagement

import (
	"context"
	"fmt"
)

type feedbackCount struct {
	Label string `json:"label"`
	Count int    `json:"count"`
}

type feedbackIssue struct {
	ID        string `json:"id"`
	Reference string `json:"reference"`
	Kind      string `json:"kind"`
	Severity  string `json:"severity"`
	Status    string `json:"status"`
	Target    string `json:"target"`
	Reports   int    `json:"reports"`
}

type feedbackAction struct {
	Issue          string              `json:"issue"`
	Category       string              `json:"category"`
	Frequency      int                 `json:"frequency"`
	Impact         string              `json:"impact"`
	Priority       string              `json:"priority"`
	Recommendation string              `json:"recommendation"`
	Evidence       string              `json:"evidence"`
	RootCause      string              `json:"rootCause"`
	References     []feedbackReference `json:"references"`
}

type feedbackAnalysis struct {
	Total         int              `json:"total"`
	PreviousTotal int              `json:"previousTotal"`
	Critical      int              `json:"critical"`
	Unresolved    int              `json:"unresolved"`
	Kinds         []feedbackCount  `json:"kinds"`
	Themes        []feedbackCount  `json:"themes"`
	Signals       []feedbackSignal `json:"signals"`
	Issues        []feedbackIssue  `json:"issues"`
	Actions       []feedbackAction `json:"actions"`
	Method        string           `json:"method"`
}

func (h *Handler) queryFeedbackAnalysis(ctx context.Context, w engagementWindow) (feedbackAnalysis, error) {
	out := feedbackAnalysis{
		Kinds: []feedbackCount{}, Themes: []feedbackCount{}, Signals: []feedbackSignal{}, Issues: []feedbackIssue{}, Actions: []feedbackAction{},
		Method: "Normalized topics use explicit targets and deterministic language rules. Related topics are triage groups, not confirmed duplicates or root causes; message text is processed in memory and is not exposed in analytics or sent to an AI model.",
	}
	if err := h.requirePort("feedback", h.ports.Feedback != nil); err != nil {
		return out, err
	}
	filter := FeedbackFilter{
		From: w.From, To: w.To, PreviousFrom: w.PreviousFrom,
		ProblemID: w.ProblemID, PlanID: w.PlanID, Pattern: w.Pattern,
	}
	totals, err := h.ports.Feedback.Totals(ctx, filter)
	if err != nil {
		return out, fmt.Errorf("feedback totals: %w", err)
	}
	out.Total = totals.Total
	out.PreviousTotal = totals.PreviousTotal
	out.Critical = totals.Critical
	out.Unresolved = totals.Unresolved

	kinds, err := h.ports.Feedback.Kinds(ctx, filter)
	if err != nil {
		return out, fmt.Errorf("feedback kinds: %w", err)
	}
	out.Kinds = append(out.Kinds, kinds...)

	records, err := h.ports.Feedback.Records(ctx, filter)
	if err != nil {
		return out, fmt.Errorf("feedback topic records: %w", err)
	}
	out.Themes, out.Signals, out.Actions = feedbackTopics(records, w.From, w.To)

	issues, err := h.ports.Feedback.Issues(ctx, filter)
	if err != nil {
		return out, fmt.Errorf("feedback issues: %w", err)
	}
	out.Issues = append(out.Issues, issues...)
	return out, nil
}
