-- Migration: 20261215055806_pad_progress_counter_increments.sql
--
-- Practice counters from two devices add up (gap analysis C10).
--
-- PUT /api/progress merged the client's absolute attempts/correct with
-- greatest(), so two devices that practised the same problem offline kept only
-- the larger count. A current client now also sends the attempts and correct
-- answers it made since its last acknowledged push, as an increment with an id
-- (incrementId); the server adds it under the same per-push soft latch. This
-- ledger remembers each applied increment and how much of it was applied, so a
-- retried push (its acknowledgement lost) is recognised and not added twice,
-- even when another device pushed in between. Rows older than 30 days are
-- pruned by the writer. Old clients that send absolutes only keep greatest().

CREATE TABLE IF NOT EXISTS public.learning_progress_increments (
    profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    increment_id uuid NOT NULL,
    problem_id text NOT NULL,
    attempts integer NOT NULL,
    correct integer NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    PRIMARY KEY (profile_id, increment_id),
    CONSTRAINT learning_progress_increments_counts_check
        CHECK (attempts >= 0 AND correct >= 0 AND attempts <= 10 AND correct <= 10),
    CONSTRAINT learning_progress_increments_problem_id_check
        CHECK (length(problem_id) BETWEEN 1 AND 200)
);

CREATE INDEX IF NOT EXISTS learning_progress_increments_profile_created_idx
    ON public.learning_progress_increments (profile_id, created_at);

COMMENT ON TABLE public.learning_progress_increments IS
  'Practice-counter increments PUT /api/progress applied, by client increment id, so a retried push adds nothing. Server-only; pruned after 30 days.';
