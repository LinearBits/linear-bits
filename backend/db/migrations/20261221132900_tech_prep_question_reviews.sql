-- Migration: 20261221132900_tech_prep_question_reviews.sql
-- Created by `npm run new-migration -- tech_prep_question_reviews`
--
-- Spaced review of Tech Encyclopedia interview questions. review_schedule only
-- accepts catalog problems, so question cards live here with the same FSRS card
-- shape. A question id already names its entry; skill_id is kept for grouping.

CREATE TABLE IF NOT EXISTS public.tech_prep_question_reviews (
    profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    question_id text NOT NULL,
    skill_id text NOT NULL,
    due timestamp with time zone NOT NULL,
    interval_days integer NOT NULL DEFAULT 0,
    reps integer NOT NULL DEFAULT 0,
    last_rating smallint NOT NULL,
    fsrs jsonb NOT NULL,
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    PRIMARY KEY (profile_id, question_id),
    CONSTRAINT tech_prep_question_reviews_question_id_check CHECK (length(btrim(question_id)) BETWEEN 1 AND 180),
    CONSTRAINT tech_prep_question_reviews_skill_id_check CHECK (length(btrim(skill_id)) BETWEEN 1 AND 120),
    CONSTRAINT tech_prep_question_reviews_interval_check CHECK (interval_days >= 0),
    CONSTRAINT tech_prep_question_reviews_reps_check CHECK (reps >= 1),
    CONSTRAINT tech_prep_question_reviews_rating_check CHECK (last_rating BETWEEN 1 AND 4),
    CONSTRAINT tech_prep_question_reviews_fsrs_check CHECK (jsonb_typeof(fsrs) = 'object')
);

CREATE INDEX IF NOT EXISTS tech_prep_question_reviews_profile_due_idx
    ON public.tech_prep_question_reviews (profile_id, due);

COMMENT ON TABLE public.tech_prep_question_reviews IS
  'Per-learner FSRS schedule for Tech Encyclopedia interview questions and study-guide recall checks.';
