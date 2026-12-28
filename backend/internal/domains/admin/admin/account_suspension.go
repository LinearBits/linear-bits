package admin

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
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
	w http.ResponseWriter, r *http.Request, actor *identitykit.Profile, targetID string, nextStatus string,
) bool {
	refusal, err := h.checkAccountChangeEarly(r.Context(), actor, targetID, nextStatus)
	if err != nil {
		switch {
		case errors.Is(err, errAccountNotFound):
			httputil.WriteErr(w, http.StatusNotFound, "not found")
		case errors.Is(err, errAccountSafetyFailed):
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "admin safety check failed")
		default:
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "account lookup failed")
		}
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
	if !h.hasDatabasePool() {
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
		if h.accountChangeRefusedEarly(w, r, actor, targetID, nextStatus) {
			return
		}
		if h.closureBilling == nil {
			httputil.WriteErr(w, http.StatusServiceUnavailable,
				"billing is unavailable, so the account was not suspended")
			return
		}
		canceled, cancelErr := h.closureBilling.CancelForAccountSuspension(r.Context(), targetID)
		if cancelErr != nil {
			httputil.LogAndWriteErrForRequest(w, r, cancelErr, http.StatusBadGateway,
				"could not stop their subscription, so the account was not suspended")
			return
		}
		subscriptionEnded = canceled
		// Billing has stopped, so the suspension must land with it.
		var cancel context.CancelFunc
		ctx, cancel = detachedWriteContext(ctx)
		defer cancel()
	}

	suspendedAt, refusal, err := h.applyAccountStatusChange(
		ctx, actor, audit.RequestMetaFromRequest(r), targetID, nextStatus, reason, subscriptionEnded,
	)
	if err != nil {
		switch {
		case errors.Is(err, errAccountNotFound):
			httputil.WriteErr(w, http.StatusNotFound, "not found")
		case errors.Is(err, errAccountLookupFailed):
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "account lookup failed")
		case errors.Is(err, errAccountSafetyFailed):
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "admin safety check failed")
		case errors.Is(err, errAccountSecFailed):
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "account security update failed")
		case errors.Is(err, errAccountAuditFailed):
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "audit write failed; account was not changed")
		default:
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "account status update failed")
		}
		return
	}
	if refusal != nil {
		httputil.WriteErr(w, refusal.Status, refusal.Message)
		return
	}
	h.invalidateAccessCaches(targetID)
	httputil.WriteJSON(w, http.StatusOK, accountStatusResponse{
		OK: true, AccountStatus: nextStatus, SuspendedAt: suspendedAt,
		SubscriptionEnded: subscriptionEnded,
	})
}
