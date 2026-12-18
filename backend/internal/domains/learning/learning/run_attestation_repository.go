package learning

import (
	"bytes"
	"context"
	"crypto/sha256"
	"errors"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

// CreateRunChallenge inserts the challenge, or returns the row a retry of the
// same nonce already stored (same profile, problem, version, policy and
// language) with that row's times, which the caller must sign with.
func (r *Repository) CreateRunChallenge(ctx context.Context, in runChallengeRecord, maximum int) (runChallengeRecord, error) {
	uid, err := database.ParseUUID(in.ProfileID)
	if err != nil {
		return runChallengeRecord{}, err
	}
	if maximum <= 0 {
		maximum = maxPendingChallenges
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return runChallengeRecord{}, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	qtx := r.db.Q.WithTx(tx)
	if err := qtx.LockRunChallengesForProfile(ctx, in.ProfileID); err != nil {
		return runChallengeRecord{}, err
	}
	stored, err := qtx.GetRunChallengeForUpdate(ctx, in.NonceHash)
	if err == nil {
		if stored.ProfileID != in.ProfileID || stored.ProblemID != in.ProblemID ||
			stored.ContentVersion != in.ContentVersion || stored.PolicyVersion != in.PolicyVersion ||
			stored.Language != in.Language {
			return runChallengeRecord{}, ErrRunChallengeMismatch
		}
		if err := tx.Commit(ctx); err != nil {
			return runChallengeRecord{}, err
		}
		out := in
		out.IssuedAt, out.ExpiresAt = stored.IssuedAt.Time.UTC(), stored.ExpiresAt.Time.UTC()
		return out, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return runChallengeRecord{}, err
	}
	now := in.IssuedAt.UTC()
	if err := qtx.DeleteExpiredRunChallengesForProfile(ctx, postgres.DeleteExpiredRunChallengesForProfileParams{
		ProfileID: uid, NowAt: pgtype.Timestamptz{Time: now, Valid: true},
	}); err != nil {
		return runChallengeRecord{}, err
	}
	pending, err := qtx.CountPendingRunChallenges(ctx, postgres.CountPendingRunChallengesParams{
		ProfileID: uid, NowAt: pgtype.Timestamptz{Time: now, Valid: true},
	})
	if err != nil {
		return runChallengeRecord{}, err
	}
	if int(pending) >= maximum {
		return runChallengeRecord{}, ErrRunChallengeCapacity
	}
	if err := qtx.InsertRunChallenge(ctx, postgres.InsertRunChallengeParams{
		NonceHash: in.NonceHash, ProfileID: uid, ProblemID: in.ProblemID,
		ContentVersion: in.ContentVersion, PolicyVersion: in.PolicyVersion,
		Language:  in.Language,
		IssuedAt:  pgtype.Timestamptz{Time: in.IssuedAt.UTC(), Valid: true},
		ExpiresAt: pgtype.Timestamptz{Time: in.ExpiresAt.UTC(), Valid: true},
	}); err != nil {
		return runChallengeRecord{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return runChallengeRecord{}, err
	}
	return in, nil
}

func (r *Repository) ConsumeRunChallenge(ctx context.Context, in acceptedRunResult) (bool, error) {
	uid, err := database.ParseUUID(in.ProfileID)
	if err != nil {
		return false, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	qtx := r.db.Q.WithTx(tx)
	stored, err := qtx.GetRunChallengeForUpdate(ctx, in.NonceHash)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, ErrRunChallengeMissing
	}
	if err != nil {
		return false, err
	}
	if stored.ProfileID != in.ProfileID || stored.ProblemID != in.ProblemID ||
		stored.ContentVersion != in.ContentVersion || stored.PolicyVersion != in.PolicyVersion ||
		stored.Language != in.Language {
		return false, ErrRunChallengeMismatch
	}
	var released bool
	if err := tx.QueryRow(ctx, `
select exists (
	select 1
	from public.learning_run_challenge_states
	where nonce_hash = $1 and released_at is not null
)`, in.NonceHash).Scan(&released); err != nil {
		return false, err
	}
	if released {
		return false, ErrRunChallengeConsumed
	}
	if stored.ConsumedAt.Valid {
		if bytes.Equal(stored.ResultTokenHash, in.ResultTokenHash) {
			if err := tx.Commit(ctx); err != nil {
				return false, err
			}
			return true, nil
		}
		return false, ErrRunChallengeConsumed
	}
	now := in.ConsumedAt.UTC()
	if in.ResultExpired || !stored.ExpiresAt.Time.After(now) ||
		in.ResultIssuedAt.Before(stored.IssuedAt.Time.Add(-runAttestationSkew)) ||
		in.ResultIssuedAt.After(stored.ExpiresAt.Time.Add(runAttestationSkew)) {
		return false, ErrRunChallengeExpired
	}
	passedAt := pgtype.Timestamptz{Time: now, Valid: true}
	// The upsert takes streak from the most recent side, and this pass is
	// stamped now, so a literal 1 reset a learner's running streak (and the
	// client's next push, stamped a moment earlier, could not restore it). A
	// verified pass keeps the current streak, never lowering it below one.
	streak := int32(1)
	var prior struct {
		runPassed, assisted bool
		version             pgtype.Text
		solutionViewedAt    pgtype.Timestamptz
	}
	if err := tx.QueryRow(ctx, `
select greatest(streak, 1), run_passed, run_passed_version, run_passed_assisted, solution_viewed_at
from public.problem_progress
where profile_id = $1 and problem_id = $2
for update`, uid, in.ProblemID).Scan(
		&streak, &prior.runPassed, &prior.version, &prior.assisted, &prior.solutionViewedAt,
	); err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return false, err
	}
	if _, err := qtx.UpsertProblemProgress(ctx, postgres.UpsertProblemProgressParams{
		ProfileID: uid, ProblemID: in.ProblemID, Attempts: 1, Correct: 1,
		Streak: streak, BestStreak: streak, Mastered: true, RunPassed: true,
		RunPassedVersion: in.ContentVersion, RunPassedAt: passedAt, LastAttemptAt: passedAt,
	}); err != nil {
		return false, err
	}
	if err := recordRunPassProvenance(ctx, tx, uid, in, stored.IssuedAt.Time, runPassPrior{
		runPassed: prior.runPassed, assisted: prior.assisted,
		version: prior.version.String, solutionViewedAt: prior.solutionViewedAt,
	}); err != nil {
		return false, err
	}
	rows, err := qtx.ConsumeRunChallenge(ctx, postgres.ConsumeRunChallengeParams{
		ConsumedAt: passedAt, ResultJti: pgtype.Text{String: in.ResultJTI, Valid: true},
		ResultTokenHash: in.ResultTokenHash, SourceHash: in.SourceHash,
		NonceHash: in.NonceHash,
	})
	if err != nil {
		return false, err
	}
	if rows != 1 {
		return false, ErrRunChallengeConsumed
	}
	if err := tx.Commit(ctx); err != nil {
		return false, err
	}
	return false, nil
}

// runPassPrior is the problem_progress row a verified pass lands on, read
// under the row lock before the pass is merged in.
type runPassPrior struct {
	runPassed, assisted bool
	version             string
	solutionViewedAt    pgtype.Timestamptz
}

// runPassAssisted reports whether a pass on a challenge issued at issuedAt
// followed a view of the problem's reference solution.
func runPassAssisted(solutionViewedAt pgtype.Timestamptz, issuedAt time.Time) bool {
	return solutionViewedAt.Valid && !solutionViewedAt.Time.After(issuedAt)
}

// recordRunPassProvenance stamps the stored pass with whether it was assisted
// and the source and judge bundle digests it was verified with. An unassisted
// pass of the version already stored is never replaced by an assisted one, so
// a peek after solving cannot taint the solve.
func recordRunPassProvenance(
	ctx context.Context,
	tx pgx.Tx,
	uid pgtype.UUID,
	in acceptedRunResult,
	issuedAt time.Time,
	prior runPassPrior,
) error {
	assisted := runPassAssisted(prior.solutionViewedAt, issuedAt)
	if prior.runPassed && !prior.assisted && assisted && prior.version == in.ContentVersion {
		return nil
	}
	var source, bundle []byte
	if len(in.SourceHash) == sha256.Size {
		source = in.SourceHash
	}
	if len(in.JudgeBundleHash) == sha256.Size {
		bundle = in.JudgeBundleHash
	}
	_, err := tx.Exec(ctx, `
update public.problem_progress
set run_passed_assisted = $3,
    run_passed_source_sha256 = $4,
    run_passed_judge_bundle_sha256 = $5
where profile_id = $1 and problem_id = $2`, uid, in.ProblemID, assisted, source, bundle)
	return err
}

var _ RunChallengeStore = (*Repository)(nil)
