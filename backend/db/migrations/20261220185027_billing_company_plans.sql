-- Migration: 20261220185027_billing_company_plans.sql
-- Created by `npm run new-migration -- billing_company_plans`
--
-- Enterprise plan: a company buys seats, and every seated member has Pro for as
-- long as the company pays.
--
-- A seat is a second source of Pro. It never writes the member's own plan_id,
-- subscription_status or Stripe ids: profiles.company_access_until is the only
-- column it touches, and the triggers below are its only writers.

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS company_access_until timestamptz;

COMMENT ON COLUMN public.profiles.company_access_until IS
    'End of the Pro access a company seat gives this member. Projected from billing.company_members and billing.company_accounts by trigger; never written directly.';

-- What a seat costs. The total stops rising at price_cap_seats: from there the
-- company pays for that many seats and may add any number of people.
CREATE TABLE IF NOT EXISTS billing.seat_prices (
    "interval" text PRIMARY KEY,
    unit_cents integer NOT NULL,
    currency text DEFAULT 'usd' NOT NULL,
    min_seats integer DEFAULT 2 NOT NULL,
    price_cap_seats integer DEFAULT 100 NOT NULL,
    stripe_price_id text,
    stripe_product_id text,
    active boolean DEFAULT false NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT seat_prices_interval_check CHECK ("interval" IN ('month', 'year')),
    CONSTRAINT seat_prices_unit_cents_check CHECK (unit_cents > 0),
    CONSTRAINT seat_prices_currency_check CHECK (currency ~ '^[a-z]{3}$'),
    CONSTRAINT seat_prices_seats_check CHECK (min_seats >= 1 AND min_seats <= price_cap_seats AND price_cap_seats <= 100000),
    CONSTRAINT seat_prices_active_stripe_price_check CHECK (NOT active OR NULLIF(btrim(stripe_price_id), '') IS NOT NULL)
);

INSERT INTO billing.seat_prices ("interval", unit_cents, currency, min_seats, price_cap_seats)
VALUES ('month', 1700, 'usd', 2, 100), ('year', 7900, 'usd', 2, 100)
ON CONFLICT ("interval") DO NOTHING;

CREATE TABLE IF NOT EXISTS billing.company_accounts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    billing_mode text DEFAULT 'stripe' NOT NULL,
    subscription_status text DEFAULT 'none' NOT NULL,
    billing_interval text,
    -- Seats paid for. At price_cap_seats or more, members are unlimited.
    seats integer DEFAULT 0 NOT NULL,
    -- The cap this company bought under; a later catalog edit does not move it.
    price_cap_seats integer DEFAULT 100 NOT NULL,
    unit_cents integer,
    currency text,
    stripe_customer_id text,
    stripe_subscription_id text,
    current_period_end timestamptz,
    cancel_at_period_end boolean DEFAULT false NOT NULL,
    past_due_since timestamptz,
    access_revoked_through timestamptz,
    access_until timestamptz,
    auto_join_domain text,
    synced_at timestamptz,
    -- Set when a re-read from Stripe failed, so one bad row cannot hold up the rest.
    reconcile_after timestamptz,
    created_by_profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT company_accounts_name_check CHECK (length(btrim(name)) BETWEEN 1 AND 120),
    CONSTRAINT company_accounts_billing_mode_check CHECK (billing_mode IN ('stripe', 'invoice')),
    CONSTRAINT company_accounts_billing_interval_check CHECK (billing_interval IS NULL OR billing_interval IN ('month', 'year')),
    CONSTRAINT company_accounts_seats_check CHECK (seats >= 0 AND price_cap_seats >= 1),
    CONSTRAINT company_accounts_auto_join_domain_check CHECK (auto_join_domain IS NULL OR auto_join_domain = lower(btrim(auto_join_domain)))
);

CREATE UNIQUE INDEX IF NOT EXISTS company_accounts_stripe_customer_idx
    ON billing.company_accounts (stripe_customer_id) WHERE stripe_customer_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS company_accounts_stripe_subscription_idx
    ON billing.company_accounts (stripe_subscription_id) WHERE stripe_subscription_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS company_accounts_auto_join_domain_idx
    ON billing.company_accounts (auto_join_domain) WHERE auto_join_domain IS NOT NULL;
CREATE INDEX IF NOT EXISTS company_accounts_created_by_idx
    ON billing.company_accounts (created_by_profile_id);

-- profile_id is the key: a person belongs to one company at a time.
CREATE TABLE IF NOT EXISTS billing.company_members (
    profile_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
    company_id uuid NOT NULL REFERENCES billing.company_accounts(id) ON DELETE CASCADE,
    role text DEFAULT 'member' NOT NULL,
    has_seat boolean DEFAULT true NOT NULL,
    joined_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT company_members_role_check CHECK (role IN ('owner', 'admin', 'member'))
);

CREATE INDEX IF NOT EXISTS company_members_company_idx
    ON billing.company_members (company_id, joined_at);
CREATE UNIQUE INDEX IF NOT EXISTS company_members_one_owner_idx
    ON billing.company_members (company_id) WHERE role = 'owner';

CREATE TABLE IF NOT EXISTS billing.company_invitations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id uuid NOT NULL REFERENCES billing.company_accounts(id) ON DELETE CASCADE,
    email text NOT NULL,
    role text DEFAULT 'member' NOT NULL,
    token_hash text NOT NULL,
    invited_by_profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    expires_at timestamptz NOT NULL,
    accepted_at timestamptz,
    accepted_by_profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    revoked_at timestamptz,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT company_invitations_email_check CHECK (email = lower(btrim(email)) AND length(email) BETWEEN 3 AND 320),
    CONSTRAINT company_invitations_role_check CHECK (role IN ('owner', 'admin', 'member'))
);

CREATE UNIQUE INDEX IF NOT EXISTS company_invitations_token_idx
    ON billing.company_invitations (token_hash);
CREATE UNIQUE INDEX IF NOT EXISTS company_invitations_open_idx
    ON billing.company_invitations (company_id, email) WHERE accepted_at IS NULL AND revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS company_invitations_company_idx
    ON billing.company_invitations (company_id);
CREATE INDEX IF NOT EXISTS company_invitations_open_email_idx
    ON billing.company_invitations (email) WHERE accepted_at IS NULL AND revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS company_invitations_invited_by_idx
    ON billing.company_invitations (invited_by_profile_id);
CREATE INDEX IF NOT EXISTS company_invitations_accepted_by_idx
    ON billing.company_invitations (accepted_by_profile_id);

-- People who left or were removed. Without it, joining by email domain would
-- put them straight back on their next visit. An invitation clears the entry.
CREATE TABLE IF NOT EXISTS billing.company_exclusions (
    company_id uuid NOT NULL REFERENCES billing.company_accounts(id) ON DELETE CASCADE,
    profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    PRIMARY KEY (company_id, profile_id)
);

CREATE INDEX IF NOT EXISTS company_exclusions_profile_idx
    ON billing.company_exclusions (profile_id);

CREATE OR REPLACE FUNCTION billing.project_company_member_access() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
declare
  subject uuid := case when tg_op = 'DELETE' then old.profile_id else new.profile_id end;
begin
  update public.profiles p
     set company_access_until = seat.access_until
    from (select (select a.access_until
                    from billing.company_members m
                    join billing.company_accounts a on a.id = m.company_id
                   where m.profile_id = subject and m.has_seat) as access_until) seat
   where p.id = subject
     and p.company_access_until is distinct from seat.access_until;
  return null;
end
$$;

CREATE OR REPLACE FUNCTION billing.project_company_account_access() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  update public.profiles p
     set company_access_until = new.access_until
    from billing.company_members m
   where m.company_id = new.id
     and m.has_seat
     and p.id = m.profile_id
     and p.company_access_until is distinct from new.access_until;
  return null;
end
$$;

DROP TRIGGER IF EXISTS project_company_member_access ON billing.company_members;
CREATE TRIGGER project_company_member_access
    AFTER INSERT OR DELETE OR UPDATE OF company_id, has_seat ON billing.company_members
    FOR EACH ROW EXECUTE FUNCTION billing.project_company_member_access();

DROP TRIGGER IF EXISTS project_company_account_access ON billing.company_accounts;
CREATE TRIGGER project_company_account_access
    AFTER UPDATE OF access_until ON billing.company_accounts
    FOR EACH ROW WHEN (old.access_until IS DISTINCT FROM new.access_until)
    EXECUTE FUNCTION billing.project_company_account_access();
