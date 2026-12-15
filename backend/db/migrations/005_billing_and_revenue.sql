-- Migration 005: Unified Billing Engine, Stripe Webhook Idempotency Ledger (Pad + ERP), and Revenue Reconciliation.

SET search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE billing.entitlements (
    key text NOT NULL,
    service_id text NOT NULL,
    kind text NOT NULL,
    unit text DEFAULT ''::text NOT NULL,
    reset_period text DEFAULT 'never'::text NOT NULL,
    rollover boolean DEFAULT false NOT NULL,
    display_name text NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    active boolean DEFAULT true NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    rollover_cap_periods integer DEFAULT 0 NOT NULL,
    CONSTRAINT entitlements_kind_check CHECK ((kind = ANY (ARRAY['flag'::text, 'meter'::text]))),
    CONSTRAINT entitlements_reset_period_check CHECK ((reset_period = ANY (ARRAY['billing_cycle'::text, 'day'::text, 'week'::text, 'month'::text, 'never'::text])))
);

CREATE TABLE billing.erp_revenue_postings (
    stripe_object_id text NOT NULL,
    kind text NOT NULL,
    charge_object_id text DEFAULT ''::text NOT NULL,
    amount_minor bigint NOT NULL,
    currency text NOT NULL,
    occurred_at timestamp with time zone NOT NULL,
    erp_invoice_id text DEFAULT ''::text NOT NULL,
    erp_invoice_number text DEFAULT ''::text NOT NULL,
    posted_at timestamp with time zone,
    attempts integer DEFAULT 0 NOT NULL,
    last_error text DEFAULT ''::text NOT NULL,
    next_attempt_at timestamp with time zone DEFAULT now() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT erp_revenue_postings_amount_minor_check CHECK ((amount_minor > 0)),
    CONSTRAINT erp_revenue_postings_attempts_check CHECK ((attempts >= 0)),
    CONSTRAINT erp_revenue_postings_charge_object_id_check CHECK ((length(charge_object_id) <= 255)),
    CONSTRAINT erp_revenue_postings_check CHECK (((kind = 'charge'::text) OR (charge_object_id <> ''::text))),
    CONSTRAINT erp_revenue_postings_currency_check CHECK ((currency ~ '^[a-z]{3}$'::text)),
    CONSTRAINT erp_revenue_postings_erp_invoice_id_check CHECK ((length(erp_invoice_id) <= 120)),
    CONSTRAINT erp_revenue_postings_erp_invoice_number_check CHECK ((length(erp_invoice_number) <= 120)),
    CONSTRAINT erp_revenue_postings_kind_check CHECK ((kind = ANY (ARRAY['charge'::text, 'refund'::text]))),
    CONSTRAINT erp_revenue_postings_last_error_check CHECK ((length(last_error) <= 1000)),
    CONSTRAINT erp_revenue_postings_stripe_object_id_check CHECK (((length(stripe_object_id) >= 1) AND (length(stripe_object_id) <= 255))),
    erp_tenant_id uuid REFERENCES kernel.tenants(id) ON DELETE SET NULL
);

CREATE TABLE billing.grant_rules (
    id bigint NOT NULL,
    source_kind text NOT NULL,
    source_id text NOT NULL,
    entitlement_key text,
    amount integer,
    content_ref_type text DEFAULT ''::text NOT NULL,
    content_ref_id text DEFAULT ''::text NOT NULL,
    CONSTRAINT grant_rules_source_kind_check CHECK ((source_kind = ANY (ARRAY['plan'::text, 'offer'::text])))
);

CREATE TABLE billing.grants (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid NOT NULL,
    source_kind text NOT NULL,
    source_id text,
    entitlement_key text,
    content_ref_type text,
    content_ref_id text,
    amount integer,
    starts_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone,
    revoked_at timestamp with time zone,
    stripe_ref text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    revocation_reason text,
    revoked_by_profile_id uuid,
    operation_ref text,
    CONSTRAINT grants_source_kind_check CHECK ((source_kind = ANY (ARRAY['purchase'::text, 'admin'::text, 'promo'::text, 'referral'::text, 'token'::text])))
);

CREATE TABLE billing.meter_balances (
    profile_id uuid NOT NULL,
    meter_key text NOT NULL,
    balance integer DEFAULT 0 NOT NULL,
    period_ref text DEFAULT ''::text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE billing.meter_ledger (
    id bigint NOT NULL,
    profile_id uuid NOT NULL,
    meter_key text NOT NULL,
    delta integer NOT NULL,
    reason text NOT NULL,
    ref_id text DEFAULT ''::text NOT NULL,
    period_ref text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE billing.offers (
    id text NOT NULL,
    kind text NOT NULL,
    title text NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    price_cents integer DEFAULT 0 NOT NULL,
    currency text DEFAULT 'usd'::text NOT NULL,
    stripe_price_id text,
    ref_type text,
    ref_id text,
    max_quantity integer DEFAULT 1 NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    visible boolean DEFAULT true NOT NULL,
    active boolean DEFAULT true NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT offers_active_stripe_price_check CHECK (((NOT active) OR (NULLIF(btrim(stripe_price_id), ''::text) IS NOT NULL))),
    CONSTRAINT offers_kind_check CHECK ((kind = ANY (ARRAY['addon_recurring'::text, 'pack_one_time'::text, 'product_one_time'::text])))
);

CREATE TABLE billing.paywalls (
    id bigint NOT NULL,
    ref_type text NOT NULL,
    ref_id text NOT NULL,
    required_entitlement text,
    required_offer_id text,
    preview boolean DEFAULT true NOT NULL,
    CONSTRAINT paywalls_ref_type_check CHECK ((ref_type = ANY (ARRAY['course'::text, 'topic'::text, 'item'::text, 'problem'::text])))
);

CREATE TABLE billing.plan_price_aliases (
    stripe_price_id text NOT NULL,
    plan_id text NOT NULL,
    "interval" text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    price_book text DEFAULT 'standard'::text NOT NULL,
    CONSTRAINT plan_price_aliases_interval_check CHECK (("interval" = ANY (ARRAY['week'::text, 'month'::text, 'year'::text]))),
    CONSTRAINT plan_price_aliases_price_book_check CHECK ((price_book = ANY (ARRAY['standard'::text, 'access'::text]))),
    CONSTRAINT plan_price_aliases_stripe_price_id_check CHECK (((stripe_price_id = btrim(stripe_price_id)) AND (stripe_price_id <> ''::text)))
);

CREATE TABLE billing.plan_price_cutovers (
    plan_id text NOT NULL,
    cutover_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE billing.plan_prices (
    plan_id text NOT NULL,
    "interval" text NOT NULL,
    price_cents integer NOT NULL,
    currency text DEFAULT 'usd'::text NOT NULL,
    stripe_price_id text,
    trial_days integer DEFAULT 0 NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    visible boolean DEFAULT true NOT NULL,
    active boolean DEFAULT true NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    price_book text DEFAULT 'standard'::text NOT NULL,
    CONSTRAINT plan_prices_access_plan_check CHECK (((price_book <> 'access'::text) OR (plan_id = 'pro'::text))),
    CONSTRAINT plan_prices_access_sort_order_check CHECK (((price_book <> 'access'::text) OR (sort_order =
CASE "interval"
    WHEN 'week'::text THEN 100
    WHEN 'month'::text THEN 101
    WHEN 'year'::text THEN 102
    ELSE NULL::integer
END))),
    CONSTRAINT plan_prices_active_stripe_price_check CHECK (((NOT active) OR (NULLIF(btrim(stripe_price_id), ''::text) IS NOT NULL))),
    CONSTRAINT plan_prices_interval_check CHECK (("interval" = ANY (ARRAY['week'::text, 'month'::text, 'year'::text]))),
    CONSTRAINT plan_prices_price_book_check CHECK ((price_book = ANY (ARRAY['standard'::text, 'access'::text]))),
    CONSTRAINT plan_prices_price_cents_check CHECK ((price_cents >= 0)),
    CONSTRAINT plan_prices_standard_pro_sort_order_check CHECK (((plan_id <> 'pro'::text) OR (price_book <> 'standard'::text) OR (sort_order < 100))),
    CONSTRAINT plan_prices_trial_days_check CHECK ((trial_days >= 0))
);

CREATE TABLE billing.plans (
    id text NOT NULL,
    name text NOT NULL,
    price_cents integer DEFAULT 0 NOT NULL,
    currency text DEFAULT 'usd'::text NOT NULL,
    "interval" text DEFAULT 'month'::text NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    stripe_price_id text,
    stripe_price_id_annual text,
    trial_days integer DEFAULT 0 NOT NULL,
    highlight boolean DEFAULT false NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    visible boolean DEFAULT true NOT NULL,
    active boolean DEFAULT true NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    price_cents_annual integer DEFAULT 0 NOT NULL
);

CREATE TABLE billing.price_book_countries (
    price_book text NOT NULL,
    country_code text NOT NULL,
    source_version text NOT NULL,
    source_classification text NOT NULL,
    active boolean DEFAULT true NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT price_book_countries_country_code_check CHECK ((country_code ~ '^[A-Z]{2}$'::text)),
    CONSTRAINT price_book_countries_price_book_check CHECK ((price_book = 'access'::text)),
    CONSTRAINT price_book_countries_source_classification_check CHECK ((source_classification = ANY (ARRAY['low_income'::text, 'lower_middle_income'::text])))
);

CREATE TABLE billing.promo_codes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    trial_days integer NOT NULL,
    plan_ids text[] DEFAULT '{pro}'::text[] NOT NULL,
    intervals text[] DEFAULT '{month,year}'::text[] NOT NULL,
    new_customers_only boolean DEFAULT true NOT NULL,
    max_redemptions integer,
    per_customer_limit integer DEFAULT 1 NOT NULL,
    starts_at timestamp with time zone,
    expires_at timestamp with time zone,
    active boolean DEFAULT true NOT NULL,
    campaign text,
    created_by_profile_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    archived_at timestamp with time zone,
    operation_ref text,
    CONSTRAINT promo_codes_code_check CHECK ((code ~ '^[A-Z0-9][A-Z0-9_-]{2,31}$'::text)),
    CONSTRAINT promo_codes_max_redemptions_check CHECK (((max_redemptions IS NULL) OR (max_redemptions > 0))),
    CONSTRAINT promo_codes_per_customer_limit_check CHECK (((per_customer_limit >= 1) AND (per_customer_limit <= 10))),
    CONSTRAINT promo_codes_trial_days_check CHECK (((trial_days >= 1) AND (trial_days <= 365)))
);

CREATE TABLE billing.promo_redemptions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    promo_code_id uuid NOT NULL,
    profile_id uuid,
    checkout_session_id text,
    stripe_subscription_id text,
    plan_id text NOT NULL,
    "interval" text NOT NULL,
    trial_days integer NOT NULL,
    status text DEFAULT 'started'::text NOT NULL,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    trial_started_at timestamp with time zone,
    converted_at timestamp with time zone,
    canceled_at timestamp with time zone,
    CONSTRAINT promo_redemptions_status_check CHECK ((status = ANY (ARRAY['started'::text, 'trialing'::text, 'converted'::text, 'canceled'::text, 'expired'::text])))
);

CREATE TABLE billing.purchases (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid NOT NULL,
    offer_id text NOT NULL,
    stripe_session_id text,
    amount_cents integer DEFAULT 0 NOT NULL,
    status text DEFAULT 'completed'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE billing.services (
    id text NOT NULL,
    name text NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    active boolean DEFAULT true NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE billing.subscription_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid NOT NULL,
    offer_id text NOT NULL,
    quantity integer DEFAULT 1 NOT NULL,
    stripe_subscription_item_id text,
    status text DEFAULT 'active'::text NOT NULL,
    current_period_end timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    stripe_subscription_id text,
    past_due_since timestamp with time zone,
    CONSTRAINT subscription_items_quantity_check CHECK ((quantity > 0))
);

CREATE TABLE billing.token_prices (
    action_key text NOT NULL,
    target_kind text NOT NULL,
    cost integer NOT NULL,
    display_name text NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    active boolean DEFAULT true NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT token_prices_cost_check CHECK ((cost > 0)),
    CONSTRAINT token_prices_target_kind_check CHECK ((target_kind = ANY (ARRAY['problem'::text, 'dojo'::text, 'assessment'::text, 'run'::text])))
);

CREATE TABLE public.credit_pack_catalog (
    id text NOT NULL,
    credits integer NOT NULL,
    price_cents integer NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.plan_catalog (
    id text NOT NULL,
    name text NOT NULL,
    price_cents integer DEFAULT 0 NOT NULL,
    description text,
    features text[] DEFAULT '{}'::text[] NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE SEQUENCE billing.grant_rules_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

CREATE SEQUENCE billing.meter_ledger_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

CREATE SEQUENCE billing.paywalls_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE billing.grant_rules_id_seq OWNED BY billing.grant_rules.id;

ALTER SEQUENCE billing.meter_ledger_id_seq OWNED BY billing.meter_ledger.id;

ALTER SEQUENCE billing.paywalls_id_seq OWNED BY billing.paywalls.id;

ALTER TABLE ONLY billing.grant_rules ALTER COLUMN id SET DEFAULT nextval('billing.grant_rules_id_seq'::regclass);

ALTER TABLE ONLY billing.meter_ledger ALTER COLUMN id SET DEFAULT nextval('billing.meter_ledger_id_seq'::regclass);

ALTER TABLE ONLY billing.paywalls ALTER COLUMN id SET DEFAULT nextval('billing.paywalls_id_seq'::regclass);

ALTER TABLE ONLY billing.entitlements
    ADD CONSTRAINT entitlements_pkey PRIMARY KEY (key);

ALTER TABLE ONLY billing.erp_revenue_postings
    ADD CONSTRAINT erp_revenue_postings_pkey PRIMARY KEY (stripe_object_id, kind);

ALTER TABLE ONLY billing.grant_rules
    ADD CONSTRAINT grant_rules_pkey PRIMARY KEY (id);

ALTER TABLE ONLY billing.grant_rules
    ADD CONSTRAINT grant_rules_source_kind_source_id_entitlement_key_content_r_key UNIQUE (source_kind, source_id, entitlement_key, content_ref_type, content_ref_id);

ALTER TABLE ONLY billing.grants
    ADD CONSTRAINT grants_pkey PRIMARY KEY (id);

ALTER TABLE ONLY billing.meter_balances
    ADD CONSTRAINT meter_balances_pkey PRIMARY KEY (profile_id, meter_key);

ALTER TABLE ONLY billing.meter_ledger
    ADD CONSTRAINT meter_ledger_pkey PRIMARY KEY (id);

ALTER TABLE ONLY billing.meter_ledger
    ADD CONSTRAINT meter_ledger_profile_id_meter_key_reason_ref_id_key UNIQUE (profile_id, meter_key, reason, ref_id);

ALTER TABLE ONLY billing.offers
    ADD CONSTRAINT offers_pkey PRIMARY KEY (id);

ALTER TABLE ONLY billing.paywalls
    ADD CONSTRAINT paywalls_pkey PRIMARY KEY (id);

ALTER TABLE ONLY billing.paywalls
    ADD CONSTRAINT paywalls_ref_type_ref_id_key UNIQUE (ref_type, ref_id);

ALTER TABLE ONLY billing.plan_price_aliases
    ADD CONSTRAINT plan_price_aliases_pkey PRIMARY KEY (stripe_price_id);

ALTER TABLE ONLY billing.plan_price_cutovers
    ADD CONSTRAINT plan_price_cutovers_pkey PRIMARY KEY (plan_id);

ALTER TABLE ONLY billing.plan_prices
    ADD CONSTRAINT plan_prices_pkey PRIMARY KEY (plan_id, "interval", price_book);

ALTER TABLE ONLY billing.plans
    ADD CONSTRAINT plans_pkey PRIMARY KEY (id);

ALTER TABLE ONLY billing.price_book_countries
    ADD CONSTRAINT price_book_countries_pkey PRIMARY KEY (price_book, country_code);

ALTER TABLE ONLY billing.promo_codes
    ADD CONSTRAINT promo_codes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY billing.promo_redemptions
    ADD CONSTRAINT promo_redemptions_checkout_session_id_key UNIQUE (checkout_session_id);

ALTER TABLE ONLY billing.promo_redemptions
    ADD CONSTRAINT promo_redemptions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY billing.purchases
    ADD CONSTRAINT purchases_pkey PRIMARY KEY (id);

ALTER TABLE ONLY billing.purchases
    ADD CONSTRAINT purchases_stripe_session_id_key UNIQUE (stripe_session_id);

ALTER TABLE ONLY billing.services
    ADD CONSTRAINT services_pkey PRIMARY KEY (id);

ALTER TABLE ONLY billing.subscription_items
    ADD CONSTRAINT subscription_items_pkey PRIMARY KEY (id);

ALTER TABLE ONLY billing.subscription_items
    ADD CONSTRAINT subscription_items_profile_id_offer_id_key UNIQUE (profile_id, offer_id);

ALTER TABLE ONLY billing.token_prices
    ADD CONSTRAINT token_prices_pkey PRIMARY KEY (action_key);

ALTER TABLE ONLY public.credit_pack_catalog
    ADD CONSTRAINT credit_pack_catalog_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.plan_catalog
    ADD CONSTRAINT plan_catalog_pkey PRIMARY KEY (id);

CREATE INDEX erp_revenue_postings_due_idx ON billing.erp_revenue_postings USING btree (next_attempt_at, kind) WHERE (posted_at IS NULL);

CREATE INDEX grant_rules_source_idx ON billing.grant_rules USING btree (source_kind, source_id);

CREATE INDEX grants_admin_history_idx ON billing.grants USING btree (created_at DESC) WHERE (source_kind = 'admin'::text);

CREATE INDEX grants_content_idx ON billing.grants USING btree (profile_id, content_ref_type, content_ref_id) WHERE ((revoked_at IS NULL) AND (content_ref_id IS NOT NULL));

CREATE UNIQUE INDEX grants_operation_ref_uidx ON billing.grants USING btree (operation_ref) WHERE (operation_ref IS NOT NULL);

CREATE INDEX grants_profile_idx ON billing.grants USING btree (profile_id) WHERE (revoked_at IS NULL);

CREATE UNIQUE INDEX grants_stripe_ref_key ON billing.grants USING btree (profile_id, stripe_ref, COALESCE(entitlement_key, ''::text), COALESCE(content_ref_type, ''::text), COALESCE(content_ref_id, ''::text)) WHERE (stripe_ref IS NOT NULL);

CREATE INDEX grants_token_unlock_idx ON billing.grants USING btree (profile_id, content_ref_type, content_ref_id, expires_at) WHERE ((revoked_at IS NULL) AND (source_kind = 'token'::text));

CREATE INDEX meter_ledger_profile_idx ON billing.meter_ledger USING btree (profile_id, meter_key, created_at DESC);

CREATE INDEX plan_price_aliases_plan_id_idx ON billing.plan_price_aliases USING btree (plan_id);

CREATE INDEX plan_prices_stripe_price_id_idx ON billing.plan_prices USING btree (stripe_price_id) WHERE (stripe_price_id IS NOT NULL);

CREATE UNIQUE INDEX plan_prices_unique_stripe_price_id ON billing.plan_prices USING btree (stripe_price_id) WHERE (NULLIF(btrim(stripe_price_id), ''::text) IS NOT NULL);

CREATE UNIQUE INDEX promo_codes_code_uidx ON billing.promo_codes USING btree (upper(code));

CREATE UNIQUE INDEX promo_codes_operation_ref_uidx ON billing.promo_codes USING btree (operation_ref) WHERE (operation_ref IS NOT NULL);

CREATE INDEX promo_redemptions_code_status_idx ON billing.promo_redemptions USING btree (promo_code_id, status);

CREATE INDEX promo_redemptions_profile_idx ON billing.promo_redemptions USING btree (profile_id);

CREATE INDEX promo_redemptions_subscription_idx ON billing.promo_redemptions USING btree (stripe_subscription_id) WHERE (stripe_subscription_id IS NOT NULL);

CREATE INDEX purchases_profile_idx ON billing.purchases USING btree (profile_id, created_at DESC);

CREATE INDEX subscription_items_profile_idx ON billing.subscription_items USING btree (profile_id) WHERE (status = 'active'::text);

CREATE INDEX subscription_items_stripe_sub_idx ON billing.subscription_items USING btree (profile_id, stripe_subscription_id) WHERE ((status = 'active'::text) AND (stripe_subscription_id IS NOT NULL));

ALTER TABLE ONLY billing.entitlements
    ADD CONSTRAINT entitlements_service_id_fkey FOREIGN KEY (service_id) REFERENCES billing.services(id) ON DELETE RESTRICT;

ALTER TABLE ONLY billing.grant_rules
    ADD CONSTRAINT grant_rules_entitlement_key_fkey FOREIGN KEY (entitlement_key) REFERENCES billing.entitlements(key) ON DELETE CASCADE;

ALTER TABLE ONLY billing.grants
    ADD CONSTRAINT grants_entitlement_key_fkey FOREIGN KEY (entitlement_key) REFERENCES billing.entitlements(key) ON DELETE CASCADE;

ALTER TABLE ONLY billing.grants
    ADD CONSTRAINT grants_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY billing.grants
    ADD CONSTRAINT grants_revoked_by_profile_id_fkey FOREIGN KEY (revoked_by_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE ONLY billing.meter_balances
    ADD CONSTRAINT meter_balances_meter_key_fkey FOREIGN KEY (meter_key) REFERENCES billing.entitlements(key) ON DELETE CASCADE;

ALTER TABLE ONLY billing.meter_balances
    ADD CONSTRAINT meter_balances_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY billing.meter_ledger
    ADD CONSTRAINT meter_ledger_meter_key_fkey FOREIGN KEY (meter_key) REFERENCES billing.entitlements(key) ON DELETE CASCADE;

ALTER TABLE ONLY billing.meter_ledger
    ADD CONSTRAINT meter_ledger_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY billing.paywalls
    ADD CONSTRAINT paywalls_required_entitlement_fkey FOREIGN KEY (required_entitlement) REFERENCES billing.entitlements(key) ON DELETE SET NULL;

ALTER TABLE ONLY billing.paywalls
    ADD CONSTRAINT paywalls_required_offer_id_fkey FOREIGN KEY (required_offer_id) REFERENCES billing.offers(id) ON DELETE SET NULL;

ALTER TABLE ONLY billing.plan_price_aliases
    ADD CONSTRAINT plan_price_aliases_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES billing.plans(id) ON DELETE CASCADE;

ALTER TABLE ONLY billing.plan_price_cutovers
    ADD CONSTRAINT plan_price_cutovers_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES billing.plans(id) ON DELETE CASCADE;

ALTER TABLE ONLY billing.plan_prices
    ADD CONSTRAINT plan_prices_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES billing.plans(id) ON DELETE CASCADE;

ALTER TABLE ONLY billing.promo_codes
    ADD CONSTRAINT promo_codes_created_by_profile_id_fkey FOREIGN KEY (created_by_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE ONLY billing.promo_redemptions
    ADD CONSTRAINT promo_redemptions_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE ONLY billing.promo_redemptions
    ADD CONSTRAINT promo_redemptions_promo_code_id_fkey FOREIGN KEY (promo_code_id) REFERENCES billing.promo_codes(id) ON DELETE CASCADE;

ALTER TABLE ONLY billing.purchases
    ADD CONSTRAINT purchases_offer_id_fkey FOREIGN KEY (offer_id) REFERENCES billing.offers(id) ON DELETE RESTRICT;

ALTER TABLE ONLY billing.purchases
    ADD CONSTRAINT purchases_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE ONLY billing.subscription_items
    ADD CONSTRAINT subscription_items_offer_id_fkey FOREIGN KEY (offer_id) REFERENCES billing.offers(id) ON DELETE RESTRICT;

ALTER TABLE ONLY billing.subscription_items
    ADD CONSTRAINT subscription_items_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

CREATE FUNCTION billing.archive_displaced_plan_price_trigger() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if tg_op = 'DELETE' then
    perform billing.remember_plan_price_alias_for_book(
      old.stripe_price_id, old.plan_id, old.interval, old.price_book);
    return old;
  end if;
  if old.plan_id is distinct from new.plan_id
     or old.interval is distinct from new.interval
     or old.price_book is distinct from new.price_book
     or old.stripe_price_id is distinct from new.stripe_price_id
     or (old.active and not new.active) then
    perform billing.remember_plan_price_alias_for_book(
      old.stripe_price_id, old.plan_id, old.interval, old.price_book);
  end if;
  return new;
end
$$;

CREATE FUNCTION billing.project_plan_compatibility_columns() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
declare
  month_cents integer; month_price_id text; month_trial_days integer;
  year_cents integer; year_price_id text;
begin
  select price_cents, nullif(btrim(stripe_price_id), ''), trial_days
  into month_cents, month_price_id, month_trial_days
  from billing.plan_prices
  where plan_id = new.id and price_book = 'standard' and interval = 'month'
    and active and visible and price_cents > 0
    and nullif(btrim(stripe_price_id), '') is not null
  order by sort_order limit 1;

  select price_cents, nullif(btrim(stripe_price_id), '')
  into year_cents, year_price_id
  from billing.plan_prices
  where plan_id = new.id and price_book = 'standard' and interval = 'year'
    and active and visible and price_cents > 0
    and nullif(btrim(stripe_price_id), '') is not null
  order by sort_order limit 1;

  new.price_cents := coalesce(month_cents, 0);
  new.price_cents_annual := coalesce(year_cents, 0);
  new.stripe_price_id := month_price_id;
  new.stripe_price_id_annual := year_price_id;
  new.trial_days := coalesce(month_trial_days, 0);
  return new;
end
$$;

CREATE FUNCTION billing.project_public_plan_catalog_price() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  select coalesce(max(price_cents), 0) into new.price_cents
  from billing.plan_prices
  where plan_id = new.id and price_book = 'standard' and interval = 'month'
    and active and visible and price_cents > 0
    and nullif(btrim(stripe_price_id), '') is not null;
  return new;
end
$$;

CREATE FUNCTION billing.reconcile_pro_legacy_price_amounts() RETURNS void
    LANGUAGE plpgsql
    AS $_$
declare
  active_cycles integer; configured_cycles integer; distinct_price_ids integer;
  normalized_week_id text; normalized_month_id text; normalized_year_id text;
  legacy_month_id text; legacy_year_id text; cutover_complete boolean;
begin
  select count(*)::integer,
    count(*) filter (where visible and currency = 'usd'
      and nullif(btrim(stripe_price_id), '') is not null and (
        (interval='week' and price_cents=700) or
        (interval='month' and price_cents=1700) or
        (interval='year' and price_cents=7900)))::integer,
    count(distinct nullif(btrim(stripe_price_id), ''))::integer,
    max(nullif(btrim(stripe_price_id), '')) filter (where interval='week'),
    max(nullif(btrim(stripe_price_id), '')) filter (where interval='month'),
    max(nullif(btrim(stripe_price_id), '')) filter (where interval='year')
  into active_cycles, configured_cycles, distinct_price_ids,
    normalized_week_id, normalized_month_id, normalized_year_id
  from billing.plan_prices
  where plan_id='pro' and price_book='standard'
    and interval in ('week','month','year') and active;

  if active_cycles = 0 then
    select exists (select 1 from billing.plan_price_cutovers where plan_id='pro')
      into cutover_complete;
    if cutover_complete then
      raise exception using errcode='23514',
        message='Cannot remove all normalized Standard Pro prices after cutover';
    end if;
    return;
  end if;
  if active_cycles <> 3 then
    raise exception using errcode='23514',
      message='Standard Pro cutover must activate week, month, and year in one transaction';
  end if;
  if configured_cycles <> 3 or distinct_price_ids <> 3 then
    raise exception using errcode='23514',
      message='Standard Pro cutover requires distinct configured USD prices at $7/week, $17/month, and $79/year';
  end if;

  if not exists (select 1 from billing.plans where id='pro')
     or not exists (select 1 from public.plan_catalog where id='pro') then
    raise exception using errcode='23514',
      message='Standard Pro cutover requires both legacy catalog rows';
  end if;

  select nullif(btrim(stripe_price_id), ''), nullif(btrim(stripe_price_id_annual), '')
  into legacy_month_id, legacy_year_id from billing.plans where id='pro';
  select exists (select 1 from billing.plan_price_cutovers where plan_id='pro')
    into cutover_complete;
  if not cutover_complete then
    if legacy_month_id is not null
       and legacy_month_id not in (normalized_week_id, normalized_month_id, normalized_year_id) then
      perform billing.remember_plan_price_alias(legacy_month_id, 'pro', 'month');
    end if;
    if legacy_year_id is not null
       and legacy_year_id not in (normalized_week_id, normalized_month_id, normalized_year_id) then
      perform billing.remember_plan_price_alias(legacy_year_id, 'pro', 'year');
    end if;
    insert into billing.plan_price_cutovers(plan_id) values ('pro')
    on conflict (plan_id) do nothing;
  end if;

  update billing.plans set price_cents=1700, price_cents_annual=7900,
    stripe_price_id=normalized_month_id, stripe_price_id_annual=normalized_year_id,
    updated_at=now()
  where id='pro' and (price_cents is distinct from 1700
    or price_cents_annual is distinct from 7900
    or stripe_price_id is distinct from normalized_month_id
    or stripe_price_id_annual is distinct from normalized_year_id);
  update public.plan_catalog set price_cents=1700, updated_at=now()
  where id='pro' and price_cents is distinct from 1700;
end
$_$;

CREATE FUNCTION billing.reconcile_pro_legacy_price_amounts_trigger() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  perform billing.reconcile_pro_legacy_price_amounts();
  return null;
end
$$;

CREATE FUNCTION billing.refresh_plan_compatibility_from_cycle() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
declare target_plan_id text; previous_plan_id text; affected_standard boolean;
begin
  affected_standard :=
    (tg_op <> 'DELETE' and new.price_book = 'standard') or
    (tg_op <> 'INSERT' and old.price_book = 'standard');
  if not affected_standard then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  if tg_op = 'DELETE' then target_plan_id := old.plan_id;
  else
    target_plan_id := new.plan_id;
    if tg_op = 'UPDATE' then previous_plan_id := old.plan_id; end if;
  end if;
  update billing.plans set updated_at = now()
  where id = target_plan_id or id = previous_plan_id;
  update public.plan_catalog set updated_at = now()
  where id = target_plan_id or id = previous_plan_id;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end
$$;

CREATE FUNCTION billing.remember_plan_price_alias(candidate_price_id text, candidate_plan_id text, candidate_interval text) RETURNS void
    LANGUAGE plpgsql
    AS $$
begin
  perform billing.remember_plan_price_alias_for_book(
    candidate_price_id, candidate_plan_id, candidate_interval, 'standard');
end
$$;

CREATE FUNCTION billing.remember_plan_price_alias_for_book(candidate_price_id text, candidate_plan_id text, candidate_interval text, candidate_price_book text) RETURNS void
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
    select 1 from billing.plans
    where (id <> candidate_plan_id or candidate_price_book <> 'standard')
      and (nullif(btrim(stripe_price_id), '') = alias_id
        or nullif(btrim(stripe_price_id_annual), '') = alias_id)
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

CREATE FUNCTION billing.subscription_items_bound_dunning_access() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
declare
  in_dunning boolean := lower(btrim(coalesce(new.status, ''))) in ('past_due', 'unpaid');
  was_dunning boolean := false;
begin
  if tg_op = 'UPDATE' then
    was_dunning := lower(btrim(coalesce(old.status, ''))) in ('past_due', 'unpaid');
  end if;
  if not in_dunning then
    new.past_due_since := null;
    return new;
  end if;
  if was_dunning
     and old.past_due_since is not null
     and new.stripe_subscription_id is not distinct from old.stripe_subscription_id then
    new.past_due_since := old.past_due_since;
  else
    new.past_due_since := now();
  end if;
  if new.current_period_end is not null then
    new.current_period_end := least(new.current_period_end, new.past_due_since + interval '14 days');
  end if;
  return new;
end;
$$;

CREATE FUNCTION billing.validate_access_price_book() RETURNS trigger
    LANGUAGE plpgsql
    AS $_$
declare active_cycles integer; configured_cycles integer; distinct_ids integer;
begin
  select count(*) filter (where active)::integer,
    count(*) filter (where active and visible and currency='usd' and trial_days=0
      and stripe_price_id ~ '^price_[A-Za-z0-9_]+$' and (
        (interval='week' and price_cents=200) or
        (interval='month' and price_cents=600) or
        (interval='year' and price_cents=3000)))::integer,
    count(distinct nullif(btrim(stripe_price_id), '')) filter (where active)::integer
  into active_cycles, configured_cycles, distinct_ids
  from billing.plan_prices
  where plan_id='pro' and price_book='access'
    and interval in ('week','month','year');

  if active_cycles = 0 then return null; end if;
  if active_cycles <> 3 or configured_cycles <> 3 or distinct_ids <> 3 then
    raise exception using errcode='23514',
      message='Regional Access must activate atomically with distinct configured USD prices at $2/week, $6/month, and $30/year and no trial';
  end if;
  if exists (
    select 1 from billing.plan_price_aliases a
    join billing.plan_prices p on p.stripe_price_id=a.stripe_price_id
    where p.plan_id='pro' and p.price_book='access' and p.active
      and (a.plan_id, a.price_book, a.interval) <> (p.plan_id, p.price_book, p.interval)
  ) then
    raise exception using errcode='23514',
      message='Regional Access Stripe Price IDs collide with historical aliases';
  end if;
  if exists (
    select 1 from billing.offers o
    join billing.plan_prices p on p.stripe_price_id=o.stripe_price_id
    where p.plan_id='pro' and p.price_book='access' and p.active
  ) then
    raise exception using errcode='23514',
      message='Regional Access Stripe Price IDs collide with billing offers';
  end if;
  return null;
end
$_$;

CREATE FUNCTION billing.validate_access_price_book_state() RETURNS void
    LANGUAGE plpgsql
    AS $_$
declare active_cycles integer; configured_cycles integer; distinct_ids integer;
begin
  select count(*) filter (where active)::integer,
    count(*) filter (where active and visible and currency='usd' and trial_days=0
      and stripe_price_id ~ '^price_[A-Za-z0-9_]+$' and (
        (interval='week' and price_cents=200) or
        (interval='month' and price_cents=600) or
        (interval='year' and price_cents=3000)))::integer,
    count(distinct nullif(btrim(stripe_price_id), '')) filter (where active)::integer
  into active_cycles, configured_cycles, distinct_ids
  from billing.plan_prices
  where plan_id='pro' and price_book='access'
    and interval in ('week','month','year');

  if active_cycles = 0 then return; end if;
  if active_cycles <> 3 or configured_cycles <> 3 or distinct_ids <> 3 then
    raise exception using errcode='23514',
      message='Regional Access must activate atomically with distinct configured USD prices at $2/week, $6/month, and $30/year and no trial';
  end if;
  if exists (
    select 1 from billing.plan_price_aliases a
    join billing.plan_prices p on p.stripe_price_id=a.stripe_price_id
    where p.plan_id='pro' and p.price_book='access' and p.active
      and (a.plan_id, a.price_book, a.interval) <> (p.plan_id, p.price_book, p.interval)
  ) then
    raise exception using errcode='23514',
      message='Regional Access Stripe Price IDs collide with historical aliases';
  end if;
  if exists (
    select 1 from billing.offers o
    join billing.plan_prices p on p.stripe_price_id=o.stripe_price_id
    where p.plan_id='pro' and p.price_book='access' and p.active
  ) then
    raise exception using errcode='23514',
      message='Regional Access Stripe Price IDs collide with billing offers';
  end if;
end
$_$;

CREATE FUNCTION billing.validate_access_price_book_trigger() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  perform billing.validate_access_price_book_state();
  return null;
end
$$;

CREATE FUNCTION billing.validate_stripe_price_catalog_collision() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if exists (
    select 1 from billing.plan_prices p
    join billing.offers o on nullif(btrim(p.stripe_price_id),'')=nullif(btrim(o.stripe_price_id),'')
  ) or exists (
    select 1 from billing.plan_price_aliases a
    join billing.offers o on a.stripe_price_id=nullif(btrim(o.stripe_price_id),'')
  ) or exists (
    select 1 from billing.plan_prices p
    join billing.plan_price_aliases a on a.stripe_price_id=nullif(btrim(p.stripe_price_id),'')
    where p.active
      and (p.plan_id, p.price_book, p.interval) <> (a.plan_id, a.price_book, a.interval)
  ) then
    raise exception using errcode='23514',
      message='Stripe Price ID cannot be shared by offers or reused across plan markets or cycles';
  end if;
  return null;
end
$$;

CREATE CONSTRAINT TRIGGER validate_offer_price_catalog_collision AFTER INSERT OR UPDATE ON billing.offers DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION billing.validate_stripe_price_catalog_collision();

CREATE CONSTRAINT TRIGGER validate_plan_price_alias_catalog_collision AFTER INSERT OR UPDATE ON billing.plan_price_aliases DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION billing.validate_stripe_price_catalog_collision();

CREATE TRIGGER archive_displaced_plan_price_delete BEFORE DELETE ON billing.plan_prices FOR EACH ROW EXECUTE FUNCTION billing.archive_displaced_plan_price_trigger();

CREATE TRIGGER archive_displaced_plan_price_update BEFORE UPDATE OF plan_id, "interval", price_book, stripe_price_id, active ON billing.plan_prices FOR EACH ROW EXECUTE FUNCTION billing.archive_displaced_plan_price_trigger();

CREATE CONSTRAINT TRIGGER reconcile_pro_legacy_price_amounts_delete AFTER DELETE ON billing.plan_prices DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN ((old.plan_id = 'pro'::text)) EXECUTE FUNCTION billing.reconcile_pro_legacy_price_amounts_trigger();

CREATE CONSTRAINT TRIGGER reconcile_pro_legacy_price_amounts_insert AFTER INSERT ON billing.plan_prices DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN ((new.plan_id = 'pro'::text)) EXECUTE FUNCTION billing.reconcile_pro_legacy_price_amounts_trigger();

CREATE CONSTRAINT TRIGGER reconcile_pro_legacy_price_amounts_update AFTER UPDATE OF plan_id, "interval", price_cents, currency, stripe_price_id, trial_days, visible, active ON billing.plan_prices DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (((old.plan_id = 'pro'::text) OR (new.plan_id = 'pro'::text))) EXECUTE FUNCTION billing.reconcile_pro_legacy_price_amounts_trigger();

CREATE TRIGGER refresh_plan_compatibility_from_cycle AFTER INSERT OR DELETE OR UPDATE ON billing.plan_prices FOR EACH ROW EXECUTE FUNCTION billing.refresh_plan_compatibility_from_cycle();

CREATE CONSTRAINT TRIGGER validate_access_price_book_delete AFTER DELETE ON billing.plan_prices DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN ((old.price_book = 'access'::text)) EXECUTE FUNCTION billing.validate_access_price_book_trigger();

CREATE CONSTRAINT TRIGGER validate_access_price_book_insert AFTER INSERT ON billing.plan_prices DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN ((new.price_book = 'access'::text)) EXECUTE FUNCTION billing.validate_access_price_book_trigger();

CREATE CONSTRAINT TRIGGER validate_access_price_book_update AFTER UPDATE OF plan_id, price_book, "interval", price_cents, currency, stripe_price_id, trial_days, visible, active ON billing.plan_prices DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (((old.price_book = 'access'::text) OR (new.price_book = 'access'::text))) EXECUTE FUNCTION billing.validate_access_price_book_trigger();

CREATE CONSTRAINT TRIGGER validate_plan_price_catalog_collision AFTER INSERT OR UPDATE ON billing.plan_prices DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION billing.validate_stripe_price_catalog_collision();

CREATE TRIGGER project_plan_compatibility_columns BEFORE INSERT OR UPDATE ON billing.plans FOR EACH ROW EXECUTE FUNCTION billing.project_plan_compatibility_columns();

CREATE CONSTRAINT TRIGGER reconcile_pro_legacy_plan_columns AFTER UPDATE OF price_cents, price_cents_annual, stripe_price_id, stripe_price_id_annual ON billing.plans DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN ((new.id = 'pro'::text)) EXECUTE FUNCTION billing.reconcile_pro_legacy_price_amounts_trigger();

CREATE TRIGGER subscription_items_bound_dunning_access BEFORE INSERT OR UPDATE OF status, current_period_end, stripe_subscription_id ON billing.subscription_items FOR EACH ROW EXECUTE FUNCTION billing.subscription_items_bound_dunning_access();

CREATE TRIGGER project_public_plan_catalog_price BEFORE INSERT OR UPDATE ON public.plan_catalog FOR EACH ROW EXECUTE FUNCTION billing.project_public_plan_catalog_price();

CREATE CONSTRAINT TRIGGER reconcile_pro_public_catalog_delete AFTER DELETE ON public.plan_catalog DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN ((old.id = 'pro'::text)) EXECUTE FUNCTION billing.reconcile_pro_legacy_price_amounts_trigger();

CREATE CONSTRAINT TRIGGER reconcile_pro_public_catalog_update AFTER UPDATE OF id, price_cents ON public.plan_catalog DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (((old.id = 'pro'::text) OR (new.id = 'pro'::text))) EXECUTE FUNCTION billing.reconcile_pro_legacy_price_amounts_trigger();

COMMENT ON COLUMN billing.grants.operation_ref IS 'Idempotency ref for the admin request that created this grant (admin-grant-op:<actor>:<key hash>). Null for grants created without an Idempotency-Key.';

COMMENT ON COLUMN billing.plan_prices.price_book IS 'standard is the US/Europe/default market; access is trusted-edge Regional Access pricing for Learn Pro.';

COMMENT ON COLUMN billing.plan_prices.trial_days IS 'Per-cycle trial length. Standard Pro month and year are 7; week and Access stay 0. Checkout hands Stripe trial_period_days only when this is positive.';

COMMENT ON COLUMN billing.plans.stripe_price_id IS 'Compatibility mirror and historical lookup field. New checkout resolves only exact active billing.plan_prices rows.';

COMMENT ON COLUMN billing.plans.stripe_price_id_annual IS 'Compatibility mirror and historical lookup field. New checkout resolves only exact active billing.plan_prices rows.';

COMMENT ON COLUMN billing.subscription_items.past_due_since IS 'When this add-on item entered past_due/unpaid; current_period_end is capped at 14 days after it while that lasts. NULL otherwise.';

COMMENT ON FUNCTION billing.reconcile_pro_legacy_price_amounts() IS 'Validates the atomic Standard Pro week/month/year cutover, archives grandfathered Stripe IDs, and mirrors normalized month/year values into legacy checkout columns. Trial lengths are catalog policy and deliberately not validated here.';

COMMENT ON FUNCTION billing.remember_plan_price_alias(candidate_price_id text, candidate_plan_id text, candidate_interval text) IS 'Stores a historical Stripe Price ID for reverse lookup while rejecting cross-catalog collisions.';

COMMENT ON TABLE billing.plan_price_aliases IS 'Historical Stripe Price IDs retained for webhook/subscription reverse lookup after a plan is repriced; never used for new checkout.';

COMMENT ON TABLE billing.plan_price_cutovers IS 'Marks plans whose legacy checkout columns were aligned to authoritative normalized prices; those plans may not fall back to a partial or empty normalized catalog.';

COMMENT ON TABLE billing.plan_prices IS 'One row per purchasable billing cycle. Absence of a row means the plan does not sell that cycle; never fall back to another interval.';

COMMENT ON TABLE billing.price_book_countries IS 'Annually reviewed ISO-2 eligibility snapshot; never populated from a live runtime dependency.';

COMMENT ON TABLE billing.promo_codes IS 'Operator-minted trial codes: a plan Checkout carrying one starts on a Stripe trial of trial_days, card required.';

COMMENT ON TABLE billing.promo_redemptions IS 'One row per Checkout Session that carried a promo code: started -> trialing -> converted | canceled.';


-- Unified Stripe Webhook Events Ledger (replaces public.stripe_webhook_events & kernel.erp_stripe_webhook_events)
CREATE TABLE billing.stripe_webhook_events (
  id text NOT NULL DEFAULT gen_random_uuid()::text,
  event_id text PRIMARY KEY,
  source text NOT NULL DEFAULT 'pad' CHECK (source IN ('pad', 'erp')),
  tenant_id uuid NOT NULL DEFAULT kernel.system_tenant_id() REFERENCES kernel.tenants(id),
  event_type text NOT NULL DEFAULT '',
  api_version text,
  processed boolean NOT NULL DEFAULT false,
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz DEFAULT now(),
  payload jsonb DEFAULT '{}'::jsonb,
  status text,
  error text,
  claim_token text,
  dismissed_at timestamptz,
  dismissed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL
);

CREATE INDEX idx_billing_stripe_webhook_events_source_status
  ON billing.stripe_webhook_events (source, status, processed_at DESC);
CREATE INDEX idx_billing_stripe_webhook_events_tenant
  ON billing.stripe_webhook_events (tenant_id, received_at DESC);
CREATE INDEX idx_billing_stripe_webhook_events_failed
  ON billing.stripe_webhook_events (processed_at DESC)
  WHERE status = 'failed' AND dismissed_at IS NULL;

ALTER TABLE billing.stripe_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing.stripe_webhook_events FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON billing.stripe_webhook_events
  USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

-- Promoted billing transactional tables (moved from public.billing_* into billing.*)
CREATE TABLE billing.checkout_starts (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  tenant_id uuid NOT NULL DEFAULT kernel.system_tenant_id() REFERENCES kernel.tenants(id),
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  plan_id text NOT NULL CHECK (length(plan_id) <= 40),
  "interval" text NOT NULL DEFAULT '' CHECK (length("interval") <= 16),
  price_book text NOT NULL DEFAULT 'standard' CHECK (length(price_book) <= 16),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_billing_checkout_starts_profile ON billing.checkout_starts (profile_id, created_at DESC);
CREATE INDEX idx_billing_checkout_starts_created ON billing.checkout_starts (created_at DESC);

ALTER TABLE billing.checkout_starts ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing.checkout_starts FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON billing.checkout_starts
  USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE TABLE billing.refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL DEFAULT kernel.system_tenant_id() REFERENCES kernel.tenants(id),
  profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  stripe_charge_id text NOT NULL DEFAULT '' CHECK (length(stripe_charge_id) <= 120),
  stripe_refund_id text NOT NULL UNIQUE CHECK (length(stripe_refund_id) <= 120),
  stripe_customer_id text NOT NULL DEFAULT '' CHECK (length(stripe_customer_id) <= 120),
  amount_cents integer NOT NULL CHECK (amount_cents >= 0),
  currency text NOT NULL DEFAULT 'usd' CHECK (length(currency) <= 10),
  reason text NOT NULL DEFAULT '' CHECK (length(reason) <= 40),
  note text NOT NULL DEFAULT '' CHECK (length(note) <= 1000),
  status text NOT NULL DEFAULT 'pending' CHECK (length(status) <= 40),
  actor_profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_email text NOT NULL DEFAULT '' CHECK (length(actor_email) <= 200),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_billing_refunds_profile ON billing.refunds (profile_id, created_at DESC) WHERE profile_id IS NOT NULL;
CREATE INDEX idx_billing_refunds_created ON billing.refunds (created_at DESC);
CREATE INDEX idx_billing_refunds_charge ON billing.refunds (stripe_charge_id) WHERE stripe_charge_id <> '';

ALTER TABLE billing.refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing.refunds FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON billing.refunds
  USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

CREATE TABLE billing.subscription_events (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  tenant_id uuid NOT NULL DEFAULT kernel.system_tenant_id() REFERENCES kernel.tenants(id),
  profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  status text NOT NULL CHECK (length(status) <= 40),
  previous_status text NOT NULL DEFAULT '' CHECK (length(previous_status) <= 40),
  plan_id text NOT NULL DEFAULT '' CHECK (length(plan_id) <= 40),
  previous_plan text NOT NULL DEFAULT '' CHECK (length(previous_plan) <= 40),
  stripe_subscription_id text NOT NULL DEFAULT '' CHECK (length(stripe_subscription_id) <= 120),
  created_at timestamptz NOT NULL DEFAULT now(),
  cancel_reason text NOT NULL DEFAULT '' CHECK (length(cancel_reason) <= 40),
  cancel_note text NOT NULL DEFAULT '' CHECK (length(cancel_note) <= 500),
  save_offer text NOT NULL DEFAULT '' CHECK (length(save_offer) <= 40)
);

CREATE INDEX idx_billing_subscription_events_profile ON billing.subscription_events (profile_id, created_at DESC) WHERE profile_id IS NOT NULL;
CREATE INDEX idx_billing_subscription_events_created ON billing.subscription_events (created_at DESC);
CREATE INDEX idx_billing_subscription_events_status ON billing.subscription_events (status, created_at DESC);

ALTER TABLE billing.subscription_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing.subscription_events FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON billing.subscription_events
  USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

-- Unified Enterprise Revenue Ledger View (Pad Stripe postings + ERP Stripe SaaS invoices)
CREATE OR REPLACE VIEW billing.unified_revenue_ledger AS
SELECT
  'pad_stripe'::text AS source,
  p.stripe_object_id AS external_id,
  p.kind AS entry_kind,
  COALESCE(p.erp_tenant_id, kernel.system_tenant_id()) AS tenant_id,
  CASE WHEN p.kind = 'refund' THEN -p.amount_minor ELSE p.amount_minor END AS amount_minor,
  lower(p.currency) AS currency,
  p.erp_invoice_id,
  p.erp_invoice_number,
  CASE WHEN p.posted_at IS NOT NULL THEN 'posted' ELSE 'pending' END AS status,
  p.occurred_at,
  p.posted_at
FROM billing.erp_revenue_postings p
UNION ALL
SELECT
  'erp_saas'::text AS source,
  si.stripe_invoice_id AS external_id,
  'subscription_invoice'::text AS entry_kind,
  si.tenant_id,
  si.amount_paid::bigint AS amount_minor,
  lower(COALESCE(si.currency, 'usd')) AS currency,
  si.id AS erp_invoice_id,
  COALESCE(si.stripe_invoice_id, si.id) AS erp_invoice_number,
  COALESCE(si.status, 'draft') AS status,
  COALESCE(si.paid_at, si.created_at) AS occurred_at,
  si.paid_at AS posted_at
FROM kernel.stripe_invoices si;
