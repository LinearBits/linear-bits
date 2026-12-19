-- Migration: 20261219171428_encyclopedia_signals_questions_and_sync.sql
-- Created by `npm run new-migration -- encyclopedia_signals_questions_and_sync`
--
-- Additive expand-phase columns for the redesigned Tech Encyclopedia:
--   1. public.tech_skills: structured interview_questions, resume_signals,
--      scale_profile, incident_playbooks, and course_links JSONB columns.
--   2. public.tech_prep_skill_state: synced practiced_question_ids array shared
--      between /learn/tech and Linear Jobs skill interview prep.

ALTER TABLE public.tech_skills
    ADD COLUMN IF NOT EXISTS interview_questions jsonb NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS resume_signals jsonb NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS scale_profile jsonb NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS incident_playbooks jsonb NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS course_links jsonb NOT NULL DEFAULT '[]'::jsonb;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'tech_skills_interview_questions_array'
    ) THEN
        ALTER TABLE public.tech_skills
            ADD CONSTRAINT tech_skills_interview_questions_array
            CHECK (jsonb_typeof(interview_questions) = 'array');
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'tech_skills_resume_signals_object'
    ) THEN
        ALTER TABLE public.tech_skills
            ADD CONSTRAINT tech_skills_resume_signals_object
            CHECK (jsonb_typeof(resume_signals) = 'object');
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'tech_skills_scale_profile_object'
    ) THEN
        ALTER TABLE public.tech_skills
            ADD CONSTRAINT tech_skills_scale_profile_object
            CHECK (jsonb_typeof(scale_profile) = 'object');
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'tech_skills_incident_playbooks_array'
    ) THEN
        ALTER TABLE public.tech_skills
            ADD CONSTRAINT tech_skills_incident_playbooks_array
            CHECK (jsonb_typeof(incident_playbooks) = 'array');
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'tech_skills_course_links_array'
    ) THEN
        ALTER TABLE public.tech_skills
            ADD CONSTRAINT tech_skills_course_links_array
            CHECK (jsonb_typeof(course_links) = 'array');
    END IF;
END $$;

ALTER TABLE public.tech_prep_skill_state
    ADD COLUMN IF NOT EXISTS practiced_question_ids jsonb NOT NULL DEFAULT '[]'::jsonb;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'tech_prep_skill_state_practiced_questions_array'
    ) THEN
        ALTER TABLE public.tech_prep_skill_state
            ADD CONSTRAINT tech_prep_skill_state_practiced_questions_array
            CHECK (jsonb_typeof(practiced_question_ids) = 'array');
    END IF;
END $$;
