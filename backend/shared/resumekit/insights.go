package resumekit

import (
	"fmt"
	"math"
	"regexp"
	"sort"
	"strings"
	"unicode"
)

var (
	actionVerbs = map[string]bool{
		"accelerated": true, "achieved": true, "architected": true, "authored": true,
		"automated": true, "built": true, "created": true, "cut": true,
		"delivered": true, "deployed": true, "designed": true, "developed": true,
		"drove": true, "engineered": true, "established": true, "expanded": true,
		"generated": true, "grew": true, "guided": true, "implemented": true,
		"improved": true, "increased": true, "launched": true, "led": true,
		"managed": true, "mentored": true, "migrated": true, "optimized": true,
		"orchestrated": true, "overhauled": true, "owned": true, "reduced": true,
		"refactored": true, "resolved": true, "scaled": true, "shipped": true,
		"simplified": true, "spearheaded": true, "standardized": true, "streamlined": true,
		"transformed": true,
	}
	impactMetricRe = regexp.MustCompile(`(?i)(?:[$€£]\s*)?\b\d+(?:[.,]\d+)?(?:\s?[%xkmb+]\b|\+)?|\b\d+\+?\s*(?:users|customers|requests|events|queries|nodes|ms|seconds|minutes|teams|engineers|rps|tb|gb)\b`)
	firstWordRe    = regexp.MustCompile(`^[A-Za-z]+`)
	emailRe        = regexp.MustCompile(`(?i)\b[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}\b`)
)

type checkDefinition struct {
	ResumeInsightCheck
	strengthTitle    string
	strengthDetail   string
	suggestionTitle  string
	suggestionDetail string
	strengthThresh   int
}

// CalculateAtsScore computes the explainable ATS & Recruiter Readiness breakdown across 7 checks totaling 100 points.
func CalculateAtsScore(r *ResumeMapping) AtsScoreBreakdown {
	if r == nil {
		return AtsScoreBreakdown{Label: "Needs attention"}
	}

	defs := []checkDefinition{
		evalContactCheck(r),
		evalPositioningCheck(r),
		evalExperienceCheck(r),
		evalSkillsCheck(r),
		evalEducationCheck(r),
		evalWritingCheck(r),
		evalSupportingCheck(r),
	}

	totalScore := 0
	checks := make([]ResumeInsightCheck, 0, len(defs))
	var insightStrengths []ResumeInsightStrength
	var suggestions []ResumeInsightSuggestion
	var legacyStrengths []string
	var legacyGaps []string
	var legacyTips []string

	for _, d := range defs {
		totalScore += d.Score
		checks = append(checks, d.ResumeInsightCheck)
		if d.Score >= d.strengthThresh {
			insightStrengths = append(insightStrengths, ResumeInsightStrength{
				ID:     d.ID,
				Title:  d.strengthTitle,
				Detail: d.strengthDetail,
			})
			legacyStrengths = append(legacyStrengths, fmt.Sprintf("%s: %s", d.strengthTitle, d.strengthDetail))
		}
		if d.Score < d.MaxScore {
			impact := d.MaxScore - d.Score
			suggestions = append(suggestions, ResumeInsightSuggestion{
				ID:     d.ID,
				Title:  d.suggestionTitle,
				Detail: d.suggestionDetail,
				Impact: impact,
			})
		}
	}

	sort.Slice(suggestions, func(i, j int) bool {
		return suggestions[i].Impact > suggestions[j].Impact
	})

	for _, s := range suggestions {
		legacyGaps = append(legacyGaps, fmt.Sprintf("%s (+%d pts)", s.Title, s.Impact))
		legacyTips = append(legacyTips, s.Detail)
	}

	if totalScore > 100 {
		totalScore = 100
	}
	if totalScore < 0 {
		totalScore = 0
	}

	// Normalize 0-100 sub-scores for legacy progress bars
	contactPct := scalePct(defs[0].Score, defs[0].MaxScore)
	summaryPct := scalePct(defs[1].Score, defs[1].MaxScore)
	expPct := scalePct(defs[2].Score, defs[2].MaxScore)
	skillsPct := scalePct(defs[3].Score, defs[3].MaxScore)
	eduPct := scalePct(defs[4].Score, defs[4].MaxScore)
	writingPct := scalePct(defs[5].Score, defs[5].MaxScore)

	return AtsScoreBreakdown{
		OverallScore:     totalScore,
		Label:            atsScoreLabel(totalScore),
		ContactScore:     contactPct,
		SummaryScore:     summaryPct,
		ExperienceScore:  expPct,
		SkillsScore:      skillsPct,
		EducationScore:   eduPct,
		WritingScore:     writingPct,
		Checks:           checks,
		InsightStrengths: insightStrengths,
		Suggestions:      suggestions,
		Strengths:        legacyStrengths,
		Gaps:             legacyGaps,
		ActionableTips:   legacyTips,
	}
}

func scalePct(score, maxScore int) int {
	if maxScore <= 0 {
		return 0
	}
	return int(math.Round((float64(score) / float64(maxScore)) * 100))
}

func statusForCheck(score, maxScore int) string {
	if score <= 0 {
		return "missing"
	}
	if score >= maxScore {
		return "complete"
	}
	return "partial"
}

func atsScoreLabel(score int) string {
	switch {
	case score >= 85:
		return "Excellent"
	case score >= 70:
		return "Strong"
	case score >= 50:
		return "Building"
	default:
		return "Needs attention"
	}
}

func listPhrase(items []string) string {
	switch len(items) {
	case 0:
		return "the missing details"
	case 1:
		return items[0]
	case 2:
		return items[0] + " and " + items[1]
	default:
		return strings.Join(items[:len(items)-1], ", ") + ", and " + items[len(items)-1]
	}
}

func evalContactCheck(r *ResumeMapping) checkDefinition {
	score := 0
	var missing []string

	if strings.TrimSpace(r.Contact.Name) != "" {
		score += 4
	} else {
		missing = append(missing, "your full name")
	}

	if emailRe.MatchString(strings.TrimSpace(r.Contact.Email)) {
		score += 6
	} else {
		missing = append(missing, "a valid professional email")
	}

	phoneDigits := 0
	for _, ch := range r.Contact.Phone {
		if unicode.IsDigit(ch) {
			phoneDigits++
		}
	}
	if phoneDigits >= 7 {
		score += 4
	} else {
		missing = append(missing, "a reachable phone number")
	}

	if strings.TrimSpace(r.Contact.Location) != "" {
		score += 3
	} else {
		missing = append(missing, "your city or region")
	}

	if len(uniqueNonEmpty(r.Contact.Links)) > 0 {
		score += 3
	} else {
		missing = append(missing, "a portfolio, GitHub, or LinkedIn link")
	}

	return checkDefinition{
		ResumeInsightCheck: ResumeInsightCheck{
			ID:       "contact",
			Label:    "Contact foundation",
			Score:    score,
			MaxScore: 20,
			Status:   statusForCheck(score, 20),
			Detail:   "Name 4 · email 6 · phone 4 · location 3 · professional link 3",
		},
		strengthTitle:    "Recruiter-ready contact block",
		strengthDetail:   "Your essential contact details are present and easy for an ATS to identify.",
		suggestionTitle:  "Complete your contact block",
		suggestionDetail: fmt.Sprintf("Add %s so recruiters can identify and reach you without friction.", listPhrase(missing)),
		strengthThresh:   17,
	}
}

func evalPositioningCheck(r *ResumeMapping) checkDefinition {
	hasHeadline := strings.TrimSpace(r.Headline) != ""
	summaryWords := len(strings.Fields(strings.TrimSpace(r.Summary)))
	hasSummary := summaryWords > 0
	focusedSummary := summaryWords >= 25 && summaryWords <= 120

	score := 0
	if hasHeadline {
		score += 5
	}
	if focusedSummary {
		score += 10
	} else if hasSummary {
		score += 5
	}

	var actions []string
	if !hasHeadline {
		actions = append(actions, "add a role-specific headline")
	}
	if !hasSummary {
		actions = append(actions, "write a 30–120 word professional summary")
	} else if summaryWords < 25 {
		actions = append(actions, "expand the summary with core expertise and quantified outcomes")
	} else if summaryWords > 120 {
		actions = append(actions, "trim the summary to its most relevant 30–120 words")
	}

	return checkDefinition{
		ResumeInsightCheck: ResumeInsightCheck{
			ID:       "positioning",
			Label:    "Professional positioning",
			Score:    score,
			MaxScore: 15,
			Status:   statusForCheck(score, 15),
			Detail:   "Role-specific headline 5 · focused 30–120 word summary 10",
		},
		strengthTitle:    "Clear professional positioning",
		strengthDetail:   fmt.Sprintf("Your headline and %d-word summary quickly establish your engineering value.", summaryWords),
		suggestionTitle:  "Sharpen your opening",
		suggestionDetail: fmt.Sprintf("Please %s to make your target role and value clear in the first scan.", listPhrase(actions)),
		strengthThresh:   10,
	}
}

func collectBullets(r *ResumeMapping) []string {
	var all []string
	for _, exp := range r.Experience {
		if len(exp.Bullets) > 0 {
			for _, b := range exp.Bullets {
				if t := strings.TrimSpace(b.Text); t != "" {
					all = append(all, t)
				}
			}
		} else {
			for _, h := range exp.Highlights {
				if t := strings.TrimSpace(h); t != "" {
					all = append(all, t)
				}
			}
		}
	}
	return all
}

func evalExperienceCheck(r *ResumeMapping) checkDefinition {
	entryCount := len(r.Experience)
	completeEntries := 0
	datedEntries := 0
	for _, exp := range r.Experience {
		if strings.TrimSpace(exp.Role) != "" && strings.TrimSpace(exp.Company) != "" {
			completeEntries++
		}
		if strings.TrimSpace(exp.Start) != "" && (exp.Current || strings.TrimSpace(exp.End) != "") {
			datedEntries++
		}
	}

	bullets := collectBullets(r)
	avgBullets := 0.0
	if entryCount > 0 {
		avgBullets = float64(len(bullets)) / float64(entryCount)
	}

	hasMeasuredImpact := false
	for _, b := range bullets {
		if impactMetricRe.MatchString(b) {
			hasMeasuredImpact = true
			break
		}
	}

	roleScore := 0
	dateScore := 0
	if entryCount > 0 {
		roleScore = int(math.Round((float64(completeEntries) / float64(entryCount)) * 5))
		dateScore = int(math.Round((float64(datedEntries) / float64(entryCount)) * 5))
	}
	bulletScore := 0
	if avgBullets >= 2 {
		bulletScore = 5
	} else if avgBullets >= 1 {
		bulletScore = 3
	}

	score := 0
	if entryCount > 0 {
		score += 5
	}
	score += roleScore + dateScore + bulletScore
	if hasMeasuredImpact {
		score += 5
	}

	var actions []string
	if entryCount == 0 {
		actions = append(actions, "add your most relevant work experience")
	} else {
		if completeEntries < entryCount {
			actions = append(actions, "name the role and employer for every position")
		}
		if datedEntries < entryCount {
			actions = append(actions, "include a complete date range for every position")
		}
		if avgBullets < 2 {
			actions = append(actions, "write at least two achievement bullets per position")
		}
		if !hasMeasuredImpact {
			actions = append(actions, "quantify at least one result with a number or percentage")
		}
	}

	roleWord := "roles are"
	if entryCount == 1 {
		roleWord = "role is"
	}

	return checkDefinition{
		ResumeInsightCheck: ResumeInsightCheck{
			ID:       "experience",
			Label:    "Experience evidence",
			Score:    score,
			MaxScore: 25,
			Status:   statusForCheck(score, 25),
			Detail:   "Experience present 5 · role and employer 5 · dates 5 · bullet depth 5 · measured impact 5",
		},
		strengthTitle:    "Evidence-rich experience",
		strengthDetail:   fmt.Sprintf("%d %s supported by clear, measurable achievements.", entryCount, roleWord),
		suggestionTitle:  "Make your experience more persuasive",
		suggestionDetail: fmt.Sprintf("Please %s to show scope, ownership, and results.", listPhrase(actions)),
		strengthThresh:   20,
	}
}

func evalSkillsCheck(r *ResumeMapping) checkDefinition {
	skillCount := len(uniqueNonEmpty(r.Skills))
	score := 0
	switch {
	case skillCount >= 8:
		score = 15
	case skillCount >= 5:
		score = 10
	case skillCount >= 3:
		score = 6
	case skillCount > 0:
		score = 3
	}

	needed := 8 - skillCount
	if needed < 0 {
		needed = 0
	}

	return checkDefinition{
		ResumeInsightCheck: ResumeInsightCheck{
			ID:       "skills",
			Label:    "Skills coverage",
			Score:    score,
			MaxScore: 15,
			Status:   statusForCheck(score, 15),
			Detail:   "1–2 unique skills 3 · 3–4 skills 6 · 5–7 skills 10 · 8+ skills 15",
		},
		strengthTitle:    "Strong keyword coverage",
		strengthDetail:   fmt.Sprintf("%d distinct skills give recruiters and ATS searches useful role keywords.", skillCount),
		suggestionTitle:  "Add targeted skills",
		suggestionDetail: fmt.Sprintf("List %d more relevant, specific skills to reach the eight-keyword benchmark.", needed),
		strengthThresh:   10,
	}
}

func evalEducationCheck(r *ResumeMapping) checkDefinition {
	eduCount := len(r.Education)
	complete := 0
	for _, edu := range r.Education {
		if strings.TrimSpace(edu.School) != "" && (strings.TrimSpace(edu.Degree) != "" || strings.TrimSpace(edu.Field) != "") {
			complete++
		}
	}
	score := 0
	if eduCount > 0 {
		score = 3 + int(math.Round((float64(complete)/float64(eduCount))*7))
	}

	sugDetail := "Add the institution and degree or field to every education entry."
	if eduCount == 0 {
		sugDetail = "Add your most relevant education or training, including the institution and degree or field."
	}

	return checkDefinition{
		ResumeInsightCheck: ResumeInsightCheck{
			ID:       "education",
			Label:    "Education details",
			Score:    score,
			MaxScore: 10,
			Status:   statusForCheck(score, 10),
			Detail:   "Education section 3 · institution with degree or field 7",
		},
		strengthTitle:    "Complete education history",
		strengthDetail:   "Your education entries clearly identify the institution and area of study.",
		suggestionTitle:  "Complete your education section",
		suggestionDetail: sugDetail,
		strengthThresh:   8,
	}
}

func evalWritingCheck(r *ResumeMapping) checkDefinition {
	bullets := collectBullets(r)
	actionLed := 0
	concise := 0
	for _, b := range bullets {
		first := strings.ToLower(firstWordRe.FindString(b))
		if actionVerbs[first] {
			actionLed++
		}
		wc := len(strings.Fields(b))
		if wc >= 5 && wc <= 35 {
			concise++
		}
	}
	uniqueCount := len(uniqueNonEmpty(bullets))

	actionScore := 0
	conciseScore := 0
	uniqueScore := 0
	if len(bullets) > 0 {
		actionScore = int(math.Round((float64(actionLed) / float64(len(bullets))) * 4))
		conciseScore = int(math.Round((float64(concise) / float64(len(bullets))) * 3))
	}
	if len(bullets) >= 2 {
		uniqueScore = int(math.Round((float64(uniqueCount) / float64(len(bullets))) * 3))
	}
	score := actionScore + conciseScore + uniqueScore

	var actions []string
	if len(bullets) < 2 {
		actions = append(actions, "add at least two accomplishment bullets")
	}
	if len(bullets) > 0 && actionLed < len(bullets) {
		actions = append(actions, "start each bullet with a strong action verb")
	}
	if len(bullets) > 0 && concise < len(bullets) {
		actions = append(actions, "keep each bullet between 5 and 35 words")
	}
	if len(bullets) >= 2 && uniqueCount < len(bullets) {
		actions = append(actions, "remove repeated bullets")
	}

	return checkDefinition{
		ResumeInsightCheck: ResumeInsightCheck{
			ID:       "writing",
			Label:    "Bullet writing quality",
			Score:    score,
			MaxScore: 10,
			Status:   statusForCheck(score, 10),
			Detail:   "Action-led bullets 4 · concise bullets 3 · unique bullets 3",
		},
		strengthTitle:    "Scannable achievement writing",
		strengthDetail:   "Your experience bullets are action-led, concise, and free of repetition.",
		suggestionTitle:  "Tighten your achievement bullets",
		suggestionDetail: fmt.Sprintf("Please %s so key results are easy to scan.", listPhrase(actions)),
		strengthThresh:   7,
	}
}

func evalSupportingCheck(r *ResumeMapping) checkDefinition {
	var sections []string
	for _, p := range r.Projects {
		if strings.TrimSpace(p.Name) != "" || strings.TrimSpace(p.Description) != "" {
			sections = append(sections, "projects")
			break
		}
	}
	if len(uniqueNonEmpty(r.Certifications)) > 0 {
		sections = append(sections, "certifications")
	}
	if len(uniqueNonEmpty(r.Languages)) > 0 {
		sections = append(sections, "languages")
	}

	score := 0
	if len(sections) > 0 {
		score = 5
	}

	return checkDefinition{
		ResumeInsightCheck: ResumeInsightCheck{
			ID:       "supporting",
			Label:    "Supporting evidence",
			Score:    score,
			MaxScore: 5,
			Status:   statusForCheck(score, 5),
			Detail:   "At least one relevant projects, certifications, or languages section 5",
		},
		strengthTitle:    "Useful supporting evidence",
		strengthDetail:   fmt.Sprintf("Your %s section adds context beyond core experience.", listPhrase(sections)),
		suggestionTitle:  "Add relevant supporting evidence",
		suggestionDetail: "Add a projects, certifications, or languages section when it strengthens your fit for the target role.",
		strengthThresh:   5,
	}
}

func uniqueNonEmpty(in []string) []string {
	seen := make(map[string]struct{}, len(in))
	out := make([]string, 0, len(in))
	for _, s := range in {
		s = strings.TrimRight(strings.TrimSpace(s), ".,);]")
		if s == "" {
			continue
		}
		key := strings.ToLower(s)
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = struct{}{}
		out = append(out, s)
	}
	return out
}
