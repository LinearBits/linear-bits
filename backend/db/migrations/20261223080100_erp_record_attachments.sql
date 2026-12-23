-- Migration: 20261223080100_erp_record_attachments.sql
--
-- Files kept with a business record: a receipt on an expense, a supplier's bill,
-- a contract, a photo on a ticket. The bytes are in the file storage under a
-- key the public file route never serves; a file is read only through the API,
-- which checks that the caller may see the record it is on.
--
-- entity_type and entity_id name the record. They hold no foreign key, because
-- the record may be of any type; every read goes through the record first, so a
-- file of a record that is gone is not reachable.
--
-- kind says what the file is to the record. 'issued' is the copy of a document
-- as the server issued it: nobody removes it, and there is one per record.
--
-- A removed file stays as a row (who removed it, when and why) and its bytes are
-- deleted 30 days later (purged_at).
--
-- upload_key is the Idempotency-Key of the upload, so a retried upload is one file.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS record_attachments (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    entity_type text NOT NULL,
    entity_id text NOT NULL,
    kind text DEFAULT 'file' NOT NULL,
    storage_key text NOT NULL,
    file_name text NOT NULL,
    content_type text NOT NULL,
    size_bytes bigint NOT NULL,
    sha256 text NOT NULL,
    upload_key text,
    uploaded_by_id text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    removed_at timestamptz,
    removed_by_id text,
    removal_reason text,
    purged_at timestamptz,
    CONSTRAINT record_attachments_kind_check CHECK (kind IN ('file', 'receipt', 'issued')),
    CONSTRAINT record_attachments_size_check CHECK (size_bytes > 0),
    CONSTRAINT record_attachments_purged_check CHECK (purged_at IS NULL OR removed_at IS NOT NULL),
    CONSTRAINT record_attachments_storage_key_key UNIQUE (storage_key),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS record_attachments_record_idx
    ON record_attachments (tenant_id, company_id, entity_type, entity_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS record_attachments_upload_key_uidx
    ON record_attachments (tenant_id, company_id, upload_key) WHERE upload_key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS record_attachments_issued_uidx
    ON record_attachments (tenant_id, company_id, entity_type, entity_id) WHERE kind = 'issued';
CREATE INDEX IF NOT EXISTS record_attachments_to_purge_idx
    ON record_attachments (removed_at) WHERE removed_at IS NOT NULL AND purged_at IS NULL;

ALTER TABLE record_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE record_attachments FORCE ROW LEVEL SECURITY;
DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'record_attachments' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON record_attachments
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
    END IF;
END
$erp$;
