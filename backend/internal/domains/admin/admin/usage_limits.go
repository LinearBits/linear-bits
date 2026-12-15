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

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/jackc/pgx/v5"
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
	cat, rules, err := h.engine.Registry.CatalogAllWithRules(r.Context())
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
	rows := make([]usageLimitRow, 0)
	for _, def := range cat.Entitlements {
		if def.Kind != "meter" {
			continue
		}
		meta := entitlement.UsageLimitSurfaceFor(def.Key)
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
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"plans":   plans,
		"offers":  offers,
		"limits":  rows,
		"periods": entitlement.AllowancePeriods,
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
		if p != "billing_cycle" && !slices.Contains(entitlement.AllowancePeriods, p) {
			return fmt.Errorf("period must be one of %s", strings.Join(entitlement.AllowancePeriods, ", "))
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
	if h.engine == nil || h.db == nil {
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
		err = validateUsageLimitUpdate(body, entitlement.UsageLimitSurfaceFor(key).Countable)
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
		if kind != "meter" {
			notFound = true
			return auditEntry{}, fmt.Errorf("%s is not a meter", key)
		}
		before, err := usageLimitSnapshot(r, tx, key)
		if err != nil {
			return auditEntry{}, err
		}
		if body.Period != nil || body.Active != nil {
			if _, err := tx.Exec(r.Context(), `
update billing.entitlements
set reset_period = coalesce($2, reset_period),
    active = coalesce($3, active),
    updated_at = now()
where key = $1`, key, body.Period, body.Active); err != nil {
				return auditEntry{}, err
			}
		}
		for _, source := range []struct {
			kind  string
			cells map[string]usageLimitCell
		}{{"plan", body.Plans}, {"offer", body.Offers}} {
			for id, cell := range source.cells {
				if err := writeUsageLimitCell(r, tx, source.kind, strings.TrimSpace(id), key, cell); err != nil {
					return auditEntry{}, err
				}
			}
		}
		if err := requirePaidPlansKeepFreeAllowance(r, tx, key); err != nil {
			return auditEntry{}, err
		}
		after, err := usageLimitSnapshot(r, tx, key)
		if err != nil {
			return auditEntry{}, err
		}
		summary := "Updated usage limit " + key + ": " + strings.TrimSpace(body.Reason)
		return auditEntry{
			Action: "billing.usage_limit_update", Resource: "billing_usage_limit", RecordID: key,
			Summary: summary, Before: before, After: after,
		}, nil
	})
	if err != nil {
		if notFound {
			httputil.WriteErr(w, http.StatusNotFound, "unknown meter entitlement")
			return
		}
		var inputErr *usageLimitInputError
		if errors.As(err, &inputErr) {
			httputil.WriteErr(w, http.StatusBadRequest, inputErr.msg)
			return
		}
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "usage limit update failed")
		return
	}
	h.engine.Registry.Invalidate()
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"ok": true, "key": key})
}

type usageLimitInputError struct{ msg string }

func (e *usageLimitInputError) Error() string { return e.msg }

// writeUsageLimitCell applies one source's allowance: "none" removes the rule,
// "unlimited" stores a NULL amount, "limit" the number.
func writeUsageLimitCell(r *http.Request, tx pgx.Tx, sourceKind, sourceID, key string, cell usageLimitCell) error {
	if cell.Mode == "none" {
		_, err := tx.Exec(r.Context(), `
delete from billing.grant_rules
where source_kind = $1 and source_id = $2 and entitlement_key = $3
  and content_ref_type = '' and content_ref_id = ''`, sourceKind, sourceID, key)
		return err
	}
	table := "billing.plans"
	if sourceKind == "offer" {
		table = "billing.offers"
	}
	var exists bool
	if err := tx.QueryRow(r.Context(), `select exists(select 1 from `+table+` where id = $1)`, sourceID).Scan(&exists); err != nil {
		return err
	}
	if !exists {
		return &usageLimitInputError{msg: "unknown " + sourceKind + " " + sourceID}
	}
	var amount any
	if cell.Mode == "limit" {
		amount = cell.Limit
	}
	_, err := tx.Exec(r.Context(), `
insert into billing.grant_rules (source_kind, source_id, entitlement_key, amount)
values ($1, $2, $3, $4)
on conflict (source_kind, source_id, entitlement_key, content_ref_type, content_ref_id)
do update set amount = excluded.amount`, sourceKind, sourceID, key, amount)
	return err
}

// requirePaidPlansKeepFreeAllowance refuses a state where an active paid plan
// has a strictly smaller meter allowance than Free.
func requirePaidPlansKeepFreeAllowance(r *http.Request, tx pgx.Tx, key string) error {
	rows, err := tx.Query(r.Context(), `
with free_allowance as (
  select coalesce((
    select case when g.amount is null or g.amount = -1 then $2 else g.amount end
    from billing.grant_rules g
    where g.source_kind = 'plan' and g.source_id = 'free' and g.entitlement_key = $1
      and g.content_ref_type = '' and g.content_ref_id = ''
  ), 0) as rank
)
select p.id
from billing.plans p
cross join free_allowance f
where p.active and p.id <> 'free'
  and coalesce((
    select case when g.amount is null or g.amount = -1 then $2 else g.amount end
    from billing.grant_rules g
    where g.source_kind = 'plan' and g.source_id = p.id and g.entitlement_key = $1
      and g.content_ref_type = '' and g.content_ref_id = ''
  ), 0) < f.rank
order by p.id`, key, maxUsageLimit+1)
	if err != nil {
		return err
	}
	defer rows.Close()
	var lower []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return err
		}
		lower = append(lower, id)
	}
	if err := rows.Err(); err != nil {
		return err
	}
	if len(lower) > 0 {
		return &usageLimitInputError{
			msg: "Paid plans cannot have a lower allowance than Free for " + key + " (" + strings.Join(lower, ", ") + ")",
		}
	}
	return nil
}

// usageLimitSnapshot is the audit image of one meter: its entitlement row and
// every plan rule that grants it.
func usageLimitSnapshot(r *http.Request, tx pgx.Tx, key string) (json.RawMessage, error) {
	return optionalJSONRow(tx.QueryRow(r.Context(), `
select jsonb_build_object(
  'entitlement', (select to_jsonb(e) from billing.entitlements e where e.key = $1),
  'rules', coalesce((
    select jsonb_object_agg(g.source_kind || ':' || g.source_id, g.amount)
    from billing.grant_rules g
    where g.entitlement_key = $1
      and g.content_ref_type = '' and g.content_ref_id = ''
  ), '{}'::jsonb))`, key))
}
