-- Migration: 20261213174624_jobs_search_organizer_leads_and_types.sql
-- Adds multi-type/contract-subtype metadata, lead priority/source/tags, and
-- server-synced follow-up/snooze/weekly-goal columns across Linear Jobs.

-- 1. Catalog jobs: contract/gig subtype (w2, c2c, 1099, contract_to_hire, freelance, fractional)
ALTER TABLE linear_job.jobtrace_jobs
  ADD COLUMN IF NOT EXISTS contract_type text NOT NULL DEFAULT '';

ALTER TABLE linear_job.jobtrace_jobs
  DROP CONSTRAINT IF EXISTS jobtrace_jobs_contract_type_check;
ALTER TABLE linear_job.jobtrace_jobs
  ADD CONSTRAINT jobtrace_jobs_contract_type_check CHECK (
    contract_type = ANY (ARRAY[''::text, 'w2'::text, 'c2c'::text, '1099'::text, 'contract_to_hire'::text, 'freelance'::text, 'fractional'::text])
  );

CREATE INDEX IF NOT EXISTS jobtrace_jobs_contract_type_idx
  ON linear_job.jobtrace_jobs (contract_type)
  WHERE contract_type <> '';

-- 2. Applications: employment/contract metadata, lead organization, and synced follow-up/snooze
ALTER TABLE linear_job.jobtrace_applications
  ADD COLUMN IF NOT EXISTS employment_type text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS contract_type text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS work_mode text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS comp_min integer,
  ADD COLUMN IF NOT EXISTS comp_max integer,
  ADD COLUMN IF NOT EXISTS comp_currency text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS comp_unit text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS priority text NOT NULL DEFAULT 'medium',
  ADD COLUMN IF NOT EXISTS lead_source text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS tags text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS next_follow_up_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS next_action text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS snoozed_until timestamp with time zone;

ALTER TABLE linear_job.jobtrace_applications
  DROP CONSTRAINT IF EXISTS jobtrace_applications_employment_type_check;
ALTER TABLE linear_job.jobtrace_applications
  ADD CONSTRAINT jobtrace_applications_employment_type_check CHECK (
    employment_type = ANY (ARRAY[''::text, 'full_time'::text, 'part_time'::text, 'contract'::text, 'temporary'::text, 'internship'::text])
  );

ALTER TABLE linear_job.jobtrace_applications
  DROP CONSTRAINT IF EXISTS jobtrace_applications_contract_type_check;
ALTER TABLE linear_job.jobtrace_applications
  ADD CONSTRAINT jobtrace_applications_contract_type_check CHECK (
    contract_type = ANY (ARRAY[''::text, 'w2'::text, 'c2c'::text, '1099'::text, 'contract_to_hire'::text, 'freelance'::text, 'fractional'::text])
  );

ALTER TABLE linear_job.jobtrace_applications
  DROP CONSTRAINT IF EXISTS jobtrace_applications_work_mode_check;
ALTER TABLE linear_job.jobtrace_applications
  ADD CONSTRAINT jobtrace_applications_work_mode_check CHECK (
    work_mode = ANY (ARRAY[''::text, 'remote'::text, 'hybrid'::text, 'on_site'::text])
  );

ALTER TABLE linear_job.jobtrace_applications
  DROP CONSTRAINT IF EXISTS jobtrace_applications_comp_unit_check;
ALTER TABLE linear_job.jobtrace_applications
  ADD CONSTRAINT jobtrace_applications_comp_unit_check CHECK (
    comp_unit = ANY (ARRAY[''::text, 'hour'::text, 'day'::text, 'week'::text, 'month'::text, 'year'::text])
  );

ALTER TABLE linear_job.jobtrace_applications
  DROP CONSTRAINT IF EXISTS jobtrace_applications_priority_check;
ALTER TABLE linear_job.jobtrace_applications
  ADD CONSTRAINT jobtrace_applications_priority_check CHECK (
    priority = ANY (ARRAY['high'::text, 'medium'::text, 'low'::text])
  );

ALTER TABLE linear_job.jobtrace_applications
  DROP CONSTRAINT IF EXISTS jobtrace_applications_lead_source_check;
ALTER TABLE linear_job.jobtrace_applications
  ADD CONSTRAINT jobtrace_applications_lead_source_check CHECK (
    lead_source = ANY (ARRAY[''::text, 'job_board'::text, 'company_site'::text, 'referral'::text, 'recruiter_inbound'::text, 'hiring_post'::text, 'staffing_agency'::text, 'cold_outreach'::text, 'extension'::text, 'ai_apply'::text, 'email_forward'::text, 'other'::text])
  );

CREATE INDEX IF NOT EXISTS jobtrace_applications_next_follow_up_idx
  ON linear_job.jobtrace_applications (profile_id, next_follow_up_at)
  WHERE next_follow_up_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS jobtrace_applications_snoozed_until_idx
  ON linear_job.jobtrace_applications (profile_id, snoozed_until)
  WHERE snoozed_until IS NOT NULL;

-- 3. Contacts CRM: staffing/founder roles, extension/linkedin sources, lead status, follow-up & tags
ALTER TABLE linear_job.jobtrace_contacts
  ADD COLUMN IF NOT EXISTS lead_status text NOT NULL DEFAULT 'new',
  ADD COLUMN IF NOT EXISTS next_follow_up_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS tags text[] NOT NULL DEFAULT '{}'::text[];

ALTER TABLE linear_job.jobtrace_contacts
  DROP CONSTRAINT IF EXISTS jobtrace_contacts_relationship_check;
ALTER TABLE linear_job.jobtrace_contacts
  ADD CONSTRAINT jobtrace_contacts_relationship_check CHECK (
    relationship = ANY (ARRAY['unknown'::text, 'recruiter'::text, 'hiring_manager'::text, 'referral'::text, 'colleague'::text, 'alum'::text, 'friend'::text, 'staffing_agency'::text, 'founder'::text])
  );

ALTER TABLE linear_job.jobtrace_contacts
  DROP CONSTRAINT IF EXISTS jobtrace_contacts_source_check;
ALTER TABLE linear_job.jobtrace_contacts
  ADD CONSTRAINT jobtrace_contacts_source_check CHECK (
    source = ANY (ARRAY['manual'::text, 'import'::text, 'mail_thread'::text, 'interview_event'::text, 'extension'::text, 'linkedin'::text])
  );

ALTER TABLE linear_job.jobtrace_contacts
  DROP CONSTRAINT IF EXISTS jobtrace_contacts_lead_status_check;
ALTER TABLE linear_job.jobtrace_contacts
  ADD CONSTRAINT jobtrace_contacts_lead_status_check CHECK (
    lead_status = ANY (ARRAY['new'::text, 'reached_out'::text, 'replied'::text, 'referred'::text, 'active'::text, 'cold'::text])
  );

CREATE INDEX IF NOT EXISTS jobtrace_contacts_next_follow_up_idx
  ON linear_job.jobtrace_contacts (profile_id, next_follow_up_at)
  WHERE next_follow_up_at IS NOT NULL;

-- 4. Apply Preferences: contract subtypes, hourly rate minimum, and synced weekly goal
ALTER TABLE linear_job.jobtrace_apply_preferences
  ADD COLUMN IF NOT EXISTS contract_types text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS min_hourly_rate integer,
  ADD COLUMN IF NOT EXISTS weekly_goal integer NOT NULL DEFAULT 10;

ALTER TABLE linear_job.jobtrace_apply_preferences
  DROP CONSTRAINT IF EXISTS jobtrace_apply_preferences_min_hourly_rate_check;
ALTER TABLE linear_job.jobtrace_apply_preferences
  ADD CONSTRAINT jobtrace_apply_preferences_min_hourly_rate_check CHECK (
    min_hourly_rate IS NULL OR min_hourly_rate >= 0
  );

ALTER TABLE linear_job.jobtrace_apply_preferences
  DROP CONSTRAINT IF EXISTS jobtrace_apply_preferences_weekly_goal_check;
ALTER TABLE linear_job.jobtrace_apply_preferences
  ADD CONSTRAINT jobtrace_apply_preferences_weekly_goal_check CHECK (
    weekly_goal >= 1 AND weekly_goal <= 200
  );
