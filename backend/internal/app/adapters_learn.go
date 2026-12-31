//go:build !no_learn

package app

import (
	"context"
	"errors"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/learning/certifications"
	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/domains/learning/credential"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// certEvidenceAdapter adapts learning.Repository to certifications.EvidenceSource.
type certEvidenceAdapter struct{ repo *learning.Repository }

func (a certEvidenceAdapter) StandingEvidence(ctx context.Context, ownerID string, now time.Time) (certifications.Evidence, error) {
	rew, err := a.repo.RewardEvidence(ctx, ownerID, now)
	return certifications.Evidence{
		ProblemsSolved:   rew.AttestedSolves,
		CoursesCompleted: rew.CoursesCompleted,
		BestDayStreak:    rew.BestStudyDayStreak,
		DailyChallenges:  rew.DailyCompletions,
		ReviewReps:       rew.ReviewReps,
	}, err
}

// courseEvidenceAdapter adapts learning's course evidence (the rule that
// latches course completion) to credential.CourseEvidenceSource, so track
// credentials issue exactly when a course is complete.
type courseEvidenceAdapter struct{ repo *learning.Repository }

func (a courseEvidenceAdapter) CourseEvidence(ctx context.Context, profileID, courseID string) (credential.CourseEvidence, error) {
	ev, err := a.repo.CourseEvidence(ctx, profileID, courseID)
	if err != nil {
		return credential.CourseEvidence{}, err
	}
	out := credential.CourseEvidence{
		CourseID: ev.CourseID, Complete: ev.Complete, CompletedAt: ev.CompletedAt,
		Items: make([]credential.CourseEvidenceItem, len(ev.Items)),
	}
	for i, item := range ev.Items {
		out.Items[i] = credential.CourseEvidenceItem{
			ItemID: item.ItemID, Kind: item.Kind, ContentVersion: item.ContentVersion,
			EvidenceVersion: item.EvidenceVersion, Complete: item.Complete, Assisted: item.Assisted,
		}
	}
	return out, nil
}

// credentialStore is the credential repository composed with learning's
// course evidence; pass it to credential.NewHandler so track issuance signs
// that rule (a bare repository answers 503 for track credentials).
type credentialStore struct {
	*credential.Repository
	courseEvidenceAdapter
}

// contentStore is the content repository composed with learning's
// solution-view ledger; pass it to content.NewHandler so serving a reference
// solution marks later passes assisted (a bare repository answers 503 to a
// signed-in learner's solutions request).
type contentStore struct {
	*content.Repository
	solutionViews *learning.Repository
}

func (s contentStore) RecordSolutionView(ctx context.Context, profileID, problemID, itemID string) error {
	return s.solutionViews.RecordSolutionView(ctx, profileID, problemID, itemID)
}

func (s contentStore) RecordPracticeAnswer(ctx context.Context, profileID string, a content.PracticeAnswer) (bool, error) {
	return s.solutionViews.RecordPracticeAnswer(ctx, profileID, learning.PracticeAnswer(a))
}

var (
	_ credential.Store                = credentialStore{}
	_ credential.CourseEvidenceSource = credentialStore{}
	_ content.Store                   = contentStore{}
	_ content.SolutionViewRecorder    = contentStore{}
	_ content.PracticeAnswerRecorder  = contentStore{}
)

// certMinterAdapter adapts credential.Handler to certifications.CredentialMinter.
type certMinterAdapter struct{ handler *credential.Handler }

func (a certMinterAdapter) IssuanceAvailable() (int, string) {
	return a.handler.IssuanceAvailable()
}

func (a certMinterAdapter) HeldCertification(ctx context.Context, holderProfileID, certificationID, rulesVersion string) (any, string, bool, error) {
	cred, held, err := a.handler.HeldCertification(ctx, holderProfileID, certificationID, rulesVersion)
	if err != nil || !held || cred == nil {
		return nil, "", held, err
	}
	return cred, cred.Status, true, nil
}

func (a certMinterAdapter) IssueCertification(ctx context.Context, holderProfileID string, in certifications.ClaimEvidence) (any, int, string) {
	return a.handler.IssueCertification(ctx, holderProfileID, credential.CertificationEvidenceInput{
		CertificationID:  in.CertificationID,
		RulesVersion:     in.RulesVersion,
		ProblemsSolved:   in.ProblemsSolved,
		CoursesCompleted: in.CoursesCompleted,
		BestDayStreak:    in.BestDayStreak,
		DailyChallenges:  in.DailyChallenges,
		ReviewReps:       in.ReviewReps,
	})
}

// contentGradeKeyBridge adapts content.GradeKeyLoader to learning.CheckpointGradeKeyLoader.
type contentGradeKeyBridge struct {
	Loader *content.GradeKeyLoader
}

func (b contentGradeKeyBridge) LoadPublishedGradeKey(ctx context.Context, p *identitykit.Profile, id string) (*learning.CheckpointGradeKey, error) {
	if b.Loader == nil {
		return nil, nil
	}
	key, err := b.Loader.LoadPublishedGradeKey(ctx, p, id)
	if err != nil {
		if errors.Is(err, content.ErrGradeKeyLocked) {
			return nil, learning.ErrCheckpointLocked
		}
		return nil, err
	}
	if key == nil {
		return nil, nil
	}
	return &learning.CheckpointGradeKey{
		ID:                      key.ID,
		PassPct:                 key.PassPct,
		ContentVersion:          key.ContentVersion,
		CorrectChoiceByQuestion: key.CorrectChoiceByQuestion,
		QuestionIDs:             key.QuestionIDs,
		DrawQuestionIDs:         key.DrawQuestionIDs,
		ChoiceIDsByQuestion:     key.ChoiceIDsByQuestion,
	}, nil
}
