-- Migration: 20261221024308_platform_billing_company_hardening.sql
-- Harden billing.company_accounts constraints using expand-safe NOT VALID +
-- VALIDATE CONSTRAINT, ensure project_company_member_access handles profile_id
-- updates (updating both OLD and NEW profiles), and pin search_path on the
-- trigger functions.

DO $$
BEGIN
    IF to_regclass('billing.company_accounts') IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conname = 'company_accounts_currency_check'
              AND conrelid = 'billing.company_accounts'::regclass
        ) THEN
            ALTER TABLE billing.company_accounts
                ADD CONSTRAINT company_accounts_currency_check
                CHECK (currency IS NULL OR currency ~ '^[a-z]{3}$') NOT VALID;
            ALTER TABLE billing.company_accounts
                VALIDATE CONSTRAINT company_accounts_currency_check;
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conname = 'company_accounts_unit_cents_check'
              AND conrelid = 'billing.company_accounts'::regclass
        ) THEN
            ALTER TABLE billing.company_accounts
                ADD CONSTRAINT company_accounts_unit_cents_check
                CHECK (unit_cents IS NULL OR unit_cents > 0) NOT VALID;
            ALTER TABLE billing.company_accounts
                VALIDATE CONSTRAINT company_accounts_unit_cents_check;
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conname = 'company_accounts_subscription_status_check'
              AND conrelid = 'billing.company_accounts'::regclass
        ) THEN
            ALTER TABLE billing.company_accounts
                ADD CONSTRAINT company_accounts_subscription_status_check
                CHECK (subscription_status ~ '^[a-z_]{1,40}$') NOT VALID;
            ALTER TABLE billing.company_accounts
                VALIDATE CONSTRAINT company_accounts_subscription_status_check;
        END IF;
    END IF;
END
$$;

CREATE OR REPLACE FUNCTION billing.project_company_member_access() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'billing', 'public'
    AS $$
DECLARE
    subjects uuid[];
BEGIN
    IF tg_op = 'UPDATE' AND old.profile_id IS DISTINCT FROM new.profile_id THEN
        subjects := ARRAY[old.profile_id, new.profile_id];
    ELSIF tg_op = 'DELETE' THEN
        subjects := ARRAY[old.profile_id];
    ELSE
        subjects := ARRAY[new.profile_id];
    END IF;

    UPDATE public.profiles p
       SET company_access_until = (
           SELECT a.access_until
             FROM billing.company_members m
             JOIN billing.company_accounts a ON a.id = m.company_id
            WHERE m.profile_id = p.id
              AND m.has_seat
       )
     WHERE p.id = ANY(subjects)
       AND p.company_access_until IS DISTINCT FROM (
           SELECT a.access_until
             FROM billing.company_members m
             JOIN billing.company_accounts a ON a.id = m.company_id
            WHERE m.profile_id = p.id
              AND m.has_seat
       );
    RETURN NULL;
END
$$;

CREATE OR REPLACE FUNCTION billing.project_company_account_access() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'billing', 'public'
    AS $$
BEGIN
    UPDATE public.profiles p
       SET company_access_until = new.access_until
      FROM billing.company_members m
     WHERE m.company_id = new.id
       AND m.has_seat
       AND p.id = m.profile_id
       AND p.company_access_until IS DISTINCT FROM new.access_until;
    RETURN NULL;
END
$$;

DROP TRIGGER IF EXISTS project_company_member_access ON billing.company_members;
CREATE TRIGGER project_company_member_access
    AFTER INSERT OR DELETE OR UPDATE OF company_id, profile_id, has_seat ON billing.company_members
    FOR EACH ROW EXECUTE FUNCTION billing.project_company_member_access();
