package admin

import (
	"context"
	"fmt"
	"slices"
	"time"

	billing "github.com/LinearBits/linear-bits/internal/platform/billingkit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
)

// promoCodeSelect reads codes with their funnel counts. held mirrors
// billing's capacity rule: settled redemptions plus profiles holding a
// started one younger than 24 h.
const promoCodeSelect = `
select c.id::text, c.code, c.description, c.trial_days, c.plan_ids, c.intervals,
       c.new_customers_only, c.max_redemptions, c.per_customer_limit, c.starts_at,
       c.expires_at, c.active, c.campaign, c.created_at, c.updated_at, c.archived_at,
       nullif(p.email, ''),
       coalesce(s.started, 0), coalesce(s.trialing, 0), coalesce(s.converted, 0),
       coalesce(s.canceled, 0), coalesce(s.expired, 0), coalesce(s.held, 0)
from billing.promo_codes c
left join public.profiles p on p.id = c.created_by_profile_id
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
            -- Same rule as checkout (billing.promoUsageSQL): a leftover
            -- Checkout beside a trial that profile holds is not a second slot.
            and not exists (
              select 1 from billing.promo_redemptions s2
              where s2.promo_code_id = r.promo_code_id and s2.profile_id = r.profile_id
                and s2.status in ('trialing', 'converted', 'canceled'))))::int as held
  from billing.promo_redemptions r
  where r.promo_code_id = c.id
) s on true`

func scanPromoCodeRow(row pgx.Row, now time.Time) (promoCodeRow, error) {
	var (
		out                                                   promoCodeRow
		startsAt, expiresAt, archivedAt                       *time.Time
		createdAt, updatedAt                                  time.Time
		started, trialing, converted, canceled, expired, held int
	)
	if err := row.Scan(&out.ID, &out.Code, &out.Description, &out.TrialDays, &out.PlanIDs, &out.Intervals,
		&out.NewCustomersOnly, &out.MaxRedemptions, &out.PerCustomerLimit, &startsAt, &expiresAt,
		&out.Active, &out.Campaign, &createdAt, &updatedAt, &archivedAt, &out.CreatedByEmail,
		&started, &trialing, &converted, &canceled, &expired, &held); err != nil {
		return out, err
	}
	if out.PlanIDs == nil {
		out.PlanIDs = []string{}
	}
	if out.Intervals == nil {
		out.Intervals = []string{}
	}
	out.StartsAt, out.ExpiresAt, out.ArchivedAt = rfc3339Ptr(startsAt), rfc3339Ptr(expiresAt), rfc3339Ptr(archivedAt)
	out.CreatedAt = createdAt.UTC().Format(time.RFC3339)
	out.UpdatedAt = updatedAt.UTC().Format(time.RFC3339)
	out.Status = promoCodeStatus(archivedAt != nil, out.Active, startsAt, expiresAt, out.MaxRedemptions, held, now)
	out.Stats = newPromoStats(started, trialing, converted, canceled, expired)
	out.SharePath = billing.PromoSharePath(out.Code)
	return out, nil
}

func (h *Handler) loadPromoCode(ctx context.Context, q compRowQueryer, id string) (promoCodeRow, error) {
	row, err := scanPromoCodeRow(q.QueryRow(ctx, promoCodeSelect+` where c.id = $1::uuid`, id), time.Now().UTC())
	if database.IsNoRows(err) {
		return row, errPromoNotFound
	}
	return row, err
}

// requirePromoPlans refuses plan ids the catalog does not know.
func requirePromoPlans(ctx context.Context, tx pgx.Tx, planIDs []string) error {
	var known []string
	if err := tx.QueryRow(ctx,
		`select coalesce(array_agg(id), '{}') from billing.plans where id = any($1::text[])`, planIDs,
	).Scan(&known); err != nil {
		return err
	}
	for _, id := range planIDs {
		if !slices.Contains(known, id) {
			return fmt.Errorf("%w: %s", errPromoUnknownPlans, id)
		}
	}
	return nil
}
