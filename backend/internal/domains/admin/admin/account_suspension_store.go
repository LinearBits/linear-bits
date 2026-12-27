package admin

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

var (
	errAccountNotFound     = errors.New("account not found")
	errAccountLookupFailed = errors.New("account lookup failed")
	errAccountSafetyFailed = errors.New("admin safety check failed")
	errAccountSecFailed    = errors.New("account security update failed")
	errAccountAuditFailed  = errors.New("account audit write failed")
)

func (h *Handler) checkAccountChangeEarly(
	ctx context.Context,
	actor *identitykit.Profile,
	targetID string,
	nextStatus string,
) (*accountRefusal, error) {
	uid, err := database.ParseUUID(targetID)
	if err != nil {
		return nil, errAccountNotFound
	}
	t, found, err := h.h1.Profiles.GetAccountStatusTarget(ctx, uid)
	if err != nil {
		return nil, errors.Join(errAccountLookupFailed, err)
	}
	if !found {
		return nil, errAccountNotFound
	}
	refusal, err := accountChangeRefusal(actor,
		accountTarget{Status: t.Status, IsAdmin: t.IsAdmin, IsAnonymous: t.IsAnonymous, AdminRole: t.AdminRole},
		nextStatus,
		func() (int, error) { return h.h1.Profiles.CountActiveFullAdmins(ctx, h.db.Pool()) })
	if err != nil {
		return nil, errors.Join(errAccountSafetyFailed, err)
	}
	return refusal, nil
}

func (h *Handler) applyAccountStatusChange(
	ctx context.Context,
	actor *identitykit.Profile,
	meta audit.RequestMeta,
	targetID, nextStatus, reason string,
	subscriptionEnded bool,
) (*time.Time, *accountRefusal, error) {
	uid, err := database.ParseUUID(targetID)
	if err != nil {
		return nil, nil, errAccountNotFound
	}
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return nil, nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if _, err := tx.Exec(ctx, `select pg_advisory_xact_lock(hashtextextended('admin-safety', 0))`); err != nil {
		return nil, nil, err
	}
	target, found, err := h.h1.Profiles.LockAccountStatusTarget(ctx, tx, uid)
	if err != nil {
		return nil, nil, errors.Join(errAccountLookupFailed, err)
	}
	if !found {
		return nil, nil, errAccountNotFound
	}
	refusal, err := accountChangeRefusal(
		actor,
		accountTarget{Status: target.Status, IsAnonymous: target.IsAnonymous, IsAdmin: target.IsAdmin, AdminRole: target.AdminRole},
		nextStatus,
		func() (int, error) { return h.h1.Profiles.CountActiveFullAdmins(ctx, tx) },
	)
	if err != nil {
		return nil, nil, errors.Join(errAccountSafetyFailed, err)
	}
	if refusal != nil {
		return nil, refusal, nil
	}

	before, _ := json.Marshal(map[string]any{"account_status": target.Status})
	var suspendedAt *time.Time
	if nextStatus == "suspended" {
		at, sErr := h.h1.Profiles.MarkAccountSuspendedTx(ctx, tx, uid, reason, actor.ID)
		err = sErr
		suspendedAt = &at
	} else {
		err = h.h1.Profiles.MarkAccountActiveTx(ctx, tx, uid)
	}
	if err != nil {
		return nil, nil, err
	}
	if err := h.h1.Auth.BurnPasswordResetTokensTx(ctx, tx, uid); err != nil {
		return nil, nil, errors.Join(errAccountSecFailed, err)
	}
	var appsRevoked int64
	if nextStatus == "suspended" {
		appsRevoked, err = h.revokeConnectedAppGrantsOnTx(ctx, tx, targetID)
		if err != nil {
			return nil, nil, errors.Join(errAccountSecFailed, err)
		}
	}
	afterMap := map[string]any{
		"account_status":     nextStatus,
		"reason":             reason,
		"suspended_at":       suspendedAt,
		"subscription_ended": subscriptionEnded,
	}
	if nextStatus == "suspended" {
		afterMap["connected_app_tokens_revoked"] = appsRevoked
	}
	after, _ := json.Marshal(afterMap)
	identity := target.DisplayName
	if target.Email != nil && strings.TrimSpace(*target.Email) != "" {
		identity = *target.Email
	}
	action, verb := "account_reactivate", "Reactivated"
	if nextStatus == "suspended" {
		action, verb = "account_suspend", "Suspended"
	}
	if err := insertAuditWithMeta(ctx, tx, actor, meta, auditEntry{
		Action: action, Resource: "profiles", RecordID: targetID,
		Summary: fmt.Sprintf("%s account %s: %s", verb, identity, reason),
		Before:  before, After: after,
	}); err != nil {
		return nil, nil, errors.Join(errAccountAuditFailed, err)
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, nil, err
	}
	return suspendedAt, nil, nil
}
