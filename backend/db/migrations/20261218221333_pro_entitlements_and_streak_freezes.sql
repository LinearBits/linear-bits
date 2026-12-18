-- Migration: 20261218221333_pro_entitlements_and_streak_freezes.sql
-- Created by `npm run new-migration -- pro_entitlements_and_streak_freezes`
--
-- Restore dedicated DB-driven Pro flags for features that previously piggybacked
-- on `premium_content` (opened to signed-in Free by 20261218022800), and move
-- monthly streak freeze allowances into `billing.entitlements` / `grant_rules`
-- so Admin → Billing Catalog controls every Pro gate uniformly:
--   1. `company_loops` (flag, Pro-only): Mid & Senior company interview loop
--      playbooks and exact company frequency/recency analytics.
--   2. `depth_rooms` (flag, Pro-only): Depth Rooms (the deep interactive half
--      of Memory House; regular Memory Rooms and the Gallery Tour stay free).
--   3. `streak_freezes` (meter, month): Free 1/mo, Starter 1/mo, Pro 4/mo.

-- 1. Register entitlements idempotently.
INSERT INTO billing.entitlements (
  key, service_id, kind, unit, reset_period, rollover, display_name, description, active, updated_at, rollover_cap_periods
)
VALUES
  (
    'company_loops',
    'learn',
    'flag',
    '',
    'never',
    false,
    'Company interview loops (Mid & Senior)',
    'Mid and Senior company hiring-loop playbooks, rubrics, high-cut rationales, candidate tips, and exact company frequency/recency analytics. Junior rounds and basic company counts stay free.',
    true,
    now(),
    0
  ),
  (
    'depth_rooms',
    'learn',
    'flag',
    '',
    'never',
    false,
    'Depth Rooms',
    'Deep interactive Memory House rooms with layered code overlays, facts, causal probes, and standalone comparison solutions. Regular Memory Rooms and the Gallery Tour stay free.',
    true,
    now(),
    0
  ),
  (
    'streak_freezes',
    'learn',
    'meter',
    'freeze',
    'month',
    false,
    'Streak freeze shields',
    'Monthly streak-freeze shields counted in the learner''s local calendar month to bridge travel or onsite interview days.',
    true,
    now(),
    0
  )
ON CONFLICT (key) DO NOTHING;

-- 2. Seed plan grant rules (Pro gets company_loops + depth_rooms + 4 freezes/mo;
--    Free and legacy Starter get 1 freeze/mo).
INSERT INTO billing.grant_rules (source_kind, source_id, entitlement_key, amount, content_ref_type, content_ref_id)
VALUES
  ('plan', 'pro', 'company_loops', NULL, '', ''),
  ('plan', 'pro', 'depth_rooms', NULL, '', ''),
  ('plan', 'free', 'streak_freezes', 1, '', ''),
  ('plan', 'starter', 'streak_freezes', 1, '', ''),
  ('plan', 'pro', 'streak_freezes', 4, '', '')
ON CONFLICT (source_kind, source_id, entitlement_key, content_ref_type, content_ref_id) DO NOTHING;

-- 3. Mirror the new Pro flags in public.plan_catalog.features without dropping
--    any operator-customized entries.
UPDATE public.plan_catalog
SET features = (
      SELECT array_agg(DISTINCT f ORDER BY f)
      FROM unnest(features || ARRAY['company_loops', 'depth_rooms']::text[]) AS f
    ),
    updated_at = now()
WHERE id = 'pro';
