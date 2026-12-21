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
	"github.com/jackc/pgx/v5"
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
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "catalog failed")
		return
	}
	plans := make([]map[string]any, 0, len(cat.Plans))
	for _, p := range cat.Plans {
		plans = append(plans, map[string]any{"id": p.ID, "name": p.Name, "active": p.Active})
	}
	offers := make([]map[string]any, 0, len(cat.Offers))
	for _, o := range cat.Offers {
		offers = append(offers, map[string]any{"id": o.ID, "title": o.Title, "kind": o.Kind, "active": o.Active})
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
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"plans":    plans,
		"offers":   offers,
		"features": rows,
		"modules":  entitlementkit.FeatureModules,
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
	if h.engine == nil || h.db == nil {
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
	notFound := false
	err = h.commitBillingCatalogMutation(r.Context(), actor, r, func(tx pgx.Tx) (auditEntry, error) {
		var kind string
		if err := tx.QueryRow(r.Context(),
			`select kind from billing.entitlements where key = $1 for update`, key).Scan(&kind); err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				notFound = true
			}
			return auditEntry{}, err
		}
		if kind != "flag" {
			notFound = true
			return auditEntry{}, fmt.Errorf("%s is not a feature flag", key)
		}
		before, err := planFeatureSnapshot(r, tx, key)
		if err != nil {
			return auditEntry{}, err
		}
		if body.Active != nil {
			if _, err := tx.Exec(r.Context(), `
update billing.entitlements set active = $2, updated_at = now() where key = $1`, key, *body.Active); err != nil {
				return auditEntry{}, err
			}
		}
		for _, source := range []struct {
			kind  string
			cells map[string]bool
		}{{entitlementkit.RuleSourcePlan, body.Plans}, {entitlementkit.RuleSourceOffer, body.Offers}} {
			for id, included := range source.cells {
				if err := writePlanFeatureCell(r, tx, source.kind, strings.TrimSpace(id), key, included); err != nil {
					return auditEntry{}, err
				}
				if source.kind == entitlementkit.RuleSourcePlan {
					if err := syncPlanCatalogFeature(r, tx, strings.TrimSpace(id), key, included); err != nil {
						return auditEntry{}, err
					}
				}
			}
		}
		if err := requirePaidPlansKeepFreeFeature(r, tx, key); err != nil {
			return auditEntry{}, err
		}
		after, err := planFeatureSnapshot(r, tx, key)
		if err != nil {
			return auditEntry{}, err
		}
		return auditEntry{
			Action: "billing.plan_feature_update", Resource: "billing_plan_feature", RecordID: key,
			Summary: "Updated Pro feature " + key + ": " + strings.TrimSpace(body.Reason),
			Before:  before, After: after,
		}, nil
	})
	if err != nil {
		if notFound {
			httputil.WriteErr(w, http.StatusNotFound, "unknown feature entitlement")
			return
		}
		var inputErr *planFeatureInputError
		if errors.As(err, &inputErr) {
			httputil.WriteErr(w, http.StatusBadRequest, inputErr.msg)
			return
		}
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "feature update failed")
		return
	}
	// commitBillingCatalogMutation already dropped the registry and the content
	// catalog cache, so the next request on this replica serves the change.
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"ok": true, "key": key})
}

// writePlanFeatureCell grants (a NULL-amount rule) or withdraws one source's
// feature. Content-scoped rules on the same key are left alone.
func writePlanFeatureCell(r *http.Request, tx pgx.Tx, sourceKind, sourceID, key string, included bool) error {
	if !included {
		_, err := tx.Exec(r.Context(), `
delete from billing.grant_rules
where source_kind = $1 and source_id = $2 and entitlement_key = $3
  and content_ref_type = '' and content_ref_id = ''`, sourceKind, sourceID, key)
		return err
	}
	table := "billing.plans"
	if sourceKind == entitlementkit.RuleSourceOffer {
		table = "billing.offers"
	}
	var exists bool
	if err := tx.QueryRow(r.Context(), `select exists(select 1 from `+table+` where id = $1)`, sourceID).Scan(&exists); err != nil {
		return err
	}
	if !exists {
		return &planFeatureInputError{msg: "unknown " + sourceKind + " " + sourceID}
	}
	_, err := tx.Exec(r.Context(), `
insert into billing.grant_rules (source_kind, source_id, entitlement_key, amount)
values ($1, $2, $3, null)
on conflict (source_kind, source_id, entitlement_key, content_ref_type, content_ref_id)
do update set amount = null`, sourceKind, sourceID, key)
	return err
}

// syncPlanCatalogFeature mirrors a plan cell onto public.plan_catalog.features,
// the copy the gates fall back to when the registry cannot load and that the
// engagement report reads, so the same write moves both.
func syncPlanCatalogFeature(r *http.Request, tx pgx.Tx, planID, key string, included bool) error {
	query := `
update public.plan_catalog
set features = array_remove(features, $2::text), updated_at = now()
where id = $1 and $2::text = any(features)`
	if included {
		query = `
update public.plan_catalog
set features = array_append(features, $2::text), updated_at = now()
where id = $1 and not ($2::text = any(features))`
	}
	_, err := tx.Exec(r.Context(), query, planID, key)
	return err
}

// requirePaidPlansKeepFreeFeature refuses a state where an active paid plan
// lacks something Free includes: upgrading must never take a feature away.
func requirePaidPlansKeepFreeFeature(r *http.Request, tx pgx.Tx, key string) error {
	rows, err := tx.Query(r.Context(), `
select p.id
from billing.plans p
where p.active and p.id <> 'free'
  and exists (
    select 1 from billing.grant_rules g
    where g.source_kind = 'plan' and g.source_id = 'free' and g.entitlement_key = $1
      and g.content_ref_type = '' and g.content_ref_id = '')
  and not exists (
    select 1 from billing.grant_rules g
    where g.source_kind = 'plan' and g.source_id = p.id and g.entitlement_key = $1
      and g.content_ref_type = '' and g.content_ref_id = '')
order by p.id`, key)
	if err != nil {
		return err
	}
	defer rows.Close()
	var missing []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return err
		}
		missing = append(missing, id)
	}
	if err := rows.Err(); err != nil {
		return err
	}
	if len(missing) > 0 {
		return &planFeatureInputError{msg: "Free includes " + key + ", so every paid plan must too (missing: " +
			strings.Join(missing, ", ") + ")"}
	}
	return nil
}

// planFeatureSnapshot is the audit image of one feature: its entitlement row
// and every source that grants it.
func planFeatureSnapshot(r *http.Request, tx pgx.Tx, key string) (json.RawMessage, error) {
	return optionalJSONRow(tx.QueryRow(r.Context(), `
select jsonb_build_object(
  'entitlement', (select to_jsonb(e) from billing.entitlements e where e.key = $1),
  'grants', coalesce((
    select jsonb_agg(g.source_kind || ':' || g.source_id order by g.source_kind, g.source_id)
    from billing.grant_rules g
    where g.entitlement_key = $1
      and g.content_ref_type = '' and g.content_ref_id = ''
  ), '[]'::jsonb))`, key))
}
