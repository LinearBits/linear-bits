-- Migration: 20261205084248_erp_pos_hospitality_kds.sql
-- Created by `npm run new-migration -- erp_pos_hospitality_kds`
-- Adds POS Hospitality / F&B modifiers & Kitchen Display System (KDS) tables in the commerce suite schema.

CREATE TABLE IF NOT EXISTS commerce.pos_modifier_groups (
    id text PRIMARY KEY DEFAULT (public.gen_random_uuid())::text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    name text NOT NULL CHECK (btrim(name) <> ''),
    selection_mode text NOT NULL DEFAULT 'multiple' CHECK (selection_mode IN ('single', 'multiple')),
    required boolean NOT NULL DEFAULT false,
    min_select integer NOT NULL DEFAULT 0 CHECK (min_select >= 0),
    max_select integer CHECK (max_select IS NULL OR max_select >= 0),
    product_ids jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(product_ids) = 'array'),
    category_ids jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(category_ids) = 'array'),
    display_order integer NOT NULL DEFAULT 0,
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    deleted_at timestamptz,
    archived boolean NOT NULL DEFAULT false,
    version integer NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_pos_modifier_groups_tenant_company
    ON commerce.pos_modifier_groups (tenant_id, company_id, display_order)
    WHERE deleted_at IS NULL;

ALTER TABLE commerce.pos_modifier_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.pos_modifier_groups FORCE ROW LEVEL SECURITY;
DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'commerce' AND tablename = 'pos_modifier_groups' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON commerce.pos_modifier_groups
            USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));
    END IF;
END
$erp$;

CREATE TABLE IF NOT EXISTS commerce.pos_modifier_options (
    id text PRIMARY KEY DEFAULT (public.gen_random_uuid())::text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    group_id text NOT NULL REFERENCES commerce.pos_modifier_groups(id) ON DELETE CASCADE,
    name text NOT NULL CHECK (btrim(name) <> ''),
    price_delta numeric(18,4) NOT NULL DEFAULT 0 CHECK (price_delta >= 0),
    display_order integer NOT NULL DEFAULT 0,
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    deleted_at timestamptz,
    archived boolean NOT NULL DEFAULT false,
    version integer NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_pos_modifier_options_group
    ON commerce.pos_modifier_options (group_id);

CREATE INDEX IF NOT EXISTS idx_pos_modifier_options_tenant_company
    ON commerce.pos_modifier_options (tenant_id, company_id, display_order)
    WHERE deleted_at IS NULL;

ALTER TABLE commerce.pos_modifier_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.pos_modifier_options FORCE ROW LEVEL SECURITY;
DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'commerce' AND tablename = 'pos_modifier_options' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON commerce.pos_modifier_options
            USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));
    END IF;
END
$erp$;

CREATE TABLE IF NOT EXISTS commerce.pos_kitchen_tickets (
    id text PRIMARY KEY DEFAULT (public.gen_random_uuid())::text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    ticket_number text NOT NULL CHECK (btrim(ticket_number) <> ''),
    register_id text,
    session_id text,
    sale_id text,
    table_layout_id text,
    table_label text NOT NULL DEFAULT '',
    guest_count integer NOT NULL DEFAULT 1 CHECK (guest_count >= 1),
    course text NOT NULL DEFAULT 'main' CHECK (course IN ('drinks', 'starter', 'main', 'dessert', 'other')),
    status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'in_prep', 'ready', 'served', 'cancelled')),
    station text NOT NULL DEFAULT 'kitchen',
    notes text NOT NULL DEFAULT '',
    fired_by_name text NOT NULL DEFAULT '',
    fired_at timestamptz NOT NULL DEFAULT now(),
    started_at timestamptz,
    ready_at timestamptz,
    served_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    deleted_at timestamptz,
    archived boolean NOT NULL DEFAULT false,
    version integer NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_pos_kitchen_tickets_tenant_status
    ON commerce.pos_kitchen_tickets (tenant_id, company_id, status, fired_at)
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_pos_kitchen_tickets_register
    ON commerce.pos_kitchen_tickets (register_id)
    WHERE register_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_pos_kitchen_tickets_session
    ON commerce.pos_kitchen_tickets (session_id)
    WHERE session_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_pos_kitchen_tickets_table
    ON commerce.pos_kitchen_tickets (table_layout_id)
    WHERE table_layout_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_pos_kitchen_tickets_sale
    ON commerce.pos_kitchen_tickets (sale_id)
    WHERE sale_id IS NOT NULL;

ALTER TABLE commerce.pos_kitchen_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.pos_kitchen_tickets FORCE ROW LEVEL SECURITY;
DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'commerce' AND tablename = 'pos_kitchen_tickets' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON commerce.pos_kitchen_tickets
            USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));
    END IF;
END
$erp$;

CREATE TABLE IF NOT EXISTS commerce.pos_kitchen_ticket_items (
    id text PRIMARY KEY DEFAULT (public.gen_random_uuid())::text NOT NULL,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    ticket_id text NOT NULL REFERENCES commerce.pos_kitchen_tickets(id) ON DELETE CASCADE,
    product_id text NOT NULL,
    variant_id text,
    product_name text NOT NULL,
    quantity numeric(18,4) NOT NULL DEFAULT 1 CHECK (quantity > 0),
    seat_number integer NOT NULL DEFAULT 1 CHECK (seat_number >= 1),
    course text NOT NULL DEFAULT 'main' CHECK (course IN ('drinks', 'starter', 'main', 'dessert', 'other')),
    modifiers jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(modifiers) = 'array'),
    kitchen_notes text NOT NULL DEFAULT '',
    status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'in_prep', 'ready', 'served', 'cancelled')),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    deleted_at timestamptz,
    archived boolean NOT NULL DEFAULT false,
    version integer NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_pos_kitchen_ticket_items_ticket
    ON commerce.pos_kitchen_ticket_items (ticket_id);

CREATE INDEX IF NOT EXISTS idx_pos_kitchen_ticket_items_tenant_company
    ON commerce.pos_kitchen_ticket_items (tenant_id, company_id, created_at)
    WHERE deleted_at IS NULL;

ALTER TABLE commerce.pos_kitchen_ticket_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.pos_kitchen_ticket_items FORCE ROW LEVEL SECURITY;
DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'commerce' AND tablename = 'pos_kitchen_ticket_items' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON commerce.pos_kitchen_ticket_items
            USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));
    END IF;
END
$erp$;
