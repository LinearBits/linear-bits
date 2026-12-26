-- name: GetBillingByProfileID :one
select
  user_id::text as id,
  plan_id,
  subscription_status,
  billing_price_book,
  stripe_customer_id,
  stripe_subscription_id,
  current_period_end
from billing.accounts
where user_id = sqlc.arg(id)::uuid;

-- name: GetBillingByStripeCustomerID :one
select
  user_id::text as id,
  plan_id,
  subscription_status,
  billing_price_book,
  stripe_customer_id,
  stripe_subscription_id,
  current_period_end
from billing.accounts
where stripe_customer_id = sqlc.arg(stripe_customer_id);

-- name: SetStripeCustomerID :execrows
insert into billing.accounts (user_id, stripe_customer_id)
values (sqlc.arg(id)::uuid, sqlc.arg(stripe_customer_id))
on conflict (user_id) do update
set
  stripe_customer_id = excluded.stripe_customer_id,
  updated_at = now()
where billing.accounts.stripe_customer_id is null
   or billing.accounts.stripe_customer_id = excluded.stripe_customer_id;

-- name: UpdateSubscription :exec
-- Null narg values mean "leave as-is" (COALESCE). Explicit clears use
-- ClearSubscription or a dedicated UPDATE that sets the column to null.
-- A sync of the same subscription and plan inside a fully refunded period stays
-- past_due with the period already ended.
insert into billing.accounts (
  user_id,
  plan_id,
  subscription_status,
  stripe_subscription_id,
  current_period_end
) values (
  sqlc.arg(id)::uuid,
  sqlc.arg(plan_id),
  sqlc.arg(subscription_status),
  sqlc.narg(stripe_subscription_id),
  sqlc.narg(current_period_end)
)
on conflict (user_id) do update
set
  plan_id = excluded.plan_id,
  subscription_status = case when (
    billing.accounts.access_revoked_through is not null
    and excluded.subscription_status::text in ('active', 'trialing', 'past_due')
    and billing.accounts.plan_id = excluded.plan_id
    and billing.accounts.stripe_subscription_id is not distinct from coalesce(excluded.stripe_subscription_id, billing.accounts.stripe_subscription_id)
    and coalesce(excluded.current_period_end, billing.accounts.current_period_end) <= billing.accounts.access_revoked_through
  ) then 'past_due' else excluded.subscription_status end,
  access_revoked_through = case
    when excluded.stripe_subscription_id::text is not null
      and excluded.stripe_subscription_id::text is distinct from billing.accounts.stripe_subscription_id
      then null
    else billing.accounts.access_revoked_through
  end,
  stripe_subscription_id = coalesce(excluded.stripe_subscription_id, billing.accounts.stripe_subscription_id),
  current_period_end = case
    when (
    billing.accounts.access_revoked_through is not null
    and excluded.subscription_status::text in ('active', 'trialing', 'past_due')
    and billing.accounts.plan_id = excluded.plan_id
    and billing.accounts.stripe_subscription_id is not distinct from coalesce(excluded.stripe_subscription_id, billing.accounts.stripe_subscription_id)
    and coalesce(excluded.current_period_end, billing.accounts.current_period_end) <= billing.accounts.access_revoked_through
  )
      then least(coalesce(excluded.current_period_end, billing.accounts.current_period_end), now())
    else coalesce(excluded.current_period_end, billing.accounts.current_period_end)
  end,
  updated_at = now();

-- name: ClearSubscription :exec
update billing.accounts
set
  plan_id = 'free',
  subscription_status = 'none',
  stripe_subscription_id = null,
  current_period_end = null,
  access_revoked_through = null,
  billing_price_book = 'standard',
  billing_interval = null,
  subscription_cancel_at_period_end = false,
  subscription_cancel_at = null,
  updated_at = now()
where user_id = sqlc.arg(id)::uuid;
