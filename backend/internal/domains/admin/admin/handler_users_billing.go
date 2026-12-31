package admin

import (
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
)

func (h *Handler) handleListUsers(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageUsers)
	if !ok {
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
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "list users failed")
		return
	}
	if !actor.IsPlatformOwner() {
		for i := range rows {
			stripBillingProfileFields(&rows[i])
		}
	}
	w.Header().Set("X-Total-Count", strconv.Itoa(total))
	httputil.WriteJSON(w, http.StatusOK, usersListResponse{Rows: rows, Total: total})
}

func (h *Handler) handleGetUser(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageUsers)
	if !ok {
		return
	}
	id := r.PathValue("id")
	if _, err := database.ParseUUID(id); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid profile id")
		return
	}
	p, err := h.profiles.ProfileByID(r.Context(), id)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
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
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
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
	var domains []string
	if grantChange {
		var err error
		domains, err = h.allowedAdminDomains(r.Context())
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "admin access policy unavailable")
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
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "update failed")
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
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if state == nil {
		p, err := h.profiles.ProfileByID(r.Context(), id)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
			return
		}
		if p == nil {
			httputil.WriteErr(w, http.StatusNotFound, "not found")
			return
		}
		httputil.WriteJSON(w, http.StatusOK, userBillingFallbackResponse{
			PlanID:             p.PlanID,
			SubscriptionStatus: p.SubscriptionStatus,
			CurrentPeriodEnd:   p.CurrentPeriodEnd,
		})
		return
	}
	httputil.WriteJSON(w, http.StatusOK, state)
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
	rawPlan := strings.TrimSpace(strings.ToLower(body.PlanID))
	if rawPlan != "" && rawPlan != billing.PlanFree && rawPlan != billing.PlanStarter && rawPlan != billing.PlanPro {
		httputil.WriteErr(w, http.StatusBadRequest, "unknown plan_id "+strconv.Quote(rawPlan))
		return
	}
	planID := billing.NormalizePlanID(rawPlan)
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
	state, err := h.patchUserBilling(r.Context(), actor, r, id, planID, status, clearPeriodEnd, periodEnd)
	if errors.Is(err, errLiveStripeSubscription) {
		httputil.WriteErr(w, http.StatusConflict,
			"this account has a live Stripe subscription; cancel it from the billing "+
				"tools instead of marking it "+status+" here, or they will keep being "+
				"charged and can buy a second subscription on top")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "update failed")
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
	state, err := h.clearUserBilling(r.Context(), actor, r, id)
	if errors.Is(err, errLiveStripeSubscription) {
		httputil.WriteErr(w, http.StatusConflict,
			"this account has a live Stripe subscription; cancel or refund it from the "+
				"billing tools first — clearing it here would leave Stripe billing them "+
				"with no way to cancel")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "clear failed")
		return
	}
	if state == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
