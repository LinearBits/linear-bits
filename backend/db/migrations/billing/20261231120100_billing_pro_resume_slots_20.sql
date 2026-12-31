-- Migration: billing/20261231120100_billing_pro_resume_slots_20.sql
-- Moves Pro resume_slots grant rule adjustment into the billing schema owner
-- so linear-job no longer mutates billing.grant_rules across databases.

UPDATE billing.grant_rules
   SET amount = 20
 WHERE source_kind = 'plan'
   AND source_id = 'pro'
   AND entitlement_key = 'resume_slots'
   AND content_ref_type = ''
   AND content_ref_id = ''
   AND amount = 4;
