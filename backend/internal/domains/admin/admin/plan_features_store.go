package admin

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5"
)

var errPlanFeatureNotFound = errors.New("unknown feature entitlement")

func (h *Handler) updatePlanFeature(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	key string,
	body planFeatureUpdate,
) error {
	return h.commitBillingCatalogMutation(ctx, actor, r, func(tx pgx.Tx) (auditEntry, error) {
		var kind string
		if err := tx.QueryRow(ctx,
			`select kind from billing.entitlements where key = $1 for update`, key).Scan(&kind); err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return auditEntry{}, errPlanFeatureNotFound
			}
			return auditEntry{}, err
		}
		if kind != "flag" {
			return auditEntry{}, errPlanFeatureNotFound
		}
		before, err := planFeatureSnapshot(ctx, tx, key)
		if err != nil {
			return auditEntry{}, err
		}
		if body.Active != nil {
			if _, err := tx.Exec(ctx, `
update billing.entitlements set active = $2, updated_at = now() where key = $1`, key, *body.Active); err != nil {
				return auditEntry{}, err
			}
		}
		for _, source := range []struct {
			kind  string
			cells map[string]bool
		}{{entitlementkit.RuleSourcePlan, body.Plans}, {entitlementkit.RuleSourceOffer, body.Offers}} {
			for id, included := range source.cells {
				if err := writePlanFeatureCell(ctx, tx, source.kind, strings.TrimSpace(id), key, included); err != nil {
					return auditEntry{}, err
				}
				if source.kind == entitlementkit.RuleSourcePlan {
					if err := syncPlanCatalogFeature(ctx, tx, strings.TrimSpace(id), key, included); err != nil {
						return auditEntry{}, err
					}
				}
			}
		}
		if err := requirePaidPlansKeepFreeFeature(r, tx, key); err != nil {
			return auditEntry{}, err
		}
		after, err := planFeatureSnapshot(ctx, tx, key)
		if err != nil {
			return auditEntry{}, err
		}
		return auditEntry{
			Action: "billing.plan_feature_update", Resource: "billing_plan_feature", RecordID: key,
			Summary: "Updated Pro feature " + key + ": " + strings.TrimSpace(body.Reason),
			Before:  before, After: after,
		}, nil
	})
}

// writePlanFeatureCell grants (a NULL-amount rule) or withdraws one source's
// feature. Content-scoped rules on the same key are left alone.
func writePlanFeatureCell(ctx context.Context, tx pgx.Tx, sourceKind, sourceID, key string, included bool) error {
	if !included {
		_, err := tx.Exec(ctx, `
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
	if err := tx.QueryRow(ctx, `select exists(select 1 from `+table+` where id = $1)`, sourceID).Scan(&exists); err != nil {
		return err
	}
	if !exists {
		return &planFeatureInputError{msg: "unknown " + sourceKind + " " + sourceID}
	}
	_, err := tx.Exec(ctx, `
insert into billing.grant_rules (source_kind, source_id, entitlement_key, amount)
values ($1, $2, $3, null)
on conflict (source_kind, source_id, entitlement_key, content_ref_type, content_ref_id)
do update set amount = null`, sourceKind, sourceID, key)
	return err
}

// syncPlanCatalogFeature mirrors a plan cell onto public.plan_catalog.features,
// the copy the gates fall back to when the registry cannot load and that the
// engagement report reads, so the same write moves both.
func syncPlanCatalogFeature(ctx context.Context, tx pgx.Tx, planID, key string, included bool) error {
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
	_, err := tx.Exec(ctx, query, planID, key)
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
		return &planFeatureInputError{msg: fmt.Sprintf("Free includes %s, so every paid plan must too (missing: %s)",
			key, strings.Join(missing, ", "))}
	}
	return nil
}

// planFeatureSnapshot is the audit image of one feature: its entitlement row
// and every source that grants it.
func planFeatureSnapshot(ctx context.Context, tx pgx.Tx, key string) (json.RawMessage, error) {
	return optionalJSONRow(tx.QueryRow(ctx, `
select jsonb_build_object(
  'entitlement', (select to_jsonb(e) from billing.entitlements e where e.key = $1),
  'grants', coalesce((
    select jsonb_agg(g.source_kind || ':' || g.source_id order by g.source_kind, g.source_id)
    from billing.grant_rules g
    where g.entitlement_key = $1
      and g.content_ref_type = '' and g.content_ref_id = ''
  ), '[]'::jsonb))`, key))
}
