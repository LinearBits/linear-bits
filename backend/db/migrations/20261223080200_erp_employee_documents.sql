-- Migration: 20261223080200_erp_employee_documents.sql
--
-- Papers an employer keeps for each employee and the dates they run out.
--
-- employee_documents is one identity card, permit, certificate or other paper
-- of an employee: its number, when it was issued and when it expires. Someone
-- other than the employee checks it against the paper (verified, or rejected
-- with a reason). The scan itself is a private file on the record
-- (record_attachments), so it is opened only by people who may open the row.
--
-- employment_contracts is one contract with an employee and its dates. The
-- signed copy is a private file on it in the same way.
--
-- staff_date_reminders is what was already announced: one row for each date
-- that comes up (a document, a contract, a probation period, a training
-- certificate) and each number of days before it, so a reminder is sent once.
-- A date that changes is announced again.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout (see docs/DATABASE.md).

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS employee_documents (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    employee_id text NOT NULL,
    doc_type text NOT NULL,
    title text,
    id_number text,
    issued_on date,
    expires_on date,
    status text DEFAULT 'pending' NOT NULL,
    notes text,
    verified_by_id text,
    verified_at timestamptz,
    rejection_reason text,
    created_by_id text,
    updated_by_id text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    deleted_at timestamptz,
    version bigint DEFAULT 1 NOT NULL,
    CONSTRAINT employee_documents_type_check CHECK (doc_type IN (
        'national_id', 'passport', 'residence_permit', 'work_permit', 'health_certificate',
        'driving_licence', 'qualification', 'insurance', 'other')),
    CONSTRAINT employee_documents_title_check CHECK (doc_type <> 'other' OR length(btrim(COALESCE(title, ''))) > 0),
    CONSTRAINT employee_documents_dates_check CHECK (issued_on IS NULL OR expires_on IS NULL OR expires_on >= issued_on),
    CONSTRAINT employee_documents_status_check CHECK (status IN ('pending', 'verified', 'rejected')),
    CONSTRAINT employee_documents_decision_check CHECK (
        (status = 'verified') = (verified_by_id IS NOT NULL AND verified_at IS NOT NULL)
        AND (status <> 'rejected' OR rejection_reason IS NOT NULL)
    ),
    CONSTRAINT employee_documents_owner_scope_key UNIQUE (tenant_id, company_id, id),
    CONSTRAINT employee_documents_employee_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id)
        REFERENCES employees (tenant_id, company_id, id),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS employee_documents_employee_idx
    ON employee_documents (tenant_id, company_id, employee_id, doc_type);
CREATE INDEX IF NOT EXISTS employee_documents_expires_idx
    ON employee_documents (tenant_id, company_id, expires_on) WHERE expires_on IS NOT NULL AND deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS employment_contracts (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    employee_id text NOT NULL,
    contract_type text DEFAULT 'permanent' NOT NULL,
    reference text,
    starts_on date NOT NULL,
    ends_on date,
    notice_days integer,
    notes text,
    created_by_id text,
    updated_by_id text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    deleted_at timestamptz,
    version bigint DEFAULT 1 NOT NULL,
    CONSTRAINT employment_contracts_type_check CHECK (contract_type IN (
        'permanent', 'fixed_term', 'part_time', 'seasonal', 'internship', 'freelance')),
    CONSTRAINT employment_contracts_dates_check CHECK (ends_on IS NULL OR ends_on >= starts_on),
    CONSTRAINT employment_contracts_term_check CHECK (contract_type <> 'fixed_term' OR ends_on IS NOT NULL),
    CONSTRAINT employment_contracts_notice_check CHECK (notice_days IS NULL OR notice_days BETWEEN 0 AND 730),
    CONSTRAINT employment_contracts_owner_scope_key UNIQUE (tenant_id, company_id, id),
    CONSTRAINT employment_contracts_employee_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id)
        REFERENCES employees (tenant_id, company_id, id),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS employment_contracts_employee_idx
    ON employment_contracts (tenant_id, company_id, employee_id, starts_on DESC);
CREATE INDEX IF NOT EXISTS employment_contracts_ends_idx
    ON employment_contracts (tenant_id, company_id, ends_on) WHERE ends_on IS NOT NULL AND deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS staff_date_reminders (
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    kind text NOT NULL,
    record_id text NOT NULL,
    due_on date NOT NULL,
    days_before integer NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT staff_date_reminders_pkey PRIMARY KEY (tenant_id, company_id, kind, record_id, due_on, days_before),
    CONSTRAINT staff_date_reminders_kind_check CHECK (kind IN ('document', 'contract', 'probation', 'training')),
    CONSTRAINT staff_date_reminders_days_check CHECK (days_before >= 0),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);

ALTER TABLE employee_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE employee_documents FORCE ROW LEVEL SECURITY;
ALTER TABLE employment_contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE employment_contracts FORCE ROW LEVEL SECURITY;
ALTER TABLE staff_date_reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_date_reminders FORCE ROW LEVEL SECURITY;

DO $erp$
DECLARE
    t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['employee_documents', 'employment_contracts', 'staff_date_reminders'] LOOP
        IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = t AND policyname = 'tenant_isolation') THEN
            EXECUTE format(
                'CREATE POLICY tenant_isolation ON %I USING (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid)', t);
        END IF;
    END LOOP;
END
$erp$;
