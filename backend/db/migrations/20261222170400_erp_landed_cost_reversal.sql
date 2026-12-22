-- Migration: 20261222170400_erp_landed_cost_reversal.sql
--
-- A receipt can take several landed costs (freight, customs and clearing bills
-- arrive weeks apart) and each can be reversed. A landed cost names the bill it
-- came from; a reversed one (status 'reversed') keeps who took it back, when
-- and why. The table is resolved inside a DO block because sqlc cannot resolve
-- an unqualified suite table (see docs/DATABASE.md).

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE landed_costs
        ADD COLUMN IF NOT EXISTS bill_reference text,
        ADD COLUMN IF NOT EXISTS reversed_at timestamptz,
        ADD COLUMN IF NOT EXISTS reversed_by_id text,
        ADD COLUMN IF NOT EXISTS reversal_reason text;
END
$erp$;
