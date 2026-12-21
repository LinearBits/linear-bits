-- Migration: 20261221024307_erp_cross_boundary_fk_indexes.sql
-- Add supporting indexes for cross-boundary foreign keys (ON DELETE CASCADE /
-- SET NULL from public.profiles, linear_job.employer_*, and people.employees)
-- so account erasure and parent deletions avoid sequential scans under row locks.
--
-- Suite tables are written unqualified so this resolves in every
-- ERP_SUITE_SCHEMAS layout (see docs/DATABASE.md), inside a DO block that
-- sqlc does not read.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    IF to_regclass('users') IS NOT NULL THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS users_pad_profile_id_idx ON users (pad_profile_id) WHERE pad_profile_id IS NOT NULL';
    END IF;

    IF to_regclass('calendly_calendar_oauth_states') IS NOT NULL THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS calendly_calendar_oauth_states_profile_id_idx ON calendly_calendar_oauth_states (profile_id)';
    END IF;

    IF to_regclass('feedback_saved_replies') IS NOT NULL THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS feedback_saved_replies_created_by_idx ON feedback_saved_replies (created_by) WHERE created_by IS NOT NULL';
    END IF;

    IF to_regclass('notification_email_outbox') IS NOT NULL THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS notification_email_outbox_employer_message_id_idx ON notification_email_outbox (employer_message_id) WHERE employer_message_id IS NOT NULL';
    END IF;

    IF to_regclass('notification_preferences') IS NOT NULL THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS notification_preferences_organization_id_idx ON notification_preferences (organization_id) WHERE organization_id IS NOT NULL';
    END IF;

    IF to_regclass('employee_certifications') IS NOT NULL THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS employee_certifications_employee_id_idx ON employee_certifications (employee_id)';
    END IF;
END
$erp$;
