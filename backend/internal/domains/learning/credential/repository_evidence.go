package credential

import (
	"context"
	"errors"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// GetProblemEvidence reads the strict issuance-gate subset from problem_progress
// via the catalog alias port and learning progress port.
// Returns (nil, false, nil) when the learner has no progress row for the problem.
func (r *Repository) GetProblemEvidence(ctx context.Context, profileID, problemID string) (*ProblemEvidenceInput, bool, error) {
	if _, err := database.ParseUUID(profileID); err != nil {
		return nil, false, err
	}
	if r.catalog == nil || r.progress == nil {
		return nil, false, errors.New("credential catalog/progress ports not configured")
	}
	ids, err := r.catalog.ProblemAliasIDs(ctx, problemID)
	if err != nil {
		return nil, false, err
	}
	row, ok, err := r.progress.ProblemEvidenceByIDs(ctx, profileID, ids, problemID)
	if err != nil || !ok || row == nil {
		return nil, false, err
	}
	return &ProblemEvidenceInput{
		ProblemID:         problemID,
		RunPassed:         row.RunPassed,
		RunPassedAssisted: row.RunPassed && row.RunPassedAssisted,
		RunPassedVersion:  row.RunPassedVersion,
		RunPassedAt:       row.RunPassedAt,
		SourceSHA256:      row.SourceSHA256,
		JudgeBundleSHA256: row.JudgeBundleSHA256,
	}, true, nil
}

// GetInterviewForAttest loads an ended interview session owned by the attesting
// host, returning the timeline bytes so the caller can digest them.
func (r *Repository) GetInterviewForAttest(ctx context.Context, interviewID, hostProfileID string) (*InterviewEvidenceInput, []byte, bool, error) {
	if _, ok := database.ResourceUUID(interviewID); !ok {
		return nil, nil, false, nil
	}
	if _, err := database.ParseUUID(hostProfileID); err != nil {
		return nil, nil, false, err
	}
	if r.interviews == nil {
		return nil, nil, false, errors.New("credential interview evidence port not configured")
	}
	sess, err := r.interviews.GetSessionForAttest(ctx, interviewID)
	if err != nil {
		return nil, nil, false, err
	}
	if sess == nil || sess.OwnerProfileID != hostProfileID {
		return nil, nil, false, nil
	}
	if sess.Status != "ended" || sess.EndedAt == nil {
		return nil, nil, false, nil
	}
	approved, err := r.interviews.ListApprovedParticipantIDs(ctx, interviewID)
	if err != nil {
		return nil, nil, false, err
	}
	seen := map[string]struct{}{}
	var participants []string
	add := func(id string) {
		id = strings.TrimSpace(id)
		if id == "" {
			return
		}
		if _, dup := seen[id]; dup {
			return
		}
		seen[id] = struct{}{}
		participants = append(participants, id)
	}
	add(sess.OwnerProfileID)
	for _, id := range approved {
		add(id)
	}
	end := *sess.EndedAt
	in := &InterviewEvidenceInput{
		InterviewID:           interviewID,
		Title:                 sess.Title,
		CanvasLocked:          sess.CanvasLocked,
		Recommendation:        sess.Recommendation,
		RubricScores:          rubricScores(sess.Rubric),
		ParticipantProfileIDs: participants,
		EndedAt:               &end,
	}
	if !sess.CreatedAt.IsZero() {
		in.DurationSecs = int64(end.Sub(sess.CreatedAt).Seconds())
		if in.DurationSecs < 0 {
			in.DurationSecs = 0
		}
	}
	return in, sess.Timeline, true, nil
}
