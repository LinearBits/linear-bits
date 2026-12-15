-- Migration: 20261214114923_analytics_reference_ids_off_for_new_installs.sql
-- Created by `npm run new-migration -- analytics_reference_ids_off_for_new_installs`

-- 009 seeds the reference deployment's Google Tag Manager container and GA4
-- property as enabled. A database created by this migration run starts with
-- both providers off and empty, so a new installation reports to no one until
-- its operator configures its own IDs in the admin console. Databases whose
-- ledger is older keep their rows unchanged, as do rows an admin has edited.
UPDATE public.analytics_integration_configs AS cfg
SET enabled = false,
    public_identifier = '',
    notes = '',
    updated_at = now()
WHERE cfg.updated_by IS NULL
  AND (
    (cfg.provider = 'gtm' AND cfg.public_identifier = 'GTM-TLLQ6NR3')
    OR (cfg.provider = 'ga4' AND cfg.public_identifier = 'G-64QKHT19SV')
  )
  AND (SELECT min(applied_at) FROM public.schema_migrations) > now() - interval '6 hours';
