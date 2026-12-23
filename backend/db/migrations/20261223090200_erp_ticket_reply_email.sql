-- Migration: 20261223090200_erp_ticket_reply_email.sql
--
-- A staff reply on a help-desk ticket is emailed to the customer. The comment
-- says where that stands: email_to is the address it went to, email_status is
-- '' (an internal note, or a reply written before replies were emailed),
-- queued, sent, failed or not_sent (saved on the ticket only, email_error says
-- why). email_sent_at and email_error were already there.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE ticket_comments ADD COLUMN IF NOT EXISTS email_to text DEFAULT '' NOT NULL;
    ALTER TABLE ticket_comments ADD COLUMN IF NOT EXISTS email_status text DEFAULT '' NOT NULL;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'ticket_comments'::regclass AND conname = 'ticket_comments_email_status_check'
    ) THEN
        ALTER TABLE ticket_comments ADD CONSTRAINT ticket_comments_email_status_check
            CHECK (email_status IN ('', 'queued', 'sent', 'failed', 'not_sent'));
    END IF;
END
$erp$;

-- When a ticket was first answered is now recorded with the reply. Tickets
-- answered before that take the time of their first reply, so they do not
-- read as still waiting for one. updated_at stays: nothing about them changed.
DO $erp$
BEGIN
    UPDATE tickets t SET first_response_at = c.at
    FROM (
        SELECT ticket_id, min(created_at) AS at FROM ticket_comments
        WHERE NOT COALESCE(internal, false) AND NOT COALESCE(archived, false) AND author_role = 'operator'
        GROUP BY ticket_id
    ) c
    WHERE c.ticket_id = t.id AND t.first_response_at IS NULL AND t.ticket_origin = 'erp';
END
$erp$;
