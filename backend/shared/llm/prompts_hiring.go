package llm

import (
	"context"
	"encoding/json"
	"fmt"
)

var interviewFeedbackSchema = map[string]any{
	"type": "object",
	"properties": map[string]any{
		"score":     map[string]any{"type": "integer"},
		"strengths": map[string]any{"type": "array", "items": map[string]any{"type": "string"}},
		"gaps":      map[string]any{"type": "array", "items": map[string]any{"type": "string"}},
		"star": map[string]any{
			"type": "object",
			"properties": map[string]any{
				"situation": map[string]any{"type": "boolean"},
				"task":      map[string]any{"type": "boolean"},
				"action":    map[string]any{"type": "boolean"},
				"result":    map[string]any{"type": "boolean"},
			},
			"required":             []string{"situation", "task", "action", "result"},
			"additionalProperties": false,
		},
		"improvedAnswer": map[string]any{"type": "string"},
	},
	"required":             []string{"score", "strengths", "gaps", "star", "improvedAnswer"},
	"additionalProperties": false,
}

// EvaluateInterviewAnswer scores a candidate's practice answer and returns
// structured feedback: a 0-100 score, strengths, gaps, STAR-completeness flags,
// and one improved answer grounded only in what the candidate said.
func (c *Client) EvaluateInterviewAnswer(ctx context.Context, question, answer, roleContext string) (json.RawMessage, error) {
	if !c.Enabled() {
		return nil, errNotConfigured()
	}
	prompt := fmt.Sprintf(`Evaluate this interview practice answer as a supportive but honest interview coach.

Role context: %s
Question: %s
Candidate answer: %s

Score 0-100 on relevance, specificity, and structure. Give 1-3 concrete strengths and 1-3 concrete gaps. For behavioral questions, flag which STAR components appear (situation, task, action, result); for a purely technical/factual question set any non-applicable STAR flag to true. Provide one improved answer: concise, first-person, and truthful — never invent facts, employers, or metrics the candidate didn't state.`,
		truncate(roleContext, 600), truncate(question, 800), truncate(answer, 4000))
	return c.completeJSON(ctx, prompt, "interview_feedback", interviewFeedbackSchema)
}

// Complete runs a plain chat completion (used by jobs interview prep and similar).
func (c *Client) Complete(ctx context.Context, system, userPrompt string) (string, error) {
	if !c.Enabled() {
		return "", errNotConfigured()
	}
	return c.completeText(ctx, system, userPrompt)
}

// CompleteBounded keeps short learning replies from using the much larger
// résumé-writing output budget.
func (c *Client) CompleteBounded(ctx context.Context, system, userPrompt string, maxTokens int) (string, error) {
	if !c.Enabled() {
		return "", errNotConfigured()
	}
	return c.completeTextBounded(ctx, system, userPrompt, maxTokens)
}
