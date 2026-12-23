-- Migration: 20261223070200_erp_privacy_requests.sql
--
-- A customer or a former employee could not get a copy of their data, and the
-- business could not erase it. Consent was two yes/no columns on the customer
-- without a date or a source. This migration adds:
--
-- 1. privacy_requests: one row per person who asked for a copy or for erasure,
--    with the day an answer is due and what was done. names_kept_until is the
--    day the last document the law makes the business keep loses its name too;
--    finish_on is the next day on which something is left to do.
-- 2. privacy_settings: per company, what stands where a name was, how long
--    names stay on those documents, and how many days an answer may take.
-- 3. customer_consents: every yes or no a customer gave, when, and how it was
--    recorded. The two columns on customers stay the current answer. Rows are
--    never changed: a new answer is a new row.
-- 4. anonymized_at on customers and employees: the person was erased.
-- 5. redact_erased_person: clears the person's details from the copies other
--    records keep (audit log, revisions, outbox, webhook calls, notifications). The server's
--    roles cannot change the audit log, so it runs as the owner of the tables,
--    and only for an approved request to erase in the caller's own workspace.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $$
BEGIN
    ALTER TABLE customers ADD COLUMN IF NOT EXISTS anonymized_at timestamptz;
    ALTER TABLE employees ADD COLUMN IF NOT EXISTS anonymized_at timestamptz;
END
$$;

CREATE TABLE IF NOT EXISTS privacy_settings (
    tenant_id           uuid NOT NULL,
    company_id          text NOT NULL,
    customer_name       text NOT NULL DEFAULT 'Removed customer',
    employee_name       text NOT NULL DEFAULT 'Former employee',
    keep_names_years    integer NOT NULL DEFAULT 7,
    answer_days         integer NOT NULL DEFAULT 30,
    updated_by_id       text,
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, company_id),
    CONSTRAINT privacy_settings_names_check CHECK (btrim(customer_name) <> '' AND btrim(employee_name) <> ''),
    CONSTRAINT privacy_settings_years_check CHECK (keep_names_years BETWEEN 0 AND 30),
    CONSTRAINT privacy_settings_days_check CHECK (answer_days BETWEEN 1 AND 365),
    CONSTRAINT privacy_settings_company_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);

CREATE TABLE IF NOT EXISTS privacy_requests (
    id                text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id         uuid NOT NULL,
    company_id        text NOT NULL,
    person_kind       text NOT NULL,
    person_id         text NOT NULL,
    person_name       text NOT NULL,
    kind              text NOT NULL,
    status            text NOT NULL DEFAULT 'open',
    received_on       date NOT NULL,
    due_on            date NOT NULL,
    note              text,
    requested_by_id   text NOT NULL,
    decided_by_id     text,
    decided_at        timestamptz,
    decision_note     text,
    replacement_name  text,
    keep_names_years  integer,
    names_kept_until  date,
    finish_on         date,
    result            jsonb NOT NULL DEFAULT '{}'::jsonb,
    files_to_remove   text[] NOT NULL DEFAULT '{}',
    created_at        timestamptz NOT NULL DEFAULT now(),
    updated_at        timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT privacy_requests_person_check CHECK (person_kind IN ('customer', 'employee')),
    CONSTRAINT privacy_requests_kind_check CHECK (kind IN ('export', 'erase')),
    CONSTRAINT privacy_requests_status_check CHECK (status IN ('open', 'completed', 'refused')),
    CONSTRAINT privacy_requests_decided_check CHECK ((status = 'open') = (decided_at IS NULL) AND (status = 'open') = (decided_by_id IS NULL)),
    CONSTRAINT privacy_requests_refused_check CHECK (status <> 'refused' OR btrim(COALESCE(decision_note, '')) <> ''),
    CONSTRAINT privacy_requests_due_check CHECK (due_on >= received_on),
    CONSTRAINT privacy_requests_company_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS privacy_requests_company_idx ON privacy_requests (tenant_id, company_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS privacy_requests_one_open_uidx
    ON privacy_requests (tenant_id, company_id, person_kind, person_id, kind) WHERE status = 'open';
CREATE INDEX IF NOT EXISTS privacy_requests_person_idx ON privacy_requests (tenant_id, company_id, person_kind, person_id);
CREATE INDEX IF NOT EXISTS privacy_requests_finish_idx ON privacy_requests (finish_on) WHERE finish_on IS NOT NULL;

CREATE TABLE IF NOT EXISTS customer_consents (
    id              text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id       uuid NOT NULL,
    company_id      text NOT NULL,
    customer_id     text NOT NULL,
    kind            text NOT NULL,
    granted         boolean NOT NULL,
    source          text NOT NULL,
    recorded_by_id  text,
    recorded_at     timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT customer_consents_kind_check CHECK (kind IN ('marketing', 'data_processing')),
    CONSTRAINT customer_consents_source_check CHECK (source IN ('in_person', 'paper', 'phone', 'message', 'website', 'not_stated')),
    CONSTRAINT customer_consents_customer_fkey FOREIGN KEY (tenant_id, company_id, customer_id) REFERENCES customers (tenant_id, company_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS customer_consents_customer_idx ON customer_consents (tenant_id, company_id, customer_id, recorded_at DESC);

ALTER TABLE privacy_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE privacy_settings FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON privacy_settings;
CREATE POLICY tenant_isolation ON privacy_settings
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE privacy_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE privacy_requests FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON privacy_requests;
CREATE POLICY tenant_isolation ON privacy_requests
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE customer_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_consents FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON customer_consents;
CREATE POLICY tenant_isolation ON customer_consents
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

-- doc with the values of the named fields replaced, at any depth. An audit
-- change ({"field": "phone", "old_value": .., "new_value": ..}) loses its values
-- when it is about one of the fields.
CREATE OR REPLACE FUNCTION public.redact_json_fields(doc jsonb, fields text[]) RETURNS jsonb
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO 'pg_catalog', 'pg_temp'
AS $$
BEGIN
    IF jsonb_typeof(doc) = 'array' THEN
        RETURN COALESCE((SELECT jsonb_agg(public.redact_json_fields(item, fields) ORDER BY n)
                           FROM jsonb_array_elements(doc) WITH ORDINALITY AS a(item, n)), '[]'::jsonb);
    END IF;
    IF jsonb_typeof(doc) <> 'object' THEN
        RETURN doc;
    END IF;
    IF doc ->> 'field' = ANY (fields) THEN
        RETURN (doc - ARRAY['old_value', 'new_value']) || '{"old_value": "[removed]", "new_value": "[removed]"}'::jsonb;
    END IF;
    RETURN COALESCE((
        SELECT jsonb_object_agg(key, CASE
                   WHEN value = 'null'::jsonb OR value = '""'::jsonb THEN value
                   WHEN key = ANY (fields) THEN '"[removed]"'::jsonb
                   ELSE public.redact_json_fields(value, fields) END)
          FROM jsonb_each(doc)), '{}'::jsonb);
END
$$;

-- request is a completed request to erase of the caller's workspace. row_ids are
-- the person and every record that named them, fields the columns that were
-- cleared there, names how the person was called, accounts their sign-in
-- accounts.
CREATE OR REPLACE FUNCTION public.redact_erased_person(request text, row_ids text[], fields text[], names text[], accounts text[])
    RETURNS bigint
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'kernel', 'commerce', 'supply', 'finance', 'people', 'crm_ops', 'analytics', 'automation', 'pg_temp'
AS $$
DECLARE
    workspace uuid := NULLIF(current_setting('app.tenant_id', true), '')::uuid;
    log regclass;
    changed bigint;
    total bigint := 0;
BEGIN
    PERFORM 1 FROM privacy_requests r
      WHERE r.id = request AND r.tenant_id = workspace AND r.kind = 'erase' AND r.status = 'completed'
        AND r.person_id = ANY (row_ids);
    IF NOT FOUND THEN
        RAISE EXCEPTION 'there is no approved request to erase this person' USING ERRCODE = 'insufficient_privilege';
    END IF;

    FOREACH log IN ARRAY ARRAY[to_regclass('audit_logs'), to_regclass('audit_logs_archive')] LOOP
        CONTINUE WHEN log IS NULL;
        EXECUTE format($sql$
            UPDATE %s SET metadata = public.redact_json_fields(metadata, $3),
                   changes = public.redact_json_fields(changes, $3),
                   before_json = public.redact_json_fields(before_json, $3),
                   after_json = public.redact_json_fields(after_json, $3),
                   entity_name = CASE WHEN entity_name = ANY ($4) THEN '[removed]' ELSE entity_name END
             WHERE tenant_id = $1 AND entity_id = ANY ($2)
               AND (metadata <> '{}'::jsonb OR changes NOT IN ('{}'::jsonb, '[]'::jsonb)
                    OR before_json IS NOT NULL OR after_json IS NOT NULL OR entity_name = ANY ($4))$sql$, log)
        USING workspace, row_ids, fields, names;
        GET DIAGNOSTICS changed = ROW_COUNT;
        total := total + changed;
        CONTINUE WHEN COALESCE(cardinality(accounts), 0) = 0;
        EXECUTE format($sql$
            UPDATE %s SET actor_email = NULL, user_email = NULL, user_name = NULL, ip_address = NULL, user_agent = NULL
             WHERE tenant_id = $1 AND (user_id = ANY ($2) OR actor_id = ANY ($2))
               AND (actor_email IS NOT NULL OR user_email IS NOT NULL OR user_name IS NOT NULL
                    OR ip_address IS NOT NULL OR user_agent IS NOT NULL)$sql$, log)
        USING workspace, accounts;
        GET DIAGNOSTICS changed = ROW_COUNT;
        total := total + changed;
    END LOOP;

    UPDATE entity_revisions SET previous_data = public.redact_json_fields(previous_data, fields),
           new_data = public.redact_json_fields(new_data, fields)
     WHERE tenant_id = workspace AND entity_id = ANY (row_ids);
    GET DIAGNOSTICS changed = ROW_COUNT;
    total := total + changed;

    UPDATE event_outbox SET payload_json = public.redact_json_fields(payload_json, fields)
     WHERE tenant_id = workspace AND entity_id = ANY (row_ids);
    GET DIAGNOSTICS changed = ROW_COUNT;
    total := total + changed;

    UPDATE event_outbox_dead SET payload_json = public.redact_json_fields(payload_json, fields)
     WHERE tenant_id = workspace AND entity_id = ANY (row_ids);
    GET DIAGNOSTICS changed = ROW_COUNT;
    total := total + changed;

    UPDATE webhook_logs SET payload_snapshot = public.redact_json_fields(payload_snapshot, fields)
     WHERE tenant_id = workspace AND payload_snapshot ->> 'entity_id' = ANY (row_ids);
    GET DIAGNOSTICS changed = ROW_COUNT;
    total := total + changed;

    UPDATE webhook_delivery_queue SET payload = public.redact_json_fields(payload, fields)
     WHERE tenant_id = workspace AND payload ->> 'entity_id' = ANY (row_ids);
    GET DIAGNOSTICS changed = ROW_COUNT;
    total := total + changed;

    -- A closed account edits no workflow any more; the row holds its email.
    DELETE FROM workflow_collaborators WHERE tenant_id = workspace AND user_id = ANY (accounts);
    GET DIAGNOSTICS changed = ROW_COUNT;
    total := total + changed;

    -- A notice about the person is of no use any more; its text names them.
    DELETE FROM notifications WHERE tenant_id = workspace AND entity_id = ANY (row_ids);
    GET DIAGNOSTICS changed = ROW_COUNT;
    RETURN total + changed;
END
$$;

-- The runtime roles get EXECUTE from the server's boot grants.
REVOKE EXECUTE ON FUNCTION public.redact_erased_person(text, text[], text[], text[], text[]) FROM PUBLIC;
