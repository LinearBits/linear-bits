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
