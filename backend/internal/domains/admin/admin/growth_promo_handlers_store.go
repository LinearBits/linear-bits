package admin

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

var (
	errPromoScanFailed   = errors.New("promo scan failed")
	errPromoLookupFailed = errors.New("promo lookup failed")
	errPromoAuditFailed  = errors.New("promo audit failed")
	errPromoUpdateFailed = errors.New("promo update failed")
	errPromoInputInvalid = errors.New("promo input invalid")
)

func (h *Handler) listPromoCodes(ctx context.Context, q, status string) ([]promoCodeRow, error) {
	rows, err := h.db.Pool().Query(ctx, promoCodeSelect+`
where $1 = '' or c.code ilike $2 escape '\' or c.description ilike $2 escape '\'
   or coalesce(c.campaign, '') ilike $2 escape '\'
order by c.created_at desc, c.id desc
limit `+fmt.Sprint(promoListCap), q, likeContains(q))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	now := time.Now().UTC()
	items := make([]promoCodeRow, 0, 32)
	for rows.Next() {
		row, err := scanPromoCodeRow(rows, now)
		if err != nil {
			return nil, errors.Join(errPromoScanFailed, err)
		}
		if status != "" && status != "all" && row.Status != status {
			continue
		}
		items = append(items, row)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return items, nil
}

func (h *Handler) findPromoIDByOperationRef(ctx context.Context, ref string) (string, bool, error) {
	var id string
	err := h.db.Pool().QueryRow(ctx,
		`select id::text from billing.promo_codes where operation_ref = $1`, ref).Scan(&id)
	if database.IsNoRows(err) {
		return "", false, nil
	}
	if err != nil {
		return "", false, err
	}
	return id, true, nil
}

func (h *Handler) insertPromoCode(ctx context.Context, actor *identitykit.Profile, meta audit.RequestMeta, spec promoCodeSpec, ref string) (string, error) {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return "", err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := requirePromoPlans(ctx, tx, spec.PlanIDs); err != nil {
		return "", err
	}
	var id string
	if err := tx.QueryRow(ctx, `
insert into billing.promo_codes
  (code, description, trial_days, plan_ids, intervals, new_customers_only, max_redemptions,
   per_customer_limit, starts_at, expires_at, active, campaign, created_by_profile_id, operation_ref)
values ($1, $2, $3, $4::text[], $5::text[], $6, $7, $8, $9, $10, $11, $12, $13::uuid, $14)
returning id::text`,
		spec.Code, spec.Description, spec.TrialDays, spec.PlanIDs, spec.Intervals, spec.NewCustomersOnly,
		spec.MaxRedemptions, spec.PerCustomerLimit, spec.StartsAt, spec.ExpiresAt, spec.Active,
		spec.Campaign, actor.ID, nullableRef(ref),
	).Scan(&id); err != nil {
		if database.IsUniqueViolation(err) {
			return "", errPromoCodeExists
		}
		return "", err
	}
	if err := insertAuditWithMeta(ctx, tx, actor, meta, auditEntry{
		Action: auditPromoCreate, Resource: promoAuditResource, RecordID: id,
		Summary: fmt.Sprintf("Created promo code %s (%s)", spec.Code, promoTrialLabel(spec.TrialDays)),
		After:   promoSpecJSON(spec),
	}); err != nil {
		return "", err
	}
	return id, tx.Commit(ctx)
}

func (h *Handler) patchPromoCodeTx(
	ctx context.Context,
	actor *identitykit.Profile,
	meta audit.RequestMeta,
	id string,
	raw map[string]json.RawMessage,
) error {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return errors.Join(errPromoUpdateFailed, err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	var before promoCodeSpec
	err = tx.QueryRow(ctx, `
select code, description, trial_days, plan_ids, intervals, new_customers_only, max_redemptions,
       per_customer_limit, starts_at, expires_at, active, campaign
from billing.promo_codes where id = $1::uuid for update`, id,
	).Scan(&before.Code, &before.Description, &before.TrialDays, &before.PlanIDs, &before.Intervals,
		&before.NewCustomersOnly, &before.MaxRedemptions, &before.PerCustomerLimit, &before.StartsAt,
		&before.ExpiresAt, &before.Active, &before.Campaign)
	if database.IsNoRows(err) {
		return errPromoNotFound
	}
	if err != nil {
		return errors.Join(errPromoLookupFailed, err)
	}
	after := before
	after.PlanIDs = slices.Clone(before.PlanIDs)
	after.Intervals = slices.Clone(before.Intervals)
	if err := applyPromoCodeInput(&after, raw, false); err != nil {
		return errors.Join(errPromoInputInvalid, err)
	}
	if err := normalizePromoCodeSpec(&after); err != nil {
		return errors.Join(errPromoInputInvalid, err)
	}
	if err := requirePromoPlans(ctx, tx, after.PlanIDs); err != nil {
		if errors.Is(err, errPromoUnknownPlans) {
			return errors.Join(errPromoInputInvalid, err)
		}
		return errors.Join(errPromoLookupFailed, err)
	}
	if _, err := tx.Exec(ctx, `
update billing.promo_codes set
  description = $2, trial_days = $3, plan_ids = $4::text[], intervals = $5::text[],
  new_customers_only = $6, max_redemptions = $7, per_customer_limit = $8, starts_at = $9,
  expires_at = $10, active = $11, campaign = $12, updated_at = now()
where id = $1::uuid`,
		id, after.Description, after.TrialDays, after.PlanIDs, after.Intervals, after.NewCustomersOnly,
		after.MaxRedemptions, after.PerCustomerLimit, after.StartsAt, after.ExpiresAt, after.Active,
		after.Campaign); err != nil {
		return errors.Join(errPromoUpdateFailed, err)
	}
	if err := insertAuditWithMeta(ctx, tx, actor, meta, auditEntry{
		Action: auditPromoUpdate, Resource: promoAuditResource, RecordID: id,
		Summary: fmt.Sprintf("Updated promo code %s", before.Code),
		Before:  promoSpecJSON(before), After: promoSpecJSON(after),
	}); err != nil {
		return errors.Join(errPromoAuditFailed, err)
	}
	if err := tx.Commit(ctx); err != nil {
		return errors.Join(errPromoUpdateFailed, err)
	}
	return nil
}

func (h *Handler) setPromoCodeArchivedTx(
	ctx context.Context,
	actor *identitykit.Profile,
	meta audit.RequestMeta,
	id string,
	archive bool,
) error {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return errors.Join(errPromoUpdateFailed, err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	update := `update billing.promo_codes set archived_at = now(), updated_at = now()
where id = $1::uuid and archived_at is null returning code`
	action, verb := auditPromoArchive, "Archived"
	if !archive {
		update = `update billing.promo_codes set archived_at = null, updated_at = now()
where id = $1::uuid and archived_at is not null returning code`
		action, verb = auditPromoRestore, "Restored"
	}
	var code string
	err = tx.QueryRow(ctx, update, id).Scan(&code)
	switch {
	case database.IsNoRows(err):
		// Already in the asked-for state, or no such code.
		return nil
	case err != nil:
		return errors.Join(errPromoUpdateFailed, err)
	default:
		if err := insertAuditWithMeta(ctx, tx, actor, meta, auditEntry{
			Action: action, Resource: promoAuditResource, RecordID: id,
			Summary: fmt.Sprintf("%s promo code %s", verb, code),
		}); err != nil {
			return errors.Join(errPromoAuditFailed, err)
		}
		if err := tx.Commit(ctx); err != nil {
			return errors.Join(errPromoUpdateFailed, err)
		}
		return nil
	}
}

func (h *Handler) listPromoRedemptions(ctx context.Context, id string, start, end int) ([]promoRedemptionRow, int, error) {
	var exists bool
	var total int
	if err := h.db.Pool().QueryRow(ctx, `
select exists (select 1 from billing.promo_codes where id = $1::uuid),
       (select count(*)::int from billing.promo_redemptions where promo_code_id = $1::uuid)`, id,
	).Scan(&exists, &total); err != nil {
		return nil, 0, err
	}
	if !exists {
		return nil, 0, errPromoNotFound
	}
	rows, err := h.db.Pool().Query(ctx, `
select r.id::text, r.profile_id::text, nullif(p.email, ''), r.plan_id, r.interval, r.trial_days,
       case when r.status = 'started' and r.started_at <= now() - interval '24 hours'
            then 'expired' else r.status end,
       r.started_at, r.trial_started_at, r.converted_at, r.canceled_at, r.checkout_session_id
from billing.promo_redemptions r
left join public.profiles p on p.id = r.profile_id
where r.promo_code_id = $1::uuid
order by r.started_at desc, r.id desc
offset $2 limit $3`, id, start, end-start)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	items := make([]promoRedemptionRow, 0, end-start)
	for rows.Next() {
		var (
			row                                     promoRedemptionRow
			startedAt                               time.Time
			trialStartedAt, convertedAt, canceledAt *time.Time
		)
		if err := rows.Scan(&row.ID, &row.ProfileID, &row.Email, &row.PlanID, &row.Interval, &row.TrialDays,
			&row.Status, &startedAt, &trialStartedAt, &convertedAt, &canceledAt, &row.CheckoutSessionID); err != nil {
			return nil, 0, errors.Join(errPromoScanFailed, err)
		}
		row.StartedAt = startedAt.UTC().Format(time.RFC3339)
		row.TrialStartedAt, row.ConvertedAt, row.CanceledAt =
			rfc3339Ptr(trialStartedAt), rfc3339Ptr(convertedAt), rfc3339Ptr(canceledAt)
		items = append(items, row)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}
	return items, total, nil
}

func (h *Handler) loadPromoOverview(ctx context.Context, start, now time.Time, days int) (promoStats, []promoSeriesPoint, error) {
	var started, trialing, converted, canceled, expired int
	if err := h.db.Pool().QueryRow(ctx, `
select
  count(*) filter (where r.status = 'started' and r.started_at > now() - interval '24 hours')::int,
  count(*) filter (where r.status = 'trialing')::int,
  count(*) filter (where r.status = 'converted')::int,
  count(*) filter (where r.status = 'canceled')::int,
  count(*) filter (where r.status = 'expired'
    or (r.status = 'started' and r.started_at <= now() - interval '24 hours'))::int
from billing.promo_redemptions r
where r.started_at >= $1`, start).Scan(&started, &trialing, &converted, &canceled, &expired); err != nil {
		return promoStats{}, nil, err
	}

	rows, err := h.db.Pool().Query(ctx, `
with days as (
  select generate_series($1::date, $2::date, interval '1 day')::date as d
),
events as (
  select (started_at at time zone 'UTC')::date as d, 1 as s, 0 as t, 0 as c, 0 as x
  from billing.promo_redemptions where started_at >= $3
  union all
  select (trial_started_at at time zone 'UTC')::date, 0, 1, 0, 0
  from billing.promo_redemptions where trial_started_at >= $3
  union all
  select (converted_at at time zone 'UTC')::date, 0, 0, 1, 0
  from billing.promo_redemptions where converted_at >= $3
  union all
  select (canceled_at at time zone 'UTC')::date, 0, 0, 0, 1
  from billing.promo_redemptions where canceled_at >= $3
)
select to_char(days.d, 'YYYY-MM-DD'),
       coalesce(sum(e.s), 0)::int, coalesce(sum(e.t), 0)::int,
       coalesce(sum(e.c), 0)::int, coalesce(sum(e.x), 0)::int
from days left join events e on e.d = days.d
group by days.d
order by days.d`, start.Format("2006-01-02"), now.Format("2006-01-02"), start)
	if err != nil {
		return promoStats{}, nil, err
	}
	defer rows.Close()
	series := make([]promoSeriesPoint, 0, days)
	for rows.Next() {
		var p promoSeriesPoint
		if err := rows.Scan(&p.Date, &p.Started, &p.Trialing, &p.Converted, &p.Canceled); err != nil {
			return promoStats{}, nil, errors.Join(errPromoScanFailed, err)
		}
		series = append(series, p)
	}
	if err := rows.Err(); err != nil {
		return promoStats{}, nil, err
	}
	return newPromoStats(started, trialing, converted, canceled, expired), series, nil
}
