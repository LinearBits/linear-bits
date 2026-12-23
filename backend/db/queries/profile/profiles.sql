-- name: GetProfileByID :one
select
  id::text,
  display_name,
  avatar_seed,
  personal_room_code,
  email,
  username,
  is_admin,
  is_test,
  admin_role,
  is_anonymous,
  xp,
  level,
  plan_id,
  subscription_status,
  current_period_end,
  company_access_until,
  account_status,
  suspended_at,
  suspension_reason,
  coalesce(suspended_by_profile_id::text, '')::text as suspended_by_profile_id,
  created_at,
  updated_at
from public.profiles
where id = sqlc.arg(id)::uuid;

-- name: GetProfileWithAuthFieldsByID :one
-- GetProfileByID plus the columns the auth cache needs (session epoch, admin
-- module grants, email verification), so an auth cache miss is one round trip.
select
  id::text,
  display_name,
  avatar_seed,
  personal_room_code,
  email,
  username,
  is_admin,
  is_test,
  admin_role,
  is_anonymous,
  xp,
  level,
  plan_id,
  subscription_status,
  current_period_end,
  company_access_until,
  account_status,
  suspended_at,
  suspension_reason,
  coalesce(suspended_by_profile_id::text, '')::text as suspended_by_profile_id,
  created_at,
  updated_at,
  coalesce(session_epoch, 0)::int as session_epoch,
  coalesce(admin_modules, '{}'::jsonb)::jsonb as admin_modules,
  email_verified_at,
  coalesce(terms_version, '')::text as terms_version
from public.profiles
where id = sqlc.arg(id)::uuid;

-- name: GetProfileByToken :one
select
  id::text,
  display_name,
  avatar_seed,
  personal_room_code,
  email,
  username,
  is_admin,
  admin_role,
  is_anonymous,
  xp,
  level,
  plan_id,
  subscription_status,
  current_period_end,
  company_access_until,
  account_status,
  suspended_at,
  suspension_reason,
  coalesce(suspended_by_profile_id::text, '')::text as suspended_by_profile_id,
  created_at,
  updated_at
from public.profiles
where session_token = sqlc.arg(session_token);

-- name: GetProfileByEmail :one
select
  id::text,
  display_name,
  avatar_seed,
  personal_room_code,
  email,
  username,
  is_admin,
  admin_role,
  is_anonymous,
  xp,
  level,
  plan_id,
  subscription_status,
  current_period_end,
  company_access_until,
  account_status,
  suspended_at,
  suspension_reason,
  coalesce(suspended_by_profile_id::text, '')::text as suspended_by_profile_id,
  created_at,
  updated_at,
  password_hash
from public.profiles
where lower(email) = lower(sqlc.arg(email));

-- name: GetProfileByIdentifier :one
select
  id::text,
  display_name,
  avatar_seed,
  personal_room_code,
  email,
  username,
  is_admin,
  admin_role,
  is_anonymous,
  xp,
  level,
  plan_id,
  subscription_status,
  current_period_end,
  company_access_until,
  account_status,
  suspended_at,
  suspension_reason,
  coalesce(suspended_by_profile_id::text, '')::text as suspended_by_profile_id,
  created_at,
  updated_at,
  password_hash
from public.profiles
where lower(email) = lower(sqlc.arg(identifier))
   or lower(username) = lower(sqlc.arg(identifier))
limit 1;

-- name: ListProfilesByIDs :many
select
  id::text,
  display_name,
  avatar_seed,
  personal_room_code,
  email,
  username,
  is_admin,
  admin_role,
  is_anonymous,
  xp,
  level,
  plan_id,
  subscription_status,
  current_period_end,
  company_access_until,
  account_status,
  suspended_at,
  suspension_reason,
  coalesce(suspended_by_profile_id::text, '')::text as suspended_by_profile_id,
  created_at,
  updated_at
from public.profiles
where id = any(sqlc.arg(ids)::uuid[]);

-- name: UpdateProfile :one
update public.profiles
set
  display_name = coalesce(sqlc.narg(display_name), display_name),
  avatar_seed = coalesce(sqlc.narg(avatar_seed), avatar_seed)
where id = sqlc.arg(id)::uuid
returning
  id::text,
  display_name,
  avatar_seed,
  personal_room_code,
  email,
  username,
  is_admin,
  admin_role,
  is_anonymous,
  xp,
  level,
  plan_id,
  subscription_status,
  current_period_end,
  company_access_until,
  account_status,
  suspended_at,
  suspension_reason,
  coalesce(suspended_by_profile_id::text, '')::text as suspended_by_profile_id,
  created_at,
  updated_at;

-- name: RotateSessionToken :one
update public.profiles
set session_token = sqlc.arg(session_token)
where id = sqlc.arg(id)::uuid
returning
  id::text,
  display_name,
  avatar_seed,
  personal_room_code,
  email,
  username,
  is_admin,
  admin_role,
  is_anonymous,
  xp,
  level,
  plan_id,
  subscription_status,
  current_period_end,
  company_access_until,
  account_status,
  suspended_at,
  suspension_reason,
  coalesce(suspended_by_profile_id::text, '')::text as suspended_by_profile_id,
  created_at,
  updated_at;

-- name: SetAdminByEmail :execrows
update public.profiles
set is_admin = true, admin_role = 'owner', admin_modules = '{}'::jsonb, updated_at = now()
where lower(email) = lower(sqlc.arg(email))
  and account_status = 'active'
  and is_anonymous = false
  and email_verified_at is not null;

-- name: UpdatePasswordHashByEmail :execrows
update public.profiles
set password_hash = sqlc.arg(password_hash)
where lower(email) = lower(sqlc.arg(email));

-- name: UpdatePasswordHashByID :execrows
update public.profiles
set password_hash = sqlc.arg(password_hash)
where id = sqlc.arg(id)::uuid;

-- name: CreateGuestProfile :one
insert into public.profiles (session_token, is_anonymous, personal_room_code)
values (sqlc.arg(session_token), true, sqlc.arg(personal_room_code))
returning
  id::text,
  display_name,
  avatar_seed,
  personal_room_code,
  email,
  username,
  is_admin,
  admin_role,
  is_anonymous,
  xp,
  level,
  plan_id,
  subscription_status,
  current_period_end,
  company_access_until,
  account_status,
  suspended_at,
  suspension_reason,
  coalesce(suspended_by_profile_id::text, '')::text as suspended_by_profile_id,
  created_at,
  updated_at;

-- name: CreateEmailProfile :one
insert into public.profiles (
  session_token, is_anonymous, personal_room_code, email, username, password_hash, display_name
)
values (
  sqlc.arg(session_token),
  false,
  sqlc.arg(personal_room_code),
  sqlc.arg(email),
  sqlc.narg(username),
  sqlc.arg(password_hash),
  sqlc.arg(display_name)
)
returning
  id::text,
  display_name,
  avatar_seed,
  personal_room_code,
  email,
  username,
  is_admin,
  admin_role,
  is_anonymous,
  xp,
  level,
  plan_id,
  subscription_status,
  current_period_end,
  company_access_until,
  account_status,
  suspended_at,
  suspension_reason,
  coalesce(suspended_by_profile_id::text, '')::text as suspended_by_profile_id,
  created_at,
  updated_at;

-- name: UpgradeGuestToEmailProfile :one
-- Adopts the caller's anonymous profile as their new email/password account,
-- the way resolveIdentityTx already does for OAuth and phone. Creating a fresh
-- row instead orphaned every bit of server-side guest progress. Guarded on
-- is_anonymous so it can never overwrite a real account.
update public.profiles
set session_token = sqlc.arg(session_token),
    is_anonymous = false,
    email = sqlc.arg(email),
    username = coalesce(sqlc.narg(username), username),
    password_hash = sqlc.arg(password_hash),
    display_name = sqlc.arg(display_name),
    updated_at = now()
where id = sqlc.arg(id)::uuid and is_anonymous = true
returning
  id::text,
  display_name,
  avatar_seed,
  personal_room_code,
  email,
  username,
  is_admin,
  admin_role,
  is_anonymous,
  xp,
  level,
  plan_id,
  subscription_status,
  current_period_end,
  company_access_until,
  account_status,
  suspended_at,
  suspension_reason,
  coalesce(suspended_by_profile_id::text, '')::text as suspended_by_profile_id,
  created_at,
  updated_at;

-- name: GetProfileOpenAIKeyEnc :one
select openai_api_key_enc
from public.profiles
where id = sqlc.arg(id)::uuid;
