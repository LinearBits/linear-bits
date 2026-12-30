package billing

import (
	"context"
	"encoding/json"
	"errors"
	"strings"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// ContentPaywallRow is one row of billing.paywalls for content access management.
type ContentPaywallRow struct {
	RefType     string
	RefID       string
	Entitlement string
	Offer       string
	Preview     bool
}

// UpsertGrantRuleTx upserts one billing.grant_rules row and returns its id.
func UpsertGrantRuleTx(ctx context.Context, tx pgx.Tx, body entitlementkit.GrantRule, amount any) (int64, error) {
	var id int64
	err := tx.QueryRow(ctx, `
insert into billing.grant_rules
  (source_kind, source_id, entitlement_key, amount, content_ref_type, content_ref_id)
values ($1,$2,nullif($3,''),$4,coalesce($5,''),coalesce($6,''))
on conflict (source_kind, source_id, entitlement_key, content_ref_type, content_ref_id)
do update set amount = excluded.amount
returning id`,
		body.SourceKind, body.SourceID, body.EntitlementKey, amount,
		body.ContentRefType, body.ContentRefID).Scan(&id)
	return id, err
}

// GrantRuleJSONTx returns the JSON snapshot of one grant rule row.
func GrantRuleJSONTx(ctx context.Context, tx pgx.Tx, id int64, lock bool) (json.RawMessage, error) {
	suffix := ""
	if lock {
		suffix = " for update"
	}
	return optionalJSONRow(tx.QueryRow(ctx, `select to_jsonb(g) from billing.grant_rules g where id = $1`+suffix, id))
}

// DeleteGrantRuleTx deletes one billing.grant_rules row and returns its key metadata.
func DeleteGrantRuleTx(ctx context.Context, tx pgx.Tx, id int64) (sourceKind, key, contentRef string, err error) {
	err = tx.QueryRow(ctx, `
delete from billing.grant_rules where id = $1
returning source_kind, coalesce(entitlement_key,''), content_ref_type || content_ref_id`, id).Scan(&sourceKind, &key, &contentRef)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", "", "", nil
	}
	return sourceKind, key, contentRef, err
}

// EntitlementKindForUpdate locks an entitlement row and returns its kind (found=false if missing).
func EntitlementKindForUpdate(ctx context.Context, tx pgx.Tx, key string) (string, bool, error) {
	var kind string
	err := tx.QueryRow(ctx, `select kind from billing.entitlements where key = $1 for update`, key).Scan(&kind)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", false, nil
	}
	if err != nil {
		return "", false, err
	}
	return kind, true, nil
}

// EntitlementKind returns the kind for key (found=false if missing).
func EntitlementKind(ctx context.Context, tx pgx.Tx, key string) (string, bool, error) {
	var kind string
	err := tx.QueryRow(ctx, `select kind from billing.entitlements where key = $1`, key).Scan(&kind)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", false, nil
	}
	if err != nil {
		return "", false, err
	}
	return kind, true, nil
}

// SetEntitlementActiveTx updates active on billing.entitlements.
func SetEntitlementActiveTx(ctx context.Context, tx pgx.Tx, key string, active bool) error {
	_, err := tx.Exec(ctx, `update billing.entitlements set active = $2, updated_at = now() where key = $1`, key, active)
	return err
}

// UpdateEntitlementUsageMetaTx updates reset_period and/or active on billing.entitlements.
func UpdateEntitlementUsageMetaTx(ctx context.Context, tx pgx.Tx, key string, period *string, active *bool) error {
	_, err := tx.Exec(ctx, `
update billing.entitlements
set reset_period = coalesce($2, reset_period),
    active = coalesce($3, active),
    updated_at = now()
where key = $1`, key, period, active)
	return err
}

// PlanFeatureSnapshotTx returns the JSON audit snapshot of a feature entitlement and its grant sources.
func PlanFeatureSnapshotTx(ctx context.Context, tx pgx.Tx, key string) (json.RawMessage, error) {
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

// UsageLimitSnapshotTx returns the JSON audit snapshot of a meter entitlement and its grant rules.
func UsageLimitSnapshotTx(ctx context.Context, tx pgx.Tx, key string) (json.RawMessage, error) {
	return optionalJSONRow(tx.QueryRow(ctx, `
select jsonb_build_object(
  'entitlement', (select to_jsonb(e) from billing.entitlements e where e.key = $1),
  'rules', coalesce((
    select jsonb_object_agg(g.source_kind || ':' || g.source_id, g.amount)
    from billing.grant_rules g
    where g.entitlement_key = $1
      and g.content_ref_type = '' and g.content_ref_id = ''
  ), '{}'::jsonb))`, key))
}

// WritePlanOrOfferGrantCellTx writes or deletes a single non-content grant_rules cell.
// Returns exists=false when included=true and sourceID does not exist in plans/offers.
func WritePlanOrOfferGrantCellTx(ctx context.Context, tx pgx.Tx, sourceKind, sourceID, key string, deleteCell bool, amount any) (exists bool, err error) {
	if deleteCell {
		_, err := tx.Exec(ctx, `
delete from billing.grant_rules
where source_kind = $1 and source_id = $2 and entitlement_key = $3
  and content_ref_type = '' and content_ref_id = ''`, sourceKind, sourceID, key)
		return true, err
	}
	table := "billing.plans"
	if sourceKind == entitlementkit.RuleSourceOffer {
		table = "billing.offers"
	}
	if err := tx.QueryRow(ctx, `select exists(select 1 from `+table+` where id = $1)`, sourceID).Scan(&exists); err != nil {
		return false, err
	}
	if !exists {
		return false, nil
	}
	_, err = tx.Exec(ctx, `
insert into billing.grant_rules (source_kind, source_id, entitlement_key, amount)
values ($1, $2, $3, $4)
on conflict (source_kind, source_id, entitlement_key, content_ref_type, content_ref_id)
do update set amount = excluded.amount`, sourceKind, sourceID, key, amount)
	return true, err
}

// SyncPlanCatalogFeatureTx mirrors a plan feature toggle onto billing.plan_catalog.features.
func SyncPlanCatalogFeatureTx(ctx context.Context, tx pgx.Tx, planID, key string, included bool) error {
	query := `
update billing.plan_catalog
set features = array_remove(features, $2::text), updated_at = now()
where id = $1 and $2::text = any(features)`
	if included {
		query = `
update billing.plan_catalog
set features = array_append(features, $2::text), updated_at = now()
where id = $1 and not ($2::text = any(features))`
	}
	_, err := tx.Exec(ctx, query, planID, key)
	return err
}

// PaidPlansMissingFreeFeature returns active non-free plans lacking a feature that free includes.
func PaidPlansMissingFreeFeature(ctx context.Context, tx pgx.Tx, key string) ([]string, error) {
	rows, err := tx.Query(ctx, `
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
		return nil, err
	}
	defer rows.Close()
	var missing []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		missing = append(missing, id)
	}
	return missing, rows.Err()
}

// PaidPlansBelowFreeAllowance returns active non-free plans whose meter allowance is below free's.
func PaidPlansBelowFreeAllowance(ctx context.Context, tx pgx.Tx, key string, unlimitedRank int) ([]string, error) {
	rows, err := tx.Query(ctx, `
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
order by p.id`, key, unlimitedRank)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var lower []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		lower = append(lower, id)
	}
	return lower, rows.Err()
}

// FreePlanRuleAmount returns the free plan's grant_rules amount for entitlementKey (0 if unset).
func FreePlanRuleAmount(ctx context.Context, q AdminQueryer, entitlementKey string) (int, error) {
	var n int
	err := q.QueryRow(ctx, `
select coalesce((
  select r.amount from billing.grant_rules r
  where r.source_kind = 'plan' and r.source_id = 'free' and r.entitlement_key = $1
  limit 1), 0)`, entitlementKey).Scan(&n)
	return n, err
}

// UpsertPaywallTx upserts one billing.paywalls row and returns (id, before, after).
func UpsertPaywallTx(ctx context.Context, tx pgx.Tx, body entitlementkit.Paywall) (id int64, before, after json.RawMessage, err error) {
	before, err = optionalJSONRow(tx.QueryRow(ctx, `
select to_jsonb(p) from billing.paywalls p where ref_type = $1 and ref_id = $2 for update`, body.RefType, body.RefID))
	if err != nil {
		return 0, nil, nil, err
	}
	err = tx.QueryRow(ctx, `
insert into billing.paywalls (ref_type, ref_id, required_entitlement, required_offer_id, preview)
values ($1,$2,nullif($3,''),nullif($4,''),$5)
on conflict (ref_type, ref_id) do update set
  required_entitlement=excluded.required_entitlement,
  required_offer_id=excluded.required_offer_id,
  preview=excluded.preview
returning id`,
		body.RefType, body.RefID, body.RequiredEntitlement, body.RequiredOfferID, body.Preview).Scan(&id)
	if err != nil {
		return 0, nil, nil, err
	}
	after, err = optionalJSONRow(tx.QueryRow(ctx, `select to_jsonb(p) from billing.paywalls p where id = $1`, id))
	return id, before, after, err
}

// DeletePaywallTx deletes one billing.paywalls row by id and returns its before snapshot.
func DeletePaywallTx(ctx context.Context, tx pgx.Tx, id int64) (json.RawMessage, error) {
	before, err := optionalJSONRow(tx.QueryRow(ctx, `select to_jsonb(p) from billing.paywalls p where id = $1 for update`, id))
	if err != nil {
		return nil, err
	}
	_, err = tx.Exec(ctx, `delete from billing.paywalls where id = $1`, id)
	return before, err
}

// ListContentPaywalls lists paywalls for course, topic, item, and problem refs.
func ListContentPaywalls(ctx context.Context, q AdminQueryer) ([]ContentPaywallRow, error) {
	rows, err := q.Query(ctx, `
select ref_type, ref_id, coalesce(required_entitlement, ''), coalesce(required_offer_id, ''), preview
from billing.paywalls
where ref_type in ('course', 'topic', 'item', 'problem')`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []ContentPaywallRow{}
	for rows.Next() {
		var r ContentPaywallRow
		if err := rows.Scan(&r.RefType, &r.RefID, &r.Entitlement, &r.Offer, &r.Preview); err != nil {
			return nil, err
		}
		r.Entitlement = strings.TrimSpace(r.Entitlement)
		r.Offer = strings.TrimSpace(r.Offer)
		out = append(out, r)
	}
	return out, rows.Err()
}

// LockContentPaywallsTx locks course/problem paywall rows for update inside tx.
func LockContentPaywallsTx(ctx context.Context, tx pgx.Tx, courseIDs, problemIDs []string) ([]ContentPaywallRow, error) {
	if courseIDs == nil {
		courseIDs = []string{}
	}
	if problemIDs == nil {
		problemIDs = []string{}
	}
	rows, err := tx.Query(ctx, `
select ref_type, ref_id, coalesce(required_entitlement, ''), coalesce(required_offer_id, ''), preview
from billing.paywalls
where (ref_type = 'course' and ref_id = any($1))
   or (ref_type = 'problem' and ref_id = any($2))
for update`, courseIDs, problemIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []ContentPaywallRow{}
	for rows.Next() {
		var r ContentPaywallRow
		if err := rows.Scan(&r.RefType, &r.RefID, &r.Entitlement, &r.Offer, &r.Preview); err != nil {
			return nil, err
		}
		r.Entitlement = strings.TrimSpace(r.Entitlement)
		r.Offer = strings.TrimSpace(r.Offer)
		out = append(out, r)
	}
	return out, rows.Err()
}

// InsertPlanPaywallNoConflictTx inserts a plan paywall row with ON CONFLICT DO NOTHING.
// When inserted=false, existing holds the locked conflicting row.
func InsertPlanPaywallNoConflictTx(ctx context.Context, tx pgx.Tx, refType, refID, entitlement string) (inserted bool, existing ContentPaywallRow, err error) {
	tag, err := tx.Exec(ctx, `
insert into billing.paywalls (ref_type, ref_id, required_entitlement, preview)
values ($1, $2, $3, true)
on conflict (ref_type, ref_id) do nothing`, refType, refID, entitlement)
	if err != nil {
		return false, existing, err
	}
	if tag.RowsAffected() > 0 {
		return true, existing, nil
	}
	existing = ContentPaywallRow{RefType: refType, RefID: refID}
	err = tx.QueryRow(ctx, `
select coalesce(required_entitlement, ''), coalesce(required_offer_id, ''), preview
from billing.paywalls where ref_type = $1 and ref_id = $2 for update`, refType, refID).Scan(
		&existing.Entitlement, &existing.Offer, &existing.Preview)
	existing.Entitlement = strings.TrimSpace(existing.Entitlement)
	existing.Offer = strings.TrimSpace(existing.Offer)
	return false, existing, err
}

// DeletePlanPaywallIfExactTx deletes a plan-only paywall row matching entitlement.
func DeletePlanPaywallIfExactTx(ctx context.Context, tx pgx.Tx, refType, refID, entitlement string) (bool, error) {
	tag, err := tx.Exec(ctx, `
delete from billing.paywalls
where ref_type = $1 and ref_id = $2
  and required_entitlement = $3
  and coalesce(btrim(required_offer_id), '') = ''`, refType, refID, entitlement)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}
