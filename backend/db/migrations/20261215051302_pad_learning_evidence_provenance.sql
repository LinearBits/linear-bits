-- Migration: 20261215051302_pad_learning_evidence_provenance.sql
-- Created by `npm run new-migration -- pad_learning_evidence_provenance`
--
-- Provenance for the evidence Learn signs and counts:
--
-- 1. problem_progress keeps when the learner was first served the problem's
--    reference solution (GET /api/content/problems/{id}/solutions), whether the
--    verified pass on the row is "assisted" (verified after that view: it still
--    counts as progress and toward course completion, never toward attested
--    solves, certifications or problem credentials), and the source and judge
--    bundle digests the judge signed for the pass.
-- 2. assessment_results keeps the checkpoint version a graded pass was made
--    at, and lesson_reads the item version that was read, so a course
--    credential signs the versions the learner actually passed instead of the
--    catalog's current ones.
-- 3. learning_checkpoint_grade_throttle holds the checkpoint grading cooldown
--    (with backoff after failed attempts) that used to live in one replica's
--    memory. Rows are keyed by a SHA-256 of the grader key, carry no profile
--    column, and are purged a day after they lapse.

ALTER TABLE public.problem_progress
    ADD COLUMN IF NOT EXISTS solution_viewed_at timestamp with time zone,
    ADD COLUMN IF NOT EXISTS run_passed_assisted boolean DEFAULT false NOT NULL,
    ADD COLUMN IF NOT EXISTS run_passed_source_sha256 bytea,
    ADD COLUMN IF NOT EXISTS run_passed_judge_bundle_sha256 bytea;

ALTER TABLE public.problem_progress
    DROP CONSTRAINT IF EXISTS problem_progress_run_passed_source_sha256_size,
    ADD CONSTRAINT problem_progress_run_passed_source_sha256_size
        CHECK (run_passed_source_sha256 IS NULL OR octet_length(run_passed_source_sha256) = 32),
    DROP CONSTRAINT IF EXISTS problem_progress_run_passed_judge_bundle_sha256_size,
    ADD CONSTRAINT problem_progress_run_passed_judge_bundle_sha256_size
        CHECK (run_passed_judge_bundle_sha256 IS NULL OR octet_length(run_passed_judge_bundle_sha256) = 32);

COMMENT ON COLUMN public.problem_progress.solution_viewed_at IS
  'First time the learner was served this problem''s reference solution.';
COMMENT ON COLUMN public.problem_progress.run_passed_assisted IS
  'The verified pass on this row was verified after the learner viewed the reference solution; excluded from attested solves, certifications and problem credentials.';
COMMENT ON COLUMN public.problem_progress.run_passed_source_sha256 IS
  'SHA-256 of the source the judge accepted for the latest verified pass.';
COMMENT ON COLUMN public.problem_progress.run_passed_judge_bundle_sha256 IS
  'SHA-256 of the judge bundle that graded the latest verified pass, when the judge reported it.';

ALTER TABLE public.assessment_results
    ADD COLUMN IF NOT EXISTS passed_content_version text;

ALTER TABLE public.assessment_results
    DROP CONSTRAINT IF EXISTS assessment_results_passed_content_version_length,
    ADD CONSTRAINT assessment_results_passed_content_version_length
        CHECK (passed_content_version IS NULL OR length(passed_content_version) BETWEEN 1 AND 80);

COMMENT ON COLUMN public.assessment_results.passed_content_version IS
  'Checkpoint content version of the latest graded pass; null for passes recorded before it was kept.';

ALTER TABLE public.lesson_reads
    ADD COLUMN IF NOT EXISTS content_version text;

ALTER TABLE public.lesson_reads
    DROP CONSTRAINT IF EXISTS lesson_reads_content_version_length,
    ADD CONSTRAINT lesson_reads_content_version_length
        CHECK (content_version IS NULL OR length(content_version) BETWEEN 1 AND 80);

COMMENT ON COLUMN public.lesson_reads.content_version IS
  'Item content version when the lesson was first read; null for reads recorded before it was kept.';

CREATE TABLE IF NOT EXISTS public.learning_checkpoint_grade_throttle (
    key_hash bytea PRIMARY KEY,
    failures integer DEFAULT 0 NOT NULL,
    next_allowed_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT learning_checkpoint_grade_throttle_key_hash_size CHECK (octet_length(key_hash) = 32),
    CONSTRAINT learning_checkpoint_grade_throttle_failures_check CHECK (failures >= 0)
);

CREATE INDEX IF NOT EXISTS learning_checkpoint_grade_throttle_next_allowed_idx
    ON public.learning_checkpoint_grade_throttle (next_allowed_at);

COMMENT ON TABLE public.learning_checkpoint_grade_throttle IS
  'Checkpoint grading cooldown per SHA-256(grader key, checkpoint), with backoff after failed attempts. No profile column; rows are purged a day after they lapse.';
