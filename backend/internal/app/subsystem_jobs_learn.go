//go:build !no_learn

package app

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/learning/credential"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

type studyEventCounter interface {
	CountStudyEventsInWindow(ctx context.Context, profileID string, since, until time.Time) (eventsCount, activeUTCDays int, err error)
}

type jobsLearningEvidenceAdapter struct {
	studyEvents studyEventCounter
	learning    *learning.Repository
	credentials *credential.Repository
}

func newJobsLearningEvidenceAdapter(studyEvents studyEventCounter, learningRepo *learning.Repository, credentialRepo *credential.Repository) jobcontract.LearningEvidenceReader {
	if studyEvents == nil && learningRepo == nil && credentialRepo == nil {
		return nil
	}
	return jobsLearningEvidenceAdapter{
		studyEvents: studyEvents,
		learning:    learningRepo,
		credentials: credentialRepo,
	}
}

func (a jobsLearningEvidenceAdapter) ListIssuedPublicCredentials(ctx context.Context, profileID string, limit int) ([]jobcontract.IssuedCredentialSummary, error) {
	if a.credentials == nil {
		return nil, nil
	}
	rows, err := a.credentials.ListIssuedPublicSummaries(ctx, profileID, limit)
	if err != nil {
		return nil, err
	}
	out := make([]jobcontract.IssuedCredentialSummary, len(rows))
	for i, v := range rows {
		out[i] = jobcontract.IssuedCredentialSummary{
			ID:             v.ID,
			SubjectKind:    v.SubjectKind,
			SubjectID:      v.SubjectID,
			ContentVersion: v.ContentVersion,
			Evidence:       v.Evidence,
			PublicSlug:     v.PublicSlug,
			IssuedAt:       v.IssuedAt,
		}
	}
	return out, nil
}

func (a jobsLearningEvidenceAdapter) ResumePortfolioProgress(ctx context.Context, profileID string) (jobcontract.ResumePortfolioProgress, error) {
	if a.learning == nil {
		return jobcontract.ResumePortfolioProgress{}, nil
	}
	solved, mastered, streak, err := a.learning.ResumePortfolioProgress(ctx, profileID)
	if err != nil {
		return jobcontract.ResumePortfolioProgress{}, err
	}
	return jobcontract.ResumePortfolioProgress{
		SolvedCount:    solved,
		MasteredCount:  mastered,
		BestStreakDays: streak,
	}, nil
}

func (a jobsLearningEvidenceAdapter) WeeklyLearningProgress(ctx context.Context, profileID string, since, until time.Time) (jobcontract.WeeklyLearningProgress, error) {
	var out jobcontract.WeeklyLearningProgress
	if a.studyEvents != nil {
		events, activeDays, err := a.studyEvents.CountStudyEventsInWindow(ctx, profileID, since, until)
		if err != nil {
			return out, err
		}
		out.StudyEventsCount = events
		out.ActiveUTCDays = activeDays
	}
	if a.learning != nil {
		totalSolved, solvedInWindow, openMistakes, err := a.learning.WeeklyLearningProgress(ctx, profileID, since, until)
		if err != nil {
			return out, err
		}
		out.TotalSolved = totalSolved
		out.SolvedInWindow = solvedInWindow
		out.OpenMistakes = openMistakes
	}
	return out, nil
}

func jobsLearnPortsForSubsystem(learn *serviceLearnFields) (jobcontract.LearningEvidenceReader, jobcontract.SkillPrepProvider) {
	if learn == nil {
		return nil, nil
	}
	var studyEvents studyEventCounter
	if learn.learningRepo != nil {
		studyEvents = learn.learningRepo
	}
	return newJobsLearningEvidenceAdapter(studyEvents, learn.learningRepo, learn.credRepo), newJobsTechSkillsAdapter(learn.techskills)
}
