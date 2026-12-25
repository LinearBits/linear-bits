-- name: PruneAuthOAuthStates :exec
delete from identity.auth_oauth_states
where expires_at <= now();

-- name: SaveAuthOAuthState :exec
insert into identity.auth_oauth_states (
  state_hash, provider, profile_id, nonce_hash, session_binding_hash,
  pkce_verifier_enc, return_origin, return_to, expires_at,
  native_client_id, native_state, native_code_challenge
) values (
  sqlc.arg(state_hash),
  sqlc.arg(provider),
  sqlc.narg(profile_id)::uuid,
  sqlc.arg(nonce_hash),
  sqlc.arg(session_binding_hash),
  sqlc.arg(pkce_verifier_enc),
  sqlc.arg(return_origin),
  sqlc.arg(return_to),
  sqlc.arg(expires_at),
  sqlc.narg(native_client_id)::text,
  sqlc.narg(native_state)::text,
  sqlc.narg(native_code_challenge)::bytea
);

-- name: ConsumeAuthOAuthState :one
delete from identity.auth_oauth_states
where state_hash = sqlc.arg(state_hash)
  and provider = sqlc.arg(provider)
  and expires_at > now()
returning
  profile_id,
  nonce_hash,
  session_binding_hash,
  pkce_verifier_enc,
  return_origin,
  return_to,
  expires_at,
  native_client_id,
  native_state,
  native_code_challenge;

-- name: PruneAuthOTPChallenges :exec
delete from identity.auth_otp_challenges
where expires_at < now() - interval '24 hours'
   or consumed_at < now() - interval '1 hour';

-- name: ReserveAuthOTPChallenge :one
insert into identity.auth_otp_challenges (
  profile_id, phone_e164, channel, provider_challenge_id,
  session_binding_hash, expires_at
) select
  sqlc.narg(profile_id)::uuid,
  sqlc.arg(phone_e164),
  sqlc.arg(channel),
  'pending:' || gen_random_uuid()::text,
  sqlc.arg(session_binding_hash),
  sqlc.arg(expires_at)
where not exists (
  select 1 from identity.auth_otp_challenges
  where phone_e164 = sqlc.arg(phone_e164)
    and created_at > now() - interval '30 seconds'
)
and (
  select count(*) from identity.auth_otp_challenges
  where phone_e164 = sqlc.arg(phone_e164)
    and created_at > now() - interval '1 hour'
) < 5
and (
  select count(*) from identity.auth_otp_challenges
  where session_binding_hash = sqlc.arg(session_binding_hash)
    and created_at > now() - interval '1 hour'
) < 10
returning
  id::text,
  phone_e164,
  channel,
  provider_challenge_id,
  session_binding_hash,
  attempts,
  expires_at,
  consumed_at,
  created_at;

-- name: ActivateAuthOTPChallenge :execrows
update identity.auth_otp_challenges
set provider_challenge_id = sqlc.arg(provider_challenge_id)
where id = sqlc.arg(id)::uuid
  and provider_challenge_id like 'pending:%'
  and consumed_at is null
  and expires_at > now();

-- name: CancelAuthOTPChallenge :exec
delete from identity.auth_otp_challenges
where id = sqlc.arg(id)::uuid
  and provider_challenge_id like 'pending:%';

-- name: BeginAuthOTPVerification :one
update identity.auth_otp_challenges
set attempts = attempts + 1
where id = sqlc.arg(id)::uuid
  and consumed_at is null
  and expires_at > now()
  and provider_challenge_id not like 'pending:%'
  and session_binding_hash = sqlc.arg(session_binding_hash)
  and profile_id is not distinct from sqlc.narg(profile_id)::uuid
  and attempts < sqlc.arg(max_attempts)
returning
  id::text,
  phone_e164,
  channel,
  provider_challenge_id,
  session_binding_hash,
  attempts,
  expires_at,
  consumed_at,
  created_at;

-- name: ConsumeAuthOTPChallenge :one
update identity.auth_otp_challenges
set consumed_at = now()
where id = sqlc.arg(id)::uuid
  and consumed_at is null
  and expires_at > now()
returning phone_e164, channel;
