-- Migration: 20261222210100_erp_http_idempotency_keys.sql
--
-- The ERP answers a repeated write that carries an Idempotency-Key header with
-- its first result. Without Redis those results lived in the memory of one
-- process, so a restart or a second replica forgot them and ran the write again.
-- They are kept here for a day instead.
--
-- `value` is the stored response, which can name people and amounts, so a
-- workspace reads only its own rows. A call made before a workspace is chosen
-- (accepting an invitation, for example) stores a row without a tenant that only
-- a session without a tenant reaches. There is no key to tenants: the rows
-- expire within a day and the retention job deletes them.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS http_idempotency_keys (
    key        text PRIMARY KEY,
    tenant_id  uuid,
    value      bytea NOT NULL,
    expires_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS http_idempotency_keys_expires_at_idx ON http_idempotency_keys (expires_at);

ALTER TABLE http_idempotency_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE http_idempotency_keys FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON http_idempotency_keys;
CREATE POLICY tenant_isolation ON http_idempotency_keys
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

DROP POLICY IF EXISTS no_tenant_session ON http_idempotency_keys;
CREATE POLICY no_tenant_session ON http_idempotency_keys
    USING (tenant_id IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL);
