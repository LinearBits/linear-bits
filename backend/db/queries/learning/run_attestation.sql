-- Durable one-time challenge lifecycle for canonical runner evidence.

-- name: LockRunChallengesForProfile :exec
select pg_advisory_xact_lock(hashtextextended(sqlc.arg(profile_id)::text, 762013));

-- name: DeleteExpiredRunChallengesForProfile :exec
delete from public.learning_run_challenges
where profile_id = sqlc.arg(profile_id)::uuid
  and consumed_at is null
  and expires_at <= sqlc.arg(now_at)::timestamptz;

-- name: CountPendingRunChallenges :one
select count(*)::int
from public.learning_run_challenges
where profile_id = sqlc.arg(profile_id)::uuid
  and consumed_at is null
  and expires_at > sqlc.arg(now_at)::timestamptz;

-- name: InsertRunChallenge :exec
insert into public.learning_run_challenges (
  nonce_hash, profile_id, problem_id, content_version, policy_version,
  language, issued_at, expires_at
) values (
  sqlc.arg(nonce_hash)::bytea,
  sqlc.arg(profile_id)::uuid,
  sqlc.arg(problem_id),
  sqlc.arg(content_version),
  sqlc.arg(policy_version),
  sqlc.arg(language),
  sqlc.arg(issued_at)::timestamptz,
  sqlc.arg(expires_at)::timestamptz
);

-- name: GetRunChallengeForUpdate :one
select profile_id::text as profile_id, problem_id, content_version,
       policy_version, language, issued_at, expires_at, consumed_at,
       result_jti, result_token_hash, source_hash
from public.learning_run_challenges
where nonce_hash = sqlc.arg(nonce_hash)::bytea
for update;

-- name: ConsumeRunChallenge :execrows
update public.learning_run_challenges
set consumed_at = sqlc.arg(consumed_at)::timestamptz,
    result_jti = sqlc.arg(result_jti),
    result_token_hash = sqlc.arg(result_token_hash)::bytea,
    source_hash = sqlc.arg(source_hash)::bytea
where nonce_hash = sqlc.arg(nonce_hash)::bytea
  and consumed_at is null
  and expires_at > sqlc.arg(consumed_at)::timestamptz;
