-- Migration: 20261215051112_pad_guest_purge_failures.sql
-- Created by `npm run new-migration -- pad_guest_purge_failures`
--
-- The retention sweeper purges abandoned guests oldest first, and a guest
-- whose erasure failed stopped the batch and came back first in every later
-- one, so a single bad row held up the whole purge. Each failure is now
-- recorded here; the purge skips a guest for a day after it fails and for good
-- after three failures, until an operator deletes its row here. Purging the
-- guest deletes the row (the erasure plan, and then the cascade).

CREATE TABLE IF NOT EXISTS public.guest_purge_failures (
    profile_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
    attempts integer NOT NULL DEFAULT 1 CONSTRAINT guest_purge_failures_attempts_check CHECK (attempts >= 1),
    first_failed_at timestamptz NOT NULL DEFAULT now(),
    last_failed_at timestamptz NOT NULL DEFAULT now(),
    last_error text NOT NULL DEFAULT '' CONSTRAINT guest_purge_failures_last_error_check CHECK (length(last_error) <= 500)
);

COMMENT ON TABLE public.guest_purge_failures IS
  'Guests whose purge by the retention sweeper failed; the purge skips one for a day after each failure and stops after three.';
