-- Migration: 20261215003100_jobs_device_notes.sql
-- Notes Linear Jobs once kept only in the browser that wrote them, now kept
-- with the account so every device shows them:
--   * role notes: the private note on a role's detail, one per catalog job
--     (kind 'role_note', subject = the job id; not a foreign key, so ingest
--     can merge or expire a job without touching anyone's notes);
--   * the interview prep pad: pitch cues, questions to ask and the debrief,
--     one per account (kind 'interview_pad', subject '').
-- body is the note as the web keeps it. The API caps each text field (4,000
-- characters for a role note, 10,000 for each part of the pad) and an
-- account's role notes (2,000); the checks below are the backstop.

CREATE TABLE IF NOT EXISTS linear_job.jobtrace_device_notes (
  profile_id uuid NOT NULL,
  kind text NOT NULL,
  subject text NOT NULL DEFAULT '',
  body jsonb NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT jobtrace_device_notes_pkey PRIMARY KEY (profile_id, kind, subject),
  CONSTRAINT jobtrace_device_notes_kind_check CHECK (
    kind = ANY (ARRAY['role_note'::text, 'interview_pad'::text])
  ),
  CONSTRAINT jobtrace_device_notes_subject_check CHECK (
    (kind = 'interview_pad' AND subject = '')
    OR (kind = 'role_note' AND subject ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
  ),
  CONSTRAINT jobtrace_device_notes_body_check CHECK (
    jsonb_typeof(body) = 'object' AND octet_length(body::text) <= 163840
  ),
  CONSTRAINT jobtrace_device_notes_profile_id_fkey FOREIGN KEY (profile_id)
    REFERENCES public.profiles(id) ON DELETE CASCADE
);
