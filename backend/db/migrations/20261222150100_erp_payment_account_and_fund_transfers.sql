-- Migration: 20261222150100_erp_payment_account_and_fund_transfers.sql
--
-- A payment can name the money account it goes into or comes out of
-- (payments.payment_account_id, a chart account). NULL keeps what every
-- payment did before: the posting account of its payment method.
--
-- fund_transfers records money moved between two of the company's own
-- accounts: the bank and the safe, two banks, a card clearing account and the
-- bank its payouts reach. amount and fee_amount are in currency and leave
-- from_account_id; received_amount is in received_currency and arrives in
-- to_account_id. Voiding a transfer posts the reversal of its journal.
--
-- Fees post to the new bank_charges posting account. A company whose chart
-- has the standard 6700 expense account gets it mapped; any other picks its
-- account in Settings, Finance, Default accounts before a fee can post.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout; the reconcile after the run moves fund_transfers to the finance
-- schema.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE payments ADD COLUMN IF NOT EXISTS payment_account_id text;

    CREATE INDEX IF NOT EXISTS idx_payments_payment_account
        ON payments (tenant_id, company_id, payment_account_id)
        WHERE payment_account_id IS NOT NULL;
END
$erp$;

CREATE TABLE IF NOT EXISTS fund_transfers (
    id text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    transfer_number text NOT NULL,
    kind text DEFAULT 'transfer' NOT NULL,
    status text DEFAULT 'posted' NOT NULL,
    transfer_date date NOT NULL,
    from_account_id text NOT NULL,
    to_account_id text NOT NULL,
    amount numeric(19,4) NOT NULL,
    currency text NOT NULL,
    received_amount numeric(19,4) NOT NULL,
    received_currency text NOT NULL,
    fee_amount numeric(19,4) DEFAULT 0 NOT NULL,
    fee_account_id text,
    reference text DEFAULT '' NOT NULL,
    notes text DEFAULT '' NOT NULL,
    journal_id text,
    void_journal_id text,
    void_reason text DEFAULT '' NOT NULL,
    voided_at timestamptz,
    voided_by_id text,
    created_by_id text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT fund_transfers_kind_check CHECK (kind IN ('transfer', 'card_settlement')),
    CONSTRAINT fund_transfers_status_check CHECK (status IN ('posted', 'voided')),
    CONSTRAINT fund_transfers_accounts_check CHECK (from_account_id <> to_account_id),
    CONSTRAINT fund_transfers_amounts_check CHECK (amount > 0 AND received_amount > 0 AND fee_amount >= 0),
    CONSTRAINT fund_transfers_fee_account_check CHECK (fee_amount = 0 OR fee_account_id IS NOT NULL),
    CONSTRAINT fund_transfers_void_check CHECK ((status = 'voided') = (voided_at IS NOT NULL)),
    CONSTRAINT fund_transfers_number_key UNIQUE (tenant_id, company_id, transfer_number),
    CONSTRAINT fund_transfers_scope_key UNIQUE (tenant_id, company_id, id),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id),
    CONSTRAINT fund_transfers_from_account_fkey FOREIGN KEY (tenant_id, company_id, from_account_id)
        REFERENCES chart_of_accounts (tenant_id, company_id, id),
    CONSTRAINT fund_transfers_to_account_fkey FOREIGN KEY (tenant_id, company_id, to_account_id)
        REFERENCES chart_of_accounts (tenant_id, company_id, id),
    CONSTRAINT fund_transfers_fee_account_fkey FOREIGN KEY (tenant_id, company_id, fee_account_id)
        REFERENCES chart_of_accounts (tenant_id, company_id, id),
    CONSTRAINT fund_transfers_journal_fkey FOREIGN KEY (journal_id) REFERENCES journals (id),
    CONSTRAINT fund_transfers_void_journal_fkey FOREIGN KEY (void_journal_id) REFERENCES journals (id)
);

CREATE INDEX IF NOT EXISTS fund_transfers_date_idx
    ON fund_transfers (tenant_id, company_id, transfer_date DESC, id);
CREATE INDEX IF NOT EXISTS fund_transfers_from_account_idx
    ON fund_transfers (tenant_id, company_id, from_account_id);
CREATE INDEX IF NOT EXISTS fund_transfers_to_account_idx
    ON fund_transfers (tenant_id, company_id, to_account_id);
CREATE INDEX IF NOT EXISTS fund_transfers_fee_account_idx
    ON fund_transfers (tenant_id, company_id, fee_account_id) WHERE fee_account_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS fund_transfers_journal_idx
    ON fund_transfers (journal_id) WHERE journal_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS fund_transfers_void_journal_idx
    ON fund_transfers (void_journal_id) WHERE void_journal_id IS NOT NULL;

ALTER TABLE fund_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE fund_transfers FORCE ROW LEVEL SECURITY;
DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'fund_transfers' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON fund_transfers
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
    END IF;
END
$erp$;

DO $erp$
BEGIN
    INSERT INTO posting_accounts (tenant_id, company_id, symbol, account_id)
    SELECT c.tenant_id, c.company_id, 'bank_charges', c.id
    FROM chart_of_accounts c
    JOIN posting_accounts p
      ON p.tenant_id = c.tenant_id AND p.company_id = c.company_id AND p.symbol = 'bank'
    WHERE c.account_code = '6700' AND c.deleted_at IS NULL AND c.is_active AND c.account_type = 'expense'
    ON CONFLICT (tenant_id, company_id, symbol) DO NOTHING;
END
$erp$;

-- A credit refund already named its account, in bank_account. Last, because
-- payments' deferred triggers leave no room for DDL on it after an update.
DO $erp$
BEGIN
    UPDATE payments p
       SET payment_account_id = a.id
      FROM chart_of_accounts a
     WHERE p.payment_type IN ('customer_refund', 'supplier_refund')
       AND p.payment_account_id IS NULL
       AND a.id = p.bank_account
       AND a.tenant_id = p.tenant_id AND a.company_id = p.company_id;
END
$erp$;
