-- Add first-class 'in_progress' pipeline stage between 'saved' and 'applied'
-- and durable reminder bookkeeping for daily incomplete-application digest emails.

ALTER TABLE linear_job.jobtrace_applications
    DROP CONSTRAINT IF EXISTS jobtrace_applications_status_check;

ALTER TABLE linear_job.jobtrace_applications
    ADD CONSTRAINT jobtrace_applications_status_check
    CHECK (status = ANY (ARRAY[
        'tentative'::text,
        'saved'::text,
        'in_progress'::text,
        'applied'::text,
        'interviewing'::text,
        'offer'::text,
        'accepted'::text,
        'rejected'::text,
        'withdrawn'::text,
        'no_response'::text
    ]));

ALTER TABLE linear_job.jobtrace_applications
    ADD COLUMN IF NOT EXISTS in_progress_started_at timestamptz,
    ADD COLUMN IF NOT EXISTS in_progress_reminded_at timestamptz,
    ADD COLUMN IF NOT EXISTS in_progress_reminder_count integer NOT NULL DEFAULT 0;

ALTER TABLE linear_job.jobtrace_applications
    DROP CONSTRAINT IF EXISTS jobtrace_applications_in_progress_reminder_count_check;

ALTER TABLE linear_job.jobtrace_applications
    ADD CONSTRAINT jobtrace_applications_in_progress_reminder_count_check
    CHECK (in_progress_reminder_count >= 0);

CREATE INDEX IF NOT EXISTS jobtrace_applications_in_progress_remind_idx
    ON linear_job.jobtrace_applications (profile_id, updated_at)
    WHERE status = 'in_progress'::text AND in_progress_reminder_count < 3;
