package billing

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// AdminPromoCodeRow carries one promo code row and its redemption stats.
type AdminPromoCodeRow struct {
	ID               string
	Code             string
	Description      string
	TrialDays        int
	PlanIDs          []string
	Intervals        []string
	NewCustomersOnly bool
	MaxRedemptions   *int
	PerCustomerLimit int
	StartsAt         *time.Time
	ExpiresAt        *time.Time
	Active           bool
	Campaign         *string
	CreatedAt        time.Time
	UpdatedAt        time.Time
	ArchivedAt       *time.Time
	CreatedByID      *string
	Started          int
	Trialing         int
	Converted        int
	Canceled         int
	Expired          int
	Held             int
}

// AdminPromoCodeSpec holds the mutable columns of billing.promo_codes.
type AdminPromoCodeSpec struct {
	Code             string
	Description      string
	TrialDays        int
	PlanIDs          []string
	Intervals        []string
	NewCustomersOnly bool
	MaxRedemptions   *int
	PerCustomerLimit int
	StartsAt         *time.Time
	ExpiresAt        *time.Time
	Active           bool
	Campaign         *string
}

// AdminPromoRedemptionRow is one row from billing.promo_redemptions.
type AdminPromoRedemptionRow struct {
	ID                string
	ProfileID         string
	PlanID            string
	Interval          string
	TrialDays         int
	Status            string
	StartedAt         time.Time
	TrialStartedAt    *time.Time
	ConvertedAt       *time.Time
	CanceledAt        *time.Time
	CheckoutSessionID *string
}

// UserHistoryPromoRow is one promo redemption row for a user's billing history view.
type UserHistoryPromoRow struct {
	Code        string
	PlanID      string
	Interval    string
	TrialDays   int
	Status      string
	StartedAt   string
	ConvertedAt *string
	CanceledAt  *string
}

// AdminPromoSeriesPoint is one daily point from promo redemptions.
type AdminPromoSeriesPoint struct {
	Date      string
	Started   int
	Trialing  int
	Converted int
	Canceled  int
}

const adminPromoCodeSelect = `
select c.id::text, c.code, c.description, c.trial_days, c.plan_ids, c.intervals,
       c.new_customers_only, c.max_redemptions, c.per_customer_limit, c.starts_at,
       c.expires_at, c.active, c.campaign, c.created_at, c.updated_at, c.archived_at,
       c.created_by_profile_id::text,
       coalesce(s.started, 0), coalesce(s.trialing, 0), coalesce(s.converted, 0),
       coalesce(s.canceled, 0), coalesce(s.expired, 0), coalesce(s.held, 0)
from billing.promo_codes c
left join lateral (
  select
    count(*) filter (where r.status = 'started' and r.started_at > now() - interval '24 hours')::int as started,
    count(*) filter (where r.status = 'trialing')::int as trialing,
    count(*) filter (where r.status = 'converted')::int as converted,
    count(*) filter (where r.status = 'canceled')::int as canceled,
    count(*) filter (where r.status = 'expired'
      or (r.status = 'started' and r.started_at <= now() - interval '24 hours'))::int as expired,
    (count(*) filter (where r.status in ('trialing', 'converted', 'canceled'))
      + count(distinct r.profile_id) filter (
          where r.status = 'started' and r.started_at > now() - interval '24 hours'
            and not exists (
              select 1 from billing.promo_redemptions s2
              where s2.promo_code_id = r.promo_code_id and s2.profile_id = r.profile_id
                and s2.status in ('trialing', 'converted', 'canceled'))))::int as held
  from billing.promo_redemptions r
  where r.promo_code_id = c.id
) s on true`

func scanAdminPromoCodeRow(row pgx.Row) (AdminPromoCodeRow, error) {
	var r AdminPromoCodeRow
	err := row.Scan(&r.ID, &r.Code, &r.Description, &r.TrialDays, &r.PlanIDs, &r.Intervals,
		&r.NewCustomersOnly, &r.MaxRedemptions, &r.PerCustomerLimit, &r.StartsAt,
		&r.ExpiresAt, &r.Active, &r.Campaign, &r.CreatedAt, &r.UpdatedAt, &r.ArchivedAt,
		&r.CreatedByID, &r.Started, &r.Trialing, &r.Converted, &r.Canceled, &r.Expired, &r.Held)
	return r, err
}

// GetAdminPromoCode loads one promo code by id. found=false when missing.
func GetAdminPromoCode(ctx context.Context, q AdminQueryer, id string) (AdminPromoCodeRow, bool, error) {
	r, err := scanAdminPromoCodeRow(q.QueryRow(ctx, adminPromoCodeSelect+` where c.id = $1::uuid`, id))
	if database.IsNoRows(err) {
		return AdminPromoCodeRow{}, false, nil
	}
	if err != nil {
		return AdminPromoCodeRow{}, false, err
	}
	return r, true, nil
}

// ListAdminPromoCodes returns up to limit promo codes matching searchText.
func ListAdminPromoCodes(ctx context.Context, q AdminQueryer, searchText, likePattern string, limit int) ([]AdminPromoCodeRow, error) {
	rows, err := q.Query(ctx, adminPromoCodeSelect+`
where $1 = '' or c.code ilike $2 escape '\' or c.description ilike $2 escape '\'
   or coalesce(c.campaign, '') ilike $2 escape '\'
order by c.created_at desc, c.id desc
limit $3`, searchText, likePattern, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []AdminPromoCodeRow{}
	for rows.Next() {
		r, err := scanAdminPromoCodeRow(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

// FindPromoIDByOperationRef looks up a promo code id by idempotency operation_ref.
func FindPromoIDByOperationRef(ctx context.Context, q AdminQueryer, ref string) (string, bool, error) {
	var id string
	err := q.QueryRow(ctx, `select id::text from billing.promo_codes where operation_ref = $1`, ref).Scan(&id)
	if database.IsNoRows(err) {
		return "", false, nil
	}
	if err != nil {
		return "", false, err
	}
	return id, true, nil
}

// InsertPromoCodeTx inserts a new billing.promo_codes row.
func InsertPromoCodeTx(ctx context.Context, tx pgx.Tx, spec AdminPromoCodeSpec, actorID string, opRef *string) (string, error) {
	var id string
	err := tx.QueryRow(ctx, `
insert into billing.promo_codes
  (code, description, trial_days, plan_ids, intervals, new_customers_only, max_redemptions,
   per_customer_limit, starts_at, expires_at, active, campaign, created_by_profile_id, operation_ref)
values ($1, $2, $3, $4::text[], $5::text[], $6, $7, $8, $9, $10, $11, $12, $13::uuid, $14)
returning id::text`,
		spec.Code, spec.Description, spec.TrialDays, spec.PlanIDs, spec.Intervals, spec.NewCustomersOnly,
		spec.MaxRedemptions, spec.PerCustomerLimit, spec.StartsAt, spec.ExpiresAt, spec.Active,
		spec.Campaign, actorID, opRef,
	).Scan(&id)
	return id, err
}

// LockPromoCodeForUpdate locks one promo code row inside tx. found=false when missing.
func LockPromoCodeForUpdate(ctx context.Context, tx pgx.Tx, id string) (AdminPromoCodeSpec, bool, error) {
	var s AdminPromoCodeSpec
	err := tx.QueryRow(ctx, `
select code, description, trial_days, plan_ids, intervals, new_customers_only, max_redemptions,
       per_customer_limit, starts_at, expires_at, active, campaign
from billing.promo_codes where id = $1::uuid for update`, id,
	).Scan(&s.Code, &s.Description, &s.TrialDays, &s.PlanIDs, &s.Intervals,
		&s.NewCustomersOnly, &s.MaxRedemptions, &s.PerCustomerLimit, &s.StartsAt,
		&s.ExpiresAt, &s.Active, &s.Campaign)
	if database.IsNoRows(err) {
		return AdminPromoCodeSpec{}, false, nil
	}
	if err != nil {
		return AdminPromoCodeSpec{}, false, err
	}
	return s, true, nil
}

// UpdatePromoCodeTx updates mutable fields on billing.promo_codes inside tx.
func UpdatePromoCodeTx(ctx context.Context, tx pgx.Tx, id string, s AdminPromoCodeSpec) error {
	_, err := tx.Exec(ctx, `
update billing.promo_codes set
  description = $2, trial_days = $3, plan_ids = $4::text[], intervals = $5::text[],
  new_customers_only = $6, max_redemptions = $7, per_customer_limit = $8, starts_at = $9,
  expires_at = $10, active = $11, campaign = $12, updated_at = now()
where id = $1::uuid`,
		id, s.Description, s.TrialDays, s.PlanIDs, s.Intervals, s.NewCustomersOnly,
		s.MaxRedemptions, s.PerCustomerLimit, s.StartsAt, s.ExpiresAt, s.Active, s.Campaign)
	return err
}

// SetPromoCodeArchivedTx archives or restores a promo code, returning its code if changed.
func SetPromoCodeArchivedTx(ctx context.Context, tx pgx.Tx, id string, archive bool) (string, bool, error) {
	update := `update billing.promo_codes set archived_at = now(), updated_at = now()
where id = $1::uuid and archived_at is null returning code`
	if !archive {
		update = `update billing.promo_codes set archived_at = null, updated_at = now()
where id = $1::uuid and archived_at is not null returning code`
	}
	var code string
	err := tx.QueryRow(ctx, update, id).Scan(&code)
	if database.IsNoRows(err) {
		return "", false, nil
	}
	if err != nil {
		return "", false, err
	}
	return code, true, nil
}

// ListPromoRedemptions returns paginated redemptions for promo code id.
func ListPromoRedemptions(ctx context.Context, q AdminQueryer, id string, offset, limit int) ([]AdminPromoRedemptionRow, int, bool, error) {
	var exists bool
	var total int
	if err := q.QueryRow(ctx, `
select exists (select 1 from billing.promo_codes where id = $1::uuid),
       (select count(*)::int from billing.promo_redemptions where promo_code_id = $1::uuid)`, id,
	).Scan(&exists, &total); err != nil {
		return nil, 0, false, err
	}
	if !exists {
		return nil, 0, false, nil
	}
	rows, err := q.Query(ctx, `
select r.id::text, coalesce(r.profile_id::text, ''), r.plan_id, r.interval, r.trial_days,
       case when r.status = 'started' and r.started_at <= now() - interval '24 hours'
            then 'expired' else r.status end,
       r.started_at, r.trial_started_at, r.converted_at, r.canceled_at, r.checkout_session_id
from billing.promo_redemptions r
where r.promo_code_id = $1::uuid
order by r.started_at desc, r.id desc
offset $2 limit $3`, id, offset, limit)
	if err != nil {
		return nil, 0, true, err
	}
	defer rows.Close()
	out := make([]AdminPromoRedemptionRow, 0, limit)
	for rows.Next() {
		var row AdminPromoRedemptionRow
		if err := rows.Scan(&row.ID, &row.ProfileID, &row.PlanID, &row.Interval, &row.TrialDays,
			&row.Status, &row.StartedAt, &row.TrialStartedAt, &row.ConvertedAt, &row.CanceledAt, &row.CheckoutSessionID); err != nil {
			return nil, 0, true, err
		}
		out = append(out, row)
	}
	return out, total, true, rows.Err()
}

// ListUserPromoRedemptions returns up to limit promo redemptions for profileID.
func ListUserPromoRedemptions(ctx context.Context, q AdminQueryer, profileID, tsFormat string, limit int) ([]UserHistoryPromoRow, error) {
	rows, err := q.Query(ctx, `
select coalesce(c.code, ''), coalesce(r.plan_id, ''), coalesce(r.interval, ''),
       coalesce(r.trial_days, 0),
       case when r.status = 'started' and r.started_at <= now() - interval '24 hours'
            then 'expired' else coalesce(r.status, '') end,
       to_char(r.started_at at time zone 'UTC', `+tsFormat+`),
       to_char(r.converted_at at time zone 'UTC', `+tsFormat+`),
       to_char(r.canceled_at at time zone 'UTC', `+tsFormat+`)
from billing.promo_redemptions r
left join billing.promo_codes c on c.id = r.promo_code_id
where r.profile_id = $1::uuid
order by r.started_at desc, r.id desc
limit $2`, profileID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []UserHistoryPromoRow{}
	for rows.Next() {
		var r UserHistoryPromoRow
		if err := rows.Scan(&r.Code, &r.PlanID, &r.Interval, &r.TrialDays,
			&r.Status, &r.StartedAt, &r.ConvertedAt, &r.CanceledAt); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

// LoadPromoOverviewStats returns funnel totals and daily series since start.
func LoadPromoOverviewStats(ctx context.Context, q AdminQueryer, start, now time.Time, days int) (started, trialing, converted, canceled, expired int, series []AdminPromoSeriesPoint, err error) {
	err = q.QueryRow(ctx, `
select
  count(*) filter (where r.status = 'started' and r.started_at > now() - interval '24 hours')::int,
  count(*) filter (where r.status = 'trialing')::int,
  count(*) filter (where r.status = 'converted')::int,
  count(*) filter (where r.status = 'canceled')::int,
  count(*) filter (where r.status = 'expired'
    or (r.status = 'started' and r.started_at <= now() - interval '24 hours'))::int
from billing.promo_redemptions r
where r.started_at >= $1`, start).Scan(&started, &trialing, &converted, &canceled, &expired)
	if err != nil {
		return 0, 0, 0, 0, 0, nil, err
	}
	rows, err := q.Query(ctx, `
with days as (
  select generate_series($1::date, $2::date, interval '1 day')::date as d
),
promo_events as (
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
from days left join promo_events e on e.d = days.d
group by days.d
order by days.d`, start.Format("2006-01-02"), now.Format("2006-01-02"), start)
	if err != nil {
		return 0, 0, 0, 0, 0, nil, err
	}
	defer rows.Close()
	series = make([]AdminPromoSeriesPoint, 0, days)
	for rows.Next() {
		var p AdminPromoSeriesPoint
		if err := rows.Scan(&p.Date, &p.Started, &p.Trialing, &p.Converted, &p.Canceled); err != nil {
			return 0, 0, 0, 0, 0, nil, err
		}
		series = append(series, p)
	}
	return started, trialing, converted, canceled, expired, series, rows.Err()
}
