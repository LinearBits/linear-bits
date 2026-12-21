-- Migration: 20261221133857_jobs_daily_job_limit.sql
-- Created by `npm run new-migration -- jobs_daily_job_limit`
--
-- Cap the jobs a Free account adds or applies to in Linear Jobs at 20 a day and
-- leave Pro unlimited, on the `tracked_jobs` meter so Admin → Usage limits
-- tunes it like every other allowance. A job counts once a day, whether it is
-- added, applied to, or both. Existing jobs stay, whatever their number.

INSERT INTO billing.entitlements (
  key, service_id, kind, unit, reset_period, rollover, display_name, description, active, updated_at, rollover_cap_periods
)
VALUES (
  'tracked_jobs',
  'jobs',
  'meter',
  'job',
  'day',
  false,
  'Jobs added or applied to',
  'Jobs a member adds to their pipeline or applies to per UTC day, counted once each across the web app, Job Companion and MCP.',
  true,
  now(),
  0
)
ON CONFLICT (key) DO NOTHING;

INSERT INTO billing.grant_rules (source_kind, source_id, entitlement_key, amount, content_ref_type, content_ref_id)
VALUES
  ('plan', 'free', 'tracked_jobs', 20, '', ''),
  ('plan', 'starter', 'tracked_jobs', 20, '', ''),
  ('plan', 'pro', 'tracked_jobs', NULL, '', '')
ON CONFLICT (source_kind, source_id, entitlement_key, content_ref_type, content_ref_id) DO NOTHING;

-- Help names the limit without its number, which the catalog owns. Wording an
-- operator changed stays.
UPDATE public.pages
SET content = jsonb_set(
      content,
      '{root}',
      (
        SELECT jsonb_agg(
          CASE
            WHEN elem->>'id' = 'help-free' AND elem#>>'{data,body}' IS NOT NULL THEN jsonb_set(
              elem,
              '{data,body}',
              to_jsonb(replace(
                elem#>>'{data,body}',
                'and gives you the Jobs tools.',
                'and gives you the Jobs tools, with a daily limit on the jobs you add or apply to.'
              ))
            )
            WHEN elem->>'id' = 'help-pro' AND elem#>>'{data,body}' IS NOT NULL THEN jsonb_set(
              elem,
              '{data,body}',
              to_jsonb(replace(
                elem#>>'{data,body}',
                'managed AI Apply and other hosted Jobs tools;',
                'unlimited jobs to add and apply to, managed AI Apply and other hosted Jobs tools;'
              ))
            )
            ELSE elem
          END
          ORDER BY position
        )
        FROM jsonb_array_elements(content->'root') WITH ORDINALITY AS item(elem, position)
      ),
      false
    )
WHERE slug = 'help'
  AND jsonb_typeof(content->'root') = 'array'
  AND EXISTS (
    SELECT 1
    FROM jsonb_array_elements(content->'root') AS elem
    WHERE (elem->>'id' = 'help-free' AND elem#>>'{data,body}' LIKE '%and gives you the Jobs tools.%')
       OR (elem->>'id' = 'help-pro' AND elem#>>'{data,body}' LIKE '%managed AI Apply and other hosted Jobs tools;%')
  );
