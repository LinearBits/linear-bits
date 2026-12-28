package admin

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"sort"
	"strings"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// Usage limits: the operator's view of every metered allowance as one matrix —
// a row per meter entitlement, a column per plan.
//
// It is a lens over rows the Billing Catalog already owns
// (billing.entitlements for the period and the switch, billing.grant_rules for
// each plan's amount), not a second store, so the engine, /api/billing/me and
// every enforcement point read the change on the next registry refresh. A
// whole row saves in one transaction under one audit entry: editing "free 5,
// pro unlimited, period day" through the raw grant-rule editor took three
// separate writes, and a failure between them left the plans disagreeing.

// usageLimitCell is one plan's allowance for one meter. Mode "none" means the
// plan has no rule (no allowance at all), "unlimited" a NULL amount, and
// "limit" the amount in Limit.
type usageLimitCell struct {
	Mode  string `json:"mode"`
	Limit int    `json:"limit"`
}

type usageLimitRow struct {
	Key         string                    `json:"key"`
	ServiceID   string                    `json:"service_id"`
	DisplayName string                    `json:"display_name"`
	Description string                    `json:"description"`
	Unit        string                    `json:"unit"`
	Period      string                    `json:"period"`
	Active      bool                      `json:"active"`
	Surface     string                    `json:"surface,omitempty"`
	Enforced    bool                      `json:"enforced"`
	Countable   bool                      `json:"countable"`
	Plans       map[string]usageLimitCell `json:"plans"`
	// Offers are add-ons (a recurring add-on or a one-time pack) that stack
	// their amount on top of the plan's — the way to sell "+20 runs a day".
	Offers map[string]usageLimitCell `json:"offers"`
}

func (h *Handler) registerUsageLimitRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/billing/usage-limits", h.handleAdminUsageLimits)
	mux.HandleFunc("PUT /api/admin/billing/usage-limits/{key}", h.handleAdminUpsertUsageLimit)
}

func (h *Handler) handleAdminUsageLimits(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanViewBillingCatalog); !ok {
		return
	}
	if h.engine == nil {
		writeBillingCatalogUnavailable(w)
		return
	}
	// CatalogAllWithRules carries deactivated entitlements and reads grant rules
	// in the same uncached load so an operator never sees a fresh row paired
	// with stale TTL-cached rules.
	cat, rules, err := h.engine.CatalogAllWithRules(r.Context())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "catalog failed")
		return
	}
	plans := make([]catalogPlanOption, 0, len(cat.Plans))
	for _, p := range cat.Plans {
		plans = append(plans, catalogPlanOption{ID: p.ID, Name: p.Name, Active: p.Active})
	}
	offers := make([]catalogOfferOption, 0, len(cat.Offers))
	for _, o := range cat.Offers {
		offers = append(offers, catalogOfferOption{ID: o.ID, Title: o.Title, Kind: o.Kind, Active: o.Active})
	}
	rows := make([]usageLimitRow, 0)
	for _, def := range cat.Entitlements {
		if def.Kind != "meter" {
			continue
		}
		meta := entitlementkit.UsageLimitSurfaceFor(def.Key)
		row := usageLimitRow{
			Key: def.Key, ServiceID: def.ServiceID, DisplayName: def.DisplayName,
			Description: def.Description, Unit: def.Unit,
			Period: def.ResetPeriod, Active: def.Active,
			Surface: meta.Surface, Enforced: meta.Enforced, Countable: meta.Countable,
			Plans: map[string]usageLimitCell{}, Offers: map[string]usageLimitCell{},
		}
		for _, rule := range rules {
			if rule.EntitlementKey != def.Key || rule.ContentRefType != "" || rule.ContentRefID != "" {
				continue
			}
			target := row.Plans
			switch rule.SourceKind {
			case "plan":
			case "offer":
				target = row.Offers
			default:
				continue
			}
			if rule.Amount == nil || *rule.Amount == entitlementkit.Unlimited {
				target[rule.SourceID] = usageLimitCell{Mode: "unlimited"}
			} else {
				target[rule.SourceID] = usageLimitCell{Mode: "limit", Limit: *rule.Amount}
			}
		}
		rows = append(rows, row)
	}
	sort.SliceStable(rows, func(i, j int) bool {
		if rows[i].ServiceID != rows[j].ServiceID {
			return rows[i].ServiceID < rows[j].ServiceID
		}
		return rows[i].Key < rows[j].Key
	})
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, usageLimitsListResponse{
		Plans:   plans,
		Offers:  offers,
		Limits:  rows,
		Periods: entitlementkit.AllowancePeriods,
	})
}

type usageLimitUpdate struct {
	Period *string                   `json:"period"`
	Active *bool                     `json:"active"`
	Plans  map[string]usageLimitCell `json:"plans"`
	Offers map[string]usageLimitCell `json:"offers"`
	Reason string                    `json:"reason"`
}

// maxUsageLimit keeps a typo (an extra few zeros) from wrapping the int32
// meter balance column.
const maxUsageLimit = 1_000_000

func normalizeUsageLimitIDs(body usageLimitUpdate) (usageLimitUpdate, error) {
	norm := func(kind string, in map[string]usageLimitCell) (map[string]usageLimitCell, error) {
		if in == nil {
			return nil, nil
		}
		out := make(map[string]usageLimitCell, len(in))
		for id, cell := range in {
			trimmed := strings.TrimSpace(id)
			if trimmed == "" {
				return nil, fmt.Errorf("%s id is required", kind)
			}
			if _, dup := out[trimmed]; dup {
				return nil, fmt.Errorf("%s %q is listed twice", kind, trimmed)
			}
			out[trimmed] = cell
		}
		return out, nil
	}
	plans, err := norm("plan", body.Plans)
	if err != nil {
		return body, err
	}
	offers, err := norm("offer", body.Offers)
	if err != nil {
		return body, err
	}
	body.Plans, body.Offers = plans, offers
	return body, nil
}

func usageCellAllowanceRank(cell usageLimitCell) int {
	switch cell.Mode {
	case "unlimited":
		return maxUsageLimit + 1
	case "limit":
		return cell.Limit
	default:
		return 0
	}
}

func validateUsageLimitUpdate(body usageLimitUpdate, countable bool) error {
	reason := strings.TrimSpace(body.Reason)
	if reason == "" {
		return fmt.Errorf("a reason is required: it is recorded in the audit log")
	}
	if utf8.RuneCountInString(reason) > maxPlanFeatureReason {
		return fmt.Errorf("reason is longer than %d characters", maxPlanFeatureReason)
	}
	if body.Period == nil && body.Active == nil && len(body.Plans) == 0 && len(body.Offers) == 0 {
		return fmt.Errorf("nothing to change")
	}
	if body.Period != nil {
		p := strings.TrimSpace(*body.Period)
		if p != "billing_cycle" && !slices.Contains(entitlementkit.AllowancePeriods, p) {
			return fmt.Errorf("period must be one of %s", strings.Join(entitlementkit.AllowancePeriods, ", "))
		}
		if countable && p != "never" {
			return fmt.Errorf("a standing limit (a count of things you own) cannot reset; use period never")
		}
	}
	cells := make(map[string]usageLimitCell, len(body.Plans)+len(body.Offers))
	for id, cell := range body.Plans {
		cells["plan "+id] = cell
		if strings.TrimSpace(id) == "" {
			return fmt.Errorf("plan id is required")
		}
	}
	for id, cell := range body.Offers {
		cells["offer "+id] = cell
		if strings.TrimSpace(id) == "" {
			return fmt.Errorf("offer id is required")
		}
	}
	for plan, cell := range cells {
		switch cell.Mode {
		case "none", "unlimited":
		case "limit":
			if cell.Limit < 0 || cell.Limit > maxUsageLimit {
				return fmt.Errorf("%s: limit must be between 0 and %d", plan, maxUsageLimit)
			}
		default:
			return fmt.Errorf(`%s: mode must be "none", "unlimited" or "limit"`, plan)
		}
	}
	if freeCell, ok := body.Plans["free"]; ok {
		freeRank := usageCellAllowanceRank(freeCell)
		for id, cell := range body.Plans {
			if strings.TrimSpace(id) != "free" && usageCellAllowanceRank(cell) < freeRank {
				return fmt.Errorf("paid plan %s cannot have a lower allowance than free", id)
			}
		}
	}
	return nil
}

func (h *Handler) handleAdminUpsertUsageLimit(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageBillingCatalog)
	if !ok {
		return
	}
	if h.engine == nil {
		writeBillingCatalogUnavailable(w)
		return
	}
	key := strings.TrimSpace(r.PathValue("key"))
	r.Body = http.MaxBytesReader(w, r.Body, 64<<10)
	var body usageLimitUpdate
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	body, err := normalizeUsageLimitIDs(body)
	if err == nil {
		err = validateUsageLimitUpdate(body, entitlementkit.UsageLimitSurfaceFor(key).Countable)
	}
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	// Validation judged the trimmed period; write that same value, not the raw
	// one, or " monthly" passes the check and lands in reset_period padded.
	if body.Period != nil {
		period := strings.TrimSpace(*body.Period)
		body.Period = &period
	}
	err = h.upsertUsageLimit(r.Context(), actor, r, key, body)
	if err != nil {
		if errors.Is(err, errUsageLimitNotFound) {
			httputil.WriteErr(w, http.StatusNotFound, "unknown meter entitlement")
			return
		}
		var inputErr *usageLimitInputError
		if errors.As(err, &inputErr) {
			httputil.WriteErr(w, http.StatusBadRequest, inputErr.msg)
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "usage limit update failed")
		return
	}
	h.engine.InvalidateCatalog()
	httputil.WriteJSON(w, http.StatusOK, okKeyResponse{OK: true, Key: key})
}

type usageLimitInputError struct{ msg string }

func (e *usageLimitInputError) Error() string { return e.msg }
