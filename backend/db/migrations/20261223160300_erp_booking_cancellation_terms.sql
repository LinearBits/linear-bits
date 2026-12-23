-- What a company's own cancellation rule asks when a booking is called off:
-- a fee, and the part that goes back when the booking was already billed.
-- Staff settle it (a fee invoice, a credit note or a return at the till) or
-- let it go.
DO $$
BEGIN
    IF to_regclass('appointments') IS NULL THEN
        RETURN;
    END IF;
    ALTER TABLE appointments
        ADD COLUMN IF NOT EXISTS cancellation_status text,
        ADD COLUMN IF NOT EXISTS cancellation_fee numeric(18, 4),
        ADD COLUMN IF NOT EXISTS cancellation_refund_percent numeric(7, 4),
        ADD COLUMN IF NOT EXISTS cancellation_settled_by text,
        ADD COLUMN IF NOT EXISTS cancellation_document_id text,
        ADD COLUMN IF NOT EXISTS cancellation_note text;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'appointments_cancellation_terms_chk' AND conrelid = to_regclass('appointments')) THEN
        ALTER TABLE appointments ADD CONSTRAINT appointments_cancellation_terms_chk CHECK (
            (cancellation_status IS NULL OR cancellation_status IN ('open', 'settled', 'waived'))
            AND (cancellation_fee IS NULL OR cancellation_fee >= 0)
            AND (cancellation_refund_percent IS NULL OR cancellation_refund_percent BETWEEN 0 AND 100)
            AND (cancellation_settled_by IS NULL OR (
                cancellation_settled_by IN ('fee_invoice', 'credit_note', 'sale_return')
                AND cancellation_document_id IS NOT NULL
            ))
        );
    END IF;

    CREATE INDEX IF NOT EXISTS appointments_cancellation_open_idx
        ON appointments (tenant_id, company_id, appointment_start) WHERE cancellation_status = 'open';
END $$;
