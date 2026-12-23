package admin

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5"
)

var errUsageLimitNotFound = errors.New("unknown meter entitlement")

func (h *Handler) upsertUsageLimit(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	key string,
	body usageLimitUpdate,
) error {
	return h.commitBillingCatalogMutation(ctx, actor, r, func(tx pgx.Tx) (auditEntry, error) {
		var kind string
		if err := tx.QueryRow(ctx,
			`select kind from billing.entitlements where key = $1 for update`, key).Scan(&kind); err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return auditEntry{}, errUsageLimitNotFound
			}
			return auditEntry{}, err
		}
		if kind != "meter" {
			return auditEntry{}, errUsageLimitNotFound
		}
		before, err := usageLimitSnapshot(ctx, tx, key)
		if err != nil {
			return auditEntry{}, err
		}
		if body.Period != nil || body.Active != nil {
			if _, err := tx.Exec(ctx, `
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
				if err := writeUsageLimitCell(ctx, tx, source.kind, strings.TrimSpace(id), key, cell); err != nil {
					return auditEntry{}, err
				}
			}
		}
		if err := requirePaidPlansKeepFreeAllowance(r, tx, key); err != nil {
			return auditEntry{}, err
		}
		after, err := usageLimitSnapshot(ctx, tx, key)
		if err != nil {
			return auditEntry{}, err
		}
		summary := "Updated usage limit " + key + ": " + strings.TrimSpace(body.Reason)
		return auditEntry{
			Action: "billing.usage_limit_update", Resource: "billing_usage_limit", RecordID: key,
			Summary: summary, Before: before, After: after,
		}, nil
	})
}

// writeUsageLimitCell applies one source's allowance: "none" removes the rule,
// "unlimited" stores a NULL amount, "limit" the number.
func writeUsageLimitCell(ctx context.Context, tx pgx.Tx, sourceKind, sourceID, key string, cell usageLimitCell) error {
	if cell.Mode == "none" {
		_, err := tx.Exec(ctx, `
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
	if err := tx.QueryRow(ctx, `select exists(select 1 from `+table+` where id = $1)`, sourceID).Scan(&exists); err != nil {
		return err
	}
	if !exists {
		return &usageLimitInputError{msg: "unknown " + sourceKind + " " + sourceID}
	}
	var amount any
	if cell.Mode == "limit" {
		amount = cell.Limit
	}
	_, err := tx.Exec(ctx, `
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
func usageLimitSnapshot(ctx context.Context, tx pgx.Tx, key string) (json.RawMessage, error) {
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
