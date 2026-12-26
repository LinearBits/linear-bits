-- Migration: base/20261226141104_drop_archived_v1_cutover_schemas.sql
-- Drop archived v1_*/legacy_* cutover schemas once a v1 -> v2 cutover has
-- completed (v1_cutover.log contains phase = 'done'). Safe no-op on fresh
-- installs and during an in-progress cutover before v1_to_v2.sql runs.
-- allow-destructive: drops archived v1_*/legacy_* schemas only after a completed v1_cutover.log done record; source v1 database remains frozen separately

DO $$
DECLARE
  s text;
  cutover_done boolean := false;
BEGIN
  IF to_regclass('v1_cutover.log') IS NOT NULL THEN
    EXECUTE $q$SELECT EXISTS (SELECT 1 FROM v1_cutover.log WHERE phase = 'done')$q$ INTO cutover_done;
  END IF;
  IF NOT cutover_done THEN
    RETURN;
  END IF;

  FOREACH s IN ARRAY ARRAY[
    'v1_analytics', 'v1_automation', 'v1_billing', 'v1_commerce',
    'v1_crm_ops', 'v1_finance', 'v1_kernel', 'v1_linear_job',
    'v1_ml', 'v1_people', 'v1_public', 'v1_supply',
    'v1_cutover', 'legacy_cutover',
    'legacy_analytics', 'legacy_automation', 'legacy_billing', 'legacy_commerce',
    'legacy_crm_ops', 'legacy_finance', 'legacy_kernel', 'legacy_linear_job',
    'legacy_ml', 'legacy_people', 'legacy_public', 'legacy_supply'
  ]
  LOOP
    IF to_regnamespace(s) IS NOT NULL THEN
      EXECUTE format('DROP SCHEMA %I CASCADE', s);
    END IF;
  END LOOP;
END
$$;
