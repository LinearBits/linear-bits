package profile

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// AdminQueryer is satisfied by *pgxpool.Pool and pgx.Tx.
type AdminQueryer interface {
	Query(context.Context, string, ...any) (pgx.Rows, error)
	QueryRow(context.Context, string, ...any) pgx.Row
}

// AdminAccessRow is one staff profile row holding an admin role or is_admin flag.
type AdminAccessRow struct {
	ID           string
	Email        string
	DisplayName  string
	AdminRole    string
	IsAdmin      bool
	ModulesRaw   []byte
	AccountReady bool
	CreatedAt    string
}

// AccountTargetRow carries account status/role columns for safety checks.
type AccountTargetRow struct {
	Status        string
	DisplayName   string
	Email         *string
	EmailVerified bool
	IsAdmin       bool
	IsAnonymous   bool
	AdminRole     string
	HadEmail      bool
	HadUsername   bool
	ModulesRaw    []byte
	HasPassword   bool
}

// ListAdminUsers queries identity.users with caller-supplied safe WHERE/ORDER clauses.
func ListAdminUsers(ctx context.Context, q AdminQueryer, whereSQL, orderBySQL string, args []any, offset, limit int) ([]identitykit.Profile, int, error) {
	var total int
	countQ := fmt.Sprintf(`select count(*) from identity.users u left join identity.user_roles ur on ur.user_id = u.id where %s`, whereSQL)
	if err := q.QueryRow(ctx, countQ, args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	listArgs := append(append([]any{}, args...), offset, limit)
	argN := len(args) + 1
	listQ := fmt.Sprintf(`
select u.id::text, u.display_name, u.avatar_seed, u.email,
       coalesce(ur.role in ('owner', 'admin'), false), u.is_test, ur.role, u.is_anonymous,
       u.account_status, u.suspended_at, u.suspension_reason,
       coalesce(u.suspended_by_user_id::text, ''), u.created_at, u.updated_at
from identity.users u
left join identity.user_roles ur on ur.user_id = u.id
where %s
order by %s
offset $%d limit $%d`, whereSQL, orderBySQL, argN, argN+1)
	rows, err := q.Query(ctx, listQ, listArgs...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	out := make([]identitykit.Profile, 0, limit)
	for rows.Next() {
		var p identitykit.Profile
		var displayName, avatarSeed, email, adminRole, accountStatus, suspReason *string
		if err := rows.Scan(
			&p.ID, &displayName, &avatarSeed, &email,
			&p.IsAdmin, &p.IsTest, &adminRole, &p.IsAnonymous,
			&accountStatus, &p.SuspendedAt, &suspReason, &p.SuspendedByProfileID,
			&p.CreatedAt, &p.UpdatedAt,
		); err != nil {
			return nil, 0, err
		}
		p.Level = 1
		p.PlanID = "free"
		p.SubscriptionStatus = "none"
		if displayName != nil {
			p.DisplayName = *displayName
		}
		if avatarSeed != nil {
			p.AvatarSeed = *avatarSeed
		}
		if email != nil {
			p.Email = *email
		}
		if adminRole != nil {
			p.AdminRole = *adminRole
		}
		if accountStatus != nil {
			p.AccountStatus = *accountStatus
		}
		if suspReason != nil {
			p.SuspensionReason = *suspReason
		}
		out = append(out, p)
	}
	return out, total, rows.Err()
}

// ListAdminAccessRows lists all staff profiles holding an entry in identity.user_roles.
func ListAdminAccessRows(ctx context.Context, q AdminQueryer) ([]AdminAccessRow, error) {
	rows, err := q.Query(ctx, `
select u.id::text, coalesce(u.email, ''), coalesce(u.display_name, ''),
       ur.role, coalesce(ur.role in ('owner', 'admin'), false), coalesce(ur.granted_modules, '{}'::jsonb),
       u.account_status = 'active' and u.is_anonymous = false,
       coalesce(to_char(u.created_at, 'YYYY-MM-DD'), '')
from identity.users u
join identity.user_roles ur on ur.user_id = u.id
order by
  case ur.role when 'owner' then 0 when 'admin' then 1
       when 'support' then 2 when 'editor' then 3 when 'video' then 4 else 5 end,
  lower(coalesce(u.email, u.display_name))`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]AdminAccessRow, 0, 8)
	for rows.Next() {
		var r AdminAccessRow
		if err := rows.Scan(&r.ID, &r.Email, &r.DisplayName, &r.AdminRole, &r.IsAdmin, &r.ModulesRaw, &r.AccountReady, &r.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

// AdminAccessForProfile returns raw role and granted_modules JSON for id.
func AdminAccessForProfile(ctx context.Context, q AdminQueryer, id string) (role string, modulesRaw []byte, err error) {
	var rolePtr *string
	err = q.QueryRow(ctx, `
select ur.role, coalesce(ur.granted_modules, '{}'::jsonb)
from identity.users u
left join identity.user_roles ur on ur.user_id = u.id
where u.id = $1::uuid`, id).Scan(&rolePtr, &modulesRaw)
	if rolePtr != nil {
		role = *rolePtr
	}
	return role, modulesRaw, err
}

// LockProfileForPatch locks a user row inside tx for admin role/display edits.
func LockProfileForPatch(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) (AccountTargetRow, bool, error) {
	var r AccountTargetRow
	var email string
	err := tx.QueryRow(ctx, `
select coalesce(ur.role in ('owner', 'admin'), false), coalesce(ur.role, ''), coalesce(u.display_name, ''),
       u.is_anonymous, u.account_status, coalesce(u.email, ''),
       coalesce(ur.granted_modules, '{}'::jsonb), u.email_verified_at is not null
from identity.users u
left join identity.user_roles ur on ur.user_id = u.id
where u.id = $1 for update of u`, uid).Scan(
		&r.IsAdmin, &r.AdminRole, &r.DisplayName, &r.IsAnonymous, &r.Status,
		&email, &r.ModulesRaw, &r.EmailVerified,
	)
	if database.IsNoRows(err) {
		return r, false, nil
	}
	if err != nil {
		return r, false, err
	}
	r.Email = &email
	return r, true, nil
}

// UpdateProfilePatchTx updates display_name, role, modules, and optionally bumps session_epoch.
func UpdateProfilePatchTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID, displayName string, isAdmin bool, adminRole string, grantsRaw json.RawMessage, bumpEpoch bool, grantedByID string) error {
	if _, err := tx.Exec(ctx, `
update identity.users set
  display_name = $2,
  session_epoch = session_epoch + case when $3 then 1 else 0 end,
  session_token = case when $3 then null else session_token end,
  updated_at = now()
where id = $1`, uid, displayName, bumpEpoch); err != nil {
		return err
	}
	role := adminRole
	if role == "" && isAdmin {
		role = "admin"
	}
	if role == "" {
		_, err := tx.Exec(ctx, `delete from identity.user_roles where user_id = $1`, uid)
		return err
	}
	var grantedBy any
	if parsedActor, err := database.ParseUUID(strings.TrimSpace(grantedByID)); err == nil {
		grantedBy = parsedActor
	}
	_, err := tx.Exec(ctx, `
insert into identity.user_roles (user_id, role, granted_modules, granted_by_user_id, granted_at, updated_at)
values ($1, $2, $3::jsonb, $4, now(), now())
on conflict (user_id) do update set
  role = excluded.role,
  granted_modules = excluded.granted_modules,
  granted_by_user_id = coalesce(excluded.granted_by_user_id, identity.user_roles.granted_by_user_id),
  updated_at = now()`, uid, role, string(grantsRaw), grantedBy)
	return err
}

// ProfileExists reports whether a profile row with uid exists.
func ProfileExists(ctx context.Context, q AdminQueryer, uid pgtype.UUID) (bool, error) {
	var exists bool
	err := q.QueryRow(ctx, `select exists(select 1 from identity.users where id = $1)`, uid).Scan(&exists)
	return exists, err
}

// CountActiveFullAdmins counts active non-anonymous profiles with full admin access.
func CountActiveFullAdmins(ctx context.Context, q AdminQueryer) (int, error) {
	var n int
	err := q.QueryRow(ctx, `
select count(*)
from identity.users u
join identity.user_roles ur on ur.user_id = u.id
where u.account_status = 'active'
  and u.is_anonymous = false
  and ur.role in ('owner', 'admin')`).Scan(&n)
	return n, err
}

// CountOtherActiveFullAdmins counts active non-anonymous full admins excluding excludeID.
func CountOtherActiveFullAdmins(ctx context.Context, q AdminQueryer, excludeID any) (int, error) {
	var n int
	err := q.QueryRow(ctx, `
select count(*)
from identity.users u
join identity.user_roles ur on ur.user_id = u.id
where u.account_status = 'active'
  and u.is_anonymous = false
  and u.id <> $1
  and ur.role in ('owner', 'admin')`, excludeID).Scan(&n)
	return n, err
}

// CountOtherActivePlatformOwners counts active non-anonymous owners excluding excludeID.
func CountOtherActivePlatformOwners(ctx context.Context, q AdminQueryer, excludeID any) (int, error) {
	var n int
	err := q.QueryRow(ctx, `
select count(*)
from identity.users u
join identity.user_roles ur on ur.user_id = u.id
where u.account_status = 'active'
  and u.is_anonymous = false
  and u.id <> $1
  and ur.role = 'owner'`, excludeID).Scan(&n)
	return n, err
}

// GetAccountStatusTarget loads status and role columns without locking.
func GetAccountStatusTarget(ctx context.Context, q AdminQueryer, uid pgtype.UUID) (AccountTargetRow, bool, error) {
	var r AccountTargetRow
	var role *string
	err := q.QueryRow(ctx, `
select u.account_status, coalesce(ur.role in ('owner', 'admin'), false), u.is_anonymous, ur.role
from identity.users u
left join identity.user_roles ur on ur.user_id = u.id
where u.id = $1`, uid).
		Scan(&r.Status, &r.IsAdmin, &r.IsAnonymous, &role)
	if database.IsNoRows(err) {
		return r, false, nil
	}
	if err != nil {
		return r, false, err
	}
	if role != nil {
		r.AdminRole = *role
	}
	return r, true, nil
}

// LockAccountStatusTarget locks a profile row for suspension/reactivation.
func LockAccountStatusTarget(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) (AccountTargetRow, bool, error) {
	var r AccountTargetRow
	var role *string
	err := tx.QueryRow(ctx, `
select u.account_status, coalesce(u.display_name, ''), u.email, coalesce(ur.role in ('owner', 'admin'), false), u.is_anonymous, ur.role
from identity.users u
left join identity.user_roles ur on ur.user_id = u.id
where u.id = $1 for update of u`, uid).
		Scan(&r.Status, &r.DisplayName, &r.Email, &r.IsAdmin, &r.IsAnonymous, &role)
	if database.IsNoRows(err) {
		return r, false, nil
	}
	if err != nil {
		return r, false, err
	}
	if role != nil {
		r.AdminRole = *role
	}
	return r, true, nil
}

// SetAccountSuspendedTx marks a profile suspended and bumps session_epoch.
func SetAccountSuspendedTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID, reason, actorID string) (time.Time, error) {
	var at time.Time
	err := tx.QueryRow(ctx, `
update identity.users
set account_status = 'suspended', suspended_at = now(), suspension_reason = $2,
    suspended_by_user_id = $3, session_epoch = session_epoch + 1,
    session_token = null, updated_at = now()
where id = $1
returning suspended_at`, uid, reason, actorID).Scan(&at)
	return at, err
}

// SetAccountActiveTx reactivates a profile and bumps session_epoch.
func SetAccountActiveTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) error {
	_, err := tx.Exec(ctx, `
update identity.users
set account_status = 'active', suspended_at = null, suspension_reason = null,
    suspended_by_user_id = null, session_epoch = session_epoch + 1,
    session_token = null, updated_at = now()
where id = $1`, uid)
	return err
}

// GetAnonymizePrecheck loads target fields needed before anonymization.
func GetAnonymizePrecheck(ctx context.Context, q AdminQueryer, uid any) (AccountTargetRow, bool, error) {
	var r AccountTargetRow
	var role *string
	err := q.QueryRow(ctx, `
select coalesce(ur.role in ('owner', 'admin'), false), u.is_anonymous, ur.role, u.email, u.email_verified_at is not null
from identity.users u
left join identity.user_roles ur on ur.user_id = u.id
where u.id = $1`, uid).Scan(&r.IsAdmin, &r.IsAnonymous, &role, &r.Email, &r.EmailVerified)
	if database.IsNoRows(err) {
		return r, false, nil
	}
	if err != nil {
		return r, false, err
	}
	if role != nil {
		r.AdminRole = *role
	}
	return r, true, nil
}

// LockAnonymizeTarget locks a profile row inside tx before GDPR erasure.
func LockAnonymizeTarget(ctx context.Context, tx pgx.Tx, uid any) (AccountTargetRow, bool, error) {
	var r AccountTargetRow
	var role *string
	err := tx.QueryRow(ctx, `
select u.email is not null, u.username is not null, coalesce(ur.role in ('owner', 'admin'), false), u.is_anonymous, ur.role
from identity.users u
left join identity.user_roles ur on ur.user_id = u.id
where u.id = $1 for update of u`, uid).Scan(&r.HadEmail, &r.HadUsername, &r.IsAdmin, &r.IsAnonymous, &role)
	if database.IsNoRows(err) {
		return r, false, nil
	}
	if err != nil {
		return r, false, err
	}
	if role != nil {
		r.AdminRole = *role
	}
	return r, true, nil
}

// AnonymizeProfileRowTx scrubs all PII and privileged state on identity.users and identity.user_roles inside tx.
func AnonymizeProfileRowTx(ctx context.Context, tx pgx.Tx, uid any, actorID string) error {
	if _, err := tx.Exec(ctx, `delete from identity.user_roles where user_id = $1`, uid); err != nil {
		return err
	}
	_, err := tx.Exec(ctx, `
update identity.users
set email = null, username = null, display_name = 'Deleted user', password_hash = null,
    openai_api_key_enc = null, session_token = null, settings = '{}'::jsonb,
    is_anonymous = true,
    email_verified_at = null,
    terms_version = null, terms_accepted_at = null,
    avatar_seed = md5(random()::text),
    avatar_url = null,
    account_status = 'suspended', suspended_at = now(),
    suspension_reason = 'GDPR erasure', suspended_by_user_id = $2,
    session_epoch = session_epoch + 1, updated_at = now()
where id = $1`, uid, actorID)
	return err
}

// GetPasswordResetTarget loads flags checked before issuing an admin password reset.
func GetPasswordResetTarget(ctx context.Context, q AdminQueryer, uid any) (AccountTargetRow, bool, error) {
	var r AccountTargetRow
	var role *string
	var hasEmail bool
	err := q.QueryRow(ctx, `
select coalesce(ur.role in ('owner', 'admin'), false), ur.role, u.is_anonymous, u.account_status,
       coalesce(btrim(u.email), '') <> '', coalesce(u.password_hash, '') <> ''
from identity.users u
left join identity.user_roles ur on ur.user_id = u.id
where u.id = $1`, uid).Scan(&r.IsAdmin, &role, &r.IsAnonymous, &r.Status, &hasEmail, &r.HasPassword)
	if database.IsNoRows(err) {
		return r, false, nil
	}
	if err != nil {
		return r, false, err
	}
	if role != nil {
		r.AdminRole = *role
	}
	if hasEmail {
		s := "1"
		r.Email = &s
	}
	return r, true, nil
}

// GetProfileSessionAuth returns session_epoch, is_admin, admin_role without locking.
func GetProfileSessionAuth(ctx context.Context, q AdminQueryer, uid any) (epoch int, isAdmin bool, adminRole string, found bool, err error) {
	var role *string
	err = q.QueryRow(ctx, `
select u.session_epoch, coalesce(ur.role in ('owner', 'admin'), false), ur.role
from identity.users u
left join identity.user_roles ur on ur.user_id = u.id
where u.id = $1`, uid).Scan(&epoch, &isAdmin, &role)
	if database.IsNoRows(err) {
		return 0, false, "", false, nil
	}
	if err != nil {
		return 0, false, "", false, err
	}
	if role != nil {
		adminRole = *role
	}
	return epoch, isAdmin, adminRole, true, nil
}

// LockProfileSessionAuth locks a profile row and returns session_epoch, is_admin, admin_role.
func LockProfileSessionAuth(ctx context.Context, tx pgx.Tx, uid any) (epoch int, isAdmin bool, adminRole string, found bool, err error) {
	var role *string
	err = tx.QueryRow(ctx, `
select u.session_epoch, coalesce(ur.role in ('owner', 'admin'), false), ur.role
from identity.users u
left join identity.user_roles ur on ur.user_id = u.id
where u.id = $1 for update of u`, uid).Scan(&epoch, &isAdmin, &role)
	if database.IsNoRows(err) {
		return 0, false, "", false, nil
	}
	if err != nil {
		return 0, false, "", false, err
	}
	if role != nil {
		adminRole = *role
	}
	return epoch, isAdmin, adminRole, true, nil
}

// BumpSessionEpochTx increments session_epoch and clears session_token.
func BumpSessionEpochTx(ctx context.Context, tx pgx.Tx, id string) (before, after int, found bool, err error) {
	err = tx.QueryRow(ctx, `
update identity.users
set session_epoch = session_epoch + 1, session_token = null, updated_at = now()
where id = $1
returning session_epoch - 1, session_epoch`, id).Scan(&before, &after)
	if database.IsNoRows(err) {
		return 0, 0, false, nil
	}
	if err != nil {
		return 0, 0, false, err
	}
	return before, after, true, nil
}

// LockAccountAdminMeta locks identity.users for update and returns is_admin and admin_role.
func LockAccountAdminMeta(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) (isAdmin bool, adminRole string, found bool, err error) {
	var role *string
	err = tx.QueryRow(ctx, `
select coalesce(ur.role in ('owner', 'admin'), false), ur.role
from identity.users u
left join identity.user_roles ur on ur.user_id = u.id
where u.id = $1 for update of u`, uid).Scan(&isAdmin, &role)
	if database.IsNoRows(err) {
		return false, "", false, nil
	}
	if err != nil {
		return false, "", false, err
	}
	if role != nil {
		adminRole = *role
	}
	return isAdmin, adminRole, true, nil
}

// GetProfileTermsVersion returns terms_version for uid.
func GetProfileTermsVersion(ctx context.Context, q AdminQueryer, uid pgtype.UUID) (termsVersion *string, found bool, err error) {
	err = q.QueryRow(ctx, `select terms_version from identity.users where id = $1`, uid).Scan(&termsVersion)
	if database.IsNoRows(err) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	return termsVersion, true, nil
}
