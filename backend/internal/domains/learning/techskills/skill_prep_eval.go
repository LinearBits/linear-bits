package techskills

import (
	"context"
	"fmt"
	"regexp"
	"strings"
	"unicode/utf8"
)

var (
	prepStarSituationRe = regexp.MustCompile(`(?i)\b(when|while|at|company|team|client|project|system|situation|context|problem|during|production|service|cluster)\b`)
	prepStarTaskRe      = regexp.MustCompile(`(?i)\b(needed|had to|goal|task|objective|responsible|aimed|target|required|challenge|bottleneck|constraint|sla)\b`)
	prepStarActionRe    = regexp.MustCompile(`(?i)\b(i |we |built|designed|implemented|refactored|created|migrated|optimized|wrote|developed|profiled|architected|configured|tuned|debugged|instrumented)\b`)
	prepStarResultRe    = regexp.MustCompile(`(?i)\b(result|outcome|improved|reduced|increased|saved|delivered|percentage|%|achieved|users|seconds|ms|rps|latency|throughput|zero|eliminated)\b`)
)

// EvaluateSkillAnswer grades a candidate's written answer against the skill's
// Encyclopedia rubric (KeyPoints, ReviewPoints, Pitfalls, CheatSheet terms) and
// STAR structure.
func (h *Handler) EvaluateSkillAnswer(ctx context.Context, req EvaluateSkillAnswerRequest) (*SkillAnswerEvaluation, error) {
	answer := strings.TrimSpace(req.Answer)
	if answer == "" {
		return nil, ErrAnswerRequired
	}
	if utf8.RuneCountInString(answer) > maxSkillPrepAnswerRunes {
		answer = truncateRunesClean(answer, maxSkillPrepAnswerRunes)
	}
	snap, err := h.publicCatalog(ctx)
	if err != nil {
		return nil, err
	}
	var skill *Skill
	if id := strings.TrimSpace(req.SkillID); id != "" {
		skill = snap.full.byID[id]
		if skill == nil {
			skill = snap.full.lookup[strings.ToLower(id)]
		}
	}
	return evaluateSkillAnswerWithCatalog(skill, req, answer), nil
}

func evaluateSkillAnswerWithCatalog(skill *Skill, req EvaluateSkillAnswerRequest, answer string) *SkillAnswerEvaluation {
	lowerAns := strings.ToLower(answer)
	words := strings.Fields(lowerAns)
	wordCount := len(words)

	star := SkillStarBreakdown{
		Situation: prepStarSituationRe.MatchString(lowerAns),
		Task:      prepStarTaskRe.MatchString(lowerAns),
		Action:    prepStarActionRe.MatchString(lowerAns),
		Result:    prepStarResultRe.MatchString(lowerAns),
	}

	keyPoints := make([]string, 0, min(len(req.KeyPoints), maxSkillPrepKeyPoints))
	for _, kp := range req.KeyPoints {
		if len(keyPoints) >= maxSkillPrepKeyPoints {
			break
		}
		if kp = truncateRunesClean(kp, maxSkillPrepPointRunes); kp != "" {
			keyPoints = append(keyPoints, kp)
		}
	}
	if len(keyPoints) == 0 && skill != nil {
		for _, rp := range skill.ReviewPoints {
			if len(keyPoints) >= 4 {
				break
			}
			keyPoints = append(keyPoints, rp.Point+": "+rp.Detail)
		}
	}

	covered := make([]string, 0, len(keyPoints))
	missed := make([]string, 0, len(keyPoints))
	for _, kp := range keyPoints {
		if pointCoveredByAnswer(kp, lowerAns) {
			covered = append(covered, kp)
		} else {
			missed = append(missed, kp)
		}
	}

	// Check Encyclopedia domain terms (CheatSheet terms, ReviewPoints titles, Pitfall titles).
	matchedTerms := make([]string, 0, 6)
	seenTerm := make(map[string]bool)
	addTermIfPresent := func(term string) {
		clean := strings.TrimSpace(term)
		if clean == "" || len(clean) < 2 {
			return
		}
		low := strings.ToLower(clean)
		if seenTerm[low] {
			return
		}
		if strings.Contains(lowerAns, low) {
			seenTerm[low] = true
			matchedTerms = append(matchedTerms, clean)
		}
	}
	if skill != nil {
		addTermIfPresent(skill.Name)
		for _, cs := range skill.CheatSheet {
			addTermIfPresent(cs.Term)
		}
		for _, rp := range skill.ReviewPoints {
			for _, tok := range significantKeywords(rp.Point) {
				addTermIfPresent(tok)
			}
		}
		for _, pf := range skill.Pitfalls {
			for _, tok := range significantKeywords(pf.Title) {
				addTermIfPresent(tok)
			}
		}
	}

	// Score calculation (0-100):
	// - Rubric key-point coverage: up to 50 pts
	// - Depth & length: up to 25 pts
	// - STAR / trade-off structure: up to 25 pts
	rubricScore := 30
	if len(keyPoints) > 0 {
		rubricScore = int(float64(len(covered)) / float64(len(keyPoints)) * 50.0)
	}
	if len(matchedTerms) >= 3 && rubricScore < 45 {
		rubricScore = min(50, rubricScore+10)
	}

	depthScore := 0
	switch {
	case wordCount >= 65:
		depthScore = 25
	case wordCount >= 40:
		depthScore = 20
	case wordCount >= 22:
		depthScore = 13
	case wordCount >= 10:
		depthScore = 7
	default:
		depthScore = 3
	}

	starCount := 0
	if star.Situation {
		starCount++
	}
	if star.Task {
		starCount++
	}
	if star.Action {
		starCount++
	}
	if star.Result {
		starCount++
	}
	structureScore := starCount * 6
	if req.Kind == "concept" || req.Kind == "tradeoff" {
		// Conceptual and trade-off answers don't strictly need all 4 STAR beats if they cover the rubric.
		structureScore = max(structureScore, min(25, 10+len(covered)*4+len(matchedTerms)*2))
	}
	if structureScore > 25 {
		structureScore = 25
	}

	total := min(100, rubricScore+depthScore+structureScore)
	verdict := "Needs Depth"
	switch {
	case total >= 82:
		verdict = "Strong"
	case total >= 65:
		verdict = "Solid"
	case total >= 45:
		verdict = "Developing"
	}

	var feedbackParts []string
	if len(covered) > 0 {
		feedbackParts = append(feedbackParts, fmt.Sprintf("You addressed %d of %d key rubric points.", len(covered), len(keyPoints)))
	} else if len(keyPoints) > 0 {
		feedbackParts = append(feedbackParts, "Your answer didn't yet hit the specific technical checkpoints interviewers listen for on this question.")
	}
	if len(missed) > 0 {
		feedbackParts = append(feedbackParts, fmt.Sprintf("To make this answer hiring-bar ready, weave in: %s.", truncateRunesClean(missed[0], 120)))
	}
	if (req.Kind == "resume_experience" || req.Kind == "pitfall") && !star.Result {
		feedbackParts = append(feedbackParts, "Close with a concrete measurable Result (e.g., latency reduction, throughput gain, or incident elimination).")
	}
	if wordCount < 25 {
		feedbackParts = append(feedbackParts, "Expand your explanation with a concrete production example and trade-off rationale.")
	}

	improved := strings.TrimSpace(req.ModelAnswer)
	if improved == "" && skill != nil {
		improved = buildConceptModelAnswer(skill, skill.Summary)
	}
	if len(missed) > 0 && wordCount >= 15 {
		improved = fmt.Sprintf("%s\n\nKey technical depth to add: %s", strings.TrimSpace(answer), strings.Join(missed, " · "))
	}

	return &SkillAnswerEvaluation{
		Score:          total,
		Verdict:        verdict,
		CoveredPoints:  covered,
		MissedPoints:   missed,
		MatchedTerms:   matchedTerms,
		StarPresent:    star,
		Feedback:       strings.Join(feedbackParts, " "),
		ImprovedAnswer: improved,
	}
}

func pointCoveredByAnswer(point, lowerAns string) bool {
	keywords := significantKeywords(point)
	if len(keywords) == 0 {
		return false
	}
	matched := 0
	for _, kw := range keywords {
		if strings.Contains(lowerAns, kw) {
			matched++
		}
	}
	if len(keywords) <= 2 {
		return matched >= 1
	}
	return matched >= 2 || float64(matched)/float64(len(keywords)) >= 0.35
}

var rubricStopwords = map[string]bool{
	"the": true, "and": true, "for": true, "with": true, "that": true, "this": true,
	"from": true, "your": true, "when": true, "what": true, "how": true, "why": true,
	"into": true, "over": true, "under": true, "avoid": true, "use": true, "using": true,
	"used": true, "make": true, "makes": true, "can": true, "will": true, "should": true,
	"explain": true, "concrete": true, "specific": true, "production": true, "system": true,
}

func significantKeywords(s string) []string {
	tokens := skillTokenRe.FindAllString(strings.ToLower(s), -1)
	var out []string
	seen := make(map[string]bool)
	for _, tok := range tokens {
		tok = strings.Trim(tok, ".-/")
		if len(tok) < 3 || rubricStopwords[tok] || seen[tok] {
			continue
		}
		seen[tok] = true
		out = append(out, tok)
	}
	return out
}
