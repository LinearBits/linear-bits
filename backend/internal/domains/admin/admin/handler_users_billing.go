package admin

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	billing "github.com/LinearBits/linear-bits/internal/platform/billingkit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/jackc/pgx/v5"
)

func (h *Handler) handleListUsers(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageUsers)
	if !ok {
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	start, end := parsePagination(r)
	filter, err := parseListUsersQuery(r.URL.Query())
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	if !actor.IsPlatformOwner() && (filter.PlanID != "" || filter.Status != "") {
		httputil.WriteErr(w, http.StatusForbidden, "billing filters require the platform owner")
		return
	}
	filter.Offset, filter.Limit = start, end-start
	rows, total, err := h.listUsers(r.Context(), filter)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "list users failed")
		return
	}
	if !actor.IsPlatformOwner() {
		for i := range rows {
			stripBillingProfileFields(&rows[i])
		}
	}
	w.Header().Set("X-Total-Count", strconv.Itoa(total))
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"rows": rows, "total": total})
}

func (h *Handler) handleGetUser(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageUsers)
	if !ok {
		return
	}
	if h.db == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	id := r.PathValue("id")
	if _, err := database.ParseUUID(id); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid profile id")
		return
	}
	p, err := h.profiles.ProfileByID(r.Context(), id)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	if p == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	role, grants, err := h.adminAccessForProfile(r.Context(), id)
	if database.IsNoRows(err) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	p.AdminModules = grants
	out := adminDetail(*p, role)
	if !actor.IsPlatformOwner() {
		stripBillingProfileFields(&out.Profile)
		out.AdminModules = map[string]string{}
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func stripBillingProfileFields(p *identitykit.Profile) {
	p.PlanID = ""
	p.SubscriptionStatus = ""
	p.CurrentPeriodEnd = nil
	p.CompanyAccessUntil = nil
}

func (h *Handler) handlePatchUser(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageUsers)
	if !ok {
		return
	}
	id := r.PathValue("id")
	uid, err := database.ParseUUID(id)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid profile id")
		return
	}
	id = database.PgUUIDString(uid)
	r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
	var body struct {
		IsAdmin      *bool              `json:"is_admin"`
		AdminRole    *string            `json:"admin_role"`
		AdminModules *map[string]string `json:"admin_modules"`
		DisplayName  *string            `json:"display_name"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	if body.IsAdmin == nil && body.AdminRole == nil &&
		body.AdminModules == nil && body.DisplayName == nil {
		httputil.WriteErr(w, http.StatusBadRequest, "no changes provided")
		return
	}
	// Renaming a user is a support task. Deciding who is an admin, and how much
	// of the console they get, is the owner tier's alone — a granted admin who
	// could edit the grid could grant themselves the rest of it.
	grantChange := body.IsAdmin != nil || body.AdminRole != nil || body.AdminModules != nil
	if grantChange && !actor.IsPlatformOwner() {
		httputil.WriteErr(w, http.StatusForbidden,
			"only the platform owner can change admin access")
		return
	}
	if body.DisplayName != nil && !actor.CanEditUsers() {
		httputil.WriteErr(w, http.StatusForbidden, "forbidden")
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	var domains []string
	if grantChange {
		var err error
		domains, err = h.allowedAdminDomains(r.Context())
		if err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "admin access policy unavailable")
			return
		}
	}
	p, role, err := h.patchUserWithAudit(
		r.Context(), actor, audit.RequestMetaFromRequest(r), id,
		body.IsAdmin, body.AdminRole, body.AdminModules, body.DisplayName, domains,
	)
	if err != nil {
		var refusal *userPatchError
		if errors.As(err, &refusal) {
			switch refusal.status {
			case http.StatusNotFound:
				httputil.WriteErr(w, http.StatusNotFound, "not found")
			case http.StatusConflict:
				httputil.WriteClientErr(w, err, http.StatusConflict, "conflict")
			case http.StatusForbidden:
				// The domain gate is a policy refusal, not a malformed request:
				// the operator needs to read which address was rejected and why.
				httputil.WriteClientErr(w, err, http.StatusForbidden, "forbidden")
			default:
				httputil.WriteClientErr(w, err, http.StatusBadRequest, "invalid request")
			}
			return
		}
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "update failed")
		return
	}
	out := adminDetail(*p, role)
	if !actor.IsPlatformOwner() {
		stripBillingProfileFields(&out.Profile)
		out.AdminModules = map[string]string{}
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (h *Handler) handleGetUserBilling(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanViewBilling); !ok {
		return
	}
	id := r.PathValue("id")
	if _, err := database.ParseUUID(id); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid profile id")
		return
	}
	state, err := h.billing.GetByProfileID(r.Context(), id)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	if state == nil {
		p, err := h.profiles.ProfileByID(r.Context(), id)
		if err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
			return
		}
		if p == nil {
			httputil.WriteErr(w, http.StatusNotFound, "not found")
			return
		}
		httputil.WriteJSON(w, http.StatusOK, map[string]any{
			"plan_id":             p.PlanID,
			"subscription_status": p.SubscriptionStatus,
			"current_period_end":  p.CurrentPeriodEnd,
		})
		return
	}
	httputil.WriteJSON(w, http.StatusOK, state)
}

func billingProfileAuditSnapshot(
	ctx context.Context,
	tx pgx.Tx,
	profileID string,
	lock bool,
) (json.RawMessage, error) {
	lockClause := ""
	if lock {
		lockClause = " for update"
	}
	var raw []byte
	err := tx.QueryRow(ctx, `
select jsonb_build_object(
  'profile_id', id::text,
  'plan_id', plan_id,
  'subscription_status', subscription_status,
  'stripe_customer_id', stripe_customer_id,
  'stripe_subscription_id', stripe_subscription_id,
  'current_period_end', current_period_end
)
from public.profiles
where id = $1::uuid`+lockClause, profileID).Scan(&raw)
	return json.RawMessage(raw), err
}

// recordBillingOverrideTransition logs a status or plan change made from the
// console (override, clear, comp, referral week) in billing_subscription_events,
// as the Stripe sync does for its own. The paying series anchors on the live
// profiles and walks this log back, so an unlogged override read as "paying
// for the whole window", and comps never reached the funnel.
func recordBillingOverrideTransition(ctx context.Context, tx pgx.Tx, profileID string, before, after json.RawMessage) error {
	type state struct {
		PlanID               string  `json:"plan_id"`
		Status               string  `json:"subscription_status"`
		StripeSubscriptionID *string `json:"stripe_subscription_id"`
	}
	var prev, next state
	if err := json.Unmarshal(before, &prev); err != nil {
		return err
	}
	if err := json.Unmarshal(after, &next); err != nil {
		return err
	}
	if prev.PlanID == next.PlanID && prev.Status == next.Status {
		return nil
	}
	subID := ""
	if next.StripeSubscriptionID != nil {
		subID = *next.StripeSubscriptionID
	}
	_, err := tx.Exec(ctx, `
insert into billing.subscription_events
  (profile_id, status, previous_status, plan_id, previous_plan, stripe_subscription_id)
values ($1::uuid, $2, $3, $4, $5, $6)`,
		profileID, next.Status, prev.Status, next.PlanID, prev.PlanID, subID)
	return err
}

func (h *Handler) commitUserBillingMutation(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	profileID string,
	summary string,
	mutate func(pgx.Tx) error,
) (*billing.BillingState, error) {
	committed, err := h.commitUserBillingMutationOnly(ctx, actor, r, profileID, summary, mutate)
	if err != nil || !committed {
		return nil, err
	}
	return h.billing.GetByProfileID(ctx, profileID)
}

func (h *Handler) commitUserBillingMutationOnly(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	profileID string,
	summary string,
	mutate func(pgx.Tx) error,
) (bool, error) {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	before, err := billingProfileAuditSnapshot(ctx, tx, profileID, true)
	if err != nil {
		if database.IsNoRows(err) {
			return false, nil
		}
		return false, err
	}
	if err := mutate(tx); err != nil {
		return false, err
	}
	after, err := billingProfileAuditSnapshot(ctx, tx, profileID, false)
	if err != nil {
		return false, err
	}
	if err := recordBillingOverrideTransition(ctx, tx, profileID, before, after); err != nil {
		return false, err
	}
	if err := insertAudit(ctx, tx, actor, r, auditEntry{
		Action: auditBilling, Resource: "profiles", RecordID: profileID,
		Summary: summary, Before: before, After: after,
	}); err != nil {
		return false, err
	}
	if err := tx.Commit(ctx); err != nil {
		return false, err
	}
	h.invalidateAccessCaches(profileID)
	return true, nil
}

// refuseSelfGrant keeps the platform owner the only admin who can give their own
// account access or credit, the rule paid billing overrides and comps already
// follow. It writes the 403 and reports true when it refuses. Ids compare as
// UUIDs: the parser also takes a hyphen-less spelling of the actor's own id.
func refuseSelfGrant(w http.ResponseWriter, actor *identitykit.Profile, targetID string) bool {
	if actor == nil || actor.IsPlatformOwner() || (!sameProfileID(strings.TrimSpace(targetID), actor.ID) &&
		!strings.EqualFold(strings.TrimSpace(targetID), strings.TrimSpace(actor.ID))) {
		return false
	}
	httputil.WriteErr(w, http.StatusForbidden, "only the platform owner can grant access or credit to their own account")
	return true
}

// adminBillingStatuses is every status the entitlement resolver and checkout
// guard understand: Stripe's own plus the local none/comp. A typo such as
// "actve" would otherwise be stored and read as "unknown" everywhere.
var adminBillingStatuses = map[string]bool{
	"none": true, "comp": true, "active": true, "trialing": true, "past_due": true,
	"unpaid": true, "incomplete": true, "incomplete_expired": true, "paused": true, "canceled": true,
}

func paidBillingOverride(planID, status string) bool {
	if billing.NormalizePlanID(planID) != billing.PlanFree {
		return true
	}
	switch status {
	case "active", "trialing", "comp":
		return true
	default:
		return false
	}
}

func (h *Handler) handlePatchUserBilling(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageBilling)
	if !ok {
		return
	}
	id := r.PathValue("id")
	uid, err := database.ParseUUID(id)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
		return
	}
	id = database.PgUUIDString(uid)
	r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
	var body struct {
		PlanID             string          `json:"plan_id"`
		SubscriptionStatus string          `json:"subscription_status"`
		CurrentPeriodEnd   json.RawMessage `json:"current_period_end"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	planID := billing.NormalizePlanID(body.PlanID)
	status := strings.TrimSpace(strings.ToLower(body.SubscriptionStatus))
	if status == "" {
		status = "active"
	}
	if !adminBillingStatuses[status] {
		httputil.WriteErr(w, http.StatusBadRequest, "unknown subscription_status "+strconv.Quote(status))
		return
	}
	if paidBillingOverride(planID, status) && !actor.IsPlatformOwner() {
		httputil.WriteErr(w, http.StatusForbidden, "only the platform owner can grant paid billing")
		return
	}
	// Distinguish omitted (leave as-is), explicit null/empty (clear), and a date
	// (set). UpdateSubscription COALESCE-preserves nil period-end and empty
	// stripe_subscription_id, so an explicit clear needs its own UPDATE and
	// admin PATCH never wipes the Stripe subscription link.
	var periodEnd *time.Time
	clearPeriodEnd := false
	if len(body.CurrentPeriodEnd) > 0 {
		if strings.TrimSpace(string(body.CurrentPeriodEnd)) == "null" {
			clearPeriodEnd = true
		} else {
			var s string
			if err := json.Unmarshal(body.CurrentPeriodEnd, &s); err != nil {
				httputil.WriteErr(w, http.StatusBadRequest, "invalid current_period_end")
				return
			}
			if s = strings.TrimSpace(s); s == "" {
				clearPeriodEnd = true
			} else {
				t, err := time.Parse(time.RFC3339, s)
				if err != nil {
					httputil.WriteErr(w, http.StatusBadRequest, "invalid current_period_end")
					return
				}
				periodEnd = &t
			}
		}
	}
	// active and trialing renewals are owned by the webhook, and
	// entitlement.EffectivePlanIDAt deliberately ignores current_period_end for
	// them. Accepting a date here produced a grant that silently never expired:
	// the console said "Pro until 31 Dec" and the resolver read it as "Pro".
	// A bounded grant is what 'comp' is for.
	if periodEnd != nil && periodEndIsIgnoredFor(status) {
		httputil.WriteErr(w, http.StatusBadRequest,
			"a period end is ignored for "+status+" — renewals are owned by Stripe. "+
				"Use the comp status for a grant that expires on a date.")
		return
	}
	state, err := h.commitUserBillingMutation(
		r.Context(), actor, r, id,
		"Set billing of "+id+" to "+planID+" ("+status+")",
		func(tx pgx.Tx) error {
			// Moving a live subscriber to a status Stripe is not billing in
			// (canceled, none, comp...) leaves the subscription running while
			// the double-subscription guard in billing.startCheckout — which
			// reads this row, not Stripe — stops recognising it. The customer
			// can then buy a second one.
			if !stripeBillingStatuses[status] {
				if err := refuseWhileStripeIsBilling(r.Context(), tx, id); err != nil {
					return err
				}
			}
			_, err := tx.Exec(r.Context(), `
update public.profiles
set plan_id = $2,
    subscription_status = $3,
    current_period_end = case
      when $4::boolean then null
      when $5::timestamptz is not null then $5::timestamptz
      else current_period_end
    end,
    updated_at = now()
where id = $1::uuid`, id, planID, status, clearPeriodEnd, periodEnd)
			return err
		},
	)
	if errors.Is(err, errLiveStripeSubscription) {
		httputil.WriteErr(w, http.StatusConflict,
			"this account has a live Stripe subscription; cancel it from the billing "+
				"tools instead of marking it "+status+" here, or they will keep being "+
				"charged and can buy a second subscription on top")
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "update failed")
		return
	}
	if state == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, state)
}

func (h *Handler) handleClearUserBilling(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageBilling)
	if !ok {
		return
	}
	id := r.PathValue("id")
	uid, err := database.ParseUUID(id)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
		return
	}
	id = database.PgUUIDString(uid)
	state, err := h.commitUserBillingMutation(
		r.Context(), actor, r, id, "Cleared comp billing for "+id,
		func(tx pgx.Tx) error {
			// This button clears a comp. Run against a live subscriber it also
			// nulls stripe_subscription_id, which cancels nothing at Stripe,
			// closes the customer's billing portal, and lets them buy a second
			// subscription on top of the one still charging them.
			if err := refuseWhileStripeIsBilling(r.Context(), tx, id); err != nil {
				return err
			}
			_, err := tx.Exec(r.Context(), `
update public.profiles
set plan_id = 'free',
    subscription_status = 'none',
    stripe_subscription_id = null,
    current_period_end = null,
    updated_at = now()
where id = $1::uuid`, id)
			return err
		},
	)
	if errors.Is(err, errLiveStripeSubscription) {
		httputil.WriteErr(w, http.StatusConflict,
			"this account has a live Stripe subscription; cancel or refund it from the "+
				"billing tools first — clearing it here would leave Stripe billing them "+
				"with no way to cancel")
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "clear failed")
		return
	}
	if state == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
