-- Migration: 20261215002000_jobs_mail_sender_verified.sql
-- Records whether the receiving provider authenticated each inbound message's
-- sender: DKIM or DMARC pass aligned with the From domain, read from the
-- "authentication" object Resend's Receiving API computes on its own mail
-- server (never from headers the sender wrote). Verification codes and links,
-- trusted interview events, forward imports and connected-assistant mail tools
-- require it. Outbound rows, and mail stored without a verdict, stay false.

ALTER TABLE linear_job.jobtrace_email_messages
  ADD COLUMN IF NOT EXISTS sender_verified boolean NOT NULL DEFAULT false;

UPDATE linear_job.jobtrace_email_messages
   SET sender_verified = true
 WHERE direction = 'inbound'
   AND NOT sender_verified
   AND jsonb_typeof(raw_payload->'authentication') = 'object'
   AND (lower(raw_payload->'authentication'->>'dkim') = 'pass'
     OR lower(raw_payload->'authentication'->>'dmarc') = 'pass');
