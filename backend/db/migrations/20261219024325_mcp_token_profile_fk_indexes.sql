-- Migration: 20261219024325_mcp_token_profile_fk_indexes.sql
-- Created by `npm run new-migration -- mcp_token_profile_fk_indexes`
--
-- Add non-partial supporting indexes for profile_id foreign keys on
-- public.mcp_oauth_tokens and public.mcp_personal_tokens. Existing indexes are
-- partial (WHERE revoked_at IS NULL), so ON DELETE CASCADE checks on
-- public.profiles cannot use them to locate revoked rows.

CREATE INDEX IF NOT EXISTS mcp_oauth_tokens_profile_id_idx
    ON public.mcp_oauth_tokens (profile_id);

CREATE INDEX IF NOT EXISTS mcp_personal_tokens_profile_id_idx
    ON public.mcp_personal_tokens (profile_id);
