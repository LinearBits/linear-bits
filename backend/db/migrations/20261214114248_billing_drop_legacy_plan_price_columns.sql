-- Migration: 20261214114248_billing_drop_legacy_plan_price_columns.sql
-- Created by `npm run new-migration -- billing_drop_legacy_plan_price_columns`
--
-- billing.plan_prices is the only price authority. Drop the legacy mirror
-- columns on billing.plans (price_cents_annual, stripe_price_id,
-- stripe_price_id_annual) and the one-time Standard Pro cutover machinery that
-- kept them aligned (reconcile_pro_legacy_price_amounts, its triggers and
-- billing.plan_price_cutovers). Displaced plan_prices Stripe IDs are still
-- archived in billing.plan_price_aliases for webhook reverse lookup.

DROP TRIGGER IF EXISTS reconcile_pro_legacy_price_amounts_delete ON billing.plan_prices;
DROP TRIGGER IF EXISTS reconcile_pro_legacy_price_amounts_insert ON billing.plan_prices;
DROP TRIGGER IF EXISTS reconcile_pro_legacy_price_amounts_update ON billing.plan_prices;
DROP TRIGGER IF EXISTS reconcile_pro_legacy_plan_columns ON billing.plans;
DROP TRIGGER IF EXISTS reconcile_pro_public_catalog_delete ON public.plan_catalog;
DROP TRIGGER IF EXISTS reconcile_pro_public_catalog_update ON public.plan_catalog;
DROP FUNCTION IF EXISTS billing.reconcile_pro_legacy_price_amounts_trigger();
DROP FUNCTION IF EXISTS billing.reconcile_pro_legacy_price_amounts();
DROP FUNCTION IF EXISTS billing.remember_plan_price_alias(text, text, text);
DROP TABLE IF EXISTS billing.plan_price_cutovers;

CREATE OR REPLACE FUNCTION billing.project_plan_compatibility_columns() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
declare
  month_cents integer; month_trial_days integer;
begin
  select price_cents, trial_days
  into month_cents, month_trial_days
  from billing.plan_prices
  where plan_id = new.id and price_book = 'standard' and interval = 'month'
    and active and visible and price_cents > 0
    and nullif(btrim(stripe_price_id), '') is not null
  order by sort_order limit 1;

  new.price_cents := coalesce(month_cents, 0);
  new.trial_days := coalesce(month_trial_days, 0);
  return new;
end
$$;

CREATE OR REPLACE FUNCTION billing.remember_plan_price_alias_for_book(candidate_price_id text, candidate_plan_id text, candidate_interval text, candidate_price_book text) RETURNS void
    LANGUAGE plpgsql
    AS $$
declare alias_id text := nullif(btrim(candidate_price_id), '');
begin
  if alias_id is null then return; end if;
  if candidate_interval not in ('week','month','year')
     or candidate_price_book not in ('standard','access') then
    raise exception using errcode = '23514',
      message = 'Historical Stripe Price alias requires a valid interval and price book';
  end if;
  if exists (
    select 1 from billing.plan_prices
    where nullif(btrim(stripe_price_id), '') = alias_id
      and (plan_id, price_book, interval) <>
        (candidate_plan_id, candidate_price_book, candidate_interval)
  ) or exists (
    select 1 from billing.offers
    where nullif(btrim(stripe_price_id), '') = alias_id
  ) then
    raise exception using errcode = '23514',
      message = 'Stripe Price ID cannot cross billing catalog items or price books';
  end if;

  insert into billing.plan_price_aliases
    (stripe_price_id, plan_id, interval, price_book)
  values (alias_id, candidate_plan_id, candidate_interval, candidate_price_book)
  on conflict (stripe_price_id) do nothing;

  if not exists (
    select 1 from billing.plan_price_aliases
    where stripe_price_id = alias_id and plan_id = candidate_plan_id
      and interval = candidate_interval and price_book = candidate_price_book
  ) then
    raise exception using errcode = '23514',
      message = 'Historical Stripe Price ID is already assigned to another price book';
  end if;
end
$$;

ALTER TABLE billing.plans
    DROP COLUMN IF EXISTS price_cents_annual,
    DROP COLUMN IF EXISTS stripe_price_id,
    DROP COLUMN IF EXISTS stripe_price_id_annual;
