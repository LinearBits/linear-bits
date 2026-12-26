-- name: GetProfileByID :one
select
  u.id::text as id,
  u.display_name,
  u.avatar_seed,
  u.email,
  u.username,
  coalesce(ur.role in ('owner', 'admin'), false)::bool as is_admin,
  u.is_test,
  ur.role as admin_role,
  u.is_anonymous,
  u.account_status,
  u.suspended_at,
  u.suspension_reason,
  coalesce(u.suspended_by_user_id::text, '')::text as suspended_by_profile_id,
  u.created_at,
  u.updated_at
from identity.users u
left join identity.user_roles ur on ur.user_id = u.id
where u.id = sqlc.arg(id)::uuid;

-- name: GetProfileWithAuthFieldsByID :one
-- GetProfileByID plus the columns the auth cache needs (session epoch, admin
-- module grants, email verification), so an auth cache miss is one round trip.
select
  u.id::text as id,
  u.display_name,
  u.avatar_seed,
  u.email,
  u.username,
  coalesce(ur.role in ('owner', 'admin'), false)::bool as is_admin,
  u.is_test,
  ur.role as admin_role,
  u.is_anonymous,
  u.account_status,
  u.suspended_at,
  u.suspension_reason,
  coalesce(u.suspended_by_user_id::text, '')::text as suspended_by_profile_id,
  u.created_at,
  u.updated_at,
  coalesce(u.session_epoch, 0)::int as session_epoch,
  coalesce(ur.granted_modules, '{}'::jsonb)::jsonb as admin_modules,
  u.email_verified_at,
  coalesce(u.terms_version, '')::text as terms_version
from identity.users u
left join identity.user_roles ur on ur.user_id = u.id
where u.id = sqlc.arg(id)::uuid;

-- name: GetProfileByToken :one
select
  u.id::text as id,
  u.display_name,
  u.avatar_seed,
  u.email,
  u.username,
  coalesce(ur.role in ('owner', 'admin'), false)::bool as is_admin,
  ur.role as admin_role,
  u.is_anonymous,
  u.account_status,
  u.suspended_at,
  u.suspension_reason,
  coalesce(u.suspended_by_user_id::text, '')::text as suspended_by_profile_id,
  u.created_at,
  u.updated_at
from identity.users u
left join identity.user_roles ur on ur.user_id = u.id
where u.session_token = sqlc.arg(session_token);

-- name: GetProfileByEmail :one
select
  u.id::text as id,
  u.display_name,
  u.avatar_seed,
  u.email,
  u.username,
  coalesce(ur.role in ('owner', 'admin'), false)::bool as is_admin,
  ur.role as admin_role,
  u.is_anonymous,
  u.account_status,
  u.suspended_at,
  u.suspension_reason,
  coalesce(u.suspended_by_user_id::text, '')::text as suspended_by_profile_id,
  u.created_at,
  u.updated_at,
  u.password_hash
from identity.users u
left join identity.user_roles ur on ur.user_id = u.id
where lower(u.email) = lower(sqlc.arg(email));

-- name: GetProfileByIdentifier :one
select
  u.id::text as id,
  u.display_name,
  u.avatar_seed,
  u.email,
  u.username,
  coalesce(ur.role in ('owner', 'admin'), false)::bool as is_admin,
  ur.role as admin_role,
  u.is_anonymous,
  u.account_status,
  u.suspended_at,
  u.suspension_reason,
  coalesce(u.suspended_by_user_id::text, '')::text as suspended_by_profile_id,
  u.created_at,
  u.updated_at,
  u.password_hash
from identity.users u
left join identity.user_roles ur on ur.user_id = u.id
where lower(u.email) = lower(sqlc.arg(identifier))
   or lower(u.username) = lower(sqlc.arg(identifier))
limit 1;

-- name: ListProfilesByIDs :many
select
  u.id::text as id,
  u.display_name,
  u.avatar_seed,
  u.email,
  u.username,
  coalesce(ur.role in ('owner', 'admin'), false)::bool as is_admin,
  ur.role as admin_role,
  u.is_anonymous,
  u.account_status,
  u.suspended_at,
  u.suspension_reason,
  coalesce(u.suspended_by_user_id::text, '')::text as suspended_by_profile_id,
  u.created_at,
  u.updated_at
from identity.users u
left join identity.user_roles ur on ur.user_id = u.id
where u.id = any(sqlc.arg(ids)::uuid[]);

-- name: UpdateProfile :one
update identity.users as u
set
  display_name = coalesce(sqlc.narg(display_name), u.display_name),
  avatar_seed = coalesce(sqlc.narg(avatar_seed), u.avatar_seed)
where u.id = sqlc.arg(id)::uuid
returning
  u.id::text as id,
  u.display_name,
  u.avatar_seed,
  u.email,
  u.username,
  exists(select 1 from identity.user_roles ur where ur.user_id = u.id and ur.role in ('owner', 'admin'))::bool as is_admin,
  coalesce((select ur.role from identity.user_roles ur where ur.user_id = u.id limit 1), '')::text as admin_role,
  u.is_anonymous,
  u.account_status,
  u.suspended_at,
  u.suspension_reason,
  coalesce(u.suspended_by_user_id::text, '')::text as suspended_by_profile_id,
  u.created_at,
  u.updated_at;

-- name: RotateSessionToken :one
with updated as (
  update identity.users
  set session_token = sqlc.arg(session_token)
  where id = sqlc.arg(id)::uuid
  returning *
)
select
  u.id::text as id,
  u.display_name,
  u.avatar_seed,
  u.email,
  u.username,
  coalesce(ur.role in ('owner', 'admin'), false)::bool as is_admin,
  ur.role as admin_role,
  u.is_anonymous,
  u.account_status,
  u.suspended_at,
  u.suspension_reason,
  coalesce(u.suspended_by_user_id::text, '')::text as suspended_by_profile_id,
  u.created_at,
  u.updated_at
from updated u
left join identity.user_roles ur on ur.user_id = u.id
where exists (select 1 from updated) or true;

-- name: SetAdminByEmail :execrows
insert into identity.user_roles (user_id, role, granted_modules)
select id, 'owner', '{}'::jsonb
from identity.users
where lower(email) = lower(sqlc.arg(email))
  and account_status = 'active'
  and is_anonymous = false
  and email_verified_at is not null
on conflict (user_id) do update
set role = 'owner',
    granted_modules = '{}'::jsonb,
    updated_at = now();

-- name: UpdatePasswordHashByEmail :execrows
update identity.users
set password_hash = sqlc.arg(password_hash)
where lower(email) = lower(sqlc.arg(email));

-- name: UpdatePasswordHashByID :execrows
update identity.users
set password_hash = sqlc.arg(password_hash)
where id = sqlc.arg(id)::uuid;

-- name: CreateGuestProfile :one
insert into identity.users (session_token, is_anonymous)
values (sqlc.arg(session_token), true)
returning
  id::text,
  display_name,
  avatar_seed,
  email,
  username,
  false::bool as is_admin,
  null::text as admin_role,
  is_anonymous,
  account_status,
  suspended_at,
  suspension_reason,
  coalesce(suspended_by_user_id::text, '')::text as suspended_by_profile_id,
  created_at,
  updated_at;

-- name: CreateEmailProfile :one
insert into identity.users (
  session_token, is_anonymous, email, username, password_hash, display_name
)
values (
  sqlc.arg(session_token),
  false,
  sqlc.arg(email),
  sqlc.narg(username),
  sqlc.arg(password_hash),
  sqlc.arg(display_name)
)
returning
  id::text,
  display_name,
  avatar_seed,
  email,
  username,
  false::bool as is_admin,
  null::text as admin_role,
  is_anonymous,
  account_status,
  suspended_at,
  suspension_reason,
  coalesce(suspended_by_user_id::text, '')::text as suspended_by_profile_id,
  created_at,
  updated_at;

-- name: UpgradeGuestToEmailProfile :one
-- Adopts the caller's anonymous profile as their new email/password account,
-- the way resolveIdentityTx already does for OAuth and phone. Guarded on
-- is_anonymous so it can never overwrite a real account.
update identity.users as u
set session_token = sqlc.arg(session_token),
    is_anonymous = false,
    email = sqlc.arg(email),
    username = coalesce(sqlc.narg(username), u.username),
    password_hash = sqlc.arg(password_hash),
    display_name = sqlc.arg(display_name),
    updated_at = now()
where u.id = sqlc.arg(id)::uuid and u.is_anonymous = true
returning
  u.id::text as id,
  u.display_name,
  u.avatar_seed,
  u.email,
  u.username,
  exists(select 1 from identity.user_roles ur where ur.user_id = u.id and ur.role in ('owner', 'admin'))::bool as is_admin,
  coalesce((select ur.role from identity.user_roles ur where ur.user_id = u.id limit 1), '')::text as admin_role,
  u.is_anonymous,
  u.account_status,
  u.suspended_at,
  u.suspension_reason,
  coalesce(u.suspended_by_user_id::text, '')::text as suspended_by_profile_id,
  u.created_at,
  u.updated_at;

-- name: GetProfileOpenAIKeyEnc :one
select openai_api_key_enc
from identity.users
where id = sqlc.arg(id)::uuid;
