-- Migration: 20261215060935_pad_run_challenge_states.sql
--
-- Per-challenge state the trusted-run flow keeps beside
-- learning_run_challenges, which drops an unconsumed row once it expires:
--
-- 1. source_sha256: the source a challenge was issued for. The API signs it
--    into the challenge (claim source_sha256) and a retry of the same
--    submission key must name the same source, so one charge cannot judge two
--    programs. The judge enforces the claim once JUDGE_REQUIRE_SOURCE_BOUND_CHALLENGE
--    is on.
-- 2. released_at / release_code: the learner's client reported that the judge
--    refused the challenge before judging it (a runner-* sandbox fault,
--    judge-hidden-unavailable, judge-busy, ...). The submit charge is refunded
--    and the challenge can no longer be re-issued or redeemed. Releases are
--    capped per learner per day; this row is what counts them, so it outlives
--    the challenge row. Pruned after 7 days by the writer.

CREATE TABLE IF NOT EXISTS public.learning_run_challenge_states (
    nonce_hash bytea PRIMARY KEY,
    profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    source_sha256 bytea,
    released_at timestamptz,
    release_code text,
    created_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT learning_run_challenge_states_nonce_hash_check CHECK (length(nonce_hash) = 32),
    CONSTRAINT learning_run_challenge_states_source_check
        CHECK (source_sha256 IS NULL OR length(source_sha256) = 32),
    CONSTRAINT learning_run_challenge_states_release_check
        CHECK ((released_at IS NULL) = (release_code IS NULL)
               AND (release_code IS NULL OR length(release_code) BETWEEN 1 AND 64))
);

CREATE INDEX IF NOT EXISTS learning_run_challenge_states_profile_released_idx
    ON public.learning_run_challenge_states (profile_id, released_at)
    WHERE released_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS learning_run_challenge_states_profile_created_idx
    ON public.learning_run_challenge_states (profile_id, created_at);

COMMENT ON TABLE public.learning_run_challenge_states IS
  'Source binding and judge-fault release of each trusted-run challenge, keyed like learning_run_challenges. Server-only; pruned after 7 days.';
