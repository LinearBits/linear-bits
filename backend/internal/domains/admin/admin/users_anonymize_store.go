package admin

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"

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
	t, found, err := h.h1.Profiles.GetAnonymizePrecheck(ctx, uid)
	if err != nil {
		return usersAnonymizePrecheck{}, err
	}
	if !found {
		return usersAnonymizePrecheck{}, errUsersAnonymizeNotFound
	}
	out := usersAnonymizePrecheck{
		isAdmin: t.IsAdmin, isAnonymous: t.IsAnonymous,
		adminRole: t.AdminRole, targetEmailVerified: t.EmailVerified,
	}
	if t.Email != nil {
		out.email = *t.Email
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
	t, found, err := h.h1.Profiles.LockAnonymizeTarget(ctx, tx, uid)
	if err != nil {
		return nil, &usersAnonymizeStepError{msg: "account lookup failed", err: err}
	}
	if !found {
		return nil, errUsersAnonymizeNotFound
	}
	if refusal, err := anonymizeRefusal(
		actor,
		accountTarget{IsAdmin: t.IsAdmin, IsAnonymous: t.IsAnonymous, AdminRole: t.AdminRole},
		func() (int, error) { return h.h1.Profiles.CountOtherActiveFullAdmins(ctx, tx, uid) },
		func() (int, error) { return h.h1.Profiles.CountOtherActivePlatformOwners(ctx, tx, uid) },
	); err != nil {
		return nil, &usersAnonymizeStepError{msg: "admin safety check failed", err: err}
	} else if refusal != nil {
		return refusal, nil
	}
	var adminRolePtr *string
	if t.AdminRole != "" {
		rCopy := t.AdminRole
		adminRolePtr = &rCopy
	}
	before, _ := json.Marshal(map[string]any{
		"had_email": t.HadEmail, "had_username": t.HadUsername,
		"is_admin": t.IsAdmin, "admin_role": adminRolePtr, "is_anonymous": t.IsAnonymous,
	})
	if err := h.erasure.EraseUnclaimedCompInvitations(ctx, tx, uid); err != nil {
		return nil, &usersAnonymizeStepError{msg: "anonymize failed", err: err}
	}
	if err := h.h1.Profiles.AnonymizeProfileRowTx(ctx, tx, uid, actor.ID); err != nil {
		return nil, &usersAnonymizeStepError{msg: "anonymize failed", err: err}
	}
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
	t, found, err := h.h1.Profiles.GetPasswordResetTarget(ctx, uid)
	if err != nil {
		return passwordResetTarget{}, err
	}
	if !found {
		return passwordResetTarget{}, errUsersAnonymizeNotFound
	}
	return passwordResetTarget{
		IsAdmin: t.IsAdmin, AdminRole: t.AdminRole, IsAnonymous: t.IsAnonymous,
		AccountStatus: t.Status, HasEmail: t.Email != nil, HasPassword: t.HasPassword,
	}, nil
}
