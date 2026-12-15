-- Migration: 20261204014132_erp_ml_schema.sql
-- Created by `npm run new-migration -- erp_ml_schema`
-- Canonical schema bootstrap for ERP ML predictions (migrated from linear-erp/backend/db/erp-ml-schema.sql).

CREATE SCHEMA IF NOT EXISTS ml;

CREATE TABLE IF NOT EXISTS ml.predictions (
    id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    task         text        NOT NULL,
    tenant_id    text,
    company_id   text,
    entity_type  text,
    entity_id    text,
    value        double precision,
    score        double precision,
    payload      jsonb,
    created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_ml_predictions_task
    ON ml.predictions (task, tenant_id, company_id, created_at DESC);

DO $$
DECLARE
    s text;
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ml_readonly') THEN
        FOREACH s IN ARRAY ARRAY['public', 'kernel', 'commerce', 'supply', 'finance', 'people', 'crm_ops', 'analytics', 'automation'] LOOP
            IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = s) THEN
                EXECUTE format('GRANT USAGE ON SCHEMA %I TO ml_readonly', s);
                EXECUTE format('GRANT SELECT ON ALL TABLES IN SCHEMA %I TO ml_readonly', s);
                EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I GRANT SELECT ON TABLES TO ml_readonly', s);
            END IF;
        END LOOP;
        EXECUTE 'ALTER SCHEMA ml OWNER TO ml_readonly';
        EXECUTE 'GRANT ALL ON SCHEMA ml TO ml_readonly';
        EXECUTE 'GRANT ALL ON ALL TABLES IN SCHEMA ml TO ml_readonly';
        EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA ml GRANT ALL ON TABLES TO ml_readonly';
    END IF;
END$$;
