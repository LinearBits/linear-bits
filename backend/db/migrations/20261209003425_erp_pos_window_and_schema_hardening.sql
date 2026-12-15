-- Migration: 20261209003425_erp_pos_window_and_schema_hardening.sql
-- Created by `npm run new-migration -- erp_pos_window_and_schema_hardening`
--
-- Hardens POS session window triggers, split-tender cash return validation,
-- sale refund soft-delete checks, Hospitality/KDS foreign keys & indexes,
-- Calendly upcoming reminder indexing, and removes duplicate ERP suite indexes.
-- All suite tables remain unqualified so search_path resolution works across
-- every ERP_SUITE_SCHEMAS layout.

CREATE OR REPLACE FUNCTION public.pos_session_after_force_close(
    owner_session text,
    event_at timestamp with time zone
) RETURNS boolean
    LANGUAGE sql STABLE
    AS $$
    SELECT EXISTS (
        SELECT 1 FROM cashier_sessions s
        WHERE s.id = owner_session
          AND s.deleted_at IS NULL
          AND s.status = 'force_closed'
          AND s.closed_at IS NOT NULL
          AND event_at IS NOT NULL
          AND event_at > s.closed_at
    );
$$;

CREATE OR REPLACE FUNCTION public.pos_session_late_sale_allowed(
    owner_session text,
    event_at timestamp with time zone,
    raw_payload jsonb
) RETURNS boolean
    LANGUAGE sql STABLE
    AS $$
    SELECT COALESCE(raw_payload->>'late_sale', '') = 'true'
       AND pos_session_after_force_close(owner_session, event_at);
$$;

CREATE OR REPLACE FUNCTION public.pos_session_late_refund_cash_allowed(
    owner_session text,
    event_at timestamp with time zone,
    movement_type text,
    reference_type text,
    reference_id text
) RETURNS boolean
    LANGUAGE sql STABLE
    AS $$
    SELECT COALESCE(
        movement_type = 'refund'
        AND reference_type = 'return'
        AND EXISTS (
            SELECT 1 FROM returns r
            WHERE r.id = reference_id
              AND r.session_id = owner_session
              AND r.deleted_at IS NULL
              AND r.voided_at IS NULL
              AND r.voided IS DISTINCT FROM true
              AND COALESCE(r.raw_payload->>'late_return', '') = 'true'
        )
        AND pos_session_after_force_close(owner_session, event_at),
        false
    );
$$;

CREATE OR REPLACE FUNCTION public.validate_pos_session_event_window(
    owner_tenant uuid,
    owner_company text,
    owner_register text,
    owner_session text,
    event_at timestamp with time zone,
    source_table text,
    source_id text
) RETURNS void
    LANGUAGE plpgsql
    AS $$
DECLARE
    linked cashier_sessions%ROWTYPE;
BEGIN
    IF owner_session IS NULL THEN
        RETURN;
    END IF;
    SELECT * INTO linked FROM cashier_sessions WHERE id = owner_session AND deleted_at IS NULL;
    IF NOT FOUND OR linked.tenant_id IS DISTINCT FROM owner_tenant
       OR linked.company_id IS DISTINCT FROM owner_company
       OR linked.register_id IS DISTINCT FROM owner_register THEN
        RAISE EXCEPTION '% % has a cashier session outside its register scope', source_table, source_id
            USING ERRCODE = '23514';
    END IF;
    IF event_at IS NULL OR event_at < linked.opened_at
       OR (linked.closed_at IS NOT NULL AND event_at > linked.closed_at) THEN
        RAISE EXCEPTION '% % occurred outside cashier session %', source_table, source_id, owner_session
            USING ERRCODE = '23514';
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.pos_session_event_write_guard() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    linked cashier_sessions%ROWTYPE;
    event_ts timestamp with time zone;
    late_allowed boolean := false;
BEGIN
    IF NEW.deleted_at IS NOT NULL OR NEW.session_id IS NULL THEN
        RETURN NULL;
    END IF;
    SELECT * INTO linked FROM cashier_sessions WHERE id = NEW.session_id AND deleted_at IS NULL;
    IF TG_TABLE_NAME = 'sales' THEN
        event_ts := COALESCE(NEW.sale_date, NEW.created_at);
        late_allowed := FOUND
            AND linked.status = 'force_closed'
            AND linked.closed_at IS NOT NULL
            AND event_ts IS NOT NULL
            AND event_ts > linked.closed_at
            AND COALESCE(NEW.raw_payload->>'late_sale', '') = 'true';
    ELSIF TG_TABLE_NAME = 'returns' THEN
        event_ts := COALESCE(NEW.returned_at, NEW.created_at);
        late_allowed := FOUND
            AND linked.status = 'force_closed'
            AND linked.closed_at IS NOT NULL
            AND event_ts IS NOT NULL
            AND event_ts > linked.closed_at
            AND COALESCE(NEW.raw_payload->>'late_return', '') = 'true';
    ELSIF TG_TABLE_NAME = 'cash_movements' AND NEW.reference_type IS DISTINCT FROM 'session_variance' THEN
        event_ts := COALESCE(NEW.timestamp, NEW.created_at);
        late_allowed := FOUND
            AND linked.status = 'force_closed'
            AND linked.closed_at IS NOT NULL
            AND event_ts IS NOT NULL
            AND event_ts > linked.closed_at
            AND COALESCE(
                NEW.movement_type = 'refund'
                AND NEW.reference_type = 'return'
                AND EXISTS (
                    SELECT 1 FROM returns r
                    WHERE r.id = NEW.reference_id
                      AND r.session_id = NEW.session_id
                      AND r.deleted_at IS NULL
                      AND r.voided_at IS NULL
                      AND r.voided IS DISTINCT FROM true
                      AND COALESCE(r.raw_payload->>'late_return', '') = 'true'
                ),
                false
            );
    ELSE
        RETURN NULL;
    END IF;

    IF NOT FOUND OR linked.tenant_id IS DISTINCT FROM NEW.tenant_id
       OR linked.company_id IS DISTINCT FROM NEW.company_id
       OR linked.register_id IS DISTINCT FROM NEW.register_id THEN
        RAISE EXCEPTION '% % has a cashier session outside its register scope', TG_TABLE_NAME, NEW.id
            USING ERRCODE = '23514';
    END IF;
    IF event_ts IS NULL OR event_ts < linked.opened_at
       OR (NOT late_allowed AND linked.closed_at IS NOT NULL AND event_ts > linked.closed_at)
       OR (late_allowed AND linked.closed_at < linked.opened_at) THEN
        RAISE EXCEPTION '% % occurred outside cashier session %', TG_TABLE_NAME, NEW.id, NEW.session_id
            USING ERRCODE = '23514';
    END IF;
    RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.pos_session_event_recheck() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF NEW.tenant_id IS NOT DISTINCT FROM OLD.tenant_id
       AND NEW.company_id IS NOT DISTINCT FROM OLD.company_id
       AND NEW.register_id IS NOT DISTINCT FROM OLD.register_id
       AND NEW.status IS NOT DISTINCT FROM OLD.status
       AND NEW.opened_at IS NOT DISTINCT FROM OLD.opened_at
       AND NEW.closed_at IS NOT DISTINCT FROM OLD.closed_at
       AND NEW.deleted_at IS NOT DISTINCT FROM OLD.deleted_at THEN
        RETURN NULL;
    END IF;
    IF NEW.deleted_at IS NOT NULL THEN
        IF EXISTS (SELECT 1 FROM sales s WHERE s.session_id = NEW.id AND s.deleted_at IS NULL)
           OR EXISTS (SELECT 1 FROM returns r WHERE r.session_id = NEW.id AND r.deleted_at IS NULL)
           OR EXISTS (SELECT 1 FROM cash_movements m WHERE m.session_id = NEW.id AND m.deleted_at IS NULL) THEN
            RAISE EXCEPTION 'cashier session % cannot be deleted while active sales, returns, or cash movements reference it', NEW.id
                USING ERRCODE = '23514';
        END IF;
        RETURN NULL;
    END IF;
    IF EXISTS (
        SELECT 1 FROM sales s WHERE s.session_id = NEW.id AND s.deleted_at IS NULL
          AND (s.tenant_id IS DISTINCT FROM NEW.tenant_id
            OR s.company_id IS DISTINCT FROM NEW.company_id
            OR s.register_id IS DISTINCT FROM NEW.register_id
            OR COALESCE(s.sale_date, s.created_at) < NEW.opened_at
            OR (NEW.closed_at IS NOT NULL AND COALESCE(s.sale_date, s.created_at) > NEW.closed_at
                AND NOT (NEW.status = 'force_closed' AND COALESCE(s.raw_payload->>'late_sale', '') = 'true')))
    ) OR EXISTS (
        SELECT 1 FROM returns r WHERE r.session_id = NEW.id AND r.deleted_at IS NULL
          AND (r.tenant_id IS DISTINCT FROM NEW.tenant_id
            OR r.company_id IS DISTINCT FROM NEW.company_id
            OR r.register_id IS DISTINCT FROM NEW.register_id
            OR COALESCE(r.returned_at, r.created_at) < NEW.opened_at
            OR (NEW.closed_at IS NOT NULL AND COALESCE(r.returned_at, r.created_at) > NEW.closed_at
                AND NOT (NEW.status = 'force_closed' AND COALESCE(r.raw_payload->>'late_return', '') = 'true')))
    ) OR EXISTS (
        SELECT 1 FROM cash_movements m WHERE m.session_id = NEW.id AND m.deleted_at IS NULL
          AND m.reference_type IS DISTINCT FROM 'session_variance'
          AND (m.tenant_id IS DISTINCT FROM NEW.tenant_id
            OR m.company_id IS DISTINCT FROM NEW.company_id
            OR m.register_id IS DISTINCT FROM NEW.register_id
            OR COALESCE(m.timestamp, m.created_at) < NEW.opened_at
            OR (NEW.closed_at IS NOT NULL AND COALESCE(m.timestamp, m.created_at) > NEW.closed_at
                AND NOT (NEW.status = 'force_closed' AND m.movement_type = 'refund' AND m.reference_type = 'return'
                    AND EXISTS (
                        SELECT 1 FROM returns r
                        WHERE r.id = m.reference_id AND r.session_id = NEW.id
                          AND r.deleted_at IS NULL AND r.voided_at IS NULL AND r.voided IS DISTINCT FROM true
                          AND COALESCE(r.raw_payload->>'late_return', '') = 'true'))))
    ) THEN
        RAISE EXCEPTION 'cashier session % would exclude a linked sale, return, or cash movement', NEW.id
            USING ERRCODE = '23514';
    END IF;
    RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.cash_return_validate(return_key text) RETURNS void
    LANGUAGE plpgsql
    AS $$
DECLARE
    return_row returns%ROWTYPE;
    refunded numeric;
BEGIN
    SELECT * INTO return_row FROM returns WHERE id = return_key FOR UPDATE;
    IF EXISTS (
        SELECT 1 FROM cash_movements c
        WHERE c.reference_type = 'return' AND c.reference_id = return_key
          AND c.deleted_at IS NULL
          AND (return_row.id IS NULL
            OR return_row.deleted_at IS NOT NULL
            OR c.tenant_id IS DISTINCT FROM return_row.tenant_id
            OR c.company_id IS DISTINCT FROM return_row.company_id
            OR c.movement_type <> 'refund'
            OR return_row.voided_at IS NOT NULL
            OR return_row.voided IS TRUE
            OR COALESCE(return_row.payment_method_refunded, '') NOT IN ('cash', 'split')
            OR c.session_id IS DISTINCT FROM return_row.session_id
            OR c.register_id IS DISTINCT FROM return_row.register_id)
    ) THEN
        RAISE EXCEPTION 'cash movement for return % has missing, foreign, voided, or mismatched source', return_key
            USING ERRCODE = '23514';
    END IF;
    IF return_row.id IS NULL OR return_row.deleted_at IS NOT NULL THEN
        RETURN;
    END IF;
    SELECT COALESCE(sum(amount), 0) INTO refunded FROM cash_movements
    WHERE reference_type = 'return' AND reference_id = return_key AND deleted_at IS NULL;
    IF refunded > return_row.total + 0.0001 THEN
        RAISE EXCEPTION 'cash refund for return % exceeds its total', return_key
            USING ERRCODE = '23514';
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.returns_recheck_cash_reference() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    m record;
    linked_closed timestamp with time zone;
    ev_ts timestamp with time zone;
BEGIN
    IF TG_OP = 'INSERT' THEN
        PERFORM cash_return_validate(NEW.id);
    ELSIF TG_OP = 'DELETE' THEN
        PERFORM cash_return_validate(OLD.id);
    ELSE
        PERFORM cash_return_validate(OLD.id);
        IF NEW.id IS DISTINCT FROM OLD.id THEN
            PERFORM cash_return_validate(NEW.id);
        END IF;
    END IF;

    IF TG_OP <> 'INSERT' THEN
        FOR m IN
            SELECT c.id, c.tenant_id, c.company_id, c.register_id, c.session_id,
                   c.movement_type, c.reference_type, c.reference_id,
                   COALESCE(c.timestamp, c.created_at) AS event_at
            FROM cash_movements c
            WHERE c.reference_type = 'return'
              AND c.deleted_at IS NULL
              AND c.session_id IS NOT NULL
              AND (c.reference_id = OLD.id OR (TG_OP = 'UPDATE' AND c.reference_id = NEW.id))
        LOOP
            ev_ts := m.event_at;
            IF pos_session_late_refund_cash_allowed(m.session_id, ev_ts, m.movement_type, m.reference_type, m.reference_id) THEN
                SELECT s.closed_at INTO linked_closed
                FROM cashier_sessions s
                WHERE s.id = m.session_id AND s.deleted_at IS NULL;
                ev_ts := linked_closed;
            END IF;
            PERFORM validate_pos_session_event_window(
                m.tenant_id, m.company_id, m.register_id, m.session_id,
                ev_ts, 'cash_movements', m.id
            );
        END LOOP;
    END IF;
    RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.returns_validate_sale_refunds(sale_key text) RETURNS void
    LANGUAGE plpgsql
    AS $$
DECLARE
    sale_row sales%ROWTYPE;
    refunded numeric;
BEGIN
    SELECT * INTO sale_row FROM sales WHERE id = sale_key FOR UPDATE;
    IF NOT EXISTS (
        SELECT 1 FROM returns
        WHERE sale_id = sale_key
          AND deleted_at IS NULL
          AND voided_at IS NULL
          AND voided IS DISTINCT FROM true
    ) THEN
        RETURN;
    END IF;
    IF NOT FOUND OR sale_row.deleted_at IS NOT NULL THEN
        RAISE EXCEPTION 'sale % cannot have active returns while deleted or missing', sale_key
            USING ERRCODE = '23514';
    END IF;
    IF sale_row.total IS NULL OR sale_row.total < 0 OR sale_row.sale_date IS NULL THEN
        RAISE EXCEPTION 'sale % has invalid amount or date for returns', sale_key
            USING ERRCODE = '23514';
    END IF;
    IF EXISTS (
        SELECT 1 FROM returns r
        WHERE r.sale_id = sale_key AND r.deleted_at IS NULL AND r.voided_at IS NULL AND r.voided IS DISTINCT FROM true
          AND (r.tenant_id IS DISTINCT FROM sale_row.tenant_id
            OR r.company_id IS DISTINCT FROM sale_row.company_id
            OR r.customer_id IS DISTINCT FROM sale_row.customer_id
            OR r.return_date < sale_row.sale_date)
    ) THEN
        RAISE EXCEPTION 'sale % has a return with mismatched scope, customer, or date', sale_key
            USING ERRCODE = '23514';
    END IF;
    SELECT COALESCE(sum(r.total), 0) INTO refunded FROM returns r
    WHERE r.sale_id = sale_key AND r.deleted_at IS NULL AND r.voided_at IS NULL AND r.voided IS DISTINCT FROM true;
    IF refunded > sale_row.total + 0.0001 THEN
        RAISE EXCEPTION 'sale % refunds % above paid total %', sale_key, refunded, sale_row.total
            USING ERRCODE = '23514';
    END IF;
    IF EXISTS (
        SELECT 1 FROM returns r CROSS JOIN LATERAL jsonb_array_elements(r.items) AS line
        WHERE r.sale_id = sale_key AND r.deleted_at IS NULL AND r.voided_at IS NULL AND r.voided IS DISTINCT FROM true
          AND (NULLIF(btrim(line->>'product_id'), '') IS NULL
            OR NULLIF(btrim(line->>'quantity_returned'), '') IS NULL
            OR (line->>'quantity_returned')::numeric <= 0)
    ) THEN
        RAISE EXCEPTION 'sale % has an invalid return line', sale_key
            USING ERRCODE = '23514';
    END IF;
    IF EXISTS (
        WITH sold AS (
            SELECT line->>'product_id' AS product_id,
                   sum((line->>'quantity')::numeric) AS quantity
            FROM jsonb_array_elements(sale_row.items) AS line
            GROUP BY line->>'product_id'
        ), refunded_lines AS (
            SELECT line->>'product_id' AS product_id,
                   sum((line->>'quantity_returned')::numeric) AS quantity
            FROM returns r CROSS JOIN LATERAL jsonb_array_elements(r.items) AS line
            WHERE r.sale_id = sale_key AND r.deleted_at IS NULL AND r.voided_at IS NULL AND r.voided IS DISTINCT FROM true
            GROUP BY line->>'product_id'
        )
        SELECT 1 FROM refunded_lines r LEFT JOIN sold s USING (product_id)
        WHERE r.quantity > COALESCE(s.quantity, 0) + 0.000000001
    ) THEN
        RAISE EXCEPTION 'sale % has more units returned than sold', sale_key
            USING ERRCODE = '23514';
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.sales_recheck_return_refunds() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        PERFORM returns_validate_sale_refunds(OLD.id);
    ELSE
        IF TG_OP = 'UPDATE' AND NEW.id IS DISTINCT FROM OLD.id THEN
            PERFORM returns_validate_sale_refunds(OLD.id);
        END IF;
        PERFORM returns_validate_sale_refunds(NEW.id);
    END IF;
    RETURN NULL;
END;
$$;

DO $erp$
BEGIN
    DROP TRIGGER IF EXISTS trg_sales_recheck_return_refunds ON sales;
    CREATE CONSTRAINT TRIGGER trg_sales_recheck_return_refunds
        AFTER DELETE OR UPDATE OF id, deleted_at, tenant_id, company_id, customer_id, sale_date, total, items
        ON sales DEFERRABLE INITIALLY DEFERRED
        FOR EACH ROW EXECUTE FUNCTION public.sales_recheck_return_refunds();

    CREATE INDEX IF NOT EXISTS idx_returns_session_id
        ON returns (session_id)
        WHERE deleted_at IS NULL AND session_id IS NOT NULL;

    CREATE INDEX IF NOT EXISTS idx_cash_movements_reference_type_id
        ON cash_movements (reference_type, reference_id)
        WHERE reference_id IS NOT NULL;

    CREATE INDEX IF NOT EXISTS idx_appointments_calendly_upcoming
        ON appointments (appointment_start)
        WHERE event_type_id IS NOT NULL AND status = 'confirmed';

    CREATE INDEX IF NOT EXISTS idx_pos_kitchen_ticket_items_product
        ON pos_kitchen_ticket_items (product_id);

    CREATE INDEX IF NOT EXISTS idx_pos_kitchen_ticket_items_variant
        ON pos_kitchen_ticket_items (variant_id)
        WHERE variant_id IS NOT NULL;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pos_kitchen_tickets_tenant_id_fkey') THEN
        ALTER TABLE pos_kitchen_tickets
            ADD CONSTRAINT pos_kitchen_tickets_tenant_id_fkey
            FOREIGN KEY (tenant_id) REFERENCES tenants(id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pos_kitchen_tickets_company_id_fkey') THEN
        ALTER TABLE pos_kitchen_tickets
            ADD CONSTRAINT pos_kitchen_tickets_company_id_fkey
            FOREIGN KEY (company_id) REFERENCES companies(id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pos_kitchen_tickets_register_id_fkey') THEN
        ALTER TABLE pos_kitchen_tickets
            ADD CONSTRAINT pos_kitchen_tickets_register_id_fkey
            FOREIGN KEY (register_id) REFERENCES registers(id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pos_kitchen_tickets_session_id_fkey') THEN
        ALTER TABLE pos_kitchen_tickets
            ADD CONSTRAINT pos_kitchen_tickets_session_id_fkey
            FOREIGN KEY (session_id) REFERENCES cashier_sessions(id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pos_kitchen_tickets_sale_id_fkey') THEN
        ALTER TABLE pos_kitchen_tickets
            ADD CONSTRAINT pos_kitchen_tickets_sale_id_fkey
            FOREIGN KEY (sale_id) REFERENCES sales(id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pos_kitchen_tickets_table_layout_id_fkey') THEN
        ALTER TABLE pos_kitchen_tickets
            ADD CONSTRAINT pos_kitchen_tickets_table_layout_id_fkey
            FOREIGN KEY (table_layout_id) REFERENCES table_layouts(id);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pos_kitchen_ticket_items_tenant_id_fkey') THEN
        ALTER TABLE pos_kitchen_ticket_items
            ADD CONSTRAINT pos_kitchen_ticket_items_tenant_id_fkey
            FOREIGN KEY (tenant_id) REFERENCES tenants(id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pos_kitchen_ticket_items_company_id_fkey') THEN
        ALTER TABLE pos_kitchen_ticket_items
            ADD CONSTRAINT pos_kitchen_ticket_items_company_id_fkey
            FOREIGN KEY (company_id) REFERENCES companies(id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pos_kitchen_ticket_items_product_id_fkey') THEN
        ALTER TABLE pos_kitchen_ticket_items
            ADD CONSTRAINT pos_kitchen_ticket_items_product_id_fkey
            FOREIGN KEY (product_id) REFERENCES products(id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pos_kitchen_ticket_items_variant_id_fkey') THEN
        ALTER TABLE pos_kitchen_ticket_items
            ADD CONSTRAINT pos_kitchen_ticket_items_variant_id_fkey
            FOREIGN KEY (variant_id) REFERENCES product_variants(id);
    END IF;

    -- Drop redundant non-unique indexes that mirror UNIQUE constraints from 002.
    DROP INDEX IF EXISTS idx_event_outbox_tenant_id_id;
    DROP INDEX IF EXISTS event_outbox_dead_source_id;
    DROP INDEX IF EXISTS idx_tenant_plugin_settings_tenant;
    DROP INDEX IF EXISTS idx_user_preferences_user;
    DROP INDEX IF EXISTS idx_employees_tenant_id_id;
    DROP INDEX IF EXISTS idx_customers_tenant_id_id;
END
$erp$;
