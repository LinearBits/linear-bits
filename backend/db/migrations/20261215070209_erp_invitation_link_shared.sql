-- Migration: 20261215070209_erp_invitation_link_shared.sql
-- Created by `npm run new-migration -- erp_invitation_link_shared`
--
-- An invitation's accept link was handed back to whoever sent it. Opening it
-- then proves nothing about the invitee's mailbox, yet the new-account accept
-- let the link's holder choose the invitee's password. From now on the link
-- goes back to the inviter only when no invitation email could be sent, and
-- link_shared records that: an account created from a shared link must confirm
-- its email before its password signs in, while one created from a link that
-- only the invitee's mailbox received starts confirmed.
--
-- Every invitation issued before this change returned its link to the inviter,
-- so existing rows are shared (the default).
--
-- The table is written unqualified so this resolves in every
-- ERP_SUITE_SCHEMAS layout (see docs/DATABASE.md). The statements sit in a DO
-- block because sqlc, which has no search_path, cannot resolve an unqualified
-- suite table in ALTER TABLE; it does not look inside a DO body.

-- An earlier migration of the same run may have narrowed the session's
-- search_path (SET without LOCAL outlives its file): name the schemas.
SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE company_invitations ADD COLUMN IF NOT EXISTS link_shared boolean NOT NULL DEFAULT true;

    COMMENT ON COLUMN company_invitations.link_shared IS
        'True when the accept link was returned to the inviter (no invitation email could be sent): an account created from it must confirm its email before signing in.';
END
$erp$;
