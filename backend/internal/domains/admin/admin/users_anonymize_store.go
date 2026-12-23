package admin

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

var errUsersAnonymizeNotFound = errors.New("not found")

type usersAnonymizeStepError struct {
	msg string
	err error
}

func (e *usersAnonymizeStepError) Error() string { return e.msg + ": " + e.err.Error() }
func (e *usersAnonymizeStepError) Unwrap() error { return e.err }

type usersAnonymizePrecheck struct {
	isAdmin             bool
	isAnonymous         bool
	adminRole           string
	email               string
	targetEmailVerified bool
}

func (h *Handler) lookupAnonymizePrecheck(ctx context.Context, uid any) (usersAnonymizePrecheck, error) {
	var out usersAnonymizePrecheck
	var preAdminRole *string
	var targetEmail *string
	if err := h.db.Pool().QueryRow(ctx, `
select is_admin, is_anonymous, admin_role, email, email_verified_at is not null
from public.profiles where id = $1`, uid).Scan(
		&out.isAdmin, &out.isAnonymous, &preAdminRole, &targetEmail, &out.targetEmailVerified,
	); database.IsNoRows(err) {
		return out, errUsersAnonymizeNotFound
	} else if err != nil {
		return out, err
	}
	if preAdminRole != nil {
		out.adminRole = *preAdminRole
	}
	if targetEmail != nil {
		out.email = *targetEmail
	}
	return out, nil
}

func (h *Handler) executeUserAnonymize(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	uid any,
	id string,
) (*accountRefusal, error) {
	bypass, err := h.db.BypassPool(ctx)
	if err != nil {
		return nil, &usersAnonymizeStepError{msg: "cross-tenant erasure is unavailable, so nothing was erased", err: err}
	}
	tx, err := bypass.Begin(ctx)
	if err != nil {
		return nil, &usersAnonymizeStepError{msg: "anonymize failed", err: err}
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if _, err := tx.Exec(ctx, `select pg_advisory_xact_lock(hashtextextended('admin-safety', 0))`); err != nil {
		return nil, &usersAnonymizeStepError{msg: "anonymize failed", err: err}
	}
	var hadEmail, hadUsername, isAdmin, isAnonymous bool
	var adminRole *string
	err = tx.QueryRow(ctx, `
select email is not null, username is not null, is_admin, is_anonymous, admin_role
from public.profiles where id = $1 for update`, uid).Scan(
		&hadEmail, &hadUsername, &isAdmin, &isAnonymous, &adminRole,
	)
	if database.IsNoRows(err) {
		return nil, errUsersAnonymizeNotFound
	}
	if err != nil {
		return nil, &usersAnonymizeStepError{msg: "account lookup failed", err: err}
	}
	resolvedRole := ""
	if adminRole != nil {
		resolvedRole = *adminRole
	}
	if refusal, err := anonymizeRefusal(
		actor,
		accountTarget{IsAdmin: isAdmin, IsAnonymous: isAnonymous, AdminRole: resolvedRole},
		func() (int, error) { return countOtherActiveFullAdmins(ctx, tx, uid) },
		func() (int, error) { return countOtherActivePlatformOwners(ctx, tx, uid) },
	); err != nil {
		return nil, &usersAnonymizeStepError{msg: "admin safety check failed", err: err}
	} else if refusal != nil {
		return refusal, nil
	}
	before, _ := json.Marshal(map[string]any{
		"had_email": hadEmail, "had_username": hadUsername,
		"is_admin": isAdmin, "admin_role": adminRole, "is_anonymous": isAnonymous,
	})
	// Matched on the address, so it has to run before the UPDATE below clears it.
	if err := h.erasure.EraseUnclaimedCompInvitations(ctx, tx, uid); err != nil {
		return nil, &usersAnonymizeStepError{msg: "anonymize failed", err: err}
	}
	if _, err := tx.Exec(ctx, `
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
where id = $1`, uid, actor.ID); err != nil {
		return nil, &usersAnonymizeStepError{msg: "anonymize failed", err: err}
	}
	// The whole erasure plan, shared with the self-service closure path rather
	// than restated here: an operator honouring a mailed-in erasure request must
	// remove exactly what the button removes. These two lists had already
	// diverged — this one covered nine tables and the button covered
	// twenty-four — so the same request got a different answer depending on how
	// it arrived, and neither reached the résumé or the applicant vault.
	if err := h.erasure.EraseProfileData(ctx, tx, uid); err != nil {
		return nil, &usersAnonymizeStepError{msg: "anonymize failed", err: err}
	}
	after, _ := json.Marshal(map[string]any{
		"email": nil, "display_name": "Deleted user", "username": nil,
		"is_admin": false, "admin_role": nil, "is_anonymous": true, "account_status": "suspended",
		"credentials_removed": true, "sessions_revoked": true,
	})
	if err := insertAudit(ctx, tx, actor, r, auditEntry{
		Action: "anonymize", Resource: "profiles", RecordID: id,
		Summary: "Anonymized (GDPR erasure) account " + id, Before: before, After: after,
	}); err != nil {
		return nil, &usersAnonymizeStepError{msg: "audit write failed; account was not anonymized", err: err}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, &usersAnonymizeStepError{msg: "anonymize failed", err: err}
	}
	return nil, nil
}

func (h *Handler) lookupPasswordResetTarget(ctx context.Context, uid any) (passwordResetTarget, error) {
	var t passwordResetTarget
	var role *string
	err := h.db.Pool().QueryRow(ctx, `
select is_admin, admin_role, is_anonymous, account_status,
       coalesce(btrim(email), '') <> '', coalesce(password_hash, '') <> ''
from public.profiles where id = $1`, uid).Scan(
		&t.IsAdmin, &role, &t.IsAnonymous, &t.AccountStatus, &t.HasEmail, &t.HasPassword,
	)
	if database.IsNoRows(err) {
		return t, errUsersAnonymizeNotFound
	}
	if err != nil {
		return t, err
	}
	if role != nil {
		t.AdminRole = *role
	}
	return t, nil
}
