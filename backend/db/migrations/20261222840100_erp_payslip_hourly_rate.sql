-- What an hour was paid at on a payslip of hourly pay, so hours corrected
-- after a raise are added or taken back at the rate they were paid at. NULL is
-- a payslip from before this column, or one that paid no hours: a correction
-- then uses the rate the employee has now.

DO $erp$
BEGIN
    ALTER TABLE payslips ADD COLUMN IF NOT EXISTS hourly_rate numeric(12,4);
END
$erp$;
