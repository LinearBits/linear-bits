-- Migration: 20261221050001_platform_validate_hardening_constraints.sql
--
-- Validates the NOT VALID constraints added by
-- 20261221050000_platform_security_and_rls_hardening.sql in a separate
-- migration (SHARE UPDATE EXCLUSIVE lock instead of ACCESS EXCLUSIVE).

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'mcp_oauth_clients_secret_required_check' AND NOT convalidated) THEN
        ALTER TABLE public.mcp_oauth_clients VALIDATE CONSTRAINT mcp_oauth_clients_secret_required_check;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'mcp_external_servers_secret_required_check' AND NOT convalidated) THEN
        ALTER TABLE public.mcp_external_servers VALIDATE CONSTRAINT mcp_external_servers_secret_required_check;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'interview_sessions_status_check' AND NOT convalidated) THEN
        ALTER TABLE public.interview_sessions VALIDATE CONSTRAINT interview_sessions_status_check;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'company_accounts_price_pair_check' AND NOT convalidated) THEN
        ALTER TABLE billing.company_accounts VALIDATE CONSTRAINT company_accounts_price_pair_check;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'company_accounts_auto_join_domain_nonempty_check' AND NOT convalidated) THEN
        ALTER TABLE billing.company_accounts VALIDATE CONSTRAINT company_accounts_auto_join_domain_nonempty_check;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'company_invitations_accept_revoke_exclusive_check' AND NOT convalidated) THEN
        ALTER TABLE billing.company_invitations VALIDATE CONSTRAINT company_invitations_accept_revoke_exclusive_check;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'company_invitations_expires_after_created_check' AND NOT convalidated) THEN
        ALTER TABLE billing.company_invitations VALIDATE CONSTRAINT company_invitations_expires_after_created_check;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pos_modifier_groups_min_max_check' AND NOT convalidated) THEN
        ALTER TABLE pos_modifier_groups VALIDATE CONSTRAINT pos_modifier_groups_min_max_check;
    END IF;
END
$$;
