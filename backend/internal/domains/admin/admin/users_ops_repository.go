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

func (h *Handler) countUserExportRows(ctx context.Context, uid pgtype.UUID) (int64, error) {
	// Export row count stays over the learning tables (reserved for Wave 4C-7h2).
	var total int64
	for _, q := range []string{
		`select count(*) from public.problem_progress where profile_id = $1`,
		`select count(*) from public.problem_attempts where profile_id = $1`,
		`select count(*) from public.problem_submissions where profile_id = $1`,
		`select count(*) from public.prep_plans where owner_profile_id = $1`,
		`select count(*) from public.learning_notes where profile_id = $1`,
		`select count(*) from public.bookmarks where profile_id = $1`,
		`select count(*) from public.review_schedule where profile_id = $1`,
		`select count(*) from public.course_enrollments where profile_id = $1`,
		`select count(*) from public.study_events where profile_id = $1`,
	} {
		var n int64
		if err := h.db.Pool().QueryRow(ctx, q, uid).Scan(&n); err != nil {
			return 0, err
		}
		total += n
	}
	return total, nil
}

func (h *Handler) anonymizeRefusalCheck(
	ctx context.Context,
	actor *identitykit.Profile,
	t accountTarget,
	countFullAdmins func() (int, error),
	countOwners func() (int, error),
) (*accountRefusal, error) {
	return anonymizeRefusal(actor, t, countFullAdmins, countOwners)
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

func (h *Handler) queryUserActivityRows(ctx context.Context, id string, ownerView bool) ([]auditRow, error) {
	rows, err := audit.ListUserActivity(ctx, h.db.Pool(), id, ownerView, []string{auditBilling, auditRole})
	if err != nil {
		return nil, err
	}
	out := make([]auditRow, len(rows))
	for i, r := range rows {
		out[i] = toAuditRow(r)
	}
	return out, nil
}

func (h *Handler) profileExists(ctx context.Context, uid pgtype.UUID) (bool, error) {
	if h.h1.Profiles == nil {
		return false, errH1PortsUnavailable
	}
	return h.h1.Profiles.ProfileExists(ctx, uid)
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
	errUserOpsNotFound   = errors.New("not found")
	errUserOpsOutranked  = errors.New(outrankedMessage)
	errUserOpsXPKeyReuse = errors.New("this Idempotency-Key was already used for a different XP adjustment")
	errUserOpsXPOverflow = errors.New("XP would exceed the maximum")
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
	_, targetIsAdmin, targetRole, found, err := h.h1.Profiles.LockProfileSessionAuth(ctx, tx, id)
	if err != nil {
		return 0, &userOpsStepError{msg: "force logout failed", err: err}
	}
	if !found {
		return 0, errUserOpsNotFound
	}
	if targetOutranksActor(actor, targetIsAdmin, targetRole) {
		return 0, errUserOpsOutranked
	}
	beforeEpoch, afterEpoch, found, err := h.h1.Profiles.BumpSessionEpochTx(ctx, tx, id)
	if err != nil {
		return 0, &userOpsStepError{msg: "force logout failed", err: err}
	}
	if !found {
		return 0, errUserOpsNotFound
	}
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
	oldXP, targetIsAdmin, targetRole, found, err := h.h1.Profiles.LockProfileForXP(ctx, tx, uid)
	if err != nil {
		return 0, false, &userOpsStepError{msg: "update failed", err: err}
	}
	if !found {
		return 0, false, errUserOpsNotFound
	}
	if targetOutranksActor(actor, targetIsAdmin, targetRole) {
		return 0, false, errUserOpsOutranked
	}
	priorDelta, priorXP, replay, err := audit.PriorXPAdjustment(ctx, tx, id, opRef)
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
	newXP, err := h.h1.Profiles.AdjustProfileXPTx(ctx, tx, uid, delta)
	if err != nil {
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
