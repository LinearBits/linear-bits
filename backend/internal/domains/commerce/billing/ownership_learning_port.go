package billing

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// OfferMeta holds billing.offers fields needed by erpbridge revenue posting.
type OfferMeta struct {
	Currency string
	Title    string
}

// AccountBillingSignal holds per-account billing ML features computed from
// billing.checkout_starts and billing.subscription_events.
type AccountBillingSignal struct {
	IsYearly          int
	CancelAtPeriodEnd int
	SubscriptionState string
}

// DeleteProblemPlanPaywallTx removes a plan-level paywall for problemID inside tx.
// Separately sold offer paywalls are preserved.
func DeleteProblemPlanPaywallTx(ctx context.Context, tx pgx.Tx, problemID string) error {
	_, err := tx.Exec(ctx, `
delete from billing.paywalls
where ref_type = 'problem' and ref_id = $1
  and required_entitlement = 'premium_content'
  and coalesce(btrim(required_offer_id), '') = ''`, problemID)
	return err
}

// EnsureProblemPlanPaywallTx ensures a plan-level paywall exists for problemID inside tx.
func EnsureProblemPlanPaywallTx(ctx context.Context, tx pgx.Tx, problemID string) error {
	_, err := tx.Exec(ctx, `
insert into billing.paywalls (ref_type, ref_id, required_entitlement, preview)
values ('problem', $1, 'premium_content', true)
on conflict (ref_type, ref_id) do nothing`, problemID)
	return err
}

// PaywalledRefs returns a set keyed by "ref_type\x00ref_id" for all paywalls
// matching the supplied catalog IDs.
func PaywalledRefs(
	ctx context.Context,
	q database.DBTX,
	itemIDs, topicIDs, courseIDs, problemIDs []string,
) (map[string]bool, error) {
	out := make(map[string]bool)
	if q == nil {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select ref_type, ref_id
from billing.paywalls
where (ref_type = 'item' and ref_id = any($1::text[]))
   or (ref_type = 'topic' and ref_id = any($2::text[]))
   or (ref_type = 'course' and ref_id = any($3::text[]))
   or (ref_type = 'problem' and ref_id = any($4::text[]))`,
		itemIDs, topicIDs, courseIDs, problemIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var rt, ri string
		if err := rows.Scan(&rt, &ri); err != nil {
			return nil, err
		}
		out[rt+"\x00"+ri] = true
	}
	return out, rows.Err()
}

// ListCanceledProProfiles returns profiles whose latest paid subscription event
// is a canceled/none Pro plan at or before before, excluding heldIDs.
func ListCanceledProProfiles(
	ctx context.Context,
	q database.DBTX,
	before time.Time,
	heldIDs []string,
	limit int,
) ([]string, error) {
	if q == nil {
		return nil, nil
	}
	rows, err := q.Query(ctx, `
with latest_paid_event as (
  select distinct on (e.profile_id)
    e.profile_id,
    e.status,
    case when e.plan_id in ('pro', 'starter') then e.plan_id else e.previous_plan end as plan_id,
    e.created_at
  from billing.subscription_events e
  where e.profile_id is not null
    and (e.plan_id in ('pro', 'starter') or e.previous_plan in ('pro', 'starter'))
    and e.status <> 'cancel_intent'
  order by e.profile_id, e.created_at desc, e.id desc
)
select last.profile_id::text
from latest_paid_event last
where last.plan_id = 'pro'
  and last.status in ('canceled', 'none')
  and last.created_at <= $3
  and last.profile_id <> all(coalesce($2::uuid[], '{}'::uuid[]))
order by last.created_at
limit $1`, limit, heldIDs, before)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[string])
}

// MLAccountBillingSignals returns batch billing ML signals for profileIDs as of asOf.
func MLAccountBillingSignals(
	ctx context.Context,
	q database.DBTX,
	profileIDs []string,
	asOf time.Time,
) (map[string]AccountBillingSignal, error) {
	out := make(map[string]AccountBillingSignal, len(profileIDs))
	if q == nil || len(profileIDs) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
with pop as (
  select unnest($2::uuid[]) as profile_id, $1::timestamptz as as_of
)
select
    pop.profile_id::text,
    (coalesce(ck.billing_interval, '') = 'year')::int as is_yearly,
    (
        coalesce(st.plan_id in ('pro', 'starter') and st.status in ('active', 'trialing', 'comp', 'past_due', 'unpaid'), false)
        and ci.last_cancel_intent_at is not null
        and (act.last_activation_at is null
             or ci.last_cancel_intent_at > act.last_activation_at)
    )::int as cancel_at_period_end,
    case when st.plan_id in ('pro', 'starter') then st.status else 'none' end as subscription_state
from pop
left join lateral (
    select c."interval" as billing_interval
    from billing.checkout_starts c
    where c.profile_id = pop.profile_id
      and c.plan_id in ('pro', 'starter')
      and c.created_at < pop.as_of
    order by c.created_at desc, c.id desc
    limit 1
) ck on true
left join lateral (
    select e.status, e.plan_id
    from billing.subscription_events e
    where e.profile_id = pop.profile_id
      and e.created_at < pop.as_of
      and e.status <> 'cancel_intent'
      and (e.plan_id in ('pro', 'starter') or e.previous_plan in ('pro', 'starter'))
    order by e.created_at desc, e.id desc
    limit 1
) st on true
left join lateral (
    select max(e.created_at) as last_activation_at
    from billing.subscription_events e
    where e.profile_id = pop.profile_id
      and e.created_at < pop.as_of
      and e.status in ('active', 'trialing', 'comp')
      and e.plan_id in ('pro', 'starter')
) act on true
left join lateral (
    select max(e.created_at) as last_cancel_intent_at
    from billing.subscription_events e
    where e.profile_id = pop.profile_id
      and e.created_at < pop.as_of
      and e.status = 'cancel_intent'
      and e.save_offer = ''
) ci on true`, asOf.UTC(), profileIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var sig AccountBillingSignal
		if err := rows.Scan(&id, &sig.IsYearly, &sig.CancelAtPeriodEnd, &sig.SubscriptionState); err != nil {
			return nil, err
		}
		out[id] = sig
	}
	return out, rows.Err()
}

// MLPayingCohortCandidateIDs returns up to limit paying-cohort profile IDs
// determined from billing.subscription_events before asOf.
func MLPayingCohortCandidateIDs(
	ctx context.Context,
	q database.DBTX,
	asOf time.Time,
	limit int,
) ([]string, error) {
	if q == nil {
		return nil, nil
	}
	rows, err := q.Query(ctx, `
select profile_id::text from (
  select distinct on (e.profile_id)
    e.profile_id, e.created_at as last_event_at, e.status, e.plan_id
  from billing.subscription_events e
  where e.profile_id is not null
    and e.created_at < $1::timestamptz
    and e.status <> 'cancel_intent'
    and (e.plan_id in ('pro', 'starter') or e.previous_plan in ('pro', 'starter'))
  order by e.profile_id, e.created_at desc, e.id desc
) h
where h.plan_id in ('pro', 'starter') and h.status in ('active', 'trialing', 'past_due', 'unpaid')
order by h.last_event_at desc, h.profile_id
limit $2`, asOf.UTC(), limit)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[string])
}

// OffersMetadataByIDs returns currency and title keyed by billing.offers.id.
func OffersMetadataByIDs(ctx context.Context, q database.DBTX, offerIDs []string) (map[string]OfferMeta, error) {
	out := make(map[string]OfferMeta, len(offerIDs))
	if q == nil || len(offerIDs) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select id, lower(coalesce(nullif(btrim(currency), ''), 'usd')), coalesce(title, '')
from billing.offers
where id = any($1::text[])`, offerIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var m OfferMeta
		if err := rows.Scan(&id, &m.Currency, &m.Title); err != nil {
			return nil, err
		}
		out[id] = m
	}
	return out, rows.Err()
}
