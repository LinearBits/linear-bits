-- Migration: 20261209003426_platform_schema_integrity_and_indexes.sql
-- Created by `npm run new-migration -- platform_schema_integrity_and_indexes`
--
-- 1. Make provision_personal_tenant_before/after resolve suite schemas
--    dynamically (kernel -> public fallback under ERP_SUITE_SCHEMAS=none).
-- 2. Switch learning_coaching_notes FK to ON DELETE CASCADE so profile
--    cascades do not deadlock, and add missing composite FK indexes.
-- 3. Make submit_match_result safe on repeated calls within one transaction
--    and award 0.5 actual score on ties/draws instead of 1.0.
-- 4. Filter soft-deleted kernel.stripe_invoices in billing.unified_revenue_ledger
--    and anonymous profiles in public.leaderboard_global.
-- 5. Drop redundant non-unique indexes mirroring UNIQUE constraints.

CREATE OR REPLACE FUNCTION public.provision_personal_tenant_before() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path = pg_catalog, public, pg_temp
    AS $$
DECLARE
    new_tid uuid;
    ws_name text;
    ws_code text;
    prev_bypass text;
    erp_schema text;
BEGIN
    IF NEW.is_anonymous THEN
        IF NEW.personal_tenant_id IS NULL THEN
            NEW.personal_tenant_id := kernel.system_tenant_id();
        END IF;
        RETURN NEW;
    END IF;

    IF NEW.personal_tenant_id IS NULL OR NEW.personal_tenant_id = kernel.system_tenant_id() THEN
        new_tid := gen_random_uuid();
        ws_name := COALESCE(NULLIF(btrim(NEW.display_name), ''), 'Personal Workspace');
        ws_code := 'personal-' || substr(replace(new_tid::text, '-', ''), 1, 12);
        erp_schema := CASE WHEN to_regclass('kernel.tenants') IS NULL THEN 'public' ELSE 'kernel' END;
        prev_bypass := current_setting('app.bypass_rls', true);
        PERFORM set_config('app.bypass_rls', 'true', true);
        EXECUTE format(
            'INSERT INTO %I.tenants (id, name, code, tenant_type, is_active)
             VALUES ($1, $2, $3, ''personal'', true)
             ON CONFLICT (id) DO NOTHING',
            erp_schema
        ) USING new_tid, ws_name, ws_code;
        EXECUTE format(
            'INSERT INTO %I.companies (id, tenant_id, name, code, is_active, currency)
             VALUES ($1, $2, $3, ''PERSONAL'', true, ''USD'')
             ON CONFLICT (id) DO NOTHING',
            erp_schema
        ) USING new_tid::text, new_tid, ws_name;
        PERFORM set_config('app.bypass_rls', COALESCE(prev_bypass, ''), true);
        NEW.personal_tenant_id := new_tid;
    END IF;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.provision_personal_tenant_after() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path = pg_catalog, public, pg_temp
    AS $$
DECLARE
    prev_bypass text;
    erp_schema text;
BEGIN
    IF NOT NEW.is_anonymous AND NEW.personal_tenant_id <> kernel.system_tenant_id() THEN
        erp_schema := CASE WHEN to_regclass('kernel.tenants') IS NULL THEN 'public' ELSE 'kernel' END;
        prev_bypass := current_setting('app.bypass_rls', true);
        PERFORM set_config('app.bypass_rls', 'true', true);
        EXECUTE format(
            'UPDATE %I.tenants
                SET owner_profile_id = $1, updated_at = now()
              WHERE id = $2
                AND tenant_type = ''personal''
                AND owner_profile_id IS NULL',
            erp_schema
        ) USING NEW.id, NEW.personal_tenant_id;
        PERFORM set_config('app.bypass_rls', COALESCE(prev_bypass, ''), true);
    END IF;
    RETURN NULL;
END;
$$;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.learning_coaching_notes'::regclass
          AND conname = 'learning_coaching_notes_learner_profile_id_educator_profil_fkey'
          AND confdeltype <> 'c'
    ) THEN
        ALTER TABLE public.learning_coaching_notes
            DROP CONSTRAINT learning_coaching_notes_learner_profile_id_educator_profil_fkey,
            ADD CONSTRAINT learning_coaching_notes_learner_profile_id_educator_profil_fkey
                FOREIGN KEY (learner_profile_id, educator_profile_id)
                REFERENCES public.learning_coaching_shares(learner_profile_id, educator_profile_id)
                ON DELETE CASCADE;
    END IF;
END
$$;

CREATE INDEX IF NOT EXISTS learning_coaching_notes_learner_educator_idx
    ON public.learning_coaching_notes (learner_profile_id, educator_profile_id);
DROP INDEX IF EXISTS public.learning_coaching_notes_learner_profile_id_idx;

CREATE INDEX IF NOT EXISTS items_topic_course_idx
    ON public.items (topic_id, course_id);

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.items'::regclass
          AND conname = 'items_topic_course_fkey'
          AND NOT convalidated
    ) THEN
        ALTER TABLE public.items VALIDATE CONSTRAINT items_topic_course_fkey;
    END IF;
END
$$;

CREATE INDEX IF NOT EXISTS voice_jobs_profile_owner_idx
    ON public.voice_jobs (profile_id, owner_key);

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
begin
    if p_participants is null or jsonb_typeof(p_participants) <> 'array'
       or jsonb_array_length(p_participants) = 0 then
        raise exception 'p_participants must be a non-empty json array';
    end if;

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

CREATE OR REPLACE VIEW billing.unified_revenue_ledger AS
SELECT
    'pad_stripe'::text AS source,
    p.stripe_object_id AS external_id,
    p.kind AS entry_kind,
    COALESCE(p.erp_tenant_id, kernel.system_tenant_id()) AS tenant_id,
    CASE WHEN p.kind = 'refund' THEN -p.amount_minor ELSE p.amount_minor END AS amount_minor,
    lower(p.currency) AS currency,
    p.erp_invoice_id,
    p.erp_invoice_number,
    CASE WHEN p.posted_at IS NOT NULL THEN 'posted' ELSE 'pending' END AS status,
    p.occurred_at,
    p.posted_at
FROM billing.erp_revenue_postings p
UNION ALL
SELECT
    'erp_saas'::text AS source,
    si.stripe_invoice_id AS external_id,
    'subscription_invoice'::text AS entry_kind,
    si.tenant_id,
    si.amount_paid::bigint AS amount_minor,
    lower(COALESCE(si.currency, 'usd')) AS currency,
    si.id AS erp_invoice_id,
    COALESCE(si.stripe_invoice_id, si.id) AS erp_invoice_number,
    COALESCE(si.status, 'draft') AS status,
    COALESCE(si.paid_at, si.created_at) AS occurred_at,
    si.paid_at AS posted_at
FROM kernel.stripe_invoices si
WHERE si.deleted_at IS NULL;

CREATE OR REPLACE FUNCTION public.leaderboard_global(p_limit integer DEFAULT 50)
RETURNS TABLE(rank bigint, profile_id uuid, display_name text, avatar_seed text, level integer, xp integer)
    LANGUAGE sql STABLE
    SET search_path TO 'pg_catalog', 'public', 'kernel', 'commerce', 'supply', 'finance', 'people', 'crm_ops', 'analytics', 'automation'
    AS $$
    select row_number() over (order by p.xp desc) as rank,
           p.id, p.display_name, p.avatar_seed, p.level, p.xp
    from public.profiles p
    where not p.is_anonymous
    order by p.xp desc
    limit greatest(p_limit, 1);
$$;

-- Drop redundant non-unique indexes that mirror UNIQUE constraints on Pad schemas.
DROP INDEX IF EXISTS public.pages_slug_idx;
DROP INDEX IF EXISTS public.profiles_email_idx;
DROP INDEX IF EXISTS public.study_group_passes_code_idx;
DROP INDEX IF EXISTS linear_job.jobtrace_companies_slug_idx;

-- Composite FK supporting indexes on linear_job employer ATS tables.
CREATE INDEX IF NOT EXISTS employer_applicant_assignments_submission_org_idx
    ON linear_job.employer_applicant_assignments (submission_id, organization_id);
CREATE INDEX IF NOT EXISTS employer_applicant_events_submission_org_idx
    ON linear_job.employer_applicant_events (submission_id, organization_id);
CREATE INDEX IF NOT EXISTS employer_applicant_notes_submission_org_idx
    ON linear_job.employer_applicant_notes (submission_id, organization_id);
CREATE INDEX IF NOT EXISTS employer_application_submissions_posting_org_idx
    ON linear_job.employer_application_submissions (posting_id, organization_id);
CREATE INDEX IF NOT EXISTS employer_interviews_submission_org_idx
    ON linear_job.employer_interviews (submission_id, organization_id);
CREATE INDEX IF NOT EXISTS employer_message_threads_submission_org_idx
    ON linear_job.employer_message_threads (submission_id, organization_id);
CREATE INDEX IF NOT EXISTS employer_messages_thread_org_idx
    ON linear_job.employer_messages (thread_id, organization_id);
