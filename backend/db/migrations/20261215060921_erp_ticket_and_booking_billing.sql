-- Migration: 20261215060921_erp_ticket_and_booking_billing.sql
-- Created by `npm run new-migration -- erp_ticket_and_booking_billing`

-- Write idempotent PostgreSQL DDL/DML below (avoid explicit BEGIN/COMMIT).

-- Admissions and bookings are billed by exactly one document: a till sale or
-- a sales invoice. A ticket records the source line unit it was issued for; a
-- booking records the sale or invoice that billed it.

ALTER TABLE crm_ops.ticket_types ADD COLUMN IF NOT EXISTS product_id text;
CREATE UNIQUE INDEX IF NOT EXISTS ticket_types_product_uidx
    ON crm_ops.ticket_types (tenant_id, company_id, product_id)
    WHERE product_id IS NOT NULL AND NOT COALESCE(archived, false);

ALTER TABLE crm_ops.issued_tickets
    ADD COLUMN IF NOT EXISTS sale_id text,
    ADD COLUMN IF NOT EXISTS invoice_id text,
    ADD COLUMN IF NOT EXISTS source_line integer,
    ADD COLUMN IF NOT EXISTS source_unit integer,
    ADD COLUMN IF NOT EXISTS unit_price numeric(18,4),
    ADD COLUMN IF NOT EXISTS currency text,
    ADD COLUMN IF NOT EXISTS refund_ref text,
    ADD COLUMN IF NOT EXISTS refunded_at timestamptz;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'issued_tickets_one_billing_source_chk') THEN
        ALTER TABLE crm_ops.issued_tickets ADD CONSTRAINT issued_tickets_one_billing_source_chk
            CHECK (sale_id IS NULL OR invoice_id IS NULL);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'issued_tickets_source_line_chk') THEN
        ALTER TABLE crm_ops.issued_tickets ADD CONSTRAINT issued_tickets_source_line_chk
            CHECK ((sale_id IS NULL AND invoice_id IS NULL) = (source_line IS NULL AND source_unit IS NULL));
    END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS issued_tickets_sale_unit_uidx
    ON crm_ops.issued_tickets (tenant_id, sale_id, source_line, source_unit)
    WHERE sale_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS issued_tickets_invoice_unit_uidx
    ON crm_ops.issued_tickets (tenant_id, invoice_id, source_line, source_unit)
    WHERE invoice_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS issued_tickets_refund_due_idx
    ON crm_ops.issued_tickets (tenant_id, event_id)
    WHERE (sale_id IS NOT NULL OR invoice_id IS NOT NULL) AND status = 'voided' AND refund_ref IS NULL;

ALTER TABLE crm_ops.booking_services ADD COLUMN IF NOT EXISTS product_id text;

ALTER TABLE crm_ops.appointments
    ADD COLUMN IF NOT EXISTS price numeric(18,4),
    ADD COLUMN IF NOT EXISTS currency text,
    ADD COLUMN IF NOT EXISTS invoice_id text,
    ADD COLUMN IF NOT EXISTS sale_id text,
    ADD COLUMN IF NOT EXISTS billed_at timestamptz;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'appointments_one_billing_source_chk') THEN
        ALTER TABLE crm_ops.appointments ADD CONSTRAINT appointments_one_billing_source_chk
            CHECK (sale_id IS NULL OR invoice_id IS NULL);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'appointments_price_nonnegative_chk') THEN
        ALTER TABLE crm_ops.appointments ADD CONSTRAINT appointments_price_nonnegative_chk
            CHECK (price IS NULL OR price >= 0);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS appointments_invoice_idx
    ON crm_ops.appointments (tenant_id, invoice_id) WHERE invoice_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS appointments_sale_idx
    ON crm_ops.appointments (tenant_id, sale_id) WHERE sale_id IS NOT NULL;
