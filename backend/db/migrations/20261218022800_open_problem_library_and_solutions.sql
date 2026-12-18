-- Migration: 20261218022800_open_problem_library_and_solutions.sql
-- Created by `npm run new-migration -- open_problem_library_and_solutions`
--
-- Open the full problem and solution library to every signed-in Free and
-- legacy Starter account (while keeping signed-out guests on the Easy + 24-item
-- Free Practice Plan taster with a read-only preview on Medium/Hard problems),
-- grant personal scheduling (`scheduling`) to Free/Starter so their seeded
-- booking link is usable, add a daily hosted debug-trace taste (`debug_traces`
-- = 3/day) on Free, remove solution-view penalties from verified passes, and
-- align Plan Catalog, Billing Plans, and Help copy.

-- 1. Grant `premium_content` and `scheduling` to Free and legacy Starter.
INSERT INTO billing.grant_rules (source_kind, source_id, entitlement_key, amount, content_ref_type, content_ref_id)
VALUES
  ('plan', 'free', 'premium_content', NULL, '', ''),
  ('plan', 'starter', 'premium_content', NULL, '', ''),
  ('plan', 'free', 'scheduling', NULL, '', ''),
  ('plan', 'starter', 'scheduling', NULL, '', '')
ON CONFLICT (source_kind, source_id, entitlement_key, content_ref_type, content_ref_id) DO NOTHING;

-- 2. Give Free a daily taste of hosted debug traces (3/day, matching sandbox_runs),
--    preserving any higher or unlimited operator tuning.
INSERT INTO billing.grant_rules (source_kind, source_id, entitlement_key, amount, content_ref_type, content_ref_id)
VALUES ('plan', 'free', 'debug_traces', 3, '', '')
ON CONFLICT (source_kind, source_id, entitlement_key, content_ref_type, content_ref_id)
DO UPDATE SET amount = CASE
  WHEN billing.grant_rules.amount IS NULL THEN NULL
  ELSE GREATEST(billing.grant_rules.amount, 3)
END;

-- 3. Remove default difficulty-based plan-only `premium_content` paywalls on
--    problems while preserving offer-backed content rows.
DELETE FROM billing.paywalls
WHERE ref_type = 'problem'
  AND required_entitlement = 'premium_content'
  AND coalesce(btrim(required_offer_id), '') = '';

-- 4. If siteLayout customized freeSolutionLanguages to a subset, widen to all
--    four standard reference languages (go, python, java, typescript).
UPDATE public.site_config
SET value = CASE
      WHEN jsonb_typeof(value) = 'object' AND value ? 'freeSolutionLanguages'
        THEN jsonb_set(value, '{freeSolutionLanguages}', '["go", "python", "java", "typescript"]'::jsonb, true)
      ELSE value
    END,
    updated_at = CASE
      WHEN jsonb_typeof(value) = 'object' AND value ? 'freeSolutionLanguages' THEN now()
      ELSE updated_at
    END
WHERE key = 'siteLayout';

-- 5. Viewing open solution code no longer disqualifies verified passes from
--    attested completion or certification evidence.
UPDATE public.problem_progress
SET run_passed_assisted = false,
    solution_viewed_at = NULL,
    updated_at = now()
WHERE run_passed_assisted = true
   OR solution_viewed_at IS NOT NULL;

-- 6. Sync billing.plans and public.plan_catalog features & descriptions.
UPDATE billing.plans
SET description = 'The full learning library, reference solutions in every language, Memory Rooms, Doodles, Code Insights, Similarity, and practice saved in this browser, with a daily taste of hosted runs and debug traces, one scheduling link, and one live Canvas board.',
    updated_at = now()
WHERE id = 'free';

UPDATE billing.plans
SET description = 'Your progress, notes, drafts, and plans saved to your account on every device, plus hosted code runs, verified submissions, and debug traces, AI coaching and solution review, more live Canvas boards, guests, and scheduling links, and managed AI Apply.',
    updated_at = now()
WHERE id = 'pro';

UPDATE public.plan_catalog
SET description = 'The full learning library, reference solutions in every language, Memory Rooms, Doodles, Code Insights, Similarity, and practice saved in this browser, with a daily taste of hosted runs and debug traces, one scheduling link, and one live Canvas board.',
    features = '{canvas,debug_trace,dojo,extra_solutions,games,learn,memorization,plans,premium_content,printable_packs,problem_scenes,resumes,sandbox_runs,scheduling,timed_assessments}',
    updated_at = now()
WHERE id = 'free';

UPDATE public.plan_catalog
SET features = '{canvas,code_execution,debug_trace,dojo,extra_solutions,games,learn,memorization,personalization,plans,premium_content,printable_packs,problem_scenes,resumes,sandbox_runs,scheduling,timed_assessments}',
    updated_at = now()
WHERE id = 'starter';

UPDATE public.plan_catalog
SET description = 'Your progress, notes, drafts, and plans saved to your account on every device, plus hosted code runs, verified submissions, and debug traces, AI coaching and solution review, more live Canvas boards, guests, and scheduling links, and managed AI Apply.',
    updated_at = now()
WHERE id = 'pro';

-- 7. Update Help CMS copy (`help-free` and `help-pro`) to reflect the open library.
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

Sign in free to open every problem across Easy, Medium, and Hard, every lesson, and every topic checkpoint — including reference solutions in every language, alternate solutions, Memory Rooms and Depth Rooms, the Scene Book, Doodles, Code Insights, Similarity, spaced review, games and dojos, practice plans, and timed assessments and printable packs within their allowances. Without an account, every Easy problem and the Free Practice Plan are open right away, while Medium and Hard problems show a read-only preview of the problem statement until you sign in free. Supported code runs in your browser, and your progress, notes, drafts, plans, and review history are saved in this browser.

A free account also gives you a small daily taste of hosted code runs and debug traces, one personal scheduling link, and one live Canvas board, keeps your bookmarks, tags, and profile with the account, and gives you the Jobs tools.'::text
              )
            )
            WHEN elem->>'id' = 'help-pro' THEN jsonb_set(
              elem,
              '{data,body}',
              to_jsonb(
                'What does Pro add?

Pro saves your progress, notes, drafts, plans, and review history to your account on every device; you can choose to keep them on one device instead. It adds higher allowances for hosted code runs, verified submissions, and debug traces; the Go further tools after a solve (interviewer follow-ups with Check my twist, Performance Lab, and AI solution review); the AI Coach; more live Canvas boards, guests, Video Creatives, and scheduling links; monthly certification claims; managed AI Apply and other hosted Jobs tools; and priority support. Current prices and billing cycles are on the Pricing page; the price you see at checkout is the price you pay.'::text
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
