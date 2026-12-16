-- Migration: 20261216144502_jobs_private_follow_ups.sql
-- The private tracker, dates and action history are a single authenticated
-- ciphertext. No recruiter, application or reminder data is indexed here or
-- copied into the ordinary Jobs pipeline, inbox, or notification outbox.
CREATE TABLE IF NOT EXISTS linear_job.private_follow_ups (
  profile_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  revision bigint NOT NULL,
  ciphertext bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT private_follow_ups_revision_check CHECK (revision BETWEEN 1 AND 9007199254740991),
  -- At most 2 MiB of JSON plus a 12-byte nonce and a 16-byte tag.
  CONSTRAINT private_follow_ups_ciphertext_check CHECK (octet_length(ciphertext) BETWEEN 29 AND 2097180)
);
