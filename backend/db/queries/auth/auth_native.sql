-- name: PruneNativeOAuthCodes :exec
delete from identity.auth_native_exchange_codes where expires_at <= now();

-- name: SaveNativeOAuthCode :exec
insert into identity.auth_native_exchange_codes (
  code_hash, profile_id, client_id, code_challenge, session_epoch, account_created, expires_at, sign_in_method
) values (
  sqlc.arg(code_hash), sqlc.arg(profile_id), sqlc.arg(client_id),
  sqlc.arg(code_challenge), sqlc.arg(session_epoch), sqlc.arg(account_created), sqlc.arg(expires_at),
  sqlc.narg(sign_in_method)
);

-- name: ConsumeNativeOAuthCode :one
delete from identity.auth_native_exchange_codes
where code_hash = sqlc.arg(code_hash)
  and code_challenge = sqlc.arg(code_challenge)
  and client_id = sqlc.arg(client_id)
  and expires_at > now()
returning profile_id, client_id, code_challenge, session_epoch, account_created, expires_at, sign_in_method;
