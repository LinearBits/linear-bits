package credential

import (
	"context"
	"encoding/hex"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgtype"
)

// problemEvidenceQuery reads the learner's progress row for a problem under
// either of its ids. A verified run latches under the catalog item id the runner
// challenged, while client-pushed rows use the canonical problem id, and ~21
// catalog items carry a problem_id distinct from their own id. The row holding
// an unassisted verified run wins, then any verified run; the requested id
// breaks ties.
const problemEvidenceQuery = `
		with ids as (
		  select $2::text as id
		  union select i.id from public.items i where nullif(i.problem_id, '') = $2
		  union select nullif(i.problem_id, '') from public.items i where i.id = $2
		)
		select pp.run_passed, pp.run_passed_assisted, coalesce(pp.run_passed_version, ''),
		       pp.run_passed_at, pp.run_passed_source_sha256, pp.run_passed_judge_bundle_sha256
		from public.problem_progress pp
		where pp.profile_id = $1 and pp.problem_id in (select id from ids where id is not null)
		order by pp.run_passed desc, pp.run_passed_assisted asc,
		         pp.run_passed_at desc nulls last, (pp.problem_id = $2) desc
		limit 1`

// GetProblemEvidence reads the strict issuance-gate subset from problem_progress.
// Returns (nil, false, nil) when the learner has no progress row for the problem.
func (r *Repository) GetProblemEvidence(ctx context.Context, profileID, problemID string) (*ProblemEvidenceInput, bool, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, false, err
	}
	var (
		runPassed, assisted bool
		runPassedVer        string
		runPassedAt         pgtype.Timestamptz
		source, bundle      []byte
	)
	err = r.db.Pool().QueryRow(ctx, problemEvidenceQuery, uid, problemID).Scan(
		&runPassed, &assisted, &runPassedVer, &runPassedAt, &source, &bundle,
	)
	if database.IsNoRows(err) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	in := &ProblemEvidenceInput{
		ProblemID:         problemID,
		RunPassed:         runPassed,
		RunPassedAssisted: runPassed && assisted,
		RunPassedVersion:  runPassedVer,
	}
	if len(source) > 0 {
		in.SourceSHA256 = hex.EncodeToString(source)
	}
	if len(bundle) > 0 {
		in.JudgeBundleSHA256 = hex.EncodeToString(bundle)
	}
	if runPassedAt.Valid {
		t := runPassedAt.Time
		in.RunPassedAt = &t
	}
	return in, true, nil
}

// GetInterviewForAttest loads an ended interview session owned by the attesting
// host, returning the timeline bytes so the caller can digest them. An id that is
// not a UUID is a session that is not theirs: it comes from the URL.
func (r *Repository) GetInterviewForAttest(ctx context.Context, interviewID, hostProfileID string) (*InterviewEvidenceInput, []byte, bool, error) {
	iid, ok := database.ResourceUUID(interviewID)
	if !ok {
		return nil, nil, false, nil
	}
	hid, err := database.ParseUUID(hostProfileID)
	if err != nil {
		return nil, nil, false, err
	}
	const q = `
		select title, status, canvas_locked, recommendation, rubric, timeline,
		       created_at, ended_at, owner_profile_id
		from public.interview_sessions
		where id = $1 and owner_profile_id = $2`
	var (
		title, status, recommendation string
		canvasLocked                  bool
		rubric, timeline              []byte
		createdAt, endedAt            pgtype.Timestamptz
		ownerID                       pgtype.UUID
	)
	err = r.db.Pool().QueryRow(ctx, q, iid, hid).Scan(
		&title, &status, &canvasLocked, &recommendation, &rubric, &timeline,
		&createdAt, &endedAt, &ownerID,
	)
	if database.IsNoRows(err) {
		return nil, nil, false, nil
	}
	if err != nil {
		return nil, nil, false, err
	}
	if status != "ended" || !endedAt.Valid {
		// Attestations are only meaningful for a concluded session.
		return nil, nil, false, nil
	}
	participants, err := r.interviewParticipants(ctx, iid, ownerID)
	if err != nil {
		return nil, nil, false, err
	}
	in := &InterviewEvidenceInput{
		InterviewID:           interviewID,
		Title:                 title,
		CanvasLocked:          canvasLocked,
		Recommendation:        recommendation,
		RubricScores:          rubricScores(rubric),
		ParticipantProfileIDs: participants,
	}
	end := endedAt.Time
	in.EndedAt = &end
	if createdAt.Valid {
		in.DurationSecs = int64(end.Sub(createdAt.Time).Seconds())
		if in.DurationSecs < 0 {
			in.DurationSecs = 0
		}
	}
	return in, timeline, true, nil
}

// interviewParticipants returns the profile UUIDs evidenced as having joined the
// session: the owner plus everyone recorded by the collab authorizer. The brief
// is deliberately not consulted — it is host-authored JSON, so a host could
// PATCH any candidateProfileId onto it and mint a credential for that stranger.
func (r *Repository) interviewParticipants(ctx context.Context, sessionID, owner pgtype.UUID) ([]string, error) {
	seen := map[string]struct{}{}
	var out []string
	add := func(id string) {
		id = strings.TrimSpace(id)
		if id == "" {
			return
		}
		if _, ok := seen[id]; ok {
			return
		}
		seen[id] = struct{}{}
		out = append(out, id)
	}
	if owner.Valid {
		add(owner.String())
	}
	rows, err := r.db.Pool().Query(ctx,
		`select profile_id::text from public.interview_participants where session_id = $1 and admission_status = 'approved'`,
		sessionID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		add(id)
	}
	return out, rows.Err()
}
