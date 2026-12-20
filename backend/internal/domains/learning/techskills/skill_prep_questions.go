package techskills

import (
	"fmt"
	"strings"
	"unicode"
	"unicode/utf8"
)

func buildQuestionsForSkill(skill *Skill, evidence []ResumeSkillEvidence, targetRole, targetCompany string, nameOf func(id string) string) []SkillInterviewQuestion {
	if skill == nil {
		return []SkillInterviewQuestion{}
	}
	roleLabel := strings.TrimSpace(targetRole)
	if roleLabel == "" {
		roleLabel = "Software Engineer"
	}
	companyClause := ""
	if strings.TrimSpace(targetCompany) != "" {
		companyClause = " at " + strings.TrimSpace(targetCompany)
	}

	questions := make([]SkillInterviewQuestion, 0, 6)

	// Prefer structured curated/derived Encyclopedia questions when present so
	// /learn/tech and Jobs skill-prep draw from one canonical question bank.
	pickedKinds := map[string]bool{}
	pickCurated := func(kinds ...string) *CuratedInterviewQuestion {
		for _, want := range kinds {
			for i := range skill.InterviewQuestions {
				q := &skill.InterviewQuestions[i]
				if q.Kind == want && strings.TrimSpace(q.Question) != "" {
					return q
				}
			}
		}
		return nil
	}
	toPrepQuestion := func(q *CuratedInterviewQuestion, overrideKind string) SkillInterviewQuestion {
		kind := q.Kind
		if overrideKind != "" {
			kind = overrideKind
		}
		model := strings.TrimSpace(q.DeepAnswer)
		if model == "" {
			model = strings.TrimSpace(q.ConciseAnswer)
		}
		return SkillInterviewQuestion{
			ID:            q.ID,
			SkillID:       skill.ID,
			SkillName:     skill.Name,
			Kind:          kind,
			Difficulty:    q.Difficulty,
			Question:      q.Question,
			WhyAsked:      q.WhyAsked,
			KeyPoints:     append([]string(nil), q.KeyPoints...),
			ModelAnswer:   model,
			ConciseAnswer: q.ConciseAnswer,
			DeepAnswer:    q.DeepAnswer,
			RedFlags:      append([]string(nil), q.RedFlags...),
			FollowUps:     append([]string(nil), q.FollowUps...),
			Roles:         append([]string(nil), q.Roles...),
			Source:        q.Source,
		}
	}

	if q := pickCurated("concept"); q != nil {
		questions = append(questions, toPrepQuestion(q, "concept"))
		pickedKinds["concept"] = true
	}
	if q := pickCurated("pitfall", "debugging"); q != nil {
		questions = append(questions, toPrepQuestion(q, "pitfall"))
		pickedKinds["pitfall"] = true
	}
	if q := pickCurated("tradeoff"); q != nil {
		questions = append(questions, toPrepQuestion(q, "tradeoff"))
		pickedKinds["tradeoff"] = true
	}
	if q := pickCurated("system_design"); q != nil {
		questions = append(questions, toPrepQuestion(q, "system_design"))
		pickedKinds["system_design"] = true
	}

	// 1. Concept & Internals question fallback (when no curated concept exists).
	if !pickedKinds["concept"] {
		conceptPrompt := fmt.Sprintf("How does %s work under the hood, and what core invariants must you keep in mind in production?", skill.Name)
		conceptNotes := skill.Summary
		if len(skill.InterviewAngles) > 0 && strings.TrimSpace(skill.InterviewAngles[0].Prompt) != "" {
			conceptPrompt = skill.InterviewAngles[0].Prompt
			if strings.TrimSpace(skill.InterviewAngles[0].Notes) != "" {
				conceptNotes = skill.InterviewAngles[0].Notes
			}
		}
		conceptPoints := make([]string, 0, 4)
		if conceptNotes != "" {
			conceptPoints = append(conceptPoints, conceptNotes)
		}
		for _, rp := range skill.ReviewPoints {
			if len(conceptPoints) >= 4 {
				break
			}
			if rp.Detail != "" {
				conceptPoints = append(conceptPoints, rp.Point+": "+rp.Detail)
			} else {
				conceptPoints = append(conceptPoints, rp.Point)
			}
		}
		if len(conceptPoints) == 0 {
			conceptPoints = append(conceptPoints, skill.Summary)
		}
		followUps := make([]string, 0, 2)
		if len(skill.InterviewAngles) > 1 && strings.TrimSpace(skill.InterviewAngles[1].Prompt) != "" {
			followUps = append(followUps, skill.InterviewAngles[1].Prompt)
		}
		if len(skill.CheatSheet) > 0 {
			followUps = append(followUps, fmt.Sprintf("How would you explain `%s` (%s) to a teammate reviewing your code?", skill.CheatSheet[0].Term, skill.CheatSheet[0].Meaning))
		}

		model := buildConceptModelAnswer(skill, conceptNotes)
		questions = append(questions, SkillInterviewQuestion{
			ID:            fmt.Sprintf("tsq-%s-concept", skill.ID),
			SkillID:       skill.ID,
			SkillName:     skill.Name,
			Kind:          "concept",
			Difficulty:    "core",
			Question:      conceptPrompt,
			WhyAsked:      fmt.Sprintf("Tests whether your %s knowledge goes beyond syntax into runtime behavior and design invariants.", skill.Name),
			KeyPoints:     conceptPoints,
			ModelAnswer:   model,
			ConciseAnswer: conceptNotes,
			DeepAnswer:    model,
			FollowUps:     followUps,
			Source:        "derived",
		})
	}

	// 2. Production Pitfalls & Debugging fallback.
	if !pickedKinds["pitfall"] && len(skill.Pitfalls) > 0 {
		pf0 := skill.Pitfalls[0]
		pitfallPoints := make([]string, 0, len(skill.Pitfalls)+1)
		for _, pf := range skill.Pitfalls {
			if len(pitfallPoints) >= 4 {
				break
			}
			if pf.Detail != "" {
				pitfallPoints = append(pitfallPoints, pf.Title+" — "+pf.Detail)
			} else {
				pitfallPoints = append(pitfallPoints, pf.Title)
			}
		}
		pitfallFollowUps := []string{
			fmt.Sprintf("What metrics, logs, or traces alert you earliest when %s hits this failure mode?", skill.Name),
		}
		model := fmt.Sprintf(
			"In %s, \"%s\" occurs when %s. To diagnose and prevent it in production, I enforce %s and verify behavior under load with targeted instrumentation and regression checks.",
			skill.Name,
			pf0.Title,
			lowerFirst(strings.TrimSuffix(pf0.Detail, ".")),
			firstReviewPointSummary(skill),
		)
		questions = append(questions, SkillInterviewQuestion{
			ID:            fmt.Sprintf("tsq-%s-pitfall", skill.ID),
			SkillID:       skill.ID,
			SkillName:     skill.Name,
			Kind:          "pitfall",
			Difficulty:    "production",
			Question:      fmt.Sprintf("In a production %s codebase, how does \"%s\" happen, how do you diagnose it under load, and what safeguards prevent it?", skill.Name, pf0.Title),
			WhyAsked:      fmt.Sprintf("Separates engineers who have debugged real %s incidents in production from those who have only used happy-path tutorials.", skill.Name),
			KeyPoints:     pitfallPoints,
			ModelAnswer:   model,
			ConciseAnswer: pf0.Title + ": " + pf0.Detail,
			DeepAnswer:    model,
			FollowUps:     pitfallFollowUps,
			Source:        "derived",
		})
	}

	// 3. Architecture Trade-offs fallback.
	if !pickedKinds["tradeoff"] && (len(skill.WhenToUse) > 0 || len(skill.WhenNot) > 0) {
		tradeoffPoints := make([]string, 0, 4)
		for i := 0; i < min(2, len(skill.WhenToUse)); i++ {
			tradeoffPoints = append(tradeoffPoints, "Use when: "+skill.WhenToUse[i])
		}
		for i := 0; i < min(2, len(skill.WhenNot)); i++ {
			tradeoffPoints = append(tradeoffPoints, "Avoid when: "+skill.WhenNot[i])
		}
		altNames := relatedSkillNames(skill, nameOf)
		altClause := "an alternative"
		if len(altNames) > 0 {
			altClause = strings.Join(altNames, " or ")
		}
		model := buildTradeoffModelAnswer(skill, altClause)
		questions = append(questions, SkillInterviewQuestion{
			ID:            fmt.Sprintf("tsq-%s-tradeoff", skill.ID),
			SkillID:       skill.ID,
			SkillName:     skill.Name,
			Kind:          "tradeoff",
			Difficulty:    "staff",
			Question:      fmt.Sprintf("As a %s%s, when is %s the right architectural choice, and under what constraints would you choose %s instead?", roleLabel, companyClause, skill.Name, altClause),
			WhyAsked:      "Evaluates pragmatic system design judgment and ability to justify technology choices by workload constraints.",
			KeyPoints:     tradeoffPoints,
			ModelAnswer:   model,
			ConciseAnswer: model,
			DeepAnswer:    model,
			FollowUps: []string{
				fmt.Sprintf("If you inherited a system where %s was used in one of those 'when not to use' scenarios, how would you migrate or mitigate it incrementally?", skill.Name),
			},
			Source: "derived",
		})
	}

	// 4. Resume-Grounded Experience question (links candidate's experience/project bullet to the Encyclopedia).
	richEv := pickBestEvidence(evidence)
	if richEv != nil {
		hook := formatEvidenceHook(*richEv)
		pitfallHint := firstPitfallOrPoint(skill)
		qText := fmt.Sprintf(
			"On your resume (%s), you wrote: \"%s\". Walk me through how you used %s here — what technical trade-offs or failure modes (such as %s) did you handle, and how did you measure the result?",
			hook,
			truncateRunesClean(richEv.Snippet, 120),
			skill.Name,
			pitfallHint,
		)
		resPoints := []string{
			fmt.Sprintf("Concrete Situation & Task from %s", hook),
			fmt.Sprintf("Specific %s implementation & why it fit (%s)", skill.Name, firstWhenToUseOrSummary(skill)),
			fmt.Sprintf("Production safeguard against %s", pitfallHint),
			"Quantified engineering outcome (latency, throughput, reliability, or delivery velocity)",
		}
		questions = append(questions, SkillInterviewQuestion{
			ID:         fmt.Sprintf("tsq-%s-resume", skill.ID),
			SkillID:    skill.ID,
			SkillName:  skill.Name,
			Kind:       "resume_experience",
			Difficulty: "production",
			Question:   qText,
			WhyAsked:   fmt.Sprintf("Directly verifies the %s claim on your resume with a deep dive into your own shipped work.", skill.Name),
			ResumeHook: fmt.Sprintf("%s — \"%s\"", hook, truncateRunesClean(richEv.Snippet, 100)),
			KeyPoints:  resPoints,
			ModelAnswer: fmt.Sprintf(
				"In my work on %s (Situation/Task), we needed to deliver \"%s\" reliably under production constraints. I applied %s specifically because %s, while guarding against %s by %s (Action). As a result, we delivered measurable reliability and performance gains in production (Result).",
				hook,
				truncateRunesClean(richEv.Snippet, 90),
				skill.Name,
				lowerFirst(strings.TrimSuffix(firstWhenToUseOrSummary(skill), ".")),
				pitfallHint,
				lowerFirst(strings.TrimSuffix(firstReviewPointSummary(skill), ".")),
			),
			FollowUps: []string{
				fmt.Sprintf("If traffic or data volume on that %s path grew 10x tomorrow, what would break first and how would you re-architect it?", skill.Name),
			},
		})
	} else {
		pitfallHint := firstPitfallOrPoint(skill)
		questions = append(questions, SkillInterviewQuestion{
			ID:         fmt.Sprintf("tsq-%s-resume", skill.ID),
			SkillID:    skill.ID,
			SkillName:  skill.Name,
			Kind:       "resume_experience",
			Difficulty: "production",
			Question:   fmt.Sprintf("You highlight %s for %s roles%s. Walk through a real production system or project where you relied on %s, how you handled %s, and what measurable impact it had.", skill.Name, roleLabel, companyClause, skill.Name, pitfallHint),
			WhyAsked:   fmt.Sprintf("Prompts you to anchor %s in a concrete STAR story from your engineering experience.", skill.Name),
			ResumeHook: fmt.Sprintf("Listed in Resume Skills: %s", skill.Name),
			KeyPoints: []string{
				"Frame Situation & Task with concrete system scale or constraints",
				fmt.Sprintf("Explain why %s was chosen (%s)", skill.Name, firstWhenToUseOrSummary(skill)),
				fmt.Sprintf("Detail how you handled %s in implementation", pitfallHint),
				"Close with a measurable Result (p99 latency, error rate, cost, or delivery speed)",
			},
			ModelAnswer: fmt.Sprintf(
				"In a recent system where %s was on the critical path (Situation), my goal was to ensure predictable performance and maintainability (Task). I leveraged %s because %s, and prevented %s by enforcing %s (Action). This cut tail latency and prevented production regressions (Result).",
				skill.Name,
				skill.Name,
				lowerFirst(strings.TrimSuffix(firstWhenToUseOrSummary(skill), ".")),
				pitfallHint,
				lowerFirst(strings.TrimSuffix(firstReviewPointSummary(skill), ".")),
			),
			FollowUps: []string{
				fmt.Sprintf("Which resume bullet could you tighten so hiring managers immediately see your impact with %s?", skill.Name),
			},
		})
	}

	return questions
}

func pickBestEvidence(evs []ResumeSkillEvidence) *ResumeSkillEvidence {
	for i := range evs {
		if evs[i].Source == "experience" && evs[i].Snippet != "" {
			return &evs[i]
		}
	}
	for i := range evs {
		if evs[i].Source == "project" && evs[i].Snippet != "" {
			return &evs[i]
		}
	}
	for i := range evs {
		if evs[i].Source == "summary" && evs[i].Snippet != "" {
			return &evs[i]
		}
	}
	return nil
}

func formatEvidenceHook(ev ResumeSkillEvidence) string {
	switch ev.Source {
	case "experience":
		if ev.Role != "" && ev.Company != "" {
			return ev.Role + " at " + ev.Company
		}
		if ev.Company != "" {
			return ev.Company
		}
		if ev.Role != "" {
			return ev.Role
		}
		return "Work Experience"
	case "project":
		if ev.ProjectName != "" {
			return "Project " + ev.ProjectName
		}
		return "Project"
	default:
		return "Resume Summary"
	}
}

func buildConceptModelAnswer(skill *Skill, notes string) string {
	var parts []string
	if strings.TrimSpace(notes) != "" {
		parts = append(parts, strings.TrimSpace(notes))
	} else if strings.TrimSpace(skill.Summary) != "" {
		parts = append(parts, strings.TrimSpace(skill.Summary))
	}
	for i := 0; i < min(2, len(skill.ReviewPoints)); i++ {
		rp := skill.ReviewPoints[i]
		if rp.Detail != "" {
			parts = append(parts, fmt.Sprintf("Key invariant — %s: %s", rp.Point, rp.Detail))
		} else {
			parts = append(parts, fmt.Sprintf("Key invariant: %s.", rp.Point))
		}
	}
	return strings.Join(parts, " ")
}

func buildTradeoffModelAnswer(skill *Skill, altClause string) string {
	useText := skill.Summary
	if len(skill.WhenToUse) > 0 {
		useText = strings.Join(skill.WhenToUse[:min(2, len(skill.WhenToUse))], "; ")
	}
	notText := "operational overhead outweighs its strengths"
	if len(skill.WhenNot) > 0 {
		notText = strings.Join(skill.WhenNot[:min(2, len(skill.WhenNot))], "; ")
	}
	return fmt.Sprintf(
		"I reach for %s when %s. Conversely, I avoid %s and evaluate %s when %s.",
		skill.Name,
		lowerFirst(strings.TrimSuffix(useText, ".")),
		skill.Name,
		altClause,
		lowerFirst(strings.TrimSuffix(notText, ".")),
	)
}

func firstReviewPointSummary(skill *Skill) string {
	if len(skill.ReviewPoints) > 0 {
		rp := skill.ReviewPoints[0]
		if rp.Detail != "" {
			return rp.Point + " (" + rp.Detail + ")"
		}
		return rp.Point
	}
	return skill.Summary
}

func firstPitfallOrPoint(skill *Skill) string {
	if len(skill.Pitfalls) > 0 && skill.Pitfalls[0].Title != "" {
		return skill.Pitfalls[0].Title
	}
	if len(skill.ReviewPoints) > 0 && skill.ReviewPoints[0].Point != "" {
		return skill.ReviewPoints[0].Point
	}
	return "scaling and edge-case failure modes"
}

func firstWhenToUseOrSummary(skill *Skill) string {
	if len(skill.WhenToUse) > 0 && skill.WhenToUse[0] != "" {
		return skill.WhenToUse[0]
	}
	return skill.Summary
}

// relatedSkillNames names up to two encyclopedia alternatives to this skill,
// the ones an interviewer would weigh it against. Prerequisites and companions
// are not alternatives, so a skill without any gets none.
func relatedSkillNames(skill *Skill, nameOf func(id string) string) []string {
	var out []string
	seen := make(map[string]bool)
	for _, r := range skill.Related {
		if r.Kind != "alternative" || r.ToID == "" || seen[r.ToID] {
			continue
		}
		seen[r.ToID] = true
		name := r.ToID
		if nameOf != nil {
			name = nameOf(r.ToID)
		}
		out = append(out, name)
		if len(out) >= 2 {
			break
		}
	}
	return out
}

func lowerFirst(s string) string {
	s = strings.TrimSpace(s)
	if len(s) == 0 {
		return s
	}
	// Keep acronyms like "SQL", "HTTP", "DOM", "GC" uppercase.
	if len(s) >= 2 && s[0] >= 'A' && s[0] <= 'Z' && s[1] >= 'A' && s[1] <= 'Z' {
		return s
	}
	r, size := utf8.DecodeRuneInString(s)
	return string(unicode.ToLower(r)) + s[size:]
}

// skillName is the display name for a catalog id, or the id itself when the
// entry is unknown.
func (s *catalogSnapshot) skillName(id string) string {
	if s != nil {
		if sk := s.full.byID[id]; sk != nil && sk.Name != "" {
			return sk.Name
		}
	}
	return id
}
