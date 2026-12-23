-- Migration: 20261223170100_erp_approval_stand_ins.sql
--
-- An approver on leave left every request that waited for them waiting until its
-- time limit sent it on, or for good when the stage had none.
--
-- approval_stand_ins: who decides for whom, from one day to another. record_types
-- empty covers every kind of request. A stand-in handed back early keeps its row
-- (ended_at), because the decisions made under it name it.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS approval_stand_ins (
    id             text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id      uuid NOT NULL,
    company_id     text NOT NULL,
    approver_id    text NOT NULL,
    stand_in_id    text NOT NULL,
    starts_on      date NOT NULL,
    ends_on        date NOT NULL,
    record_types   text[] NOT NULL DEFAULT '{}',
    created_by_id  text NOT NULL,
    ended_at       timestamptz,
    ended_by_id    text,
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT approval_stand_ins_people_check CHECK (approver_id <> stand_in_id),
    CONSTRAINT approval_stand_ins_days_check CHECK (ends_on >= starts_on),
    CONSTRAINT approval_stand_ins_ended_check CHECK ((ended_at IS NULL) = (ended_by_id IS NULL)),
    CONSTRAINT approval_stand_ins_company_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id),
    CONSTRAINT approval_stand_ins_approver_fkey FOREIGN KEY (tenant_id, approver_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT approval_stand_ins_stand_in_fkey FOREIGN KEY (tenant_id, stand_in_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS approval_stand_ins_company_idx ON approval_stand_ins (tenant_id, company_id, ends_on DESC);
CREATE INDEX IF NOT EXISTS approval_stand_ins_approver_idx ON approval_stand_ins (tenant_id, approver_id);
CREATE INDEX IF NOT EXISTS approval_stand_ins_stand_in_idx ON approval_stand_ins (tenant_id, stand_in_id);

ALTER TABLE approval_stand_ins ENABLE ROW LEVEL SECURITY;
ALTER TABLE approval_stand_ins FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON approval_stand_ins;
CREATE POLICY tenant_isolation ON approval_stand_ins
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
