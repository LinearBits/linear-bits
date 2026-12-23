-- Migration: 20261223090300_erp_booking_messages.sql
--
-- Email to customers about their appointments and table reservations, and the
-- public page they book appointments on.
--
-- reservations.contact_email is where a guest without a customer record is
-- written to; appointments already have invitee_email.
--
-- booking_pages holds one page per company. link_token is the only thing that
-- names the company to a visitor, is_open is off until the company switches it
-- on. hours are the opening hours in the company's time zone
-- ([{"day":1,"from":"09:00","to":"17:00"}], day 0 is Sunday). staff_ids are
-- the employees online bookings are given to: every online booking has one, so
-- appointments_slot_guard keeps their time from being sold twice. service_ids
-- are the services on offer.
--
-- appointments.booked_online marks a booking made on that page.
-- online_request_id is the digest of the visitor's own request id: sending the
-- form twice makes one booking.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout (see docs/DATABASE.md).

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE reservations ADD COLUMN IF NOT EXISTS contact_email text;
    ALTER TABLE appointments ADD COLUMN IF NOT EXISTS online_request_id text;
    ALTER TABLE appointments ADD COLUMN IF NOT EXISTS booked_online boolean DEFAULT false NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS appointments_online_request_uidx
        ON appointments (tenant_id, company_id, online_request_id) WHERE online_request_id IS NOT NULL;
END
$erp$;

CREATE TABLE IF NOT EXISTS booking_pages (
    id text DEFAULT gen_random_uuid()::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    link_token text NOT NULL,
    is_open boolean DEFAULT false NOT NULL,
    hours jsonb DEFAULT '[]'::jsonb NOT NULL,
    staff_ids text[] DEFAULT '{}'::text[] NOT NULL,
    service_ids text[] DEFAULT '{}'::text[] NOT NULL,
    slot_minutes integer DEFAULT 30 NOT NULL,
    notice_hours integer DEFAULT 2 NOT NULL,
    days_ahead integer DEFAULT 30 NOT NULL,
    message text DEFAULT '' NOT NULL,
    created_by_id text,
    updated_by_id text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT booking_pages_link_key UNIQUE (link_token),
    CONSTRAINT booking_pages_company_key UNIQUE (tenant_id, company_id),
    CONSTRAINT booking_pages_link_check CHECK (length(link_token) >= 12),
    CONSTRAINT booking_pages_hours_check CHECK (jsonb_typeof(hours) = 'array'),
    CONSTRAINT booking_pages_slot_check CHECK (slot_minutes BETWEEN 5 AND 240),
    CONSTRAINT booking_pages_notice_check CHECK (notice_hours BETWEEN 0 AND 336),
    CONSTRAINT booking_pages_ahead_check CHECK (days_ahead BETWEEN 1 AND 365),
    CONSTRAINT booking_pages_open_check CHECK (
        NOT is_open OR (jsonb_array_length(hours) > 0 AND cardinality(staff_ids) > 0 AND cardinality(service_ids) > 0)),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id)
        REFERENCES companies (tenant_id, id) ON DELETE CASCADE
);

ALTER TABLE booking_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE booking_pages FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON booking_pages;
CREATE POLICY tenant_isolation ON booking_pages
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
