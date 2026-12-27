-- Migration: erp/20261226230100_erp_pos_refund_job_claims.sql
-- A queued card refund is claimed before the payment service is asked, so that
-- two servers, or a server and a person, never run it at once, and one that
-- staff gave back by hand is ended for good. due_at is when the job is next
-- taken up by itself: for a running one the end of its claim, and empty once it
-- is over or was tried often enough.

ALTER TABLE erp.online_payment_refund_jobs
    ADD COLUMN IF NOT EXISTS due_at timestamp with time zone DEFAULT now();

ALTER TABLE erp.online_payment_refund_jobs
    DROP CONSTRAINT IF EXISTS online_payment_refund_jobs_status_check;
ALTER TABLE erp.online_payment_refund_jobs
    ADD CONSTRAINT online_payment_refund_jobs_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'running'::text, 'done'::text, 'failed'::text, 'cancelled'::text])));

DROP INDEX IF EXISTS erp.online_payment_refund_jobs_due_idx;
CREATE INDEX IF NOT EXISTS online_payment_refund_jobs_due_at_idx
    ON erp.online_payment_refund_jobs (due_at)
    WHERE (status = ANY (ARRAY['pending'::text, 'running'::text, 'failed'::text]));

-- The card refunds of returns that were made so far never reached the return's
-- payment. Taking them up again records them: a refund that was made is not
-- asked of the payment service a second time. The table's owner is held to row
-- security as well, so that is set aside for this one change.
ALTER TABLE ONLY erp.online_payment_refund_jobs NO FORCE ROW LEVEL SECURITY;
UPDATE erp.online_payment_refund_jobs
    SET status = 'failed'::text, attempts = 0, due_at = now()
    WHERE status = 'done'::text AND return_id IS NOT NULL;
ALTER TABLE ONLY erp.online_payment_refund_jobs FORCE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS online_payment_refund_jobs_return_idx
    ON erp.online_payment_refund_jobs (tenant_id, company_id, return_id)
    WHERE (return_id IS NOT NULL);
