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
	"github.com/jackc/pgx/v5"
)

// rowQuerier is satisfied by both the pool and a transaction, so the same
// check can run before the transaction and again inside it.
type rowQuerier interface {
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

// countActiveFullAdmins counts the accounts that can still administer the
// console. Callers hold the admin-safety lock when the answer must be exact.
func countActiveFullAdmins(ctx context.Context, q rowQuerier) (int, error) {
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
	pool := h.db.Pool()
	var target accountTarget
	var adminRole *string
	err = pool.QueryRow(ctx, `
select account_status, is_admin, is_anonymous, admin_role
from public.profiles
where id = $1`, uid).Scan(&target.Status, &target.IsAdmin, &target.IsAnonymous, &adminRole)
	if database.IsNoRows(err) {
		return nil, errAccountNotFound
	}
	if err != nil {
		return nil, errors.Join(errAccountLookupFailed, err)
	}
	if adminRole != nil {
		target.AdminRole = *adminRole
	}
	refusal, err := accountChangeRefusal(actor, target, nextStatus,
		func() (int, error) { return countActiveFullAdmins(ctx, pool) })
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
	defer tx.Rollback(ctx)

	if _, err := tx.Exec(ctx, `select pg_advisory_xact_lock(hashtextextended('admin-safety', 0))`); err != nil {
		return nil, nil, err
	}
	var currentStatus, displayName string
	var email *string
	var isAdmin, isAnonymous bool
	var adminRole *string
	err = tx.QueryRow(ctx, `
select account_status, coalesce(display_name, ''), email, is_admin, is_anonymous, admin_role
from public.profiles
where id = $1
for update`, uid).Scan(&currentStatus, &displayName, &email, &isAdmin, &isAnonymous, &adminRole)
	if database.IsNoRows(err) {
		return nil, nil, errAccountNotFound
	}
	if err != nil {
		return nil, nil, errors.Join(errAccountLookupFailed, err)
	}
	resolvedRole := ""
	if adminRole != nil {
		resolvedRole = *adminRole
	}
	refusal, err := accountChangeRefusal(
		actor,
		accountTarget{Status: currentStatus, IsAnonymous: isAnonymous, IsAdmin: isAdmin, AdminRole: resolvedRole},
		nextStatus,
		func() (int, error) { return countActiveFullAdmins(ctx, tx) },
	)
	if err != nil {
		return nil, nil, errors.Join(errAccountSafetyFailed, err)
	}
	if refusal != nil {
		return nil, refusal, nil
	}

	before, _ := json.Marshal(map[string]any{"account_status": currentStatus})
	var suspendedAt *time.Time
	if nextStatus == "suspended" {
		var at time.Time
		err = tx.QueryRow(ctx, `
update public.profiles
set account_status = 'suspended', suspended_at = now(), suspension_reason = $2,
    suspended_by_profile_id = $3, session_epoch = session_epoch + 1,
    session_token = null, updated_at = now()
where id = $1
returning suspended_at`, uid, reason, actor.ID).Scan(&at)
		suspendedAt = &at
	} else {
		_, err = tx.Exec(ctx, `
update public.profiles
set account_status = 'active', suspended_at = null, suspension_reason = null,
    suspended_by_profile_id = null, session_epoch = session_epoch + 1,
    session_token = null, updated_at = now()
where id = $1`, uid)
	}
	if err != nil {
		return nil, nil, err
	}
	if _, err := tx.Exec(ctx, `
update public.password_reset_tokens
set used_at = coalesce(used_at, now())
where profile_id = $1 and used_at is null`, uid); err != nil {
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
	identity := displayName
	if email != nil && strings.TrimSpace(*email) != "" {
		identity = *email
	}
	action := "account_reactivate"
	verb := "Reactivated"
	if nextStatus == "suspended" {
		action = "account_suspend"
		verb = "Suspended"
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
