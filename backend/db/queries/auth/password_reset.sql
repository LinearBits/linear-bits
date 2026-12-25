-- name: InvalidatePasswordResetTokens :exec
update identity.password_reset_tokens
set used_at = coalesce(used_at, now())
where profile_id = sqlc.arg(profile_id)::uuid
  and used_at is null;

-- name: InsertPasswordResetToken :one
insert into identity.password_reset_tokens (profile_id, token_hash, expires_at, user_agent)
values (
  sqlc.arg(profile_id)::uuid,
  sqlc.arg(token_hash),
  sqlc.arg(expires_at),
  sqlc.arg(user_agent)
)
returning id::text, profile_id, token_hash, expires_at, used_at, created_at, user_agent;

-- name: GetPasswordResetTokenByHash :one
select
  id::text,
  profile_id,
  token_hash,
  expires_at,
  used_at,
  created_at,
  user_agent
from identity.password_reset_tokens
where token_hash = sqlc.arg(token_hash);

-- name: MarkPasswordResetTokenUsed :execrows
update identity.password_reset_tokens
set used_at = now()
where id = sqlc.arg(id)::uuid
  and used_at is null
  and expires_at > now();
