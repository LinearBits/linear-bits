-- Migration: 20261208070846_erp_pos_late_sale_session_window.sql
-- Created by `npm run new-migration -- erp_pos_late_sale_session_window`
--
-- A late sale is an offline POS sale replayed after a manager force-closed its
-- cashier session (the terminal queued it while the session was open). The
-- POS books it on that session, dated when it is replayed, so it stays out of
-- the closed session's expected cash and shows in its late-sales report. The
-- session-window guard refused every such sale because it is dated after the
-- session's closed_at, so the replay failed at commit and the sale was lost.
--
-- A sale marked raw_payload.late_sale = true may now fall after closed_at, but
-- only on a force_closed session and never before it opened. Every other sale,
-- return and cash movement keeps the full window check.

CREATE OR REPLACE FUNCTION public.pos_session_late_sale_allowed(owner_session text, event_at timestamp with time zone, raw_payload jsonb) RETURNS boolean
    LANGUAGE sql STABLE
    AS $$
    SELECT COALESCE(raw_payload->>'late_sale', '') = 'true'
       AND EXISTS (
           SELECT 1 FROM cashier_sessions s
           WHERE s.id = owner_session
             AND s.status = 'force_closed'
             AND s.closed_at IS NOT NULL
             AND event_at IS NOT NULL
             AND event_at > s.closed_at
       );
$$;

CREATE OR REPLACE FUNCTION public.pos_session_event_write_guard() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF NEW.deleted_at IS NOT NULL OR NEW.session_id IS NULL THEN
        RETURN NULL;
    END IF;
    IF TG_TABLE_NAME = 'sales' THEN
        IF pos_session_late_sale_allowed(NEW.session_id, COALESCE(NEW.sale_date, NEW.created_at), NEW.raw_payload) THEN
            -- Scope still has to match; the event is after a force close.
            PERFORM validate_pos_session_event_window(
                NEW.tenant_id, NEW.company_id, NEW.register_id, NEW.session_id,
                (SELECT s.closed_at FROM cashier_sessions s WHERE s.id = NEW.session_id),
                TG_TABLE_NAME, NEW.id
            );
            RETURN NULL;
        END IF;
        PERFORM validate_pos_session_event_window(
            NEW.tenant_id, NEW.company_id, NEW.register_id, NEW.session_id,
            COALESCE(NEW.sale_date, NEW.created_at), TG_TABLE_NAME, NEW.id
        );
    ELSIF TG_TABLE_NAME = 'returns' THEN
        PERFORM validate_pos_session_event_window(
            NEW.tenant_id, NEW.company_id, NEW.register_id, NEW.session_id,
            COALESCE(NEW.returned_at, NEW.created_at), TG_TABLE_NAME, NEW.id
        );
    ELSIF TG_TABLE_NAME = 'cash_movements' AND NEW.reference_type IS DISTINCT FROM 'session_variance' THEN
        PERFORM validate_pos_session_event_window(
            NEW.tenant_id, NEW.company_id, NEW.register_id, NEW.session_id,
            COALESCE(NEW.timestamp, NEW.created_at), TG_TABLE_NAME, NEW.id
        );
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
       AND NEW.closed_at IS NOT DISTINCT FROM OLD.closed_at THEN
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
            OR (NEW.closed_at IS NOT NULL AND COALESCE(r.returned_at, r.created_at) > NEW.closed_at))
    ) OR EXISTS (
        SELECT 1 FROM cash_movements m WHERE m.session_id = NEW.id AND m.deleted_at IS NULL
          AND m.reference_type IS DISTINCT FROM 'session_variance'
          AND (m.tenant_id IS DISTINCT FROM NEW.tenant_id
            OR m.company_id IS DISTINCT FROM NEW.company_id
            OR m.register_id IS DISTINCT FROM NEW.register_id
            OR COALESCE(m.timestamp, m.created_at) < NEW.opened_at
            OR (NEW.closed_at IS NOT NULL AND COALESCE(m.timestamp, m.created_at) > NEW.closed_at))
    ) THEN
        RAISE EXCEPTION 'cashier session % would exclude a linked sale, return, or cash movement', NEW.id
            USING ERRCODE = '23514';
    END IF;
    RETURN NULL;
END;
$$;
