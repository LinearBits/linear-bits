package admin

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"sort"
	"strings"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// Pro features: every feature entitlement (a flag) as one matrix — a row per
// feature, a column per plan — the same lens Usage limits is for meters.
//
// Like Usage limits it is not a second store. A cell is a plan grant rule on
// billing.grant_rules, and the row's switch is billing.entitlements.active, so
// /api/billing/me, every server gate and every client gate read one answer. A
// whole feature saves in one transaction under one audit entry.
//
// It replaced site_config.proFeatures, a set of client-only booleans that told
// the app a feature was Pro while the API, reading the grant rules, still
// served it free (and the other way round).

type planFeatureRow struct {
	Key         string `json:"key"`
	ServiceID   string `json:"service_id"`
	DisplayName string `json:"display_name"`
	Description string `json:"description"`
	Active      bool   `json:"active"`
	entitlementkit.FeatureSurface
	// Plans and Offers name each source that grants the feature.
	Plans  map[string]bool `json:"plans"`
	Offers map[string]bool `json:"offers"`
}

func (h *Handler) registerPlanFeatureRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/billing/plan-features", h.handleAdminPlanFeatures)
	mux.HandleFunc("PUT /api/admin/billing/plan-features/{key}", h.handleAdminUpdatePlanFeature)
}

func (h *Handler) handleAdminPlanFeatures(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanViewBillingCatalog); !ok {
		return
	}
	if h.engine == nil {
		writeBillingCatalogUnavailable(w)
		return
	}
	// CatalogAll carries deactivated entitlements, so a switched-off feature
	// stays listed and can be switched back on. Its grant rules come from the
	// same uncached read.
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
	rows := make([]planFeatureRow, 0)
	for _, def := range cat.Entitlements {
		if def.Kind != "flag" {
			continue
		}
		row := planFeatureRow{
			Key: def.Key, ServiceID: def.ServiceID, DisplayName: def.DisplayName,
			Description: def.Description, Active: def.Active,
			FeatureSurface: entitlementkit.FeatureSurfaceFor(def.Key, def.ServiceID),
			Plans:          map[string]bool{}, Offers: map[string]bool{},
		}
		for _, rule := range rules {
			if rule.EntitlementKey != def.Key || rule.ContentRefType != "" || rule.ContentRefID != "" {
				continue
			}
			switch rule.SourceKind {
			case entitlementkit.RuleSourcePlan:
				row.Plans[rule.SourceID] = true
			case entitlementkit.RuleSourceOffer:
				row.Offers[rule.SourceID] = true
			}
		}
		rows = append(rows, row)
	}
	sort.SliceStable(rows, func(i, j int) bool {
		if rows[i].Module != rows[j].Module {
			return entitlementkit.FeatureModuleRank(rows[i].Module) < entitlementkit.FeatureModuleRank(rows[j].Module)
		}
		if rows[i].Order != rows[j].Order {
			return rows[i].Order < rows[j].Order
		}
		return rows[i].Key < rows[j].Key
	})
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, planFeaturesListResponse{
		Plans:    plans,
		Offers:   offers,
		Features: rows,
		Modules:  entitlementkit.FeatureModules,
	})
}

type planFeatureUpdate struct {
	Active *bool           `json:"active"`
	Plans  map[string]bool `json:"plans"`
	Offers map[string]bool `json:"offers"`
	Reason string          `json:"reason"`
}

type planFeatureInputError struct{ msg string }

func (e *planFeatureInputError) Error() string { return e.msg }

// maxPlanFeatureReason matches the feature-flag console's reason cap.
const maxPlanFeatureReason = 500

// normalizePlanFeatureIDs trims every plan and offer id and refuses a body
// whose ids collide once trimmed, so validation judges exactly the ids the
// write uses (" free" must not slip past the core-access guard).
func normalizePlanFeatureIDs(body planFeatureUpdate) (planFeatureUpdate, error) {
	norm := func(kind string, in map[string]bool) (map[string]bool, error) {
		if in == nil {
			return nil, nil
		}
		out := make(map[string]bool, len(in))
		for id, included := range in {
			trimmed := strings.TrimSpace(id)
			if trimmed == "" {
				return nil, fmt.Errorf("%s id is required", kind)
			}
			if _, dup := out[trimmed]; dup {
				return nil, fmt.Errorf("%s %q is listed twice", kind, trimmed)
			}
			out[trimmed] = included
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

func validatePlanFeatureUpdate(key string, body planFeatureUpdate) error {
	reason := strings.TrimSpace(body.Reason)
	if reason == "" {
		return fmt.Errorf("a reason is required: it is recorded in the audit log")
	}
	if utf8.RuneCountInString(reason) > maxPlanFeatureReason {
		return fmt.Errorf("reason is longer than %d characters", maxPlanFeatureReason)
	}
	if body.Active == nil && len(body.Plans) == 0 && len(body.Offers) == 0 {
		return fmt.Errorf("nothing to change")
	}
	for id := range body.Plans {
		if strings.TrimSpace(id) == "" {
			return fmt.Errorf("plan id is required")
		}
	}
	for id := range body.Offers {
		if strings.TrimSpace(id) == "" {
			return fmt.Errorf("offer id is required")
		}
	}
	surface := entitlementkit.FeatureSurfaceFor(key, "")
	if body.Active != nil && surface.ActiveLocked != "" {
		return fmt.Errorf("%s cannot be switched on or off here. %s", key, surface.ActiveLocked)
	}
	if included, ok := body.Plans["free"]; ok && !included && surface.Core {
		return fmt.Errorf("%s is core access and stays on the Free plan", key)
	}
	return nil
}

func (h *Handler) handleAdminUpdatePlanFeature(w http.ResponseWriter, r *http.Request) {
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
	var body planFeatureUpdate
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	body, err := normalizePlanFeatureIDs(body)
	if err == nil {
		err = validatePlanFeatureUpdate(key, body)
	}
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	err = h.updatePlanFeature(r.Context(), actor, r, key, body)
	if err != nil {
		if errors.Is(err, errPlanFeatureNotFound) {
			httputil.WriteErr(w, http.StatusNotFound, "unknown feature entitlement")
			return
		}
		var inputErr *planFeatureInputError
		if errors.As(err, &inputErr) {
			httputil.WriteErr(w, http.StatusBadRequest, inputErr.msg)
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "feature update failed")
		return
	}
	// commitBillingCatalogMutation already dropped the registry and the content
	// catalog cache, so the next request on this replica serves the change.
	httputil.WriteJSON(w, http.StatusOK, okKeyResponse{OK: true, Key: key})
}
