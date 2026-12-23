package admin

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

const (
	userOpsStatusForbidden = 403
	userOpsStatusConflict  = 409
)

// WithMCPTokenRevoker wires platform MCP token revocation (OAuth tokens, codes,
// and PATs) into admin force-logout and account suspension transactions.
func WithMCPTokenRevoker(fn func(ctx context.Context, tx pgx.Tx, profileID string) (int64, error)) HandlerOption {
	return func(h *Handler) {
		if fn != nil {
			h.mcpTokenRevoker = fn
		}
	}
}

// WithFeatureFlagService supplies the shared feature flag service at
// construction time so NewHandler does not allocate a throwaway instance.
func WithFeatureFlagService(flags *featureflags.Service) HandlerOption {
	return func(h *Handler) {
		if flags != nil {
			h.flags = flags
		}
	}
}

func (h *Handler) ensureDefaultFlags(db *database.DB) {
	if h.flags == nil {
		h.flags = featureflags.NewService(db.Pool())
	}
}

// revokeConnectedAppGrantsOnTx withdraws every Jobs and platform MCP
// connected-app (OAuth/MCP/PAT) grant the profile holds, inside the
// force-logout or suspension tx.
func (h *Handler) revokeConnectedAppGrantsOnTx(ctx context.Context, tx pgx.Tx, profileID string) (int64, error) {
	var total int64
	if plan, ok := jobcontract.RegisteredPrivacyPlan(); ok && plan.RevokeConnectedApps != nil {
		n, err := plan.RevokeConnectedApps(ctx, tx, profileID)
		if err != nil {
			return 0, err
		}
		total += n
	}
	if h != nil && h.mcpTokenRevoker != nil {
		n, err := h.mcpTokenRevoker(ctx, tx, profileID)
		if err != nil {
			return 0, err
		}
		total += n
	}
	return total, nil
}

// priorXPAdjustment finds the audit row an earlier request with the same ref
// wrote for this account.
func priorXPAdjustment(ctx context.Context, tx pgx.Tx, recordID, ref string) (delta, xp int, found bool, err error) {
	if ref == "" {
		return 0, 0, false, nil
	}
	err = tx.QueryRow(ctx, `
select (after_json->>'delta')::int, (after_json->>'xp')::int
from kernel.audit_logs
where resource = 'profiles' and record_id = $1 and action = 'xp_adjust'
  and after_json->>'operation_ref' = $2
order by created_at
limit 1`, recordID, ref).Scan(&delta, &xp)
	if database.IsNoRows(err) {
		return 0, 0, false, nil
	}
	if err != nil {
		return 0, 0, false, err
	}
	return delta, xp, true, nil
}

func countOtherActiveFullAdmins(ctx context.Context, q rowQuerier, excludeID any) (int, error) {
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

func countOtherActivePlatformOwners(ctx context.Context, q rowQuerier, excludeID any) (int, error) {
	var n int
	err := q.QueryRow(ctx, `
select count(*) from public.profiles
where account_status = 'active' and is_anonymous = false and id <> $1
  and coalesce(admin_role, '') = 'owner'`, excludeID).Scan(&n)
	return n, err
}

func anonymizeRefusal(
	actor *identitykit.Profile,
	t accountTarget,
	countFullAdmins func() (int, error),
	countOwners func() (int, error),
) (*accountRefusal, error) {
	if targetOutranksActor(actor, t.IsAdmin, t.AdminRole) {
		return &accountRefusal{userOpsStatusForbidden, outrankedMessage}, nil
	}
	if t.IsAnonymous {
		return &accountRefusal{userOpsStatusConflict, "account is already anonymized"}, nil
	}
	if t.AdminRole == identitykit.RoleOwner {
		owners, err := countOwners()
		if err != nil {
			return nil, err
		}
		if owners < 1 {
			return &accountRefusal{userOpsStatusConflict, "cannot anonymize the last active platform owner"}, nil
		}
	}
	if resolvesFullAdmin(t.IsAdmin, t.AdminRole) {
		active, err := countFullAdmins()
		if err != nil {
			return nil, err
		}
		if active < 1 {
			return &accountRefusal{userOpsStatusConflict, "cannot anonymize the last active full admin"}, nil
		}
	}
	return nil, nil
}

func userActivityQuery(id string, ownerView bool) (string, []any) {
	const head = `
select seq_id, actor_profile_id::text, actor_email, actor_role, action, coalesce(resource, entity_name, ''), coalesce(record_id, entity_id), summary, ip_address, request_id, created_at
from kernel.audit_logs
`
	const tail = `
order by seq_id desc
limit 30`
	if ownerView {
		return head + `where actor_profile_id = $1::uuid or record_id = $2` + tail, []any{id, id}
	}
	return head + `where record_id = $1 and resource = 'profiles' and action <> all($2::text[])` + tail,
		[]any{id, []string{auditBilling, auditRole}}
}

func (h *Handler) queryUserActivityRows(ctx context.Context, id string, ownerView bool) ([]auditRow, error) {
	query, args := userActivityQuery(id, ownerView)
	rows, err := h.db.Pool().Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]auditRow, 0, 30)
	for rows.Next() {
		var a auditRow
		if err := rows.Scan(&a.ID, &a.ActorID, &a.ActorEmail, &a.ActorRole, &a.Action,
			&a.Resource, &a.RecordID, &a.Summary, &a.IP, &a.RequestID, &a.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, a)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return out, nil
}

func (h *Handler) profileExists(ctx context.Context, uid pgtype.UUID) (bool, error) {
	var exists bool
	err := h.db.Pool().QueryRow(ctx, `select exists(select 1 from public.profiles where id = $1)`, uid).Scan(&exists)
	return exists, err
}

// passwordResetIssuer is implemented by auth.Handler.
type passwordResetIssuer interface {
	IssueAdminPasswordReset(ctx context.Context, profileID, userAgent string) error
	RevokeAdminPasswordReset(ctx context.Context, profileID string) error
}

type passwordResetTarget struct {
	IsAdmin       bool
	AdminRole     string
	IsAnonymous   bool
	AccountStatus string
	HasEmail      bool
	HasPassword   bool
}

func passwordResetRefusal(actor *identitykit.Profile, t passwordResetTarget) *accountRefusal {
	switch {
	case targetOutranksActor(actor, t.IsAdmin, t.AdminRole):
		return &accountRefusal{userOpsStatusForbidden, outrankedMessage}
	case t.IsAnonymous:
		return &accountRefusal{userOpsStatusConflict, identitykit.ErrAdminResetAnonymized.Error()}
	case t.AccountStatus == "suspended":
		return &accountRefusal{userOpsStatusConflict, identitykit.ErrAdminResetSuspended.Error()}
	case !t.HasEmail:
		return &accountRefusal{userOpsStatusConflict, identitykit.ErrAdminResetNoEmail.Error()}
	case !t.HasPassword:
		return &accountRefusal{userOpsStatusConflict, identitykit.ErrAdminResetNoPassword.Error()}
	}
	return nil
}

var (
	errUserOpsNotFound    = errors.New("not found")
	errUserOpsOutranked   = errors.New(outrankedMessage)
	errUserOpsXPKeyReuse  = errors.New("this Idempotency-Key was already used for a different XP adjustment")
	errUserOpsXPOverflow  = errors.New("XP would exceed the maximum")
)

type userOpsStepError struct {
	msg string
	err error
}

func (e *userOpsStepError) Error() string { return e.msg + ": " + e.err.Error() }
func (e *userOpsStepError) Unwrap() error { return e.err }

func (h *Handler) forceLogoutUser(
	ctx context.Context,
	actor *identitykit.Profile,
	recordAudit func(context.Context, audit.Executor, auditEntry) error,
	id string,
) (int64, error) {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return 0, &userOpsStepError{msg: "force logout failed", err: err}
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	// Signing someone out is the quickest way to disrupt them, so the same rank
	// rule as suspension applies: an operator may act on their own tier and
	// below. The row is locked so the tier cannot change under the check.
	var targetIsAdmin bool
	var targetRole *string
	err = tx.QueryRow(ctx, `
select is_admin, admin_role from public.profiles where id = $1 for update`, id).Scan(&targetIsAdmin, &targetRole)
	if database.IsNoRows(err) {
		return 0, errUserOpsNotFound
	}
	if err != nil {
		return 0, &userOpsStepError{msg: "force logout failed", err: err}
	}
	role := ""
	if targetRole != nil {
		role = *targetRole
	}
	if targetOutranksActor(actor, targetIsAdmin, role) {
		return 0, errUserOpsOutranked
	}
	var beforeEpoch, afterEpoch int
	err = tx.QueryRow(ctx, `
update public.profiles
set session_epoch = session_epoch + 1, session_token = null, updated_at = now()
where id = $1
returning session_epoch - 1, session_epoch`, id).Scan(&beforeEpoch, &afterEpoch)
	if database.IsNoRows(err) {
		return 0, errUserOpsNotFound
	}
	if err != nil {
		return 0, &userOpsStepError{msg: "force logout failed", err: err}
	}
	// A connected app's bearer token is not a session and never read the
	// epoch, so an MCP client authorised from a hijacked session kept acting
	// for the account for the refresh token's 30 days after "Force logout".
	appsRevoked, err := h.revokeConnectedAppGrantsOnTx(ctx, tx, id)
	if err != nil {
		return 0, &userOpsStepError{msg: "force logout failed", err: err}
	}
	before, _ := json.Marshal(map[string]any{"session_epoch": beforeEpoch})
	after, _ := json.Marshal(map[string]any{
		"session_epoch": afterEpoch, "connected_app_tokens_revoked": appsRevoked,
	})
	if err := recordAudit(ctx, tx, auditEntry{
		Action: "force_logout", Resource: "profiles", RecordID: id,
		Summary: "Revoked all sessions and connected apps for " + id, Before: before, After: after,
	}); err != nil {
		return 0, &userOpsStepError{msg: "audit write failed; sessions were not revoked", err: err}
	}
	if err := tx.Commit(ctx); err != nil {
		return 0, &userOpsStepError{msg: "force logout failed", err: err}
	}
	return appsRevoked, nil
}

func (h *Handler) adjustUserXP(
	ctx context.Context,
	actor *identitykit.Profile,
	recordAudit func(context.Context, audit.Executor, auditEntry) error,
	id string,
	uid pgtype.UUID,
	delta int,
	opRef string,
	maxProfileXP int,
) (xp int, replayed bool, err error) {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return 0, false, &userOpsStepError{msg: "update failed", err: err}
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	var oldXP, newXP int
	var targetIsAdmin bool
	var targetRole *string
	err = tx.QueryRow(ctx, `
select xp, is_admin, admin_role from public.profiles where id = $1 for update`, uid,
	).Scan(&oldXP, &targetIsAdmin, &targetRole)
	if database.IsNoRows(err) {
		return 0, false, errUserOpsNotFound
	}
	if err != nil {
		return 0, false, &userOpsStepError{msg: "update failed", err: err}
	}
	// The same tier rule as suspend and reactivate: an operator acts on their
	// own tier and below, never above.
	role := ""
	if targetRole != nil {
		role = *targetRole
	}
	if targetOutranksActor(actor, targetIsAdmin, role) {
		return 0, false, errUserOpsOutranked
	}
	// The profile row is locked, so two requests carrying one key run in turn
	// and the second finds the first one's audit row here.
	priorDelta, priorXP, replay, err := priorXPAdjustment(ctx, tx, id, opRef)
	if err != nil {
		return 0, false, &userOpsStepError{msg: "update failed", err: err}
	}
	if replay {
		if priorDelta != delta {
			return 0, false, errUserOpsXPKeyReuse
		}
		return priorXP, true, nil
	}
	if int64(oldXP)+int64(delta) > int64(maxProfileXP) {
		return 0, false, errUserOpsXPOverflow
	}
	if err := tx.QueryRow(ctx, `
update public.profiles
set xp = greatest(xp + $2, 0), updated_at = now()
where id = $1
returning xp`, uid, delta).Scan(&newXP); err != nil {
		return 0, false, &userOpsStepError{msg: "update failed", err: err}
	}
	before, _ := json.Marshal(map[string]any{"xp": oldXP})
	afterFields := map[string]any{"xp": newXP, "delta": delta}
	if opRef != "" {
		afterFields["operation_ref"] = opRef
	}
	after, _ := json.Marshal(afterFields)
	if err := recordAudit(ctx, tx, auditEntry{
		Action: "xp_adjust", Resource: "profiles", RecordID: id,
		Summary: fmt.Sprintf("Adjusted XP of %s by %+d → %d", id, delta, newXP), Before: before, After: after,
	}); err != nil {
		return 0, false, &userOpsStepError{msg: "audit write failed; XP was not changed", err: err}
	}
	if err := tx.Commit(ctx); err != nil {
		return 0, false, &userOpsStepError{msg: "update failed", err: err}
	}
	return newXP, false, nil
}
