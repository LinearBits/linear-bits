-- Migration: 20261214043754_easy_only_free_problems.sql
-- Created by `npm run new-migration -- easy_only_free_problems`
--
-- Restrict free/legacy-starter problem access to Easy problems only, put
-- Medium/Hard/non-Easy problems behind a read-tier preview paywall (Pro),
-- replace non-Easy stops in the Free Practice Plan with Easy problems, and
-- align Free Access rules, Plan Catalog, Billing Plans, and Help copy.

-- 1. Free and legacy Starter no longer grant full-library `premium_content`.
--    Starter keeps hosted execution / collaboration allowances while dropping
--    Medium & Hard problem access unless the learner upgrades to Pro.
DELETE FROM billing.grant_rules
WHERE source_kind = 'plan'
  AND source_id IN ('free', 'starter')
  AND entitlement_key = 'premium_content';

-- 2. Put every existing non-Easy problem behind a `premium_content` read-tier
--    paywall (unless it already carries an explicit paywall row), and remove any
--    plan-only `premium_content` paywall on existing Easy problems while keeping
--    offer-gated rows intact.
INSERT INTO billing.paywalls (ref_type, ref_id, required_entitlement, preview)
SELECT 'problem', p.id, 'premium_content', true
FROM public.problems p
WHERE lower(btrim(coalesce(p.difficulty, ''))) <> 'easy'
ON CONFLICT (ref_type, ref_id) DO NOTHING;

DELETE FROM billing.paywalls bw
USING public.problems p
WHERE bw.ref_type = 'problem'
  AND bw.ref_id = p.id
  AND lower(btrim(coalesce(p.difficulty, ''))) = 'easy'
  AND bw.required_entitlement = 'premium_content'
  AND coalesce(btrim(bw.required_offer_id), '') = '';

-- 3. Sync billing.plans and public.plan_catalog features & descriptions.
UPDATE billing.plans
SET description = 'All Easy problems, lessons, topic checkpoints, Memory Rooms, Doodles, Similarity, and practice saved in this browser, with a daily taste of hosted runs and one live Canvas board.',
    updated_at = now()
WHERE id = 'free';

UPDATE billing.plans
SET description = 'Your progress, notes, drafts, and plans saved to your account on every device, plus every Medium and Hard problem, hosted code runs and verified submissions, AI coaching and solution review, more live Canvas boards and guests, and managed AI Apply.',
    updated_at = now()
WHERE id = 'pro';

UPDATE public.plan_catalog
SET description = 'All Easy problems, lessons, topic checkpoints, Memory Rooms, Doodles, Similarity, and practice saved in this browser, with a daily taste of hosted runs and one live Canvas board.',
    features = '{canvas,debug_trace,dojo,extra_solutions,games,learn,memorization,plans,printable_packs,problem_scenes,resumes,sandbox_runs,timed_assessments}',
    updated_at = now()
WHERE id = 'free';

UPDATE public.plan_catalog
SET features = '{canvas,code_execution,debug_trace,dojo,extra_solutions,games,learn,memorization,personalization,plans,printable_packs,problem_scenes,resumes,sandbox_runs,timed_assessments}',
    updated_at = now()
WHERE id = 'starter';

UPDATE public.plan_catalog
SET description = 'Your progress, notes, drafts, and plans saved to your account on every device, plus every Medium and Hard problem, hosted code runs and verified submissions, AI coaching and solution review, more live Canvas boards and guests, and managed AI Apply.',
    updated_at = now()
WHERE id = 'pro';

-- 4. Update Help CMS copy (`help-free` and `help-pro`) to reflect Easy-only free access.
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

Every Easy problem, every lesson, and every topic checkpoint are free, with or without an account — including reference solutions in every language, alternate solutions, Memory Rooms, the Scene Book, Doodles, Similarity, spaced review, games and dojos, Easy practice plans, and timed assessments and printable packs within their allowances. Supported code runs in your browser. Medium and Hard problems show a read-only preview of the problem statement until you upgrade to Pro. Your progress, notes, drafts, plans, and review history are saved in this browser.

Sign in free for a small daily taste of hosted code runs and one live Canvas board. A free account also keeps your bookmarks, tags, and profile with the account, and gives you the Jobs tools.'::text
              )
            )
            WHEN elem->>'id' = 'help-pro' THEN jsonb_set(
              elem,
              '{data,body}',
              to_jsonb(
                'What does Pro add?

Pro unlocks every Medium and Hard problem in the library (along with their reference solutions, Memory Rooms, Doodles, and code practice) and saves your progress, notes, drafts, plans, and review history to your account on every device; you can choose to keep them on one device instead. It adds hosted code runs, verified submissions, and debug traces; the Go further tools after a solve (interviewer follow-ups with Check my twist, Performance Lab, and AI solution review); the AI Coach; more live Canvas boards and guests; managed AI Apply and other hosted Jobs tools; and priority support. Current prices and billing cycles are on the Pricing page; the price you see at checkout is the price you pay.'::text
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

-- 5. Update `freeAccess` policy and rebuild the 24-problem `free-practice`
--    template so every step is a published Easy problem.
UPDATE public.site_config
SET value = '{"rules": {"courseIds": [], "difficulties": ["Easy"], "guestPreview": true, "courseDifficulties": {}}, "enabled": true, "templateId": "free-practice", "guestTasteCount": 24, "keepStarterProblems": false}'::jsonb,
    updated_at = now()
WHERE key = 'freeAccess';

UPDATE public.plan_templates
SET tagline = '24 Easy problems across 16 courses — all free with or without an account.',
    updated_at = now(),
    version = version + 1
WHERE id = 'free-practice';

DELETE FROM public.plan_template_items
WHERE template_id = 'free-practice';

INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('free-practice', 'prep-arrays-two-sum', 0, '835376fa-1eda-5dff-89b0-0990febfebc8') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('free-practice', 'valid-palindrome-core', 1, '052def96-ac86-4118-9c8b-e434bb8dad3c') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('free-practice', 'frequency-counts-core', 2, 'fb36bf5c-19b0-4dd2-b1ab-cc5bcd857d4a') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('free-practice', 'reverse-linked-list', 3, 'f03f7faf-33d1-4ae2-b48c-b36f4cd4db3f') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('free-practice', 'validate-parentheses-core', 4, 'bb766f03-cb95-4481-837d-862c5feb9f1e') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('free-practice', 'tree-traversals', 5, 'e0d03ddd-9f59-4e62-a290-b2c5619cdf9d') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('free-practice', 'binary-search', 6, '3b57089d-a3ae-4998-8f36-73459247a472') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('free-practice', 'climbing-stairs', 7, '53677b67-62a6-41c5-90de-8cbdb0687256') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('free-practice', 'max-subarray-sum-k', 8, '191f1566-5aee-53be-b1bc-f978980ab414') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('free-practice', 'prep-arrays-max-profit-selling-stocks', 9, '7eb06407-53bf-5a2f-bd83-b5a8d95702f9') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('free-practice', 'prep-strings-is-anagram', 10, '2a3f99d2-6b10-5571-8be6-2270aaaea47c') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('free-practice', 'linked-list-cycle', 11, '48517001-0c2d-5264-a048-3e76212a59de') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('free-practice', 'prep-trees-get-height', 12, '0e106be6-0c8d-5215-a6cf-b3440f6a575c') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('free-practice', 'prep-trees-flip-tree', 13, '3a2dab37-37c5-5c1c-9dba-b8779df39464') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('free-practice', 'prep-matrices-nearest-bikes', 14, 'af317908-73f3-535d-b660-ff0a233cc7cd') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('free-practice', 'prep-arrays-merge-two-sorted-arrays', 15, '5854ce6d-a11c-5f97-9885-c97c9f4d41b6') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('free-practice', 'imp-32-generate-binary-strings', 16, '5ca6daeb-4eba-5e5d-972e-73905e3d85fe') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('free-practice', 'imp-0-04-graph-traversal', 17, 'b1aef945-d48f-5c3d-b51e-097b35590b4c') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('free-practice', 'imp-0-05-has-path-from-source-to-destination', 18, '8687fae0-b204-59a2-8830-8fa6b06c7207') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('free-practice', 'insertion-sort', 19, '50f2dc24-8144-53aa-88ac-8cb0de6df790') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('free-practice', 'prep-intervals-schedule-meetings', 20, '92a427bd-f5d9-5f03-8a0c-4df72f2dec0c') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('free-practice', 'prep-math-add-binary', 21, '00b2e28d-28f0-5e9d-95db-045705f7a534') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('free-practice', 'prep-streams-io-check-palindrome-in-stream', 22, '4d3648a0-ea25-57aa-927d-a30919d3aac3') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('free-practice', 'prep-design-design-parking-system', 23, '8d64294d-0dfc-5957-88ba-d32ab9ac69b5') ON CONFLICT DO NOTHING;
