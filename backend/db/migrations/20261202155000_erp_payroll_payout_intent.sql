-- Preserve payroll payment details even when the journal is posted later.
DO $erp$
BEGIN
    ALTER TABLE payroll_runs
        ADD COLUMN payment_date date,
        ADD COLUMN payment_account_id text,
        ADD COLUMN payment_account_reference text,
        ADD COLUMN payment_journal_id text;

    UPDATE payroll_runs r
       SET payment_date = j.journal_date,
           payment_account_id = line.account_id,
           payment_journal_id = j.id
      FROM journals j
      CROSS JOIN LATERAL (
          SELECT max(entry->>'account_id') AS account_id
            FROM jsonb_array_elements(
                CASE WHEN jsonb_typeof(j.entries) = 'array' THEN j.entries ELSE '[]'::jsonb END
            ) AS entry
           WHERE jsonb_typeof(entry->'credit') = 'number'
             AND entry->'credit' > '0'::jsonb
          HAVING count(*) = 1
      ) line
     WHERE r.status = 'paid'
       AND j.tenant_id = r.tenant_id AND j.company_id = r.company_id
       AND j.dedupe_key = 'payroll-payment:' || r.id
       AND j.journal_type = 'payroll_payment' AND j.status = 'posted'
       AND NULLIF(line.account_id, '') IS NOT NULL;
END
$erp$;
