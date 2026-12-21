package admin

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

const maxAccountStatusReasonLength = 500

type accountStatusResponse struct {
	OK            bool       `json:"ok"`
	AccountStatus string     `json:"account_status"`
	SuspendedAt   *time.Time `json:"suspended_at,omitempty"`
	// SubscriptionEnded tells the operator whether suspending this account also
	// stopped a live Stripe subscription, so the console can say so instead of
	// leaving them to check Stripe by hand.
	SubscriptionEnded bool `json:"subscription_ended"`
}

// accountTarget is the part of a profile row a status change is judged on.
type accountTarget struct {
	Status      string
	IsAnonymous bool
	IsAdmin     bool
	AdminRole   string
}

// accountRefusal is a status change the rules turn away.
type accountRefusal struct {
	Status  int
	Message string
}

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

// targetOutranksActor reports whether the account with these role columns holds
// a higher admin tier than the operator. The tiers are adminRank's, resolved the
// way every other check resolves them: a bare legacy is_admin flag is a
// grant-limited admin, never the owner.
func targetOutranksActor(actor *identitykit.Profile, isAdmin bool, adminRole string) bool {
	target := identitykit.Profile{IsAdmin: isAdmin, AdminRole: adminRole}
	return adminRank(target.ResolvedAdminRole()) > adminRank(actor.ResolvedAdminRole())
}

const outrankedMessage = "that account holds a higher admin role than yours"

// accountChangeRefusal applies the rules every suspend or reactivate must pass.
// It is pure so the rules are testable without a database: the last-admin count
// is fetched lazily, only for a change that could remove the last admin.
//
// An operator may act on their own tier and below, never above: without that a
// legacy support operator, or any admin ticked to users:manage, could lock the
// owner out of the console. Rank is judged before state so the answer does not
// tell a lower tier whether a higher account is currently suspended.
func accountChangeRefusal(
	actor *identitykit.Profile,
	t accountTarget,
	nextStatus string,
	countFullAdmins func() (int, error),
) (*accountRefusal, error) {
	if t.IsAnonymous {
		return &accountRefusal{http.StatusConflict, "anonymous profiles cannot be suspended"}, nil
	}
	if targetOutranksActor(actor, t.IsAdmin, t.AdminRole) {
		return &accountRefusal{http.StatusForbidden, outrankedMessage}, nil
	}
	if t.Status == nextStatus {
		return &accountRefusal{http.StatusConflict, "account is already " + nextStatus}, nil
	}
	if nextStatus == "suspended" && resolvesFullAdmin(t.IsAdmin, t.AdminRole) {
		active, err := countFullAdmins()
		if err != nil {
			return nil, err
		}
		if active <= 1 {
			return &accountRefusal{http.StatusConflict, "cannot suspend the last active full admin"}, nil
		}
	}
	return nil, nil
}

func (h *Handler) handleSuspendUser(w http.ResponseWriter, r *http.Request) {
	h.handleAccountStatusChange(w, r, "suspended")
}

func (h *Handler) handleReactivateUser(w http.ResponseWriter, r *http.Request) {
	h.handleAccountStatusChange(w, r, "active")
}

// accountChangeRefusedEarly runs accountChangeRefusal on an unlocked read of the
// target and, when it refuses, writes the response and reports true.
func (h *Handler) accountChangeRefusedEarly(
	w http.ResponseWriter, r *http.Request, actor *identitykit.Profile, uid pgtype.UUID, nextStatus string,
) bool {
	pool := h.db.Pool()
	var target accountTarget
	var adminRole *string
	err := pool.QueryRow(r.Context(), `
select account_status, is_admin, is_anonymous, admin_role
from public.profiles
where id = $1`, uid).Scan(&target.Status, &target.IsAdmin, &target.IsAnonymous, &adminRole)
	if database.IsNoRows(err) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return true
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "account lookup failed")
		return true
	}
	if adminRole != nil {
		target.AdminRole = *adminRole
	}
	refusal, err := accountChangeRefusal(actor, target, nextStatus,
		func() (int, error) { return countActiveFullAdmins(r.Context(), pool) })
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "admin safety check failed")
		return true
	}
	if refusal != nil {
		httputil.WriteErr(w, refusal.Status, refusal.Message)
		return true
	}
	return false
}

func (h *Handler) handleAccountStatusChange(w http.ResponseWriter, r *http.Request, nextStatus string) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanEditUsers)
	if !ok {
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}

	uid, err := database.ParseUUID(strings.TrimSpace(r.PathValue("id")))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
		return
	}
	targetID := database.PgUUIDString(uid)
	if sameProfileID(targetID, actor.ID) {
		httputil.WriteErr(w, http.StatusConflict, "you cannot change your own account status")
		return
	}
	var body struct {
		Reason string `json:"reason"`
	}
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8<<10))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	if err := decoder.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	reason := strings.TrimSpace(body.Reason)
	if reason == "" || len([]rune(reason)) > maxAccountStatusReasonLength {
		httputil.WriteErr(w, http.StatusBadRequest, "reason is required and must be 500 characters or fewer")
		return
	}

	// Stop the money before withdrawing the service. A suspended profile is
	// refused at every sign-in path, so the person cannot reach the billing
	// portal to cancel — leaving Stripe renewing against somebody whose only
	// remaining option is a chargeback. Aborts on failure, the same way erasure
	// does: an account that is locked out but still billed is worse than one
	// that is still active.
	//
	// Runs before the transaction rather than inside it so a Stripe round trip
	// does not hold the admin-safety advisory lock. Every refusal the transaction
	// would make (anonymous, rank, already suspended, last admin) is judged first
	// on a snapshot, so a refused change never touches billing. The transaction
	// re-reads under the lock and stays authoritative: only a change that lands
	// in the milliseconds between the two can still cancel a subscription for a
	// suspension that then does not happen, which is recoverable and strictly
	// better than the alternative.
	subscriptionEnded := false
	ctx := r.Context()
	if nextStatus == "suspended" {
		if h.accountChangeRefusedEarly(w, r, actor, uid, nextStatus) {
			return
		}
		if h.closureBilling == nil {
			httputil.WriteErr(w, http.StatusServiceUnavailable,
				"billing is unavailable, so the account was not suspended")
			return
		}
		canceled, cancelErr := h.closureBilling.CancelForAccountSuspension(r.Context(), targetID)
		if cancelErr != nil {
			httputil.LogAndWriteErr(w, cancelErr, http.StatusBadGateway,
				"could not stop their subscription, so the account was not suspended")
			return
		}
		subscriptionEnded = canceled
		// Billing has stopped, so the suspension must land with it.
		var cancel context.CancelFunc
		ctx, cancel = detachedWriteContext(ctx)
		defer cancel()
	}

	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "account status update failed")
		return
	}
	defer tx.Rollback(ctx)

	if _, err := tx.Exec(ctx, `select pg_advisory_xact_lock(hashtextextended('admin-safety', 0))`); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "account status update failed")
		return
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
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "account lookup failed")
		return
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
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "admin safety check failed")
		return
	}
	if refusal != nil {
		httputil.WriteErr(w, refusal.Status, refusal.Message)
		return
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
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "account status update failed")
		return
	}
	if _, err := tx.Exec(ctx, `
update public.password_reset_tokens
set used_at = coalesce(used_at, now())
where profile_id = $1 and used_at is null`, uid); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "account security update failed")
		return
	}
	var appsRevoked int64
	if nextStatus == "suspended" {
		appsRevoked, err = h.revokeConnectedAppGrantsOnTx(ctx, tx, targetID)
		if err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "account security update failed")
			return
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
	if err := insertAudit(ctx, tx, actor, r, auditEntry{
		Action: action, Resource: "profiles", RecordID: targetID,
		Summary: fmt.Sprintf("%s account %s: %s", verb, identity, reason),
		Before:  before, After: after,
	}); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "audit write failed; account was not changed")
		return
	}
	if err := tx.Commit(ctx); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "account status update failed")
		return
	}
	h.invalidateAccessCaches(targetID)
	httputil.WriteJSON(w, http.StatusOK, accountStatusResponse{
		OK: true, AccountStatus: nextStatus, SuspendedAt: suspendedAt,
		SubscriptionEnded: subscriptionEnded,
	})
}
