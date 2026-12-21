package billing

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

// WebhookEventProcessed reports whether a Stripe event id was already recorded
// after a successful apply (mailinbound-style commit-after-success).
func (r *Repository) WebhookEventProcessed(ctx context.Context, eventID string) (bool, error) {
	return r.q.StripeWebhookEventExists(ctx, eventID)
}

// ReleaseWebhookEvent removes a claim so Stripe's retry of that event is applied
// rather than ignored as a duplicate.
func (r *Repository) ReleaseWebhookEvent(ctx context.Context, eventID, claimToken string) error {
	_, err := r.q.ReleaseStripeWebhookEventClaim(ctx, postgres.ReleaseStripeWebhookEventClaimParams{
		EventID: eventID, ClaimToken: pgtype.Text{String: claimToken, Valid: true},
	})
	return err
}

// maxWebhookFailureError bounds the reason kept on a failed event row.
const maxWebhookFailureError = 1000

// FailWebhookEvent hands back a claim whose apply failed, keeping the row as
// 'failed' with the reason. TryInsertStripeWebhookEvent reclaims a failed row,
// so Stripe's retry still applies the event; meanwhile the opsalert backlog
// check and Admin → Webhooks can see it. Only the live owner's claim changes.
// A new failure clears an operator's dismissal (migration 347): the dismissal
// covered the failure they looked at, and this one pages again.
func (r *Repository) FailWebhookEvent(ctx context.Context, eventID, claimToken, reason string) error {
	_, err := r.dbtx.Exec(ctx, `
update billing.stripe_webhook_events
set status = 'failed', error = nullif($3, ''), processed_at = now(), claim_token = null,
    dismissed_at = null, dismissed_by = null
where event_id = $1 and status = 'processing' and claim_token = $2`,
		eventID, claimToken, truncateUTF8(strings.TrimSpace(reason), maxWebhookFailureError))
	return err
}

// TryRecordWebhookEvent inserts the Stripe event id. Returns false if already processed.
func (r *Repository) TryRecordWebhookEvent(ctx context.Context, eventID, eventType, claimToken string) (bool, error) {
	n, err := r.q.TryInsertStripeWebhookEvent(ctx, postgres.TryInsertStripeWebhookEventParams{
		EventID:    eventID,
		EventType:  eventType,
		ClaimToken: pgtype.Text{String: claimToken, Valid: true},
	})
	if err != nil {
		return false, err
	}
	return n > 0, nil
}

// MarkWebhookEventProcessed commits a claimed event. A missing/non-processing
// row is an integrity failure: ACKing it would make a crash-recovery claim look
// complete even though no durable completion marker exists.
func (r *Repository) MarkWebhookEventProcessed(ctx context.Context, eventID, claimToken string) error {
	n, err := r.q.MarkStripeWebhookEventProcessed(ctx, postgres.MarkStripeWebhookEventProcessedParams{
		EventID: eventID, ClaimToken: pgtype.Text{String: claimToken, Valid: true},
	})
	if err != nil {
		return err
	}
	if n != 1 {
		return fmt.Errorf("webhook event %s completion lost its claim", eventID)
	}
	return nil
}

// subscriptionEventMarkRetention bounds the per-subscription marks a profile row
// carries. Stripe stops retrying a webhook after three days, so a mark this old
// can no longer meet an event it would have to reject.
const subscriptionEventMarkRetention = "90 days"

// WithSubscriptionEvent serializes Stripe subscription snapshots per profile.
// The callback receives a Store whose profile reads/writes use this transaction;
// idempotent entitlement effects may commit separately while the row lock keeps
// other subscription events for the profile from interleaving.
//
// Staleness is judged against the newest event applied for subscriptionID, not
// for the profile: a plan and a Checkout-bought add-on are separate Stripe
// subscriptions with independent event streams, and one shared watermark let an
// add-on event make a retried plan cancellation look stale. An empty
// subscriptionID falls back to the profile-wide stamp.
func (r *Repository) WithSubscriptionEvent(
	ctx context.Context,
	profileID string,
	subscriptionID string,
	eventAt time.Time,
	apply func(Store) error,
) (bool, error) {
	releaseSlot, err := r.acquireSubscriptionEventSlot(ctx)
	if err != nil {
		return false, err
	}
	defer releaseSlot()
	return r.subscriptionEventTx(ctx, r.db.Pool(), profileID, subscriptionID, eventAt, apply)
}

// acquireSubscriptionEventSlot admits one holder of a profile-serializing
// connection. The holder may need one more connection for idempotent
// entitlement effects. database.Open enforces a practical minimum of two
// connections; capping holders at half preserves the other half for those
// effects and normal API work during a Stripe burst, so holders can never
// exhaust the pool waiting on each other. Waiting here holds no connection.
func (r *Repository) acquireSubscriptionEventSlot(ctx context.Context) (func(), error) {
	select {
	case r.subscriptionEventSlots <- struct{}{}:
		return func() { <-r.subscriptionEventSlots }, nil
	case <-ctx.Done():
		return nil, ctx.Err()
	}
}

// txBeginner is the pool, or one connection already held under a slot.
type txBeginner interface {
	BeginTx(ctx context.Context, opts pgx.TxOptions) (pgx.Tx, error)
}

// subscriptionEventTx is WithSubscriptionEvent's transaction. The caller holds
// a subscription-event slot covering the connection db begins on.
func (r *Repository) subscriptionEventTx(
	ctx context.Context,
	db txBeginner,
	profileID string,
	subscriptionID string,
	eventAt time.Time,
	apply func(Store) error,
) (bool, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return false, err
	}
	subscriptionID = strings.TrimSpace(subscriptionID)
	tx, err := db.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	// Keep this compatible with FK KEY SHARE: entitlement child inserts run on a
	// separate pool connection while this transaction serializes the profile.
	var last, mark pgtype.Timestamptz
	if err := tx.QueryRow(ctx, `
select stripe_subscription_event_at,
       (stripe_subscription_event_marks ->> $2::text)::timestamptz
from public.profiles
where id = $1::uuid
for no key update`, uid, subscriptionID).Scan(&last, &mark); err != nil {
		if database.IsNoRows(err) {
			return false, fmt.Errorf("%w: %s", ErrBillingProfileNotFound, profileID)
		}
		return false, err
	}
	watermark := mark
	if subscriptionID == "" {
		watermark = last
	}
	// Stripe event.created has only second precision. Distinct events can tie;
	// allow equals through because the callback re-fetches the current object and
	// webhook event-id claims already suppress exact duplicates.
	if !eventAt.IsZero() && watermark.Valid && eventAt.UTC().Before(watermark.Time.UTC()) {
		return false, nil
	}

	txRepo := &Repository{
		db: r.db, q: r.db.Q.WithTx(tx), dbtx: tx,
		subscriptionEventSlots: r.subscriptionEventSlots,
	}
	if err := apply(txRepo); err != nil {
		return false, err
	}
	if !eventAt.IsZero() {
		// The profile-wide stamp only moves forward: it is what the reconciler
		// reads for "has this profile heard from Stripe lately", and an older
		// event for one subscription must not rewind it past another's.
		if _, err := tx.Exec(ctx, `
update public.profiles
set stripe_subscription_event_at = greatest(stripe_subscription_event_at, $2::timestamptz),
    updated_at = now()
where id = $1::uuid`, uid, eventAt.UTC()); err != nil {
			return false, err
		}
		if subscriptionID != "" {
			if _, err := tx.Exec(ctx, `
update public.profiles
set stripe_subscription_event_marks = (
      select coalesce(jsonb_object_agg(m.key, m.value), '{}'::jsonb)
      from jsonb_each(stripe_subscription_event_marks) as m
      where m.key <> $3::text
        and (m.value #>> '{}')::timestamptz > $2::timestamptz - interval '`+subscriptionEventMarkRetention+`'
    ) || jsonb_build_object($3::text, $2::timestamptz)
where id = $1::uuid`, uid, eventAt.UTC(), subscriptionID); err != nil {
				return false, err
			}
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return false, err
	}
	return true, nil
}

func billingFromRow(
	id, planID, status, priceBook string,
	customerID, subscriptionID pgtype.Text,
	periodEnd pgtype.Timestamptz,
) *BillingState {
	s := &BillingState{
		ProfileID:          id,
		PlanID:             NormalizePlanID(planID),
		SubscriptionStatus: status,
		PriceBook:          PriceBookStandard,
	}
	if normalized, ok := normalizePriceBook(priceBook); ok {
		s.PriceBook = normalized
	}
	if customerID.Valid {
		s.StripeCustomerID = customerID.String
	}
	if subscriptionID.Valid {
		s.StripeSubscriptionID = subscriptionID.String
	}
	if periodEnd.Valid {
		t := periodEnd.Time
		s.CurrentPeriodEnd = &t
	}
	return s
}

// ListBillableAddonSubscriptionIDs returns the distinct Stripe subscriptions that
// still carry a recurring add-on for the profile. Anything Stripe has not ended
// counts — a past_due or unpaid add-on is still being retried against the card —
// so only the terminal statuses are left out.
func (r *Repository) ListBillableAddonSubscriptionIDs(ctx context.Context, profileID string) ([]string, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	rows, err := r.dbtx.Query(ctx, `
select distinct stripe_subscription_id
from billing.subscription_items
where profile_id = $1::uuid
  and coalesce(stripe_subscription_id, '') <> ''
  and status not in ('canceled', 'incomplete_expired')
order by stripe_subscription_id`, uid)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]string, 0, 2)
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out = append(out, id)
	}
	return out, rows.Err()
}

// WithSubscriptionReconcileLock keeps Stripe reconciliation exclusive while its
// database work can still use every application pool connection.
func (r *Repository) WithSubscriptionReconcileLock(ctx context.Context, fn func(context.Context) error) (bool, error) {
	var workErr error
	ran, err := database.TryWithAdvisoryLock(ctx, r.db.Pool(), "billing:subscription-reconciler", func() { workErr = fn(ctx) })
	if err != nil {
		return false, err
	}
	return ran, workErr
}

// ListStaleSubscriptions returns profiles carrying a Stripe subscription that
// has emitted no webhook since quietSince.
//
// Ordered oldest-quiet first so a backlog drains in the order it went stale
// rather than restarting from the same rows every pass. That holds because the
// reconciler stamps every row it answers (reconcileOne), which moves the row
// out of this window until it has been quiet again. Only statuses Stripe
// would still be emitting events for are considered: a subscription already
// recorded as canceled has nothing left to reconcile, and re-reading it every
// six hours forever would be the whole cost of this worker for no benefit.
//
// A null stripe_subscription_event_at counts as stale. Those rows were written
// before event timestamps were recorded, or by an admin override, and they are
// exactly the population most likely to disagree with Stripe.
//
// A failed re-read is not stamped (the stamp is also the webhook ordering mark),
// so without its own retry state a row that keeps failing would hold the head
// of every page. Rows backing off (stripe_reconcile_retry_at in the future) are
// skipped, and rows whose backoff has expired queue behind every row that has
// never failed, so a page of persistent failures cannot starve the rest.
func (r *Repository) ListStaleSubscriptions(
	ctx context.Context, quietSince time.Time, limit int,
) ([]StaleSubscription, error) {
	if limit <= 0 {
		return nil, nil
	}
	rows, err := r.dbtx.Query(ctx, `
select id::text, stripe_subscription_id
from public.profiles
where coalesce(stripe_subscription_id, '') <> ''
  and subscription_status in ('active', 'trialing', 'past_due', 'unpaid')
  and (stripe_subscription_event_at is null or stripe_subscription_event_at < $1)
  and (stripe_reconcile_retry_at is null or stripe_reconcile_retry_at <= now())
order by stripe_reconcile_retry_at asc nulls first,
  stripe_subscription_event_at asc nulls first
limit $2`, quietSince, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]StaleSubscription, 0, limit)
	for rows.Next() {
		var row StaleSubscription
		if err := rows.Scan(&row.ProfileID, &row.SubscriptionID); err != nil {
			return nil, err
		}
		out = append(out, row)
	}
	return out, rows.Err()
}

// DeferSubscriptionReconcile backs a row off after a failed re-read: base after
// the first failure, doubling per consecutive failure, capped at maxDelay.
func (r *Repository) DeferSubscriptionReconcile(
	ctx context.Context, profileID string, base, maxDelay time.Duration,
) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	_, err = r.dbtx.Exec(ctx, `
update public.profiles
set stripe_reconcile_failures = stripe_reconcile_failures + 1,
    stripe_reconcile_retry_at = now() + least(
      make_interval(secs => $2::double precision * power(2, least(stripe_reconcile_failures, 30))),
      make_interval(secs => $3::double precision))
where id = $1::uuid`, uid, base.Seconds(), maxDelay.Seconds())
	return err
}

// ClearSubscriptionReconcileRetry drops a row's backoff after a re-read that
// answered.
func (r *Repository) ClearSubscriptionReconcileRetry(ctx context.Context, profileID string) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	_, err = r.dbtx.Exec(ctx, `
update public.profiles
set stripe_reconcile_retry_at = null, stripe_reconcile_failures = 0
where id = $1::uuid
  and (stripe_reconcile_retry_at is not null or stripe_reconcile_failures <> 0)`, uid)
	return err
}

// startedSubscriptionSQL is the local evidence that profile p held a plan
// subscription that really started. A subscription whose first payment never
// went through (incomplete, then incomplete_expired) does not count, matching
// customerEverSubscribed at Stripe: not the incomplete one on file, and not
// the 'canceled' transition recorded when it expired, whose previous status
// is the incomplete one.
const startedSubscriptionSQL = `(
  (nullif(btrim(coalesce(p.stripe_subscription_id, '')), '') is not null
   and lower(btrim(coalesce(p.subscription_status, ''))) not in ('incomplete', 'incomplete_expired'))
  or exists (
    select 1 from billing.subscription_events e
    where e.profile_id = p.id
      and (lower(e.status) in ('active', 'trialing', 'past_due', 'unpaid')
           or (lower(e.status) = 'canceled'
               and lower(e.previous_status) not in ('incomplete', 'incomplete_expired')))
  ))`

// HasPriorPlanSubscription reports whether the profile has ever held a plan
// subscription locally (on the profile row or in billing.subscription_events).
// One-off offer purchases do not count: buying an add-on or offer is not having
// tried the plan. Neither does a subscription that never started (see
// startedSubscriptionSQL).
func (r *Repository) HasPriorPlanSubscription(ctx context.Context, profileID string) (bool, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return false, err
	}
	return priorPlanSubscription(ctx, r.dbtx, uid)
}

// PriorPlanSubscriptionRead is HasPriorPlanSubscription as one read of a batch.
func (r *Repository) PriorPlanSubscriptionRead(ctx context.Context, profileID string, prior *bool) database.Read {
	return func(q postgres.DBTX) error {
		uid, err := database.ParseUUID(profileID)
		if err != nil {
			return err
		}
		*prior, err = priorPlanSubscription(ctx, q, uid)
		return err
	}
}

func priorPlanSubscription(ctx context.Context, q postgres.DBTX, uid pgtype.UUID) (bool, error) {
	var prior bool
	err := q.QueryRow(ctx, `
select
  lower(btrim(coalesce(p.subscription_status, ''))) in ('active', 'trialing', 'past_due', 'unpaid', 'canceled')
  or `+startedSubscriptionSQL+`
from public.profiles p
where p.id = $1::uuid`, uid).Scan(&prior)
	if database.IsNoRows(err) {
		return false, nil
	}
	return prior, err
}
