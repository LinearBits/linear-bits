//go:build !no_learn

package app

import (
	"context"
	"errors"

	"github.com/LinearBits/linear-bits/internal/domains/learning/techskills"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

type jobsTechSkillsAdapter struct {
	handler *techskills.Handler
}

func newJobsTechSkillsAdapter(h *techskills.Handler) jobcontract.SkillPrepProvider {
	if h == nil {
		return nil
	}
	return jobsTechSkillsAdapter{handler: h}
}

func (a jobsTechSkillsAdapter) BuildSkillPrep(ctx context.Context, req jobcontract.SkillPrepRequest) (*jobcontract.SkillPrepPlan, error) {
	plan, err := a.handler.BuildSkillPrep(ctx, techskills.SkillPrepRequest{
		Resume:         req.Resume,
		Skills:         req.Skills,
		TargetRole:     req.TargetRole,
		TargetCompany:  req.TargetCompany,
		JobDescription: req.JobDescription,
	})
	if err != nil {
		if errors.Is(err, techskills.ErrTooManyPrepSkills) {
			return nil, jobcontract.ErrTooManyPrepSkills
		}
		return nil, err
	}
	if plan == nil {
		return nil, nil
	}
	items := make([]jobcontract.ResumeSkillPrepItem, 0, len(plan.Items))
	for _, it := range plan.Items {
		pitfalls := make([]jobcontract.SkillPitfall, 0, len(it.Skill.Pitfalls))
		for _, pf := range it.Skill.Pitfalls {
			pitfalls = append(pitfalls, jobcontract.SkillPitfall{Title: pf.Title, Detail: pf.Detail})
		}
		angles := make([]jobcontract.SkillInterviewAngle, 0, len(it.Skill.InterviewAngles))
		for _, ag := range it.Skill.InterviewAngles {
			angles = append(angles, jobcontract.SkillInterviewAngle{Prompt: ag.Prompt, Notes: ag.Notes})
		}
		cheat := make([]jobcontract.SkillCheatSheetEntry, 0, len(it.Skill.CheatSheet))
		for _, cs := range it.Skill.CheatSheet {
			cheat = append(cheat, jobcontract.SkillCheatSheetEntry{Term: cs.Term, Meaning: cs.Meaning})
		}
		examples := make([]jobcontract.SkillUsageExample, 0, len(it.Skill.UsageExamples))
		for _, ex := range it.Skill.UsageExamples {
			examples = append(examples, jobcontract.SkillUsageExample{Title: ex.Title, Lang: ex.Lang, Code: ex.Code, Note: ex.Note})
		}
		reviews := make([]jobcontract.SkillReviewPoint, 0, len(it.Skill.ReviewPoints))
		for _, rp := range it.Skill.ReviewPoints {
			reviews = append(reviews, jobcontract.SkillReviewPoint{Point: rp.Point, Detail: rp.Detail})
		}
		related := make([]jobcontract.SkillRelation, 0, len(it.Skill.Related))
		for _, rel := range it.Skill.Related {
			related = append(related, jobcontract.SkillRelation{ToID: rel.ToID, Kind: rel.Kind})
		}
		evidence := make([]jobcontract.ResumeSkillEvidence, 0, len(it.Evidence))
		for _, ev := range it.Evidence {
			evidence = append(evidence, jobcontract.ResumeSkillEvidence{
				Source: ev.Source, Role: ev.Role, Company: ev.Company, ProjectName: ev.ProjectName, Snippet: ev.Snippet,
			})
		}
		questions := make([]jobcontract.SkillInterviewQuestion, 0, len(it.Questions))
		for _, q := range it.Questions {
			questions = append(questions, jobcontract.SkillInterviewQuestion{
				ID: q.ID, SkillID: q.SkillID, SkillName: q.SkillName, Kind: q.Kind, Difficulty: q.Difficulty,
				Question: q.Question, WhyAsked: q.WhyAsked, ResumeHook: q.ResumeHook,
				KeyPoints: q.KeyPoints, ModelAnswer: q.ModelAnswer,
				ConciseAnswer: q.ConciseAnswer, DeepAnswer: q.DeepAnswer,
				RedFlags: q.RedFlags, FollowUps: q.FollowUps, Roles: q.Roles, Source: q.Source,
			})
		}
		var curatedQs []jobcontract.SkillCuratedQuestion
		if len(it.Skill.InterviewQuestions) > 0 {
			curatedQs = make([]jobcontract.SkillCuratedQuestion, 0, len(it.Skill.InterviewQuestions))
			for _, q := range it.Skill.InterviewQuestions {
				curatedQs = append(curatedQs, jobcontract.SkillCuratedQuestion{
					ID: q.ID, Kind: q.Kind, Difficulty: q.Difficulty, Question: q.Question,
					WhyAsked: q.WhyAsked, KeyPoints: q.KeyPoints, ConciseAnswer: q.ConciseAnswer,
					DeepAnswer: q.DeepAnswer, RedFlags: q.RedFlags, FollowUps: q.FollowUps,
					Roles: q.Roles, Source: q.Source,
				})
			}
		}
		var resumeSignals *jobcontract.SkillResumeSignals
		if it.Skill.ResumeSignals != nil {
			levels := make([]jobcontract.SkillExpertiseLevel, 0, len(it.Skill.ResumeSignals.ExpertiseLevels))
			for _, lvl := range it.Skill.ResumeSignals.ExpertiseLevels {
				levels = append(levels, jobcontract.SkillExpertiseLevel{Level: lvl.Level, Signals: lvl.Signals})
			}
			resumeSignals = &jobcontract.SkillResumeSignals{
				CanonicalCategory:    it.Skill.ResumeSignals.CanonicalCategory,
				TypicalRoles:         it.Skill.ResumeSignals.TypicalRoles,
				ExpertiseLevels:      levels,
				StrongBulletPatterns: it.Skill.ResumeSignals.StrongBulletPatterns,
				WeakBulletFlags:      it.Skill.ResumeSignals.WeakBulletFlags,
				VerificationHints:    it.Skill.ResumeSignals.VerificationHints,
				ATSAliases:           it.Skill.ResumeSignals.ATSAliases,
			}
		}
		var scaleProfile *jobcontract.SkillScaleProfile
		if it.Skill.ScaleProfile != nil {
			scaleProfile = &jobcontract.SkillScaleProfile{
				LatencyTier:     it.Skill.ScaleProfile.LatencyTier,
				OpsComplexity:   it.Skill.ScaleProfile.OpsComplexity,
				LearningCurve:   it.Skill.ScaleProfile.LearningCurve,
				Maturity:        it.Skill.ScaleProfile.Maturity,
				BestForWorkload: it.Skill.ScaleProfile.BestForWorkload,
			}
		}
		var incidents []jobcontract.SkillIncidentPlaybook
		if len(it.Skill.IncidentPlaybooks) > 0 {
			incidents = make([]jobcontract.SkillIncidentPlaybook, 0, len(it.Skill.IncidentPlaybooks))
			for _, pb := range it.Skill.IncidentPlaybooks {
				incidents = append(incidents, jobcontract.SkillIncidentPlaybook{
					Symptom: pb.Symptom, RootCause: pb.RootCause, Mitigation: pb.Mitigation,
				})
			}
		}
		var courseLinks []jobcontract.SkillCourseBridge
		if len(it.Skill.CourseLinks) > 0 {
			courseLinks = make([]jobcontract.SkillCourseBridge, 0, len(it.Skill.CourseLinks))
			for _, cl := range it.Skill.CourseLinks {
				courseLinks = append(courseLinks, jobcontract.SkillCourseBridge{
					CourseSlug: cl.CourseSlug, Title: cl.Title, Path: cl.Path, Focus: cl.Focus,
				})
			}
		}
		items = append(items, jobcontract.ResumeSkillPrepItem{
			Skill: jobcontract.Skill{
				ID: it.Skill.ID, Name: it.Skill.Name, LexiconName: it.Skill.LexiconName, Kind: it.Skill.Kind,
				CategoryIDs: it.Skill.CategoryIDs, Aliases: it.Skill.Aliases, Summary: it.Skill.Summary,
				Description: it.Skill.Description, WhenToUse: it.Skill.WhenToUse, WhenNot: it.Skill.WhenNot,
				Pitfalls: pitfalls, InterviewAngles: angles, InterviewQuestions: curatedQs,
				ResumeSignals: resumeSignals, CheatSheet: cheat, DocsURL: it.Skill.DocsURL,
				UsageExamples: examples, ReviewPoints: reviews, ProductionChecklist: it.Skill.ProductionChecklist,
				ScaleProfile: scaleProfile, IncidentPlaybooks: incidents, CourseLinks: courseLinks,
				Related: related, Icon: it.Skill.Icon, SortOrder: it.Skill.SortOrder,
				Metadata: it.Skill.Metadata, Archived: it.Skill.Archived,
			},
			MatchedFrom:      it.MatchedFrom,
			DeclaredInSkills: it.DeclaredInSkills,
			InJobDescription: it.InJobDescription,
			ResumeCategory:   it.ResumeCategory,
			Evidence:         evidence,
			Questions:        questions,
		})
	}
	return &jobcontract.SkillPrepPlan{
		TargetRole:        plan.TargetRole,
		TargetCompany:     plan.TargetCompany,
		TotalResumeSkills: plan.TotalResumeSkills,
		MatchedCount:      plan.MatchedCount,
		UnmatchedSkills:   plan.UnmatchedSkills,
		MissingJobSkills:  plan.MissingJobSkills,
		Items:             items,
		Source:            plan.Source,
	}, nil
}
