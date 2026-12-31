package app

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/career/interview"
	"github.com/LinearBits/linear-bits/internal/domains/collab/collab"
	"github.com/LinearBits/linear-bits/internal/domains/learning/certifications"
	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/domains/learning/credential"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/realtime/hub"
)

// BindRoomHub finds the hub's RoomAccess through a runtime interface
// assertion; this keeps a signature drift from silently switching off
// read-only collab connections.
var _ collab.RoomAccessLookup = (*hub.Hub)(nil)

// collabInterviewAdapter lets the collab token minter authorize interview
// documents, exposing only the ownership and guest-link fields it needs.
type collabInterviewAdapter struct{ repo *interview.Repository }

func (a collabInterviewAdapter) InterviewDoc(ctx context.Context, sessionID string) (*collab.InterviewDoc, error) {
	// The repository already reports a malformed id or a missing row as (nil,
	// nil), so anything left here is a real failure. Reporting it as a miss would
	// make a database outage look like revoked collab access.
	// The lean read: the relay re-checks every live connection through here.
	sess, err := a.repo.GetInterviewSessionAccess(ctx, sessionID)
	if err != nil {
		return nil, err
	}
	if sess == nil {
		return nil, nil
	}
	doc := collab.InterviewDoc{
		GuestToken:       sess.GuestToken,
		GuestLinkEnabled: sess.GuestLinkEnabled,
		CanvasLocked:     sess.CanvasLocked,
		Status:           sess.Status,
	}
	if sess.OwnerProfileID != nil {
		doc.OwnerProfileID = *sess.OwnerProfileID
	}
	// Keyed the way the /ws handler keys the hub room a client joins with it.
	if sess.RoomCode != nil {
		doc.RoomCode = hub.NormalizeRoomCode(*sess.RoomCode)
	}
	return &doc, nil
}

func (a collabInterviewAdapter) RoomCodeSession(ctx context.Context, doc string) (string, string, bool, error) {
	sess, err := a.roomCodeSession(ctx, doc)
	if err != nil || sess == nil {
		return "", "", false, err
	}
	owner := ""
	if sess.OwnerProfileID != nil {
		owner = *sess.OwnerProfileID
	}
	return sess.ID, owner, sess.Status == "active", nil
}

// roomCodeSession is the session holding doc as its room code, whatever its
// status, or nil.
func (a collabInterviewAdapter) roomCodeSession(ctx context.Context, doc string) (*interview.InterviewSession, error) {
	// Only a name made purely of room-code characters can be a room code;
	// NormalizeRoomCode would otherwise strip "-" and "_" and match a different code.
	code := hub.NormalizeRoomCode(doc)
	if code == "" || code != strings.ToUpper(doc) {
		return nil, nil
	}
	return a.repo.GetInterviewSessionAccessByRoomCodeAny(ctx, code)
}

func (a collabInterviewAdapter) RecordParticipant(ctx context.Context, sessionID, profileID, role string) error {
	return a.repo.RecordParticipant(ctx, sessionID, profileID, role)
}

func (a collabInterviewAdapter) ParticipantAdmission(ctx context.Context, sessionID, profileID string) (string, error) {
	p, err := a.repo.GetParticipant(ctx, sessionID, profileID)
	if err != nil {
		return "", err
	}
	if p == nil {
		return "", nil
	}
	return p.AdmissionStatus, nil
}

// calendlyInterviewAdapter lets the calendly reserve path provision interview
// sessions through the interview repository, exposing only the session id.
type calendlyInterviewAdapter struct{ repo *interview.Repository }

func (a calendlyInterviewAdapter) CreateInterviewSession(ctx context.Context, ownerID, title string) (string, error) {
	sess, err := a.repo.CreateInterviewSession(ctx, ownerID, title, "interview")
	if err != nil {
		return "", err
	}
	return sess.ID, nil
}

func (a calendlyInterviewAdapter) CreateInterviewSessionForBooking(ctx context.Context, bookingID, ownerID, title string) (string, error) {
	return a.repo.CreateInterviewSessionForBooking(ctx, bookingID, ownerID, title)
}

// calendlyLinkOwnership verifies booking link targets belong to the caller:
// interview sessions through the interview repository, Jobs jobs and
// applications through jobs (same database).
type calendlyLinkOwnership struct {
	jobs       *jobsBridge
	remoteJobs interface {
		OwnsApplication(ctx context.Context, ownerID, applicationID string) (bool, error)
		OwnsJob(ctx context.Context, ownerID, jobID string) (bool, error)
	}
	interviews *interview.Repository
}

func (a calendlyLinkOwnership) OwnsApplication(ctx context.Context, ownerID, applicationID string) (bool, error) {
	if a.jobs != nil && a.jobs.Mounted() {
		return a.jobs.OwnsApplication(ctx, ownerID, applicationID)
	}
	if a.remoteJobs != nil {
		return a.remoteJobs.OwnsApplication(ctx, ownerID, applicationID)
	}
	return false, nil
}

func (a calendlyLinkOwnership) OwnsJob(ctx context.Context, ownerID, jobID string) (bool, error) {
	if a.jobs != nil && a.jobs.Mounted() {
		return a.jobs.OwnsJob(ctx, ownerID, jobID)
	}
	if a.remoteJobs != nil {
		return a.remoteJobs.OwnsJob(ctx, ownerID, jobID)
	}
	return false, nil
}

func (a calendlyLinkOwnership) OwnsInterviewSession(ctx context.Context, ownerID, sessionID string) (bool, error) {
	sess, err := a.interviews.GetInterviewSession(ctx, sessionID)
	if err != nil {
		return false, err
	}
	if sess == nil || sess.OwnerProfileID == nil {
		return false, nil
	}
	return *sess.OwnerProfileID == ownerID, nil
}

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
