-- name: GetBillingByProfileID :one
select
  id::text,
  plan_id,
  subscription_status,
  billing_price_book,
  stripe_customer_id,
  stripe_subscription_id,
  current_period_end
from public.profiles
where id = sqlc.arg(id)::uuid;

-- name: GetBillingByStripeCustomerID :one
select
  id::text,
  plan_id,
  subscription_status,
  billing_price_book,
  stripe_customer_id,
  stripe_subscription_id,
  current_period_end
from public.profiles
where stripe_customer_id = sqlc.arg(stripe_customer_id);

-- name: SetStripeCustomerID :execrows
update public.profiles
set
  stripe_customer_id = sqlc.arg(stripe_customer_id),
  updated_at = now()
where id = sqlc.arg(id)::uuid
  and (stripe_customer_id is null or stripe_customer_id = sqlc.arg(stripe_customer_id));

-- name: UpdateSubscription :exec
-- Null narg values mean "leave as-is" (COALESCE). Explicit clears use
-- ClearSubscription or a dedicated UPDATE that sets the column to null.
-- A sync of the same subscription and plan inside a fully refunded period stays
-- past_due with the period already ended (see access_revoked_through, migration 254).
update public.profiles
set
  plan_id = sqlc.arg(plan_id),
  subscription_status = case when (
    access_revoked_through is not null
    and sqlc.arg(subscription_status)::text in ('active', 'trialing', 'past_due')
    and plan_id = sqlc.arg(plan_id)
    and stripe_subscription_id is not distinct from coalesce(sqlc.narg(stripe_subscription_id), stripe_subscription_id)
    and coalesce(sqlc.narg(current_period_end), current_period_end) <= access_revoked_through
  ) then 'past_due' else sqlc.arg(subscription_status) end,
  -- The refund marker belongs to the subscription it revoked: a sync that
  -- records a different subscription clears it, or the next paid plan stayed
  -- past_due on every later sync until its period passed the old one.
  access_revoked_through = case
    when sqlc.narg(stripe_subscription_id)::text is not null
      and sqlc.narg(stripe_subscription_id)::text is distinct from stripe_subscription_id
      then null
    else access_revoked_through
  end,
  stripe_subscription_id = coalesce(sqlc.narg(stripe_subscription_id), stripe_subscription_id),
  current_period_end = case
    when (
    access_revoked_through is not null
    and sqlc.arg(subscription_status)::text in ('active', 'trialing', 'past_due')
    and plan_id = sqlc.arg(plan_id)
    and stripe_subscription_id is not distinct from coalesce(sqlc.narg(stripe_subscription_id), stripe_subscription_id)
    and coalesce(sqlc.narg(current_period_end), current_period_end) <= access_revoked_through
  )
      then least(coalesce(sqlc.narg(current_period_end), current_period_end), now())
    else coalesce(sqlc.narg(current_period_end), current_period_end)
  end,
  updated_at = now()
where id = sqlc.arg(id)::uuid;

-- name: ClearSubscription :exec
update public.profiles
set
  plan_id = 'free',
  subscription_status = 'none',
  stripe_subscription_id = null,
  current_period_end = null,
  -- No subscription left to hold a refund against (see UpdateSubscription).
  access_revoked_through = null,
  billing_price_book = 'standard',
  -- The cycle and cancellation belonged to the subscription just cleared.
  billing_interval = null,
  subscription_cancel_at_period_end = false,
  subscription_cancel_at = null,
  updated_at = now()
where id = sqlc.arg(id)::uuid;

-- name: StripeWebhookEventExists :one
select exists (
  select 1 from billing.stripe_webhook_events
  where event_id = sqlc.arg(event_id)
    and (status is null or status = 'processed')
)::bool;

-- name: TryInsertStripeWebhookEvent :execrows
insert into billing.stripe_webhook_events (event_id, source, event_type, status, error, processed_at, claim_token)
values (sqlc.arg(event_id), 'pad', sqlc.arg(event_type), 'processing', null, now(), sqlc.arg(claim_token))
on conflict (event_id) do update
set event_type = excluded.event_type,
    status = 'processing',
    error = null,
    processed_at = now(),
    claim_token = excluded.claim_token
where billing.stripe_webhook_events.status = 'failed'
   or (
     billing.stripe_webhook_events.status = 'processing'
     and billing.stripe_webhook_events.processed_at < now() - interval '15 minutes'
   );

-- name: MarkStripeWebhookEventProcessed :execrows
update billing.stripe_webhook_events
set status = 'processed', processed = true, error = null, processed_at = now(), claim_token = null
where event_id = sqlc.arg(event_id)
  and status = 'processing'
  and claim_token = sqlc.arg(claim_token);

-- name: ReleaseStripeWebhookEventClaim :execrows
delete from billing.stripe_webhook_events
where event_id = sqlc.arg(event_id)
  and status = 'processing'
  and claim_token = sqlc.arg(claim_token);
