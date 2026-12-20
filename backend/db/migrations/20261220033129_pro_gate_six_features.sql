-- Migration: 20261220033129_pro_gate_six_features.sql
-- Created by `npm run new-migration -- pro_gate_six_features`
--
-- Make six existing-flag learning & interview-prep features strictly Pro-only
-- (removing them from both `free` and legacy `starter`):
--   1. `debug_trace`       (plus `debug_traces` = 0/day on free & starter)
--   2. `extra_solutions`   (keep only `python` in siteLayout.freeSolutionLanguages)
--   3. `games`             (Game Dojos / Problem Arcade)
--   4. `timed_assessments` (plus `timed_assessment_starts` = 0/week on free & starter)
--   5. `printable_packs`   (plus `printable_pack_exports` = 0/month on free & starter)
--   6. `plans`             (curated sets, company problem sets, session builder & saved plans;
--                           Free Practice Plan and Junior company playbooks stay open in-app)

-- 1. Remove the six plan-level flag grant rules from Free and legacy Starter.
DELETE FROM billing.grant_rules
WHERE source_kind = 'plan'
  AND source_id IN ('free', 'starter')
  AND entitlement_key IN (
    'debug_trace',
    'extra_solutions',
    'games',
    'timed_assessments',
    'printable_packs',
    'plans'
  )
  AND content_ref_type = ''
  AND content_ref_id = '';

-- 2. Ensure Pro holds all six flags idempotently.
INSERT INTO billing.grant_rules (source_kind, source_id, entitlement_key, amount, content_ref_type, content_ref_id)
VALUES
  ('plan', 'pro', 'debug_trace', NULL, '', ''),
  ('plan', 'pro', 'extra_solutions', NULL, '', ''),
  ('plan', 'pro', 'games', NULL, '', ''),
  ('plan', 'pro', 'timed_assessments', NULL, '', ''),
  ('plan', 'pro', 'printable_packs', NULL, '', ''),
  ('plan', 'pro', 'plans', NULL, '', '')
ON CONFLICT (source_kind, source_id, entitlement_key, content_ref_type, content_ref_id) DO NOTHING;

-- 3. Zero the three associated meters on Free and legacy Starter.
INSERT INTO billing.grant_rules (source_kind, source_id, entitlement_key, amount, content_ref_type, content_ref_id)
VALUES
  ('plan', 'free', 'debug_traces', 0, '', ''),
  ('plan', 'starter', 'debug_traces', 0, '', ''),
  ('plan', 'free', 'timed_assessment_starts', 0, '', ''),
  ('plan', 'starter', 'timed_assessment_starts', 0, '', ''),
  ('plan', 'free', 'printable_pack_exports', 0, '', ''),
  ('plan', 'starter', 'printable_pack_exports', 0, '', '')
ON CONFLICT (source_kind, source_id, entitlement_key, content_ref_type, content_ref_id)
DO UPDATE SET amount = 0;

-- 4. Restrict free reference solution languages to Python only (`go`, `java`,
--    and `typescript` require `extra_solutions` on Pro).
UPDATE public.site_config
SET value = CASE
      WHEN jsonb_typeof(value) = 'object'
        THEN jsonb_set(value, '{freeSolutionLanguages}', '["python"]'::jsonb, true)
      ELSE value
    END,
    updated_at = CASE
      WHEN jsonb_typeof(value) = 'object' THEN now()
      ELSE updated_at
    END
WHERE key = 'siteLayout';

-- 5. Sync billing.plans and public.plan_catalog features & descriptions.
UPDATE billing.plans
SET description = 'The full learning library, Python reference solutions, Memory Rooms, Doodles, Code Insights, Similarity, the Free Practice Plan, Junior company playbooks, and practice saved in this browser, with a daily taste of hosted runs, one scheduling link, and one live Canvas board.',
    updated_at = now()
WHERE id = 'free';

UPDATE billing.plans
SET description = 'Your progress, notes, drafts, and plans saved to your account on every device, plus Go, Java, and TypeScript solutions, Debug Trace, Game Dojos, curated practice plans, timed mock assessments, printable study packs, Mid/Senior company loops, Depth Rooms, hosted code runs, AI coaching, more live Canvas boards and scheduling links, and managed AI Apply.',
    updated_at = now()
WHERE id = 'pro';

UPDATE public.plan_catalog
SET description = 'The full learning library, Python reference solutions, Memory Rooms, Doodles, Code Insights, Similarity, the Free Practice Plan, Junior company playbooks, and practice saved in this browser, with a daily taste of hosted runs, one scheduling link, and one live Canvas board.',
    features = COALESCE(
      (
        SELECT array_agg(f ORDER BY f)
        FROM unnest(features) AS f
        WHERE f NOT IN (
          'debug_trace',
          'extra_solutions',
          'games',
          'timed_assessments',
          'printable_packs',
          'plans'
        )
      ),
      ARRAY[]::text[]
    ),
    updated_at = now()
WHERE id = 'free';

UPDATE public.plan_catalog
SET features = COALESCE(
      (
        SELECT array_agg(f ORDER BY f)
        FROM unnest(features) AS f
        WHERE f NOT IN (
          'debug_trace',
          'extra_solutions',
          'games',
          'timed_assessments',
          'printable_packs',
          'plans'
        )
      ),
      ARRAY[]::text[]
    ),
    updated_at = now()
WHERE id = 'starter';

UPDATE public.plan_catalog
SET description = 'Your progress, notes, drafts, and plans saved to your account on every device, plus Go, Java, and TypeScript solutions, Debug Trace, Game Dojos, curated practice plans, timed mock assessments, printable study packs, Mid/Senior company loops, Depth Rooms, hosted code runs, AI coaching, more live Canvas boards and scheduling links, and managed AI Apply.',
    features = (
      SELECT array_agg(DISTINCT f ORDER BY f)
      FROM unnest(
        features || ARRAY[
          'debug_trace',
          'extra_solutions',
          'games',
          'timed_assessments',
          'printable_packs',
          'plans'
        ]::text[]
      ) AS f
    ),
    updated_at = now()
WHERE id = 'pro';

-- 6. Keep Help CMS copy (`help-free` and `help-pro`) aligned with live entitlements.
UPDATE public.pages
SET content = jsonb_set(
      content,
      '{root}',
      (
        SELECT jsonb_agg(
          CASE
            WHEN elem->>'id' = 'help-free' THEN jsonb_set(
              elem,
              '{data,body}',
              to_jsonb(
                'What is free?

Sign in free to open every problem across Easy, Medium, and Hard, every lesson, and every topic checkpoint — including Python reference solutions, Memory Rooms, the Scene Book, Doodles, Code Insights, Similarity, spaced review, the 24-problem Free Practice Plan, and Junior company interview playbooks. Without an account, every Easy problem and the Free Practice Plan are open right away, while Medium and Hard problems show a read-only preview of the problem statement until you sign in free. Supported code runs in your browser, and your progress, notes, drafts, and review history are saved in this browser.

A free account also gives you a small daily taste of hosted code runs, one personal scheduling link, and one live Canvas board, keeps your bookmarks, tags, and profile with the account, and gives you the Jobs tools.'::text
              )
            )
            WHEN elem->>'id' = 'help-pro' THEN jsonb_set(
              elem,
              '{data,body}',
              to_jsonb(
                'What does Pro add?

Pro saves your progress, notes, drafts, plans, and review history to your account on every device; you can choose to keep them on one device instead. It adds Go, Java, and TypeScript reference solutions with multi-language replay; step-through Debug Trace (hosted and browser-local); Game Dojos and embedded problem games; curated Practice Plans, company problem sets, and the custom session builder; timed mock assessments; printable PDF study packs; Mid and Senior company interview loop playbooks, exact company frequency analytics, and Tech Prep timed drills and incident rubrics; Depth Rooms; higher allowances for hosted code runs and verified submissions; the AI Coach and solution review; more live Canvas boards, guests, Video Creatives, and scheduling links; monthly certification claims; managed AI Apply and other hosted Jobs tools; and priority support. Current prices and billing cycles are on the Pricing page; the price you see at checkout is the price you pay.'::text
              )
            )
            ELSE elem
          END
        )
        FROM jsonb_array_elements(content->'root') AS elem
      ),
      false
    )
WHERE slug = 'help'
  AND jsonb_typeof(content->'root') = 'array';
