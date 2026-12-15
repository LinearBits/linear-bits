-- Migration: 20261212020000_erp_gift_card_breakage.sql
--
-- Gift card breakage. The value left on a gift card whose expiry has passed
-- is owed to no one, so the ERP recognises it as income: a journal moves it
-- from the gift card liability account to gift card breakage income, and a
-- BREAKAGE entry takes it off the card (amount < 0, balance 0). Extending the
-- card's expiry again puts it back with a BREAKAGE_REVERSAL entry (amount > 0)
-- and the opposite journal; the reversal names the BREAKAGE entry it undoes
-- (reference_type BREAKAGE, reference_id the entry's id), so the reference
-- index lets each breakage be reversed once.
--
-- Every company that books gift cards (it maps the gift_card_liability
-- posting account) gets the standard Gift Card Breakage account, 4950, a
-- revenue system account, mapped to the new gift_card_breakage posting
-- account, as loading the standard chart gives a new company. It is named in
-- Arabic and English where the company's gift card liability account is. A
-- company that already uses code 4950 keeps its account; it is mapped only
-- when it is a revenue account, otherwise the company picks one in Settings,
-- Finance, Default accounts before recognising breakage.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout, inside DO blocks because sqlc cannot resolve an unqualified suite
-- table (see docs/DATABASE.md).

DO $erp$
BEGIN
    ALTER TABLE gift_card_transactions DROP CONSTRAINT IF EXISTS gift_card_transactions_contract_chk;
    ALTER TABLE gift_card_transactions ADD CONSTRAINT gift_card_transactions_contract_chk CHECK (
        balance_after >= 0
        AND (
            (transaction_type = 'ISSUE' AND amount >= 0)
            OR (transaction_type IN ('LOAD', 'REFUND', 'BREAKAGE_REVERSAL') AND amount > 0)
            OR (transaction_type IN ('REDEEM', 'VOID', 'BREAKAGE') AND amount < 0)
        )
        AND (
            (reference_type IS NULL AND reference_id IS NULL)
            OR (btrim(reference_type) <> '' AND btrim(reference_id) <> '')
        )
    );
END
$erp$;

DO $erp$
DECLARE
    prev_bypass text := current_setting('app.bypass_rls', true);
BEGIN
    PERFORM set_config('app.bypass_rls', 'true', true);

    INSERT INTO chart_of_accounts (
        id, tenant_id, company_id, account_code, account_name, account_type,
        account_subtype, is_system_account, is_active, description
    )
    SELECT gen_random_uuid()::text, p.tenant_id, p.company_id, '4950',
           CASE WHEN l.account_name LIKE '% - %'
                THEN 'إيرادات أرصدة بطاقات الهدايا المنتهية - Gift Card Breakage'
                ELSE 'Gift Card Breakage' END,
           'revenue', 'gift_card_breakage', true, true, 'Standard revenue account'
    FROM posting_accounts p
    JOIN chart_of_accounts l
      ON l.tenant_id = p.tenant_id AND l.company_id = p.company_id AND l.id = p.account_id
    WHERE p.symbol = 'gift_card_liability'
      AND NOT EXISTS (
          SELECT 1 FROM chart_of_accounts c
          WHERE c.tenant_id = p.tenant_id AND c.company_id = p.company_id
            AND c.account_code = '4950' AND c.deleted_at IS NULL);

    INSERT INTO posting_accounts (tenant_id, company_id, symbol, account_id)
    SELECT c.tenant_id, c.company_id, 'gift_card_breakage', c.id
    FROM chart_of_accounts c
    JOIN posting_accounts p
      ON p.tenant_id = c.tenant_id AND p.company_id = c.company_id AND p.symbol = 'gift_card_liability'
    WHERE c.account_code = '4950' AND c.deleted_at IS NULL AND c.account_type = 'revenue'
    ON CONFLICT (tenant_id, company_id, symbol) DO NOTHING;

    PERFORM set_config('app.bypass_rls', COALESCE(prev_bypass, ''), true);
END
$erp$;
