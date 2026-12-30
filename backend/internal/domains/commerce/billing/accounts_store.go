package billing

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/platform/billingkit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/planaccess"
)

// subscriptionEventMarkRetention bounds the per-subscription marks a billing
// account row carries. Stripe stops retrying a webhook after three days, so a
// mark this old can no longer meet an event it would have to reject.
const subscriptionEventMarkRetention = "90 days"

type accountsStore struct{}

const billingAccountSelect = `
select user_id::text, plan_id, subscription_status, billing_price_book,
       stripe_customer_id, stripe_subscription_id, current_period_end,
       subscription_cancel_at_period_end, subscription_cancel_at,
       access_revoked_through, company_access_until
from billing.accounts`

func defaultBillingState(profileID string) *billingkit.BillingState {
	return &billingkit.BillingState{
		ProfileID:          profileID,
		PlanID:             billingkit.PlanFree,
		SubscriptionStatus: "none",
		PriceBook:          billingkit.PriceBookStandard,
	}
}

func scanBillingAccountState(ctx context.Context, q database.DBTX, where string, arg any) (*billingkit.BillingState, error) {
	var (
		id, planID, status, priceBook string
		customerID, subscriptionID    pgtype.Text
		periodEnd, cancelAt           pgtype.Timestamptz
		revokedThrough, companyUntil  pgtype.Timestamptz
		cancelAtPeriodEnd             bool
	)
	err := q.QueryRow(ctx, billingAccountSelect+where, arg).Scan(
		&id, &planID, &status, &priceBook, &customerID, &subscriptionID, &periodEnd,
		&cancelAtPeriodEnd, &cancelAt, &revokedThrough, &companyUntil,
	)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	state := &billingkit.BillingState{
		ProfileID:          id,
		PlanID:             billingkit.NormalizePlanID(planID),
		SubscriptionStatus: status,
		PriceBook:          billingkit.PriceBookStandard,
		CancelAtPeriodEnd:  cancelAtPeriodEnd,
	}
	if normalized, ok := billingkit.NormalizePriceBook(priceBook); ok {
		state.PriceBook = normalized
	}
	if customerID.Valid {
		state.StripeCustomerID = customerID.String
	}
	if subscriptionID.Valid {
		state.StripeSubscriptionID = subscriptionID.String
	}
	if periodEnd.Valid {
		t := periodEnd.Time
		state.CurrentPeriodEnd = &t
	}
	if cancelAt.Valid {
		t := cancelAt.Time
		state.CancelAt = &t
	}
	if revokedThrough.Valid {
		t := revokedThrough.Time
		state.AccessRevokedThrough = &t
	}
	if companyUntil.Valid {
		t := companyUntil.Time
		state.CompanyAccessUntil = &t
	}
	return state, nil
}

func (accountsStore) getByUserID(ctx context.Context, q database.DBTX, profiles ProfileStore, uid pgtype.UUID) (*billingkit.BillingState, error) {
	state, err := scanBillingAccountState(ctx, q, ` where user_id = $1::uuid`, uid)
	if err != nil || state != nil {
		return state, err
	}
	exists, err := profiles.ProfileExists(ctx, q, uid)
	if err != nil || !exists {
		return nil, err
	}
	return defaultBillingState(database.PgUUIDString(uid)), nil
}

func (accountsStore) getByStripeCustomerID(ctx context.Context, q database.DBTX, customerID string) (*billingkit.BillingState, error) {
	return scanBillingAccountState(ctx, q, ` where stripe_customer_id = $1`, customerID)
}

func (accountsStore) saveStripeCustomerID(ctx context.Context, q database.DBTX, profiles ProfileStore, uid pgtype.UUID, customerID string) (saved bool, current string, found bool, err error) {
	exists, err := profiles.ProfileExists(ctx, q, uid)
	if err != nil || !exists {
		return false, "", false, err
	}
	rows, err := sqlcgen.New(q).SetStripeCustomerID(ctx, sqlcgen.SetStripeCustomerIDParams{
		StripeCustomerID: pgtype.Text{String: customerID, Valid: true},
		ID:               uid,
	})
	if err != nil {
		return false, "", false, err
	}
	if rows == 1 {
		return true, customerID, true, nil
	}
	var existing pgtype.Text
	err = q.QueryRow(ctx, `select stripe_customer_id from billing.accounts where user_id = $1::uuid`, uid).Scan(&existing)
	if database.IsNoRows(err) {
		return false, "", false, nil
	}
	if err != nil {
		return false, "", false, err
	}
	return false, existing.String, existing.Valid, nil
}

func (accountsStore) updateSubscription(ctx context.Context, q database.DBTX, uid pgtype.UUID, planID, status, subscriptionID string, periodEnd *time.Time) error {
	params := sqlcgen.UpdateSubscriptionParams{
		PlanID:             billingkit.NormalizePlanID(planID),
		SubscriptionStatus: status,
		ID:                 uid,
	}
	if subscriptionID != "" {
		params.StripeSubscriptionID = pgtype.Text{String: subscriptionID, Valid: true}
	}
	if periodEnd != nil {
		params.CurrentPeriodEnd = pgtype.Timestamptz{Time: *periodEnd, Valid: true}
	}
	return sqlcgen.New(q).UpdateSubscription(ctx, params)
}

func (accountsStore) updateSubscriptionWithPriceBook(ctx context.Context, q database.DBTX, profiles ProfileStore, uid pgtype.UUID, planID, status, subscriptionID string, periodEnd *time.Time, priceBook, interval string) (bool, error) {
	priceBook, ok := billingkit.NormalizePriceBook(priceBook)
	if !ok {
		return false, fmt.Errorf("invalid billing price book")
	}
	exists, err := profiles.ProfileExists(ctx, q, uid)
	if err != nil || !exists {
		return false, err
	}
	var subscription pgtype.Text
	if subscriptionID != "" {
		subscription = pgtype.Text{String: subscriptionID, Valid: true}
	}
	var period pgtype.Timestamptz
	if periodEnd != nil {
		period = pgtype.Timestamptz{Time: *periodEnd, Valid: true}
	}
	var cycle pgtype.Text
	switch interval {
	case "week", "month", "year":
		cycle = pgtype.Text{String: interval, Valid: true}
	}
	tag, err := q.Exec(ctx, `
insert into billing.accounts (
  user_id, plan_id, subscription_status, stripe_subscription_id, current_period_end,
  billing_price_book, billing_interval
) values (
  $1::uuid, $2, $3, $4, $5, $6, $7
)
on conflict (user_id) do update
set plan_id = excluded.plan_id,
    subscription_status = case when (
      billing.accounts.access_revoked_through is not null
      and $3::text in ('active', 'trialing', 'past_due')
      and billing.accounts.plan_id = $2
      and billing.accounts.stripe_subscription_id is not distinct from coalesce($4, billing.accounts.stripe_subscription_id)
      and coalesce($5, billing.accounts.current_period_end) <= billing.accounts.access_revoked_through
    ) then 'past_due' else $3 end,
    access_revoked_through = case
      when $4::text is not null and $4::text is distinct from billing.accounts.stripe_subscription_id then null
      else billing.accounts.access_revoked_through
    end,
    stripe_subscription_id = coalesce($4, billing.accounts.stripe_subscription_id),
    current_period_end = case
      when (
      billing.accounts.access_revoked_through is not null
      and $3::text in ('active', 'trialing', 'past_due')
      and billing.accounts.plan_id = $2
      and billing.accounts.stripe_subscription_id is not distinct from coalesce($4, billing.accounts.stripe_subscription_id)
      and coalesce($5, billing.accounts.current_period_end) <= billing.accounts.access_revoked_through
    )
        then least(coalesce($5, billing.accounts.current_period_end), now())
      else coalesce($5, billing.accounts.current_period_end)
    end,
    billing_price_book = $6,
    billing_interval = coalesce($7, billing.accounts.billing_interval),
    updated_at = now()`,
		uid, billingkit.NormalizePlanID(planID), status, subscription, period, priceBook, cycle)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

func (accountsStore) revokePeriodAccess(ctx context.Context, q database.DBTX, uid pgtype.UUID, through time.Time) error {
	_, err := q.Exec(ctx, `
insert into billing.accounts (user_id, access_revoked_through)
values ($1::uuid, $2)
on conflict (user_id) do update
set access_revoked_through = excluded.access_revoked_through,
    updated_at = now()`, uid, through.UTC())
	return err
}

func (accountsStore) clearSubscription(ctx context.Context, q database.DBTX, uid pgtype.UUID) error {
	return sqlcgen.New(q).ClearSubscription(ctx, uid)
}

func (accountsStore) clearPlanSubscription(ctx context.Context, q database.DBTX, uid pgtype.UUID, subscriptionID string) (bool, error) {
	tag, err := q.Exec(ctx, `
update billing.accounts
set plan_id = 'free',
    subscription_status = 'none',
    stripe_subscription_id = null,
    current_period_end = null,
    access_revoked_through = null,
    billing_price_book = 'standard',
    billing_interval = null,
    subscription_cancel_at_period_end = false,
    subscription_cancel_at = null,
    updated_at = now()
where user_id = $1::uuid and stripe_subscription_id = $2`, uid, strings.TrimSpace(subscriptionID))
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() == 1, nil
}

func (accountsStore) saveSubscriptionCancellation(ctx context.Context, q database.DBTX, uid pgtype.UUID, subscriptionID string, atPeriodEnd bool, cancelAt *time.Time) error {
	var at pgtype.Timestamptz
	if cancelAt != nil {
		at = pgtype.Timestamptz{Time: cancelAt.UTC(), Valid: true}
	}
	_, err := q.Exec(ctx, `
update billing.accounts
set subscription_cancel_at_period_end = $3, subscription_cancel_at = $4, updated_at = now()
where user_id = $1::uuid
  and stripe_subscription_id = $2
  and (subscription_cancel_at_period_end is distinct from $3
       or subscription_cancel_at is distinct from $4)`,
		uid, strings.TrimSpace(subscriptionID), atPeriodEnd, at)
	return err
}

func (accountsStore) saveSubscriptionPriceBook(ctx context.Context, q database.DBTX, uid pgtype.UUID, priceBook string) error {
	priceBook, ok := billingkit.NormalizePriceBook(priceBook)
	if !ok {
		return fmt.Errorf("invalid billing price book")
	}
	_, err := q.Exec(ctx, `
insert into billing.accounts (user_id, billing_price_book)
values ($1::uuid, $2)
on conflict (user_id) do update
set billing_price_book = excluded.billing_price_book,
    updated_at = now()`, uid, priceBook)
	return err
}

func (accountsStore) stripeSubscriptionEventAt(ctx context.Context, q database.DBTX, profiles ProfileStore, uid pgtype.UUID) (pgtype.Timestamptz, bool, error) {
	var at pgtype.Timestamptz
	err := q.QueryRow(ctx, `select stripe_subscription_event_at from billing.accounts where user_id = $1::uuid`, uid).Scan(&at)
	if database.IsNoRows(err) {
		exists, perr := profiles.ProfileExists(ctx, q, uid)
		return pgtype.Timestamptz{}, exists, perr
	}
	return at, err == nil, err
}

func (accountsStore) markSubscriptionEventApplied(ctx context.Context, q database.DBTX, uid pgtype.UUID, eventAt time.Time) error {
	_, err := q.Exec(ctx, `
insert into billing.accounts (user_id, stripe_subscription_event_at)
values ($1::uuid, $2)
on conflict (user_id) do update
set stripe_subscription_event_at = greatest(
      coalesce(billing.accounts.stripe_subscription_event_at, '-infinity'::timestamptz),
      excluded.stripe_subscription_event_at
    ),
    updated_at = now()`, uid, eventAt.UTC())
	return err
}

func (accountsStore) lockSubscriptionEvent(ctx context.Context, q database.DBTX, profiles ProfileStore, uid pgtype.UUID, subscriptionID string) (last, mark pgtype.Timestamptz, found bool, err error) {
	query := func() error {
		return q.QueryRow(ctx, `
select stripe_subscription_event_at,
       (stripe_subscription_event_marks ->> $2::text)::timestamptz
from billing.accounts
where user_id = $1::uuid
for no key update`, uid, subscriptionID).Scan(&last, &mark)
	}
	err = query()
	if database.IsNoRows(err) {
		exists, perr := profiles.ProfileExists(ctx, q, uid)
		if perr != nil || !exists {
			return pgtype.Timestamptz{}, pgtype.Timestamptz{}, false, perr
		}
		if _, ierr := q.Exec(ctx, `insert into billing.accounts (user_id) values ($1::uuid) on conflict (user_id) do nothing`, uid); ierr != nil {
			return pgtype.Timestamptz{}, pgtype.Timestamptz{}, false, ierr
		}
		err = query()
	}
	if database.IsNoRows(err) {
		return pgtype.Timestamptz{}, pgtype.Timestamptz{}, false, nil
	}
	return last, mark, err == nil, err
}

func (accountsStore) advanceSubscriptionEventMarks(ctx context.Context, q database.DBTX, uid pgtype.UUID, subscriptionID string, eventAt time.Time) error {
	if err := (accountsStore{}).markSubscriptionEventApplied(ctx, q, uid, eventAt); err != nil {
		return err
	}
	if subscriptionID == "" {
		return nil
	}
	_, err := q.Exec(ctx, `
update billing.accounts
set stripe_subscription_event_marks = (
      select coalesce(jsonb_object_agg(m.key, m.value), '{}'::jsonb)
      from jsonb_each(stripe_subscription_event_marks) as m
      where m.key <> $3::text
        and (m.value #>> '{}')::timestamptz > $2::timestamptz - interval '`+subscriptionEventMarkRetention+`'
    ) || jsonb_build_object($3::text, $2::timestamptz),
    updated_at = now()
where user_id = $1::uuid`, uid, eventAt.UTC(), subscriptionID)
	return err
}

func (accountsStore) listStaleSubscriptions(ctx context.Context, q database.DBTX, quietSince time.Time, limit int) ([]billingkit.StaleSubscription, error) {
	rows, err := q.Query(ctx, `
select user_id::text, stripe_subscription_id
from billing.accounts
where coalesce(stripe_subscription_id, '') <> ''
  and subscription_status in ('active', 'trialing', 'past_due', 'unpaid')
  and (stripe_subscription_event_at is null or stripe_subscription_event_at < $1)
  and (stripe_reconcile_retry_at is null or stripe_reconcile_retry_at <= now())
order by
  (stripe_reconcile_retry_at is not null) asc,
  stripe_subscription_event_at asc nulls first,
  user_id asc
limit $2`, quietSince.UTC(), limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []billingkit.StaleSubscription
	for rows.Next() {
		var s billingkit.StaleSubscription
		if err := rows.Scan(&s.ProfileID, &s.SubscriptionID); err != nil {
			return nil, err
		}
		out = append(out, s)
	}
	return out, rows.Err()
}

func (accountsStore) deferSubscriptionReconcile(ctx context.Context, q database.DBTX, uid pgtype.UUID, base, maxDelay time.Duration) error {
	_, err := q.Exec(ctx, `
update billing.accounts
set stripe_reconcile_retry_at = now() + make_interval(secs => least(
      $2::double precision * power(2::double precision, least(stripe_reconcile_failures, 20)),
      $3::double precision
    )),
    stripe_reconcile_failures = stripe_reconcile_failures + 1,
    updated_at = now()
where user_id = $1::uuid`, uid, base.Seconds(), maxDelay.Seconds())
	return err
}

func (accountsStore) clearSubscriptionReconcileRetry(ctx context.Context, q database.DBTX, uid pgtype.UUID) error {
	_, err := q.Exec(ctx, `
update billing.accounts
set stripe_reconcile_retry_at = null, stripe_reconcile_failures = 0, updated_at = now()
where user_id = $1::uuid`, uid)
	return err
}

func (accountsStore) subscriptionSnapshot(ctx context.Context, q database.DBTX, uid pgtype.UUID) (subID, status string, found bool, err error) {
	err = q.QueryRow(ctx, `
select coalesce(stripe_subscription_id, ''), coalesce(subscription_status, '')
from billing.accounts
where user_id = $1::uuid`, uid).Scan(&subID, &status)
	if database.IsNoRows(err) {
		return "", "", false, nil
	}
	return subID, status, err == nil, err
}

func (accountsStore) billingInterval(ctx context.Context, q database.DBTX, uid pgtype.UUID) (string, error) {
	var interval string
	err := q.QueryRow(ctx, `select coalesce(billing_interval, '') from billing.accounts where user_id = $1::uuid`, uid).Scan(&interval)
	if database.IsNoRows(err) {
		return "", nil
	}
	return interval, err
}

// AccountBillingView carries the billing fields hydrated onto user profiles.
type AccountBillingView struct {
	PlanID             string
	SubscriptionStatus string
	CurrentPeriodEnd   *time.Time
	CompanyAccessUntil *time.Time
}

// AccountBillingViewsByIDs loads billing.accounts projections keyed by user_id.
func AccountBillingViewsByIDs(ctx context.Context, q database.DBTX, ids []string) (map[string]AccountBillingView, error) {
	out := make(map[string]AccountBillingView, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select user_id::text, plan_id, subscription_status, current_period_end, company_access_until
from billing.accounts
where user_id = any($1::uuid[])`, ids)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var v AccountBillingView
		if err := rows.Scan(&id, &v.PlanID, &v.SubscriptionStatus, &v.CurrentPeriodEnd, &v.CompanyAccessUntil); err != nil {
			return nil, err
		}
		out[id] = v
	}
	return out, rows.Err()
}

// AccountPlanIDsByIDs returns user_id -> plan_id for ids (missing rows are "free").
func AccountPlanIDsByIDs(ctx context.Context, q database.DBTX, ids []string) (map[string]string, error) {
	out := make(map[string]string, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	for _, id := range ids {
		out[id] = billingkit.PlanFree
	}
	rows, err := q.Query(ctx, `
select user_id::text, plan_id
from billing.accounts
where user_id = any($1::uuid[])`, ids)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id, plan string
		if err := rows.Scan(&id, &plan); err != nil {
			return nil, err
		}
		out[id] = billingkit.NormalizePlanID(plan)
	}
	return out, rows.Err()
}

var hasProDigestAccessSQL = `
select (` + planaccess.CompanySeatSQL(2) + ` or (lower(btrim(coalesce(p.plan_id, ''))) = '` +
	planaccess.PlanPro + `' and ` + planaccess.ProfileSubscriptionSQL(2) + `))
from billing.accounts p
where p.user_id = $1::uuid`

// HasProDigestAccess reports whether profileID holds a live Pro subscription or company seat at now.
func HasProDigestAccess(ctx context.Context, q database.DBTX, profileID string, now time.Time) (bool, error) {
	var allowed bool
	err := q.QueryRow(ctx, hasProDigestAccessSQL, profileID, now.UTC()).Scan(&allowed)
	if database.IsNoRows(err) {
		return false, nil
	}
	return allowed, err
}

// ActiveAccountPaidStatus reports whether each ID has an active paid plan or live company seat at now.
func ActiveAccountPaidStatus(ctx context.Context, q database.DBTX, ids []string, now time.Time) (map[string]bool, error) {
	out := make(map[string]bool, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select p.user_id::text,
       (`+planaccess.CompanySeatSQL(2)+`
        or (coalesce(lower(btrim(p.plan_id)), '') in ('pro', 'starter')
            and `+planaccess.ProfileSubscriptionSQL(2)+`))
from billing.accounts p
where p.user_id = any($1::uuid[])`, ids, now.UTC())
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var paid bool
		if err := rows.Scan(&id, &paid); err != nil {
			return nil, err
		}
		out[id] = paid
	}
	return out, rows.Err()
}

// ListWeeklyProRenewalUserIDs returns ordered user IDs with active non-canceling weekly Pro subscriptions renewing soon.
func ListWeeklyProRenewalUserIDs(ctx context.Context, q database.DBTX, now time.Time, held []string, limit int) ([]string, error) {
	if limit <= 0 {
		limit = 100
	}
	rows, err := q.Query(ctx, `
select p.user_id::text
from billing.accounts p
where p.subscription_status = 'active'
  and not p.subscription_cancel_at_period_end
  and p.subscription_cancel_at is null
  and p.billing_interval = 'week'
  and coalesce(lower(btrim(p.plan_id)), '') = 'pro'
  and p.user_id <> all(coalesce($3::uuid[], '{}'::uuid[]))
  and p.current_period_end is not null
  and p.current_period_end - interval '2 days' <= $1
  and p.current_period_end > $1
order by p.current_period_end
limit $2`, now.UTC(), limit, held)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var ids []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}
