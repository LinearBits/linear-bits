package billing

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// PromoCodeStore is the Postgres PromoCodes.
type PromoCodeStore struct {
	pool      *pgxpool.Pool
	profiles  ProfileStore
	purchases PurchaseHistoryFunc
}

// NewPromoCodeStore returns nil for a nil pool so SetPromoCodes leaves codes off.
func NewPromoCodeStore(pool *pgxpool.Pool, opts ...PromoCodeStoreOption) PromoCodes {
	if pool == nil {
		return nil
	}
	s := &PromoCodeStore{pool: pool}
	for _, opt := range opts {
		if opt != nil {
			opt(s)
		}
	}
	return s
}

const promoCodeColumns = `
select id::text, code, description, trial_days, plan_ids, intervals, new_customers_only,
       max_redemptions, per_customer_limit, starts_at, expires_at, active, archived_at
from billing.promo_codes`

func scanPromoCode(row pgx.Row) (*PromoCode, error) {
	var c PromoCode
	if err := row.Scan(&c.ID, &c.Code, &c.Description, &c.TrialDays, &c.PlanIDs, &c.Intervals,
		&c.NewCustomersOnly, &c.MaxRedemptions, &c.PerCustomerLimit, &c.StartsAt, &c.ExpiresAt,
		&c.Active, &c.ArchivedAt); err != nil {
		return nil, err
	}
	return &c, nil
}

func (s *PromoCodeStore) FindPromoCode(ctx context.Context, code string) (*PromoCode, error) {
	c, err := scanPromoCode(s.pool.QueryRow(ctx, promoCodeColumns+` where upper(code) = upper($1)`, code))
	if database.IsNoRows(err) {
		return nil, nil
	}
	return c, err
}

// promoUsageSQL counts what capacity spends.
const promoUsageSQL = `
select
  (count(*) filter (where r.status in ('trialing', 'converted', 'canceled'))
   + count(distinct r.profile_id) filter (
       where r.status = 'started' and r.started_at > now() - interval '24 hours'
         and r.profile_id is distinct from nullif($2, '')::uuid
         and not exists (
           select 1 from billing.promo_redemptions s
           where s.promo_code_id = r.promo_code_id and s.profile_id = r.profile_id
             and s.status in ('trialing', 'converted', 'canceled'))))::int,
  (count(*) filter (where r.status in ('trialing', 'converted', 'canceled')
                      and r.profile_id = nullif($2, '')::uuid))::int
from billing.promo_redemptions r
where r.promo_code_id = $1::uuid`

type promoQueryer interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}

func promoUsage(ctx context.Context, q promoQueryer, promoCodeID, profileID string) (PromoUsage, error) {
	var u PromoUsage
	err := q.QueryRow(ctx, promoUsageSQL, promoCodeID, validProfileID(profileID)).Scan(&u.Held, &u.Customer)
	return u, err
}

func (s *PromoCodeStore) PromoCodeUsage(ctx context.Context, promoCodeID, profileID string) (PromoUsage, error) {
	return promoUsage(ctx, s.pool, promoCodeID, profileID)
}

func (s *PromoCodeStore) CustomerPaidBefore(ctx context.Context, profileID string) (bool, error) {
	if s.profiles == nil {
		return false, ErrProfileStoreUnavailable
	}
	if s.purchases == nil {
		return false, fmt.Errorf("billing: purchase history store is not configured")
	}
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		//nolint:nilerr // malformed profile UUID matches no purchase history
		return false, nil
	}
	var prior, purchased bool
	err = database.Together(ctx, s.pool, append(priorPlanSubscriptionReads(ctx, s.profiles, profileID, &prior),
		func(q database.DBTX) (err error) {
			purchased, err = s.purchases(ctx, q, uid)
			return err
		})...)
	return err == nil && (prior || purchased), err
}

func (s *PromoCodeStore) ReservePromoRedemption(
	ctx context.Context, res PromoReservation, check func(*PromoCode, PromoUsage) string,
) (string, string, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return "", "", err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	c, err := scanPromoCode(tx.QueryRow(ctx, promoCodeColumns+` where id = $1::uuid for update`, res.PromoCodeID))
	if database.IsNoRows(err) {
		return "", PromoReasonUnknown, nil
	}
	if err != nil {
		return "", "", err
	}
	usage, err := promoUsage(ctx, tx, c.ID, res.ProfileID)
	if err != nil {
		return "", "", err
	}
	if reason := check(c, usage); reason != "" {
		return "", reason, nil
	}
	var id string
	if err := tx.QueryRow(ctx, `
insert into billing.promo_redemptions (promo_code_id, profile_id, plan_id, "interval", trial_days, status)
values ($1::uuid, $2::uuid, $3, $4, $5, 'started')
returning id::text`, c.ID, res.ProfileID, res.PlanID, res.Interval, res.TrialDays).Scan(&id); err != nil {
		return "", "", err
	}
	if err := tx.Commit(ctx); err != nil {
		return "", "", err
	}
	return id, "", nil
}

func (s *PromoCodeStore) ReleasePromoRedemption(ctx context.Context, redemptionID string) error {
	_, err := s.pool.Exec(ctx, `
delete from billing.promo_redemptions
where id = $1::uuid and status = 'started' and checkout_session_id is null`, redemptionID)
	return err
}

func (s *PromoCodeStore) AttachPromoCheckoutSession(ctx context.Context, redemptionID, sessionID string) error {
	_, err := s.pool.Exec(ctx, `
update billing.promo_redemptions set checkout_session_id = $2
where id = $1::uuid and checkout_session_id is null`, redemptionID, sessionID)
	if database.IsUniqueViolation(err) {
		return s.ReleasePromoRedemption(ctx, redemptionID)
	}
	return err
}

func (s *PromoCodeStore) SupersedePromoSessions(ctx context.Context, keepRedemptionID string) ([]string, error) {
	rows, err := s.pool.Query(ctx, `
update billing.promo_redemptions r set status = 'expired'
from billing.promo_redemptions keep
where keep.id = $1::uuid
  and r.promo_code_id = keep.promo_code_id
  and r.profile_id = keep.profile_id
  and r.id <> keep.id
  and r.status = 'started'
  and r.checkout_session_id is not null
returning r.checkout_session_id`, keepRedemptionID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var sessions []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		sessions = append(sessions, id)
	}
	return sessions, rows.Err()
}

func (s *PromoCodeStore) MarkPromoTrialing(ctx context.Context, rec PromoTrialStart) error {
	if s.profiles == nil {
		return ErrProfileStoreUnavailable
	}
	var profileArg any
	if rec.ProfileID != "" {
		uid, err := database.ParseUUID(rec.ProfileID)
		if err != nil {
			return err
		}
		exists, err := s.profiles.ProfileExists(ctx, s.pool, uid)
		if err != nil {
			return err
		}
		if exists {
			profileArg = uid
		}
	}
	_, err := s.pool.Exec(ctx, `
insert into billing.promo_redemptions as r
  (promo_code_id, profile_id, checkout_session_id, stripe_subscription_id,
   plan_id, "interval", trial_days, status, trial_started_at)
select c.id, $2::uuid,
       $3::text, nullif($4::text, ''), $5::text, $6::text, $7::int, 'trialing', now()
from billing.promo_codes c
where c.id = $1::uuid
  and not exists (
    select 1 from billing.promo_redemptions x
    where x.stripe_subscription_id = nullif($4::text, '')
      and x.checkout_session_id is distinct from $3::text)
on conflict (checkout_session_id) do update set
  stripe_subscription_id = coalesce(excluded.stripe_subscription_id, r.stripe_subscription_id),
  status = case when r.status in ('started', 'expired') then 'trialing' else r.status end,
  trial_started_at = coalesce(r.trial_started_at, now())`,
		rec.PromoCodeID, profileArg, rec.CheckoutSessionID, rec.StripeSubscriptionID,
		rec.PlanID, rec.Interval, rec.TrialDays)
	if err != nil {
		return err
	}
	_, err = s.pool.Exec(ctx, `
update billing.promo_redemptions set status = 'expired'
where promo_code_id = $1::uuid
  and profile_id = nullif($2::text, '')::uuid
  and status = 'started'
  and checkout_session_id is distinct from $3::text`,
		rec.PromoCodeID, rec.ProfileID, rec.CheckoutSessionID)
	return err
}

func (s *PromoCodeStore) MarkPromoSubscription(ctx context.Context, subscriptionID, promoCodeID, profileID, outcome string) error {
	if outcome != promoOutcomeConverted && outcome != promoOutcomeCanceled {
		return fmt.Errorf("unknown promo outcome %q", outcome)
	}
	_, err := s.pool.Exec(ctx, `
with target as (
  select id from billing.promo_redemptions
  where status in ('started', 'trialing')
    and (stripe_subscription_id = $1
      or ($3 <> '' and stripe_subscription_id is null
          and promo_code_id = $2::uuid and profile_id = nullif($3, '')::uuid))
  order by (stripe_subscription_id = $1) desc nulls last, started_at desc
  limit 1
  for update
)
update billing.promo_redemptions r set
  stripe_subscription_id = $1,
  status = $4,
  trial_started_at = coalesce(r.trial_started_at, r.started_at),
  converted_at = case when $4 = 'converted' then coalesce(r.converted_at, now()) else r.converted_at end,
  canceled_at = case when $4 = 'canceled' then coalesce(r.canceled_at, now()) else r.canceled_at end
from target
where r.id = target.id`, subscriptionID, promoCodeID, profileID, outcome)
	return err
}
