-- Migration: 20261215002400_jobs_ai_apply_screenshot_objects.sql
-- Ledger of the AI Apply page captures in the Jobs file store, written before
-- each upload. A run's proof_screenshots goes with the run when its
-- application is deleted; this ledger has no key to the run, so the objects
-- stay findable until they are deleted: right after the application, or on
-- erasure (which deletes the objects before the profile and so this ledger).

CREATE TABLE IF NOT EXISTS linear_job.jobtrace_ai_apply_screenshot_objects (
  object_key text NOT NULL,
  profile_id uuid NOT NULL,
  run_id uuid NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT jobtrace_ai_apply_screenshot_objects_pkey PRIMARY KEY (object_key),
  CONSTRAINT jobtrace_ai_apply_screenshot_objects_key_check
    CHECK (object_key LIKE 'private/ai-apply/%' AND length(object_key) <= 200),
  CONSTRAINT jobtrace_ai_apply_screenshot_objects_profile_id_fkey FOREIGN KEY (profile_id)
    REFERENCES public.profiles(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS jobtrace_ai_apply_screenshot_objects_profile_id_idx
  ON linear_job.jobtrace_ai_apply_screenshot_objects (profile_id, created_at);

-- Captures uploaded before the ledger, keyed as aiApplyScreenshotKey does.
INSERT INTO linear_job.jobtrace_ai_apply_screenshot_objects (object_key, profile_id, run_id)
SELECT 'private/ai-apply/' || r.profile_id::text || '/' || r.id::text || '/' || (s->>'id')
         || CASE WHEN s->>'contentType' = 'image/jpeg' THEN '.jpg' ELSE '.png' END,
       r.profile_id, r.id
  FROM linear_job.jobtrace_ai_apply_runs r
 CROSS JOIN LATERAL jsonb_array_elements(r.proof_screenshots) s
 WHERE jsonb_array_length(r.proof_screenshots) > 0 AND coalesce(s->>'id', '') <> ''
ON CONFLICT (object_key) DO NOTHING;
