package learning

import (
	"bytes"
	"context"
	"errors"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
)

// learning_run_challenge_states (migration 20261215060935): the source a
// trusted-run challenge is bound to and its release after a judge refusal.

func (r *Repository) BindRunChallengeSource(ctx context.Context, profileID string, nonceHash, source []byte) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	var stored []byte
	var released bool
	err = r.db.Pool().QueryRow(ctx, `
insert into public.learning_run_challenge_states (nonce_hash, profile_id, source_sha256)
values ($1, $2, $3)
on conflict (nonce_hash) do update
  set source_sha256 = coalesce(public.learning_run_challenge_states.source_sha256, excluded.source_sha256)
  where public.learning_run_challenge_states.profile_id = excluded.profile_id
returning source_sha256, released_at is not null`, nonceHash, uid, source).Scan(&stored, &released)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrRunChallengeMismatch
	}
	if err != nil {
		return err
	}
	if released {
		return errRunChallengeReleased
	}
	if !bytes.Equal(stored, source) {
		return ErrRunChallengeMismatch
	}
	_, err = r.db.Pool().Exec(ctx, `
delete from public.learning_run_challenge_states
where profile_id = $1 and created_at < now() - interval '7 days'`, uid)
	return err
}

func (r *Repository) RunChallengeReleased(ctx context.Context, profileID string, nonceHash []byte) (bool, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return false, err
	}
	var released bool
	err = r.db.Pool().QueryRow(ctx, `
select exists (
  select 1 from public.learning_run_challenge_states
  where nonce_hash = $1 and profile_id = $2 and released_at is not null)`, nonceHash, uid).Scan(&released)
	return released, err
}

func (r *Repository) ReleaseRunChallenge(
	ctx context.Context, profileID string, nonceHash []byte, code string, now time.Time, dailyCap int,
) (runChallengeRelease, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return runChallengeRelease{}, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return runChallengeRelease{}, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if _, err := tx.Exec(ctx,
		`select pg_advisory_xact_lock(hashtextextended('learning_run_challenge_release:' || $1::text, 0))`, uid); err != nil {
		return runChallengeRelease{}, err
	}
	var consumed bool
	err = tx.QueryRow(ctx, `
select consumed_at is not null from public.learning_run_challenges
where nonce_hash = $1 and profile_id = $2
for update`, nonceHash, uid).Scan(&consumed)
	if errors.Is(err, pgx.ErrNoRows) {
		return runChallengeRelease{}, ErrRunChallengeMissing
	}
	if err != nil {
		return runChallengeRelease{}, err
	}
	if consumed {
		return runChallengeRelease{}, ErrRunChallengeConsumed
	}
	var already bool
	if err := tx.QueryRow(ctx, `
select exists (
  select 1 from public.learning_run_challenge_states
  where nonce_hash = $1 and released_at is not null)`, nonceHash).Scan(&already); err != nil {
		return runChallengeRelease{}, err
	}
	if already {
		return runChallengeRelease{Released: true}, tx.Commit(ctx)
	}
	var recent int
	if err := tx.QueryRow(ctx, `
select count(*)::int from public.learning_run_challenge_states
where profile_id = $1 and released_at > $2::timestamptz - interval '24 hours'`, uid, now).Scan(&recent); err != nil {
		return runChallengeRelease{}, err
	}
	if recent >= dailyCap {
		return runChallengeRelease{Limited: true}, tx.Commit(ctx)
	}
	if _, err := tx.Exec(ctx, `
insert into public.learning_run_challenge_states (nonce_hash, profile_id, released_at, release_code)
values ($1, $2, $3, $4)
on conflict (nonce_hash) do update
  set released_at = excluded.released_at, release_code = excluded.release_code
  where public.learning_run_challenge_states.profile_id = excluded.profile_id`,
		nonceHash, uid, now, code); err != nil {
		return runChallengeRelease{}, err
	}
	return runChallengeRelease{Released: true}, tx.Commit(ctx)
}

func (r *Repository) RunPassAssisted(ctx context.Context, profileID string, nonceHash []byte) (bool, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return false, err
	}
	var assisted bool
	err = r.db.Pool().QueryRow(ctx, `
select coalesce(pp.solution_viewed_at is not null and pp.solution_viewed_at <= c.issued_at, false)
from public.learning_run_challenges c
left join public.problem_progress pp
  on pp.profile_id = c.profile_id and pp.problem_id = c.problem_id
where c.nonce_hash = $1 and c.profile_id = $2`, nonceHash, uid).Scan(&assisted)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	return assisted, err
}

var _ runChallengeStateStore = (*Repository)(nil)
