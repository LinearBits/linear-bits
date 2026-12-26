-- Migration: identity/20261226005300_identity_owner_policy_revoke.sql
-- Restrict mutations on identity.platform_owner_policy to the schema-owning
-- migration role so neither the runtime nor bypass role can alter the
-- single-owner PLATFORM_ADMIN_EMAIL policy table, even if future bulk DML
-- grants run on schema identity.

-- allow-destructive: privilege revocation only (REVOKE TRUNCATE), no data is dropped or truncated
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE identity.platform_owner_policy FROM PUBLIC;

CREATE OR REPLACE FUNCTION identity.enforce_owner_policy_write_role() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'identity', 'pg_temp'
    AS $$
BEGIN
    IF NOT pg_has_role(current_user, (SELECT relowner FROM pg_class WHERE oid = TG_RELID), 'USAGE') THEN
        RAISE EXCEPTION 'platform_owner_policy may only be changed by the schema owner'
            USING ERRCODE = 'insufficient_privilege';
    END IF;
    RETURN NULL;
END
$$;

DROP TRIGGER IF EXISTS trg_owner_write_only ON identity.platform_owner_policy;
CREATE TRIGGER trg_owner_write_only
    BEFORE INSERT OR UPDATE OR DELETE OR TRUNCATE ON identity.platform_owner_policy
    FOR EACH STATEMENT
    EXECUTE FUNCTION identity.enforce_owner_policy_write_role();
