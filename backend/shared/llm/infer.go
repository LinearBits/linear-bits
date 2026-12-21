package llm

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
)

var resumeMeaningSchema = map[string]any{
	"type":                 "object",
	"additionalProperties": false,
	"required": []any{
		"executiveRead",
		"inferredSeniority",
		"narrativeCoherence",
		"implicitSkills",
		"bulletMeanings",
		"interviewProbes",
	},
	"properties": map[string]any{
		"executiveRead": map[string]any{"type": "string"},
		"inferredSeniority": map[string]any{
			"type":                 "object",
			"additionalProperties": false,
			"required":             []any{"level", "confidence", "rationale"},
			"properties": map[string]any{
				"level":      map[string]any{"type": "string"},
				"confidence": map[string]any{"type": "number"},
				"rationale":  map[string]any{"type": "string"},
			},
		},
		"narrativeCoherence": map[string]any{
			"type":                 "object",
			"additionalProperties": false,
			"required":             []any{"score", "thesis", "gaps"},
			"properties": map[string]any{
				"score":  map[string]any{"type": "integer"},
				"thesis": map[string]any{"type": "string"},
				"gaps": map[string]any{
					"type":  "array",
					"items": map[string]any{"type": "string"},
				},
			},
		},
		"implicitSkills": map[string]any{
			"type": "array",
			"items": map[string]any{
				"type":                 "object",
				"additionalProperties": false,
				"required":             []any{"skill", "evidence", "confidence", "category"},
				"properties": map[string]any{
					"skill":      map[string]any{"type": "string"},
					"evidence":   map[string]any{"type": "string"},
					"confidence": map[string]any{"type": "number"},
					"category":   map[string]any{"type": "string"},
				},
			},
		},
		"bulletMeanings": map[string]any{
			"type": "array",
			"items": map[string]any{
				"type":                 "object",
				"additionalProperties": false,
				"required": []any{
					"path",
					"literalSummary",
					"inferredCapability",
					"recruiterSubtext",
					"unspokenRisk",
					"suggestedUpgrade",
				},
				"properties": map[string]any{
					"path":               map[string]any{"type": "string"},
					"literalSummary":     map[string]any{"type": "string"},
					"inferredCapability": map[string]any{"type": "string"},
					"recruiterSubtext":   map[string]any{"type": "string"},
					"unspokenRisk":       map[string]any{"type": "string"},
					"suggestedUpgrade":   map[string]any{"type": "string"},
				},
			},
		},
		"interviewProbes": map[string]any{
			"type": "array",
			"items": map[string]any{
				"type":                 "object",
				"additionalProperties": false,
				"required":             []any{"question", "whyAsked", "targetPath"},
				"properties": map[string]any{
					"question":   map[string]any{"type": "string"},
					"whyAsked":   map[string]any{"type": "string"},
					"targetPath": map[string]any{"type": "string"},
				},
			},
		},
	},
}

// InferResumeMeanings performs a multi-layer semantic "meaning of meanings"
// analysis over a canonical resume mapping, surfacing inferred seniority,
// implicit transferable skills, recruiter subtext, unspoken risks, and probes.
func (c *Client) InferResumeMeanings(
	ctx context.Context,
	mapping json.RawMessage,
	audience, targetRole string,
) (json.RawMessage, error) {
	if c == nil || !c.Enabled() {
		return nil, fmt.Errorf("AI provider is not configured")
	}
	content, err := ResumeContent(mapping)
	if err != nil {
		return nil, err
	}
	aud := strings.TrimSpace(audience)
	if aud == "" {
		aud = "hiring manager and technical recruiter"
	}
	roleLine := ""
	if strings.TrimSpace(targetRole) != "" {
		roleLine = fmt.Sprintf("Target role context: %s.\n", strings.TrimSpace(targetRole))
	}
	prompt := fmt.Sprintf(`Analyze the deeper semantic layers ("meaning of meanings") of this résumé from the perspective of a %s.
%sReturn a JSON object with:
1. "executiveRead": 2-3 crisp sentences capturing what a senior reader concludes in 6 seconds.
2. "inferredSeniority": { "level": e.g. "Senior / Staff Engineer", "confidence": 0..1, "rationale": concise explanation of scope & leverage signals }.
3. "narrativeCoherence": { "score": 0..100 integer, "thesis": the overarching career story, "gaps": array of narrative disconnects }.
4. "implicitSkills": up to 8 concrete skills strongly implied by experience bullets that are NOT explicitly listed in the skills array yet, each with { "skill", "evidence", "confidence" (0..1), "category" }.
5. "bulletMeanings": up to 10 high-leverage bullets across experience/projects using paths like "experience[0].bullets[0]", each with:
   - "literalSummary": what the words literally say
   - "inferredCapability": the deeper engineering/leadership capability signaled
   - "recruiterSubtext": what a skeptical reader actually infers
   - "unspokenRisk": any ambiguity, missing baseline, or ownership question
   - "suggestedUpgrade": a sharper, truthful rewrite preserving existing facts (empty string if already strong)
6. "interviewProbes": up to 5 probing interview questions triggered by the subtext/risks, each with { "question", "whyAsked", "targetPath" }.

Canonical résumé JSON (do not invent facts):
%s`, aud, roleLine, content)

	return c.completeJSON(ctx, prompt, "resume_meaning_inference", resumeMeaningSchema)
}
