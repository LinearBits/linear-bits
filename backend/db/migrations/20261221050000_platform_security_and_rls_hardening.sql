-- Migration: 20261221050000_platform_security_and_rls_hardening.sql
--
-- Hardens database privileges, SECURITY DEFINER RPC execution, match scoring
-- concurrency, MCP OAuth token families & retention indexes, AI spend atomic
-- counters/reservations, company seat projection locking, and POS trigger
-- search_path / locking / numeric validation.
--
-- Constraints added here are NOT VALID and validated in the companion
-- migration 20261221050001_platform_validate_hardening_constraints.sql so
-- expand-safe locking is preserved.

-- 1. Tighten ml_readonly privileges: revoke SELECT on secrets, credentials,
--    webhooks, financial/payroll records, audit logs, and Pad private/collab
--    tables (including public.interview_sessions and crm_ops.appointments /
--    crm_ops.collab_boards / crm_ops.calendly_*).
--    ml.predictions retains ml_service_access because ../linear-erp/ml/services/erp
--    still writes predictions via that role.
DO $$
DECLARE
    tbl text;
    extra_sensitive_tables text[] := ARRAY[
        'automation.workflow_secrets',
        'automation.workflow_credentials',
        'automation.workflow_integrations',
        'automation.webhooks',
        'automation.webhook_delivery_queue',
        'automation.workflow_shares',
        'automation.plugin_webhook_dead_letters',
        'automation.webhook_logs',
        'automation.workflow_emails',
        'automation.workflow_email_triggers',
        'kernel.stripe_customers',
        'kernel.stripe_invoices',
        'kernel.stripe_subscriptions',
        'kernel.audit_logs',
        'kernel.idempotency_records',
        'kernel.notification_email_outbox',
        'finance.bank_statement_lines',
        'people.employee_salary_components',
        'people.payroll_runs',
        'people.payroll_liabilities',
        'public.interview_sessions',
        'public.learning_ai_audit',
        'public.client_error_reports',
        'public.profile_storage_operations',
        'public.learning_lifecycle_mail',
        'public.run_token_mints',
        'crm_ops.appointments',
        'crm_ops.collab_boards',
        'crm_ops.calendly_availability_overrides',
        'crm_ops.calendly_availability_rules',
        'crm_ops.calendly_booking_calendar_events',
        'crm_ops.calendly_booking_outbox',
        'crm_ops.calendly_booking_reminders',
        'crm_ops.calendly_event_types',
        'billing.company_invitations',
        'billing.company_accounts',
        'billing.company_members',
        'billing.company_exclusions'
    ];
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ml_readonly') THEN
        FOREACH tbl IN ARRAY extra_sensitive_tables LOOP
            IF to_regclass(tbl) IS NOT NULL THEN
                EXECUTE format('REVOKE SELECT ON TABLE %s FROM ml_readonly', tbl);
            END IF;
        END LOOP;
    END IF;
END
$$;

-- 2. Revoke PUBLIC EXECUTE on mutating SECURITY DEFINER RPC functions so
--    read-only or unrelated DB roles cannot invoke BYPASSRLS writes.
--    Triggers and RLS helpers remain untouched; grantRuntimeSchemaDML grants
--    EXECUTE explicitly to the runtime app role.
DO $$
DECLARE
    fn_sig text;
    mutating_rpcs text[] := ARRAY[
        'public.submit_match_result(text, text, text, jsonb, jsonb)',
        'public.submit_daily_score(uuid, date, integer)',
        'public.unlock_achievement(uuid, text)',
        'public.award_if(uuid, text)',
        'public.get_or_create_daily_challenge(date)'
    ];
BEGIN
    FOREACH fn_sig IN ARRAY mutating_rpcs LOOP
        IF to_regprocedure(fn_sig) IS NOT NULL THEN
            EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC', fn_sig);
            IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ml_readonly') THEN
                EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM ml_readonly', fn_sig);
            END IF;
        END IF;
    END LOOP;
END
$$;

-- 3. Harden public.submit_match_result: cap participant count, reject
--    duplicate non-null profile_ids, and lock game_stats rows in deterministic
--    order with FOR UPDATE to prevent concurrent lost MMR updates.
CREATE OR REPLACE FUNCTION public.submit_match_result(
    p_game text,
    p_room text,
    p_mode text,
    p_participants jsonb,
    p_metadata jsonb DEFAULT '{}'::jsonb
) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'kernel', 'commerce', 'supply', 'finance', 'people', 'crm_ops', 'analytics', 'automation'
    AS $$
declare
    v_match_id   uuid;
    v_n          int;
    v_total      numeric;
    v_num_first  int;
    v_winner     uuid;
    v_results    jsonb := '[]'::jsonb;
    rec          record;
    v_worse      int;
    v_tied       int;
    v_actual     numeric;
    v_avg_other  numeric;
    v_expected   numeric;
    v_delta      int;
    v_new_mmr    int;
    v_res        text;
    v_streak     int;
    v_dup_count  int;
begin
    if p_participants is null or jsonb_typeof(p_participants) <> 'array'
       or jsonb_array_length(p_participants) = 0 then
        raise exception 'p_participants must be a non-empty json array';
    end if;
    if jsonb_array_length(p_participants) > 16 then
        raise exception 'p_participants exceeds maximum length of 16';
    end if;

    select count(*) into v_dup_count
    from (
        select nullif(e->>'profile_id', '')::uuid as profile_id
        from jsonb_array_elements(p_participants) e
        where nullif(e->>'profile_id', '') is not null
        group by 1
        having count(*) > 1
    ) dups;
    if v_dup_count > 0 then
        raise exception 'p_participants must not contain duplicate profile_id values';
    end if;

    -- Lock existing game_stats rows in deterministic profile_id order to avoid
    -- lost MMR updates and deadlocks across concurrent matches.
    perform 1
    from public.game_stats gs
    where gs.game_id = p_game
      and gs.profile_id in (
          select nullif(e->>'profile_id', '')::uuid
          from jsonb_array_elements(p_participants) e
          where nullif(e->>'profile_id', '') is not null
      )
    order by gs.profile_id
    for update;

    with parsed as (
        select
            nullif(e->>'profile_id', '')::uuid as profile_id,
            coalesce(e->>'display_name', 'Player') as display_name,
            coalesce((e->>'placement')::int, 1) as placement,
            coalesce((e->>'score')::int, 0) as score,
            coalesce(gs.mmr, 1000) as mmr_before
        from jsonb_array_elements(p_participants) e
        left join public.game_stats gs
            on gs.profile_id = nullif(e->>'profile_id', '')::uuid and gs.game_id = p_game
    )
    select
        count(*),
        coalesce(sum(mmr_before), 0),
        count(*) filter (where placement = 1),
        case when count(*) filter (where placement = 1) = 1
             then (array_agg(profile_id) filter (where placement = 1))[1]
             else null end
    into v_n, v_total, v_num_first, v_winner
    from parsed;

    insert into public.matches (game_id, room_code, mode, winner_profile_id, metadata)
    values (p_game, p_room, coalesce(p_mode, 'duel'), v_winner, coalesce(p_metadata, '{}'::jsonb))
    returning id into v_match_id;

    for rec in
        with parsed as (
            select
                nullif(e->>'profile_id', '')::uuid as profile_id,
                coalesce(e->>'display_name', 'Player') as display_name,
                coalesce((e->>'placement')::int, 1) as placement,
                coalesce((e->>'score')::int, 0) as score,
                coalesce(gs.mmr, 1000) as mmr_before
            from jsonb_array_elements(p_participants) e
            left join public.game_stats gs
                on gs.profile_id = nullif(e->>'profile_id', '')::uuid and gs.game_id = p_game
        )
        select
            p.*,
            (select count(*)::int from parsed o where o.placement > p.placement) as worse_count,
            (select count(*)::int from parsed o where o.placement = p.placement) as tied_count
        from parsed p
    loop
        v_worse := rec.worse_count;
        v_tied := rec.tied_count;
        if v_n > 1 then
            v_actual    := (v_worse::numeric + 0.5 * greatest(v_tied - 1, 0)) / (v_n - 1);
            v_avg_other := (v_total - rec.mmr_before)::numeric / (v_n - 1);
        else
            v_actual    := 0.5;
            v_avg_other := rec.mmr_before;
        end if;
        v_expected := 1.0 / (1.0 + power(10.0, (v_avg_other - rec.mmr_before) / 400.0));
        v_delta    := round(32 * (v_actual - v_expected));
        v_new_mmr  := rec.mmr_before + v_delta;

        if rec.placement = 1 and v_num_first = 1 then
            v_res := 'win';
        elsif rec.placement = 1 then
            v_res := 'draw';
        else
            v_res := 'loss';
        end if;

        insert into public.match_participants
            (match_id, profile_id, display_name, placement, score, mmr_before, mmr_after)
        values
            (v_match_id, rec.profile_id, rec.display_name, rec.placement, rec.score,
             rec.mmr_before, case when rec.profile_id is null then null else v_new_mmr end);

        if rec.profile_id is not null then
            insert into public.game_stats
                (profile_id, game_id, mmr, wins, losses, draws, streak, best_streak, matches_played)
            values
                (rec.profile_id, p_game, v_new_mmr,
                 (v_res = 'win')::int, (v_res = 'loss')::int, (v_res = 'draw')::int,
                 (v_res = 'win')::int, (v_res = 'win')::int, 1)
            on conflict (profile_id, game_id) do update set
                mmr            = v_new_mmr,
                wins           = public.game_stats.wins   + (v_res = 'win')::int,
                losses         = public.game_stats.losses + (v_res = 'loss')::int,
                draws          = public.game_stats.draws  + (v_res = 'draw')::int,
                streak         = case when v_res = 'win' then greatest(public.game_stats.streak, 0) + 1 else 0 end,
                best_streak    = greatest(public.game_stats.best_streak,
                                          case when v_res = 'win' then greatest(public.game_stats.streak, 0) + 1 else 0 end),
                matches_played = public.game_stats.matches_played + 1,
                updated_at     = now();

            select streak into v_streak from public.game_stats
            where profile_id = rec.profile_id and game_id = p_game;

            update public.profiles
            set xp = xp + case when v_res = 'win' then 25 when v_res = 'draw' then 12 else 6 end
            where id = rec.profile_id;

            perform public.award_if(rec.profile_id, 'first-match');
            if v_res = 'win' then perform public.award_if(rec.profile_id, 'first-win'); end if;
            if v_streak >= 5  then perform public.award_if(rec.profile_id, 'streak-5');  end if;
            if v_streak >= 10 then perform public.award_if(rec.profile_id, 'streak-10'); end if;
        else
            v_streak := 0;
        end if;

        v_results := v_results || jsonb_build_object(
            'profile_id', rec.profile_id,
            'result',     v_res,
            'mmr_before', rec.mmr_before,
            'mmr_after',  v_new_mmr,
            'mmr_delta',  v_delta,
            'streak',     v_streak
        );
    end loop;

    return jsonb_build_object('match_id', v_match_id, 'participants', v_results);
end;
$$;

-- 4. MCP OAuth token family tracking, expiry/retention indexes, and constraints.
ALTER TABLE public.mcp_oauth_tokens
    ADD COLUMN IF NOT EXISTS family_id uuid;
UPDATE public.mcp_oauth_tokens SET family_id = gen_random_uuid() WHERE family_id IS NULL;
ALTER TABLE public.mcp_oauth_tokens
    ALTER COLUMN family_id SET DEFAULT gen_random_uuid(),
    ALTER COLUMN family_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS mcp_oauth_tokens_family_active_idx
    ON public.mcp_oauth_tokens (family_id) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS mcp_oauth_codes_expires_at_idx
    ON public.mcp_oauth_codes (expires_at);
CREATE INDEX IF NOT EXISTS mcp_oauth_tokens_access_expires_at_idx
    ON public.mcp_oauth_tokens (access_expires_at);
CREATE INDEX IF NOT EXISTS mcp_oauth_tokens_refresh_expires_at_idx
    ON public.mcp_oauth_tokens (refresh_expires_at) WHERE refresh_expires_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS mcp_personal_tokens_expires_at_idx
    ON public.mcp_personal_tokens (expires_at) WHERE expires_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS mcp_audit_logs_created_at_idx
    ON public.mcp_audit_logs (created_at);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'mcp_oauth_clients_secret_required_check'
          AND conrelid = 'public.mcp_oauth_clients'::regclass
    ) THEN
        ALTER TABLE public.mcp_oauth_clients
            ADD CONSTRAINT mcp_oauth_clients_secret_required_check
            CHECK (token_endpoint_auth_method = 'none' OR length(btrim(client_secret_hash)) > 0) NOT VALID;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'mcp_external_servers_secret_required_check'
          AND conrelid = 'public.mcp_external_servers'::regclass
    ) THEN
        ALTER TABLE public.mcp_external_servers
            ADD CONSTRAINT mcp_external_servers_secret_required_check
            CHECK (auth_type = 'none' OR secret_enc IS NOT NULL) NOT VALID;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'interview_sessions_status_check'
          AND conrelid = 'public.interview_sessions'::regclass
    ) THEN
        ALTER TABLE public.interview_sessions
            ADD CONSTRAINT interview_sessions_status_check
            CHECK (status IN ('active', 'ended')) NOT VALID;
    END IF;
END
$$;

-- 5. Atomic AI spend monthly counter and idempotent per-account reservation ledger.
CREATE TABLE IF NOT EXISTS public.ai_spend_months (
    spend_month date PRIMARY KEY,
    cost_cents numeric(18,6) NOT NULL DEFAULT 0 CHECK (cost_cents >= 0),
    updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.ai_spend_months (spend_month, cost_cents, updated_at)
SELECT date_trunc('month', occurred_at AT TIME ZONE 'UTC')::date,
       coalesce(sum(cost_cents), 0),
       now()
FROM public.ai_usage_ledger
GROUP BY 1
ON CONFLICT (spend_month) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.ai_account_reservations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    spend_date date NOT NULL,
    reserved_cents numeric(18,6) NOT NULL CHECK (reserved_cents >= 0),
    settled_cents numeric(18,6) CHECK (settled_cents IS NULL OR settled_cents >= 0),
    status text NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved', 'settled', 'uncertain')),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ai_account_reservations_profile_date_idx
    ON public.ai_account_reservations (profile_id, spend_date);
CREATE INDEX IF NOT EXISTS ai_account_reservations_created_at_idx
    ON public.ai_account_reservations (created_at);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ml_readonly') THEN
        REVOKE SELECT ON TABLE public.ai_spend_months FROM ml_readonly;
        REVOKE SELECT ON TABLE public.ai_account_reservations FROM ml_readonly;
    END IF;
END
$$;

-- 6. Partial expression index for study_events activity_day lookups.
CREATE INDEX IF NOT EXISTS study_events_profile_activity_day_idx
    ON public.study_events (profile_id, (payload->>'date') DESC)
    WHERE kind = 'activity_day';

-- 7. Fix company member access projection write-skew race: lock company_accounts
--    FOR SHARE once before updating public.profiles (matches account->profile lock
--    order of project_company_account_access, avoiding deadlocks and duplicate scans).
CREATE OR REPLACE FUNCTION billing.project_company_member_access() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'billing', 'public'
    AS $$
DECLARE
    subjects uuid[];
    subject uuid;
    next_until timestamptz;
BEGIN
    IF tg_op = 'UPDATE' AND old.profile_id IS DISTINCT FROM new.profile_id THEN
        subjects := ARRAY[old.profile_id, new.profile_id];
    ELSIF tg_op = 'DELETE' THEN
        subjects := ARRAY[old.profile_id];
    ELSE
        subjects := ARRAY[new.profile_id];
    END IF;

    FOREACH subject IN ARRAY subjects LOOP
        SELECT a.access_until
          INTO next_until
          FROM billing.company_members m
          JOIN billing.company_accounts a ON a.id = m.company_id
         WHERE m.profile_id = subject
           AND m.has_seat
           FOR SHARE OF a;

        UPDATE public.profiles p
           SET company_access_until = next_until
         WHERE p.id = subject
           AND p.company_access_until IS DISTINCT FROM next_until;
    END LOOP;
    RETURN NULL;
END
$$;

-- 8. Tighten billing.company_accounts & billing.company_invitations constraints (NOT VALID).
DO $$
BEGIN
    IF to_regclass('billing.company_accounts') IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conname = 'company_accounts_price_pair_check'
              AND conrelid = 'billing.company_accounts'::regclass
        ) THEN
            ALTER TABLE billing.company_accounts
                ADD CONSTRAINT company_accounts_price_pair_check
                CHECK ((unit_cents IS NULL) = (currency IS NULL)) NOT VALID;
        END IF;
        IF NOT EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conname = 'company_accounts_auto_join_domain_nonempty_check'
              AND conrelid = 'billing.company_accounts'::regclass
        ) THEN
            ALTER TABLE billing.company_accounts
                ADD CONSTRAINT company_accounts_auto_join_domain_nonempty_check
                CHECK (auto_join_domain IS NULL OR length(auto_join_domain) > 0) NOT VALID;
        END IF;
    END IF;

    IF to_regclass('billing.company_invitations') IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conname = 'company_invitations_accept_revoke_exclusive_check'
              AND conrelid = 'billing.company_invitations'::regclass
        ) THEN
            ALTER TABLE billing.company_invitations
                ADD CONSTRAINT company_invitations_accept_revoke_exclusive_check
                CHECK (accepted_at IS NULL OR revoked_at IS NULL) NOT VALID;
        END IF;
        IF NOT EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conname = 'company_invitations_expires_after_created_check'
              AND conrelid = 'billing.company_invitations'::regclass
        ) THEN
            ALTER TABLE billing.company_invitations
                ADD CONSTRAINT company_invitations_expires_after_created_check
                CHECK (expires_at > created_at) NOT VALID;
        END IF;
    END IF;
END
$$;

-- 9. Pin search_path on billing & POS trigger/helper functions, add FOR SHARE
--    on cashier_sessions in pos_session_event_write_guard, and harden JSONB
--    numeric casts in returns_validate_sale_refunds.
DO $$
BEGIN
    IF to_regprocedure('billing.project_plan_compatibility_columns()') IS NOT NULL THEN
        ALTER FUNCTION billing.project_plan_compatibility_columns()
            SET search_path TO 'pg_catalog', 'billing', 'public';
    END IF;
    IF to_regprocedure('billing.remember_plan_price_alias_for_book(text, text, text, text)') IS NOT NULL THEN
        ALTER FUNCTION billing.remember_plan_price_alias_for_book(text, text, text, text)
            SET search_path TO 'pg_catalog', 'billing', 'public';
    END IF;
    IF to_regprocedure('public.pos_session_after_force_close(text, timestamp with time zone)') IS NOT NULL THEN
        ALTER FUNCTION public.pos_session_after_force_close(text, timestamp with time zone)
            SET search_path TO 'pg_catalog', 'public', 'commerce';
    END IF;
    IF to_regprocedure('public.pos_session_late_sale_allowed(text, timestamp with time zone, jsonb)') IS NOT NULL THEN
        ALTER FUNCTION public.pos_session_late_sale_allowed(text, timestamp with time zone, jsonb)
            SET search_path TO 'pg_catalog', 'public', 'commerce';
    END IF;
    IF to_regprocedure('public.pos_session_late_refund_cash_allowed(text, timestamp with time zone, text, text, text)') IS NOT NULL THEN
        ALTER FUNCTION public.pos_session_late_refund_cash_allowed(text, timestamp with time zone, text, text, text)
            SET search_path TO 'pg_catalog', 'public', 'commerce';
    END IF;
    IF to_regprocedure('public.validate_pos_session_event_window(uuid, text, text, text, timestamp with time zone, text, text)') IS NOT NULL THEN
        ALTER FUNCTION public.validate_pos_session_event_window(uuid, text, text, text, timestamp with time zone, text, text)
            SET search_path TO 'pg_catalog', 'public', 'commerce';
    END IF;
    IF to_regprocedure('public.pos_session_event_recheck()') IS NOT NULL THEN
        ALTER FUNCTION public.pos_session_event_recheck()
            SET search_path TO 'pg_catalog', 'public', 'commerce';
    END IF;
    IF to_regprocedure('public.cash_return_validate(text)') IS NOT NULL THEN
        ALTER FUNCTION public.cash_return_validate(text)
            SET search_path TO 'pg_catalog', 'public', 'commerce';
    END IF;
    IF to_regprocedure('public.returns_recheck_cash_reference()') IS NOT NULL THEN
        ALTER FUNCTION public.returns_recheck_cash_reference()
            SET search_path TO 'pg_catalog', 'public', 'commerce';
    END IF;
    IF to_regprocedure('public.sales_recheck_return_refunds()') IS NOT NULL THEN
        ALTER FUNCTION public.sales_recheck_return_refunds()
            SET search_path TO 'pg_catalog', 'public', 'commerce';
    END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.pos_session_event_write_guard() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public', 'commerce'
    AS $$
DECLARE
    linked cashier_sessions%ROWTYPE;
    event_ts timestamp with time zone;
    late_allowed boolean := false;
BEGIN
    IF NEW.deleted_at IS NOT NULL OR NEW.session_id IS NULL THEN
        RETURN NULL;
    END IF;
    SELECT * INTO linked FROM cashier_sessions WHERE id = NEW.session_id AND deleted_at IS NULL FOR SHARE;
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

CREATE OR REPLACE FUNCTION public.returns_validate_sale_refunds(sale_key text) RETURNS void
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public', 'commerce'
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
          AND CASE
              WHEN NULLIF(btrim(line->>'product_id'), '') IS NULL THEN true
              WHEN NULLIF(btrim(line->>'quantity_returned'), '') IS NULL THEN true
              WHEN (line->>'quantity_returned') ~ '^-?[0-9]+(\.[0-9]+)?$'
                  THEN (line->>'quantity_returned')::numeric <= 0
              ELSE true
          END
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

-- 10. Missing company_id indexes on POS kitchen tables and modifier bounds check.
SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    IF to_regclass('pos_kitchen_tickets') IS NOT NULL THEN
        CREATE INDEX IF NOT EXISTS idx_pos_kitchen_tickets_company
            ON pos_kitchen_tickets (company_id);
    END IF;
    IF to_regclass('pos_kitchen_ticket_items') IS NOT NULL THEN
        CREATE INDEX IF NOT EXISTS idx_pos_kitchen_ticket_items_company
            ON pos_kitchen_ticket_items (company_id);
    END IF;
    IF to_regclass('pos_modifier_groups') IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1 FROM pg_constraint WHERE conname = 'pos_modifier_groups_min_max_check'
        ) THEN
            ALTER TABLE pos_modifier_groups
                ADD CONSTRAINT pos_modifier_groups_min_max_check
                CHECK (max_select IS NULL OR max_select >= min_select) NOT VALID;
        END IF;
    END IF;
END
$erp$;
