-- Migration: 20261215055805_pad_server_learning_activity_days.sql
--
-- One server-owned learning streak (gap analysis C1, C2, B12):
--
-- 1. learning_activity_days records every learning write the server accepts,
--    not only the onboarding room, recalls and runs: lesson reads, checkpoint
--    and review grades, practice attempts, type-along, memory-room study and
--    the daily challenge. GET /api/learning/streak, the heatmap and the
--    certificate day-streak evidence all read it. `day` stays the UTC date and
--    first_at/last_at place each row on the learner's own calendar.
-- 2. learning_activity_time_zones keeps the IANA zone the learner's client last
--    reported, so certificates, mobile and the web count the same local days.
-- 3. A one-off backfill seeds the last 400 days from the server-stamped
--    evidence already stored, so existing streaks survive the switch.
--    Client-pushed study_events activity days are deliberately not copied:
--    they are device claims, and the streak is server-owned.

ALTER TABLE public.learning_activity_days
    DROP CONSTRAINT IF EXISTS learning_activity_days_kind_check,
    ADD CONSTRAINT learning_activity_days_kind_check CHECK (kind = ANY (ARRAY[
        'onboarding_room'::text, 'recall'::text, 'run'::text,
        'lesson_read'::text, 'checkpoint'::text, 'review'::text, 'attempt'::text,
        'typealong'::text, 'memory_room'::text, 'daily'::text
    ]));

COMMENT ON TABLE public.learning_activity_days IS
  'UTC days on which the server accepted a learning write from the learner, per kind. One row per (profile, UTC day, kind); first_at and last_at place it on the learner''s local calendar. The source of the day streak, the activity heatmap and certificate day-streak evidence.';

CREATE TABLE IF NOT EXISTS public.learning_activity_time_zones (
    profile_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
    time_zone text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT learning_activity_time_zones_time_zone_check
        CHECK (length(btrim(time_zone)) BETWEEN 1 AND 64)
);

COMMENT ON TABLE public.learning_activity_time_zones IS
  'The IANA time zone the learner''s own client last reported to GET /api/learning/streak (?tz=). Server-side day streaks (certificate evidence, clients that send no zone) are counted on this calendar; UTC when absent.';

WITH evidence (profile_id, at, kind) AS (
    SELECT lr.profile_id, lr.read_at, 'lesson_read'
    FROM public.lesson_reads lr
    WHERE lr.read_at >= now() - interval '400 days'
    UNION ALL
    SELECT a.profile_id, a.created_at,
           CASE WHEN a.kind = 'learning_event' AND a.detail ? 'fsrsGrade' THEN 'review' ELSE 'attempt' END
    FROM public.problem_attempts a
    WHERE a.created_at >= now() - interval '400 days'
    UNION ALL
    SELECT c.profile_id, c.consumed_at, 'run'
    FROM public.learning_run_challenges c
    WHERE c.consumed_at IS NOT NULL AND c.consumed_at >= now() - interval '400 days'
    UNION ALL
    SELECT ar.profile_id, ar.passed_at,
           CASE WHEN ar.checkpoint_id LIKE 'recall-dojo:%' THEN 'recall' ELSE 'checkpoint' END
    FROM public.assessment_results ar
    WHERE ar.passed_at IS NOT NULL AND ar.passed_at >= now() - interval '400 days'
      AND ar.checkpoint_id NOT LIKE 'mock:%'
    UNION ALL
    SELECT d.profile_id, d.completed_at, 'daily'
    FROM public.learning_daily_completions d
    WHERE d.completed_at >= now() - interval '400 days'
    UNION ALL
    SELECT m.profile_id, m.created_at, 'memory_room'
    FROM public.memory_room_recall_attempts m
    WHERE m.created_at >= now() - interval '400 days'
    UNION ALL
    SELECT s.profile_id, s.created_at, 'memory_room'
    FROM public.memory_room_drill_scores s
    WHERE s.created_at >= now() - interval '400 days'
    UNION ALL
    SELECT t.profile_id, t.updated_at, 'typealong'
    FROM public.typealong_progress t
    WHERE t.best_progress > 0 AND t.updated_at >= now() - interval '400 days'
),
grouped AS (
    SELECT e.profile_id,
           (e.at AT TIME ZONE 'utc')::date AS day,
           e.kind,
           min(e.at) AS first_at,
           max(e.at) AS last_at,
           least(count(*), 1000000)::integer AS n
    FROM evidence e
    WHERE e.at <= now()
      AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = e.profile_id)
    GROUP BY e.profile_id, (e.at AT TIME ZONE 'utc')::date, e.kind
)
INSERT INTO public.learning_activity_days (profile_id, day, kind, first_at, last_at, count)
SELECT g.profile_id, g.day, g.kind, g.first_at, g.last_at, g.n
FROM grouped g
ON CONFLICT (profile_id, day, kind) DO UPDATE SET
    first_at = least(public.learning_activity_days.first_at, excluded.first_at),
    last_at = greatest(coalesce(public.learning_activity_days.last_at, public.learning_activity_days.first_at), excluded.last_at),
    count = greatest(public.learning_activity_days.count, excluded.count);
