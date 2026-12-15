-- Migration: platform_fk_indexes_and_hardening
-- Created by `npm run new-migration -- platform_fk_indexes_and_hardening`
--
-- Hardening pass over the Pad-owned schemas (public, linear_job, billing) of the
-- unified tree, derived from a catalog audit of a database migrated with 001-009:
--
--   1. Every single-column foreign key without one gets a supporting index. Without one, a
--      parent delete or update (account erasure cascades across ~100 tables,
--      ON DELETE SET NULL on every *_by_profile_id audit column) scans the
--      child table, and the FK check holds its lock for the scan. Nullable
--      columns get a partial index (WHERE col IS NOT NULL) so NULL audit stamps
--      cost nothing. Names follow <table>_<column>_idx.
--   2. Seven indexes whose columns are a leading prefix of another index on
--      the same table are dropped: a btree is read left to right, so the wider
--      index answers the same lookups and the narrower one only slows writes.
--   3. The two feedback-digest tables in crm_ops get the same tenant_isolation
--      policy as every other crm_ops table; they were the only suite tables
--      carrying tenant_id without FORCE ROW LEVEL SECURITY.
--   4. Three helper functions the retired migration runner used
--      (acquire/release_migration_lock, add_col_if_missing) are dropped: the
--      one engine (backend/shared/migrate) takes its own advisory lock and no
--      code or migration calls them.
--
-- Everything here is idempotent and runs in the engine's per-file transaction.

SET search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

-- ----------------------------------------------------------------------------
-- 1. Supporting indexes for single-column foreign keys
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS checkout_starts_tenant_id_idx ON billing.checkout_starts (tenant_id);
CREATE INDEX IF NOT EXISTS entitlements_service_id_idx ON billing.entitlements (service_id);
CREATE INDEX IF NOT EXISTS erp_revenue_postings_erp_tenant_id_idx ON billing.erp_revenue_postings (erp_tenant_id) WHERE erp_tenant_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS grant_rules_entitlement_key_idx ON billing.grant_rules (entitlement_key) WHERE entitlement_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS grants_entitlement_key_idx ON billing.grants (entitlement_key) WHERE entitlement_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS grants_profile_id_idx ON billing.grants (profile_id);
CREATE INDEX IF NOT EXISTS grants_revoked_by_profile_id_idx ON billing.grants (revoked_by_profile_id) WHERE revoked_by_profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS meter_balances_meter_key_idx ON billing.meter_balances (meter_key);
CREATE INDEX IF NOT EXISTS meter_ledger_meter_key_idx ON billing.meter_ledger (meter_key);
CREATE INDEX IF NOT EXISTS paywalls_required_entitlement_idx ON billing.paywalls (required_entitlement) WHERE required_entitlement IS NOT NULL;
CREATE INDEX IF NOT EXISTS paywalls_required_offer_id_idx ON billing.paywalls (required_offer_id) WHERE required_offer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS promo_codes_created_by_profile_id_idx ON billing.promo_codes (created_by_profile_id) WHERE created_by_profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS purchases_offer_id_idx ON billing.purchases (offer_id);
CREATE INDEX IF NOT EXISTS refunds_actor_profile_id_idx ON billing.refunds (actor_profile_id) WHERE actor_profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS refunds_profile_id_idx ON billing.refunds (profile_id) WHERE profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS refunds_tenant_id_idx ON billing.refunds (tenant_id);
CREATE INDEX IF NOT EXISTS stripe_webhook_events_dismissed_by_idx ON billing.stripe_webhook_events (dismissed_by) WHERE dismissed_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS subscription_events_profile_id_idx ON billing.subscription_events (profile_id) WHERE profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS subscription_events_tenant_id_idx ON billing.subscription_events (tenant_id);
CREATE INDEX IF NOT EXISTS subscription_items_offer_id_idx ON billing.subscription_items (offer_id);
CREATE INDEX IF NOT EXISTS employer_applicant_assignments_assigned_by_profile_id_idx ON linear_job.employer_applicant_assignments (assigned_by_profile_id);
CREATE INDEX IF NOT EXISTS employer_applicant_assignments_assignee_profile_id_idx ON linear_job.employer_applicant_assignments (assignee_profile_id);
CREATE INDEX IF NOT EXISTS employer_applicant_assignments_organization_id_idx ON linear_job.employer_applicant_assignments (organization_id);
CREATE INDEX IF NOT EXISTS employer_applicant_events_actor_profile_id_idx ON linear_job.employer_applicant_events (actor_profile_id) WHERE actor_profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS employer_applicant_events_organization_id_idx ON linear_job.employer_applicant_events (organization_id);
CREATE INDEX IF NOT EXISTS employer_applicant_notes_author_profile_id_idx ON linear_job.employer_applicant_notes (author_profile_id);
CREATE INDEX IF NOT EXISTS employer_applicant_notes_organization_id_idx ON linear_job.employer_applicant_notes (organization_id);
CREATE INDEX IF NOT EXISTS employer_application_submissions_candidate_profile_id_idx ON linear_job.employer_application_submissions (candidate_profile_id);
CREATE INDEX IF NOT EXISTS employer_application_submissions_catalog_job_id_idx ON linear_job.employer_application_submissions (catalog_job_id) WHERE catalog_job_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS employer_application_submissions_private_application_id_idx ON linear_job.employer_application_submissions (private_application_id) WHERE private_application_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS employer_application_submissions_resume_id_idx ON linear_job.employer_application_submissions (resume_id) WHERE resume_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS employer_application_submissions_resume_variant_id_idx ON linear_job.employer_application_submissions (resume_variant_id) WHERE resume_variant_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS employer_audit_records_actor_profile_id_idx ON linear_job.employer_audit_records (actor_profile_id) WHERE actor_profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS employer_company_claims_claimant_profile_id_idx ON linear_job.employer_company_claims (claimant_profile_id);
CREATE INDEX IF NOT EXISTS employer_company_claims_reviewed_by_profile_id_idx ON linear_job.employer_company_claims (reviewed_by_profile_id) WHERE reviewed_by_profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS employer_interviews_created_by_profile_id_idx ON linear_job.employer_interviews (created_by_profile_id);
CREATE INDEX IF NOT EXISTS employer_interviews_organization_id_idx ON linear_job.employer_interviews (organization_id);
CREATE INDEX IF NOT EXISTS employer_job_posting_versions_changed_by_profile_id_idx ON linear_job.employer_job_posting_versions (changed_by_profile_id) WHERE changed_by_profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS employer_job_postings_created_by_profile_id_idx ON linear_job.employer_job_postings (created_by_profile_id);
CREATE INDEX IF NOT EXISTS employer_memberships_invited_by_profile_id_idx ON linear_job.employer_memberships (invited_by_profile_id) WHERE invited_by_profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS employer_memberships_organization_id_idx ON linear_job.employer_memberships (organization_id);
CREATE INDEX IF NOT EXISTS employer_messages_organization_id_idx ON linear_job.employer_messages (organization_id);
CREATE INDEX IF NOT EXISTS employer_messages_sender_profile_id_idx ON linear_job.employer_messages (sender_profile_id) WHERE sender_profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS employer_notifications_organization_id_idx ON linear_job.employer_notifications (organization_id);
CREATE INDEX IF NOT EXISTS employer_notifications_posting_id_idx ON linear_job.employer_notifications (posting_id) WHERE posting_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS employer_notifications_submission_id_idx ON linear_job.employer_notifications (submission_id) WHERE submission_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS jobtrace_ai_apply_runs_job_id_idx ON linear_job.jobtrace_ai_apply_runs (job_id) WHERE job_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS jobtrace_answer_requests_last_run_id_idx ON linear_job.jobtrace_answer_requests (last_run_id) WHERE last_run_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS jobtrace_application_contacts_contact_id_idx ON linear_job.jobtrace_application_contacts (contact_id);
CREATE INDEX IF NOT EXISTS jobtrace_application_events_profile_id_idx ON linear_job.jobtrace_application_events (profile_id);
CREATE INDEX IF NOT EXISTS jobtrace_applications_cover_letter_id_idx ON linear_job.jobtrace_applications (cover_letter_id) WHERE cover_letter_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS jobtrace_applications_interview_session_id_idx ON linear_job.jobtrace_applications (interview_session_id) WHERE interview_session_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS jobtrace_applications_job_id_idx ON linear_job.jobtrace_applications (job_id) WHERE job_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS jobtrace_applications_resume_id_idx ON linear_job.jobtrace_applications (resume_id) WHERE resume_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS jobtrace_applications_resume_variant_id_idx ON linear_job.jobtrace_applications (resume_variant_id) WHERE resume_variant_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS jobtrace_applications_role_id_idx ON linear_job.jobtrace_applications (role_id) WHERE role_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS jobtrace_bookmarks_job_id_idx ON linear_job.jobtrace_bookmarks (job_id);
CREATE INDEX IF NOT EXISTS jobtrace_company_suggestions_profile_id_idx ON linear_job.jobtrace_company_suggestions (profile_id);
CREATE INDEX IF NOT EXISTS jobtrace_company_suggestions_promoted_company_id_idx ON linear_job.jobtrace_company_suggestions (promoted_company_id) WHERE promoted_company_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS jobtrace_company_watches_company_id_idx ON linear_job.jobtrace_company_watches (company_id);
CREATE INDEX IF NOT EXISTS jobtrace_contact_touches_application_id_idx ON linear_job.jobtrace_contact_touches (application_id) WHERE application_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS jobtrace_contact_touches_contact_id_idx ON linear_job.jobtrace_contact_touches (contact_id);
CREATE INDEX IF NOT EXISTS jobtrace_contact_touches_profile_id_idx ON linear_job.jobtrace_contact_touches (profile_id);
CREATE INDEX IF NOT EXISTS jobtrace_contacts_company_id_idx ON linear_job.jobtrace_contacts (company_id) WHERE company_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS jobtrace_email_apply_operations_job_id_idx ON linear_job.jobtrace_email_apply_operations (job_id) WHERE job_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS jobtrace_email_apply_operations_profile_id_idx ON linear_job.jobtrace_email_apply_operations (profile_id);
CREATE INDEX IF NOT EXISTS jobtrace_email_apply_resolution_audit_actor_profile_id_idx ON linear_job.jobtrace_email_apply_resolution_audit (actor_profile_id) WHERE actor_profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS jobtrace_email_forward_outbox_profile_id_idx ON linear_job.jobtrace_email_forward_outbox (profile_id);
CREATE INDEX IF NOT EXISTS jobtrace_email_messages_profile_id_idx ON linear_job.jobtrace_email_messages (profile_id);
CREATE INDEX IF NOT EXISTS jobtrace_email_threads_application_id_idx ON linear_job.jobtrace_email_threads (application_id) WHERE application_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS jobtrace_email_threads_job_id_idx ON linear_job.jobtrace_email_threads (job_id) WHERE job_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS jobtrace_imports_job_id_idx ON linear_job.jobtrace_imports (job_id) WHERE job_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS jobtrace_ingest_settings_updated_by_idx ON linear_job.jobtrace_ingest_settings (updated_by) WHERE updated_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS jobtrace_interview_events_job_id_idx ON linear_job.jobtrace_interview_events (job_id) WHERE job_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS jobtrace_interview_events_thread_id_idx ON linear_job.jobtrace_interview_events (thread_id);
CREATE INDEX IF NOT EXISTS jobtrace_interview_prep_notes_application_id_idx ON linear_job.jobtrace_interview_prep_notes (application_id);
CREATE INDEX IF NOT EXISTS jobtrace_match_scores_job_id_idx ON linear_job.jobtrace_match_scores (job_id);
CREATE INDEX IF NOT EXISTS jobtrace_mock_interviews_application_id_idx ON linear_job.jobtrace_mock_interviews (application_id) WHERE application_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS jobtrace_mock_interviews_job_id_idx ON linear_job.jobtrace_mock_interviews (job_id) WHERE job_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS jobtrace_mock_interviews_resume_id_idx ON linear_job.jobtrace_mock_interviews (resume_id) WHERE resume_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS jobtrace_notifications_application_id_idx ON linear_job.jobtrace_notifications (application_id) WHERE application_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS jobtrace_notifications_job_id_idx ON linear_job.jobtrace_notifications (job_id) WHERE job_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS jobtrace_oauth_codes_client_id_idx ON linear_job.jobtrace_oauth_codes (client_id);
CREATE INDEX IF NOT EXISTS jobtrace_oauth_codes_profile_id_idx ON linear_job.jobtrace_oauth_codes (profile_id);
CREATE INDEX IF NOT EXISTS jobtrace_oauth_tokens_client_id_idx ON linear_job.jobtrace_oauth_tokens (client_id);
CREATE INDEX IF NOT EXISTS jobtrace_oauth_tokens_profile_id_idx ON linear_job.jobtrace_oauth_tokens (profile_id);
CREATE INDEX IF NOT EXISTS jobtrace_offers_application_id_idx ON linear_job.jobtrace_offers (application_id) WHERE application_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS jobtrace_rejection_hits_job_id_idx ON linear_job.jobtrace_rejection_hits (job_id);
CREATE INDEX IF NOT EXISTS jobtrace_review_decisions_job_id_idx ON linear_job.jobtrace_review_decisions (job_id);
CREATE INDEX IF NOT EXISTS jobtrace_saved_search_hits_job_id_idx ON linear_job.jobtrace_saved_search_hits (job_id);
CREATE INDEX IF NOT EXISTS jobtrace_saved_searches_resume_id_idx ON linear_job.jobtrace_saved_searches (resume_id) WHERE resume_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS jobtrace_search_roles_resume_id_idx ON linear_job.jobtrace_search_roles (resume_id) WHERE resume_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS notification_email_outbox_organization_id_idx ON linear_job.notification_email_outbox (organization_id) WHERE organization_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS notification_email_outbox_profile_id_idx ON linear_job.notification_email_outbox (profile_id);
CREATE INDEX IF NOT EXISTS notification_preferences_organization_id_idx ON linear_job.notification_preferences (organization_id) WHERE organization_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS notification_preferences_profile_id_idx ON linear_job.notification_preferences (profile_id);
CREATE INDEX IF NOT EXISTS resume_variants_owner_profile_id_idx ON linear_job.resume_variants (owner_profile_id);
CREATE INDEX IF NOT EXISTS admin_platform_report_runs_requested_by_idx ON public.admin_platform_report_runs (requested_by) WHERE requested_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS admin_platform_report_settings_updated_by_idx ON public.admin_platform_report_settings (updated_by) WHERE updated_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS admin_product_update_campaigns_created_by_idx ON public.admin_product_update_campaigns (created_by) WHERE created_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS analytics_integration_configs_updated_by_idx ON public.analytics_integration_configs (updated_by) WHERE updated_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS auth_native_exchange_codes_profile_id_idx ON public.auth_native_exchange_codes (profile_id);
CREATE INDEX IF NOT EXISTS auth_oauth_states_profile_id_idx ON public.auth_oauth_states (profile_id) WHERE profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS auth_otp_challenges_profile_id_idx ON public.auth_otp_challenges (profile_id) WHERE profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS auth_siwe_challenges_profile_id_idx ON public.auth_siwe_challenges (profile_id) WHERE profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS browse_track_categories_category_id_idx ON public.browse_track_categories (category_id);
CREATE INDEX IF NOT EXISTS client_error_reports_profile_id_idx ON public.client_error_reports (profile_id) WHERE profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS client_error_triage_updated_by_idx ON public.client_error_triage (updated_by) WHERE updated_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS comp_invitations_granted_by_profile_id_idx ON public.comp_invitations (granted_by_profile_id) WHERE granted_by_profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS comp_invitations_redeemed_by_profile_id_idx ON public.comp_invitations (redeemed_by_profile_id) WHERE redeemed_by_profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS comp_invitations_referrer_profile_id_idx ON public.comp_invitations (referrer_profile_id) WHERE referrer_profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS comp_invitations_revoked_by_profile_id_idx ON public.comp_invitations (revoked_by_profile_id) WHERE revoked_by_profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS daily_challenge_attempts_challenge_date_idx ON public.daily_challenge_attempts (challenge_date);
CREATE INDEX IF NOT EXISTS daily_challenges_game_id_idx ON public.daily_challenges (game_id);
CREATE INDEX IF NOT EXISTS feature_flag_overrides_updated_by_idx ON public.feature_flag_overrides (updated_by) WHERE updated_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS learning_coaching_notes_learner_profile_id_idx ON public.learning_coaching_notes (learner_profile_id);
CREATE INDEX IF NOT EXISTS learning_run_challenges_profile_id_idx ON public.learning_run_challenges (profile_id);
CREATE INDEX IF NOT EXISTS matches_winner_profile_id_idx ON public.matches (winner_profile_id) WHERE winner_profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS memory_room_annotations_updated_by_profile_id_idx ON public.memory_room_annotations (updated_by_profile_id) WHERE updated_by_profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS memory_room_overrides_updated_by_profile_id_idx ON public.memory_room_overrides (updated_by_profile_id) WHERE updated_by_profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS memory_room_similar_target_item_id_idx ON public.memory_room_similar (target_item_id);
CREATE INDEX IF NOT EXISTS memory_scene_display_updated_by_profile_id_idx ON public.memory_scene_display (updated_by_profile_id) WHERE updated_by_profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS memory_scene_images_created_by_profile_id_idx ON public.memory_scene_images (created_by_profile_id) WHERE created_by_profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS memory_scene_overrides_created_by_profile_id_idx ON public.memory_scene_overrides (created_by_profile_id) WHERE created_by_profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS memory_scene_overrides_updated_by_profile_id_idx ON public.memory_scene_overrides (updated_by_profile_id) WHERE updated_by_profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS memory_scene_retirements_retired_by_profile_id_idx ON public.memory_scene_retirements (retired_by_profile_id) WHERE retired_by_profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ops_alert_events_acknowledged_by_idx ON public.ops_alert_events (acknowledged_by) WHERE acknowledged_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS orbit_comments_deleted_by_profile_id_idx ON public.orbit_comments (deleted_by_profile_id) WHERE deleted_by_profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS orbit_reactions_profile_id_idx ON public.orbit_reactions (profile_id);
CREATE INDEX IF NOT EXISTS problem_verifications_verified_by_profile_id_idx ON public.problem_verifications (verified_by_profile_id) WHERE verified_by_profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS profile_achievements_achievement_id_idx ON public.profile_achievements (achievement_id);
CREATE INDEX IF NOT EXISTS profile_storage_oauth_states_profile_id_idx ON public.profile_storage_oauth_states (profile_id);
CREATE INDEX IF NOT EXISTS profiles_suspended_by_profile_id_idx ON public.profiles (suspended_by_profile_id) WHERE suspended_by_profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS referral_milestone_awards_comp_invitation_id_idx ON public.referral_milestone_awards (comp_invitation_id) WHERE comp_invitation_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS referral_program_updated_by_profile_id_idx ON public.referral_program (updated_by_profile_id) WHERE updated_by_profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS tech_skill_relations_to_id_idx ON public.tech_skill_relations (to_id);
CREATE INDEX IF NOT EXISTS typealong_progress_item_id_idx ON public.typealong_progress (item_id);

-- ----------------------------------------------------------------------------
-- 2. Prefix-redundant indexes (covered by the index named in each comment)
-- ----------------------------------------------------------------------------
DROP INDEX IF EXISTS public.profile_ai_feature_routes_profile_idx;      -- profile_ai_feature_routes_pkey (profile_id, feature)
DROP INDEX IF EXISTS public.learning_xp_events_profile_idx;             -- learning_xp_events_pkey (profile_id, earned_on, source)
DROP INDEX IF EXISTS public.memory_room_annotations_item_idx;           -- memory_room_annotations_item_id_room_id_asset_key_key
DROP INDEX IF EXISTS public.solutions_problem_idx;                      -- solutions_problem_id_language_file_key
DROP INDEX IF EXISTS billing.grant_rules_source_idx;                    -- grant_rules_source_kind_source_id_entitlement_key_content_r_key
DROP INDEX IF EXISTS linear_job.jobtrace_applications_status_idx;       -- jobtrace_applications_profile_stage_entered_idx (profile_id, status, stage_entered_at)
DROP INDEX IF EXISTS linear_job.jobtrace_saved_searches_profile_idx;    -- jobtrace_saved_searches_profile_id_name_key

-- ----------------------------------------------------------------------------
-- 3. Tenant isolation for the feedback digest tables (crm_ops parity)
-- ----------------------------------------------------------------------------
ALTER TABLE crm_ops.admin_feedback_digest_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_ops.admin_feedback_digest_settings FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON crm_ops.admin_feedback_digest_settings;
CREATE POLICY tenant_isolation ON crm_ops.admin_feedback_digest_settings
  USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

ALTER TABLE crm_ops.admin_feedback_digest_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_ops.admin_feedback_digest_deliveries FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON crm_ops.admin_feedback_digest_deliveries;
CREATE POLICY tenant_isolation ON crm_ops.admin_feedback_digest_deliveries
  USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));

-- ----------------------------------------------------------------------------
-- 4. Retired runner helpers
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.acquire_migration_lock();
DROP FUNCTION IF EXISTS public.release_migration_lock();
DROP FUNCTION IF EXISTS public.add_col_if_missing(text, text, text);
