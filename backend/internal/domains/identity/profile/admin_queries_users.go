package profile

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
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

// ListAdminUsers queries public.profiles with caller-supplied safe WHERE/ORDER clauses.
func ListAdminUsers(ctx context.Context, q AdminQueryer, whereSQL, orderBySQL string, args []any, offset, limit int) ([]identitykit.Profile, int, error) {
	var total int
	countQ := fmt.Sprintf(`select count(*) from public.profiles where %s`, whereSQL)
	if err := q.QueryRow(ctx, countQ, args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	listArgs := append(append([]any{}, args...), offset, limit)
	argN := len(args) + 1
	listQ := fmt.Sprintf(`
select id::text, display_name, avatar_seed, personal_room_code, email,
       is_admin, is_test, admin_role, is_anonymous, xp, level, plan_id, subscription_status,
       current_period_end, account_status, suspended_at, suspension_reason,
       coalesce(suspended_by_profile_id::text, ''), created_at, updated_at
from public.profiles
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
		var displayName, avatarSeed, roomCode, email, adminRole, planID, subStatus, accountStatus, suspReason *string
		if err := rows.Scan(
			&p.ID, &displayName, &avatarSeed, &roomCode, &email,
			&p.IsAdmin, &p.IsTest, &adminRole, &p.IsAnonymous, &p.XP, &p.Level,
			&planID, &subStatus, &p.CurrentPeriodEnd, &accountStatus,
			&p.SuspendedAt, &suspReason, &p.SuspendedByProfileID,
			&p.CreatedAt, &p.UpdatedAt,
		); err != nil {
			return nil, 0, err
		}
		if displayName != nil {
			p.DisplayName = *displayName
		}
		if avatarSeed != nil {
			p.AvatarSeed = *avatarSeed
		}
		if roomCode != nil {
			p.PersonalRoomCode = *roomCode
		}
		if email != nil {
			p.Email = *email
		}
		if adminRole != nil {
			p.AdminRole = *adminRole
		}
		if planID != nil {
			p.PlanID = *planID
		}
		if subStatus != nil {
			p.SubscriptionStatus = *subStatus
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

// ListAdminAccessRows lists all staff profiles holding admin_role or is_admin.
func ListAdminAccessRows(ctx context.Context, q AdminQueryer) ([]AdminAccessRow, error) {
	rows, err := q.Query(ctx, `
select id::text, coalesce(email, ''), coalesce(display_name, ''),
       coalesce(admin_role, ''), coalesce(is_admin, false), coalesce(admin_modules, '{}'::jsonb),
       account_status = 'active' and is_anonymous = false,
       coalesce(to_char(created_at, 'YYYY-MM-DD'), '')
from public.profiles
where coalesce(admin_role, '') <> '' or is_admin = true
order by
  case coalesce(admin_role, '') when 'owner' then 0 when 'admin' then 1
       when 'support' then 2 when 'editor' then 3 else 4 end,
  lower(coalesce(email, display_name))`)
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

// AdminAccessForProfile returns raw admin_role and admin_modules JSON for id.
func AdminAccessForProfile(ctx context.Context, q AdminQueryer, id string) (role string, modulesRaw []byte, err error) {
	var rolePtr *string
	err = q.QueryRow(ctx, `select admin_role, coalesce(admin_modules, '{}'::jsonb) from public.profiles where id = $1::uuid`, id).Scan(&rolePtr, &modulesRaw)
	if rolePtr != nil {
		role = *rolePtr
	}
	return role, modulesRaw, err
}

// LockProfileForPatch locks a profile row inside tx for admin role/display edits.
func LockProfileForPatch(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) (AccountTargetRow, bool, error) {
	var r AccountTargetRow
	var email string
	err := tx.QueryRow(ctx, `
select is_admin, coalesce(admin_role, ''), coalesce(display_name, ''),
       is_anonymous, account_status, coalesce(email, ''),
       coalesce(admin_modules, '{}'::jsonb), email_verified_at is not null
from public.profiles where id = $1 for update`, uid).Scan(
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
func UpdateProfilePatchTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID, displayName string, isAdmin bool, adminRole string, grantsRaw json.RawMessage, bumpEpoch bool) error {
	_, err := tx.Exec(ctx, `
update public.profiles set
  display_name = $2,
  is_admin = $3,
  admin_role = nullif($4, ''),
  admin_modules = $5::jsonb,
  session_epoch = session_epoch + case when $6 then 1 else 0 end,
  session_token = case when $6 then null else session_token end,
  updated_at = now()
where id = $1`, uid, displayName, isAdmin, adminRole, string(grantsRaw), bumpEpoch)
	return err
}

// ProfileExists reports whether a profile row with uid exists.
func ProfileExists(ctx context.Context, q AdminQueryer, uid pgtype.UUID) (bool, error) {
	var exists bool
	err := q.QueryRow(ctx, `select exists(select 1 from public.profiles where id = $1)`, uid).Scan(&exists)
	return exists, err
}

// CountActiveFullAdmins counts active non-anonymous profiles with full admin access.
func CountActiveFullAdmins(ctx context.Context, q AdminQueryer) (int, error) {
	var n int
	err := q.QueryRow(ctx, `
select count(*)
from public.profiles
where account_status = 'active'
  and is_anonymous = false
  and case coalesce(admin_role, '')
        when 'owner' then true
        when 'admin' then true
        when 'support' then false
        when 'editor' then false
        else is_admin
      end`).Scan(&n)
	return n, err
}

// CountOtherActiveFullAdmins counts active non-anonymous full admins excluding excludeID.
func CountOtherActiveFullAdmins(ctx context.Context, q AdminQueryer, excludeID any) (int, error) {
	var n int
	err := q.QueryRow(ctx, `
select count(*) from public.profiles
where account_status = 'active' and is_anonymous = false and id <> $1
  and case coalesce(admin_role, '')
        when 'owner' then true
        when 'admin' then true
        when 'support' then false
        when 'editor' then false
        else is_admin
      end`, excludeID).Scan(&n)
	return n, err
}

// CountOtherActivePlatformOwners counts active non-anonymous owners excluding excludeID.
func CountOtherActivePlatformOwners(ctx context.Context, q AdminQueryer, excludeID any) (int, error) {
	var n int
	err := q.QueryRow(ctx, `
select count(*) from public.profiles
where account_status = 'active' and is_anonymous = false and id <> $1
  and coalesce(admin_role, '') = 'owner'`, excludeID).Scan(&n)
	return n, err
}

// GetAccountStatusTarget loads status and role columns without locking.
func GetAccountStatusTarget(ctx context.Context, q AdminQueryer, uid pgtype.UUID) (AccountTargetRow, bool, error) {
	var r AccountTargetRow
	var role *string
	err := q.QueryRow(ctx, `select account_status, is_admin, is_anonymous, admin_role from public.profiles where id = $1`, uid).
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
select account_status, coalesce(display_name, ''), email, is_admin, is_anonymous, admin_role
from public.profiles where id = $1 for update`, uid).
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
update public.profiles
set account_status = 'suspended', suspended_at = now(), suspension_reason = $2,
    suspended_by_profile_id = $3, session_epoch = session_epoch + 1,
    session_token = null, updated_at = now()
where id = $1
returning suspended_at`, uid, reason, actorID).Scan(&at)
	return at, err
}

// SetAccountActiveTx reactivates a profile and bumps session_epoch.
func SetAccountActiveTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) error {
	_, err := tx.Exec(ctx, `
update public.profiles
set account_status = 'active', suspended_at = null, suspension_reason = null,
    suspended_by_profile_id = null, session_epoch = session_epoch + 1,
    session_token = null, updated_at = now()
where id = $1`, uid)
	return err
}

// GetAnonymizePrecheck loads target fields needed before anonymization.
func GetAnonymizePrecheck(ctx context.Context, q AdminQueryer, uid any) (AccountTargetRow, bool, error) {
	var r AccountTargetRow
	var role *string
	err := q.QueryRow(ctx, `
select is_admin, is_anonymous, admin_role, email, email_verified_at is not null
from public.profiles where id = $1`, uid).Scan(&r.IsAdmin, &r.IsAnonymous, &role, &r.Email, &r.EmailVerified)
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
select email is not null, username is not null, is_admin, is_anonymous, admin_role
from public.profiles where id = $1 for update`, uid).Scan(&r.HadEmail, &r.HadUsername, &r.IsAdmin, &r.IsAnonymous, &role)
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

// AnonymizeProfileRowTx scrubs all PII and privileged state on public.profiles inside tx.
func AnonymizeProfileRowTx(ctx context.Context, tx pgx.Tx, uid any, actorID string) error {
	_, err := tx.Exec(ctx, `
update public.profiles
set email = null, username = null, display_name = 'Deleted user', password_hash = null,
    openai_api_key_enc = null, session_token = null, settings = '{}'::jsonb,
    is_admin = false, admin_role = null, admin_modules = '{}'::jsonb, is_anonymous = true,
    email_verified_at = null, stripe_customer_id = null, stripe_subscription_id = null,
    plan_id = 'free', subscription_status = 'none', current_period_end = null,
    billing_price_book = 'standard', billing_interval = null,
    subscription_cancel_at_period_end = false, subscription_cancel_at = null,
    access_revoked_through = null, company_access_until = null,
    terms_version = null, terms_accepted_at = null,
    avatar_seed = md5(random()::text), personal_tenant_id = kernel.system_tenant_id(),
    account_status = 'suspended', suspended_at = now(),
    suspension_reason = 'GDPR erasure', suspended_by_profile_id = $2,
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
select is_admin, admin_role, is_anonymous, account_status,
       coalesce(btrim(email), '') <> '', coalesce(password_hash, '') <> ''
from public.profiles where id = $1`, uid).Scan(&r.IsAdmin, &role, &r.IsAnonymous, &r.Status, &hasEmail, &r.HasPassword)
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
	err = q.QueryRow(ctx, `select session_epoch, is_admin, admin_role from public.profiles where id = $1`, uid).Scan(&epoch, &isAdmin, &role)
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
	err = tx.QueryRow(ctx, `select session_epoch, is_admin, admin_role from public.profiles where id = $1 for update`, uid).Scan(&epoch, &isAdmin, &role)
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
update public.profiles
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

// LockProfileForXP locks a profile row inside tx and returns xp, is_admin, admin_role.
func LockProfileForXP(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) (xp int, isAdmin bool, adminRole string, found bool, err error) {
	var role *string
	err = tx.QueryRow(ctx, `select xp, is_admin, admin_role from public.profiles where id = $1 for update`, uid).Scan(&xp, &isAdmin, &role)
	if database.IsNoRows(err) {
		return 0, false, "", false, nil
	}
	if err != nil {
		return 0, false, "", false, err
	}
	if role != nil {
		adminRole = *role
	}
	return xp, isAdmin, adminRole, true, nil
}

// AdjustProfileXPTx adds delta to xp (floored at 0) inside tx and returns the new xp.
func AdjustProfileXPTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID, delta int) (int, error) {
	var newXP int
	err := tx.QueryRow(ctx, `update public.profiles set xp = greatest(xp + $2, 0), updated_at = now() where id = $1 returning xp`, uid, delta).Scan(&newXP)
	return newXP, err
}

// GetProfileXPAndTerms returns xp and terms_version for uid.
func GetProfileXPAndTerms(ctx context.Context, q AdminQueryer, uid pgtype.UUID) (xp int, termsVersion *string, found bool, err error) {
	err = q.QueryRow(ctx, `select xp, terms_version from public.profiles where id = $1`, uid).Scan(&xp, &termsVersion)
	if database.IsNoRows(err) {
		return 0, nil, false, nil
	}
	if err != nil {
		return 0, nil, false, err
	}
	return xp, termsVersion, true, nil
}
