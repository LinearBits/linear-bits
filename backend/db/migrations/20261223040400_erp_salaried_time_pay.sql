-- Overtime, absence and lateness of salaried staff in pay. Everything is off
-- until the company turns it on in HR settings.
--
-- payroll_leave_days holds every day a run took off a salary, so that it is
-- taken once and given back when it no longer holds. reason says why: unpaid
-- leave (every row until now), a day marked absent, or a late clock-in, which
-- takes part of the day (minutes late).
-- employees.overtime_pay is 'none' for somebody whose pay already covers extra
-- hours; empty, the company's overtime settings decide.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE payroll_leave_days ADD COLUMN IF NOT EXISTS reason text NOT NULL DEFAULT 'leave';
    ALTER TABLE payroll_leave_days ADD COLUMN IF NOT EXISTS minutes integer;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'payroll_leave_days_reason_check' AND conrelid = 'payroll_leave_days'::regclass
    ) THEN
        ALTER TABLE payroll_leave_days ADD CONSTRAINT payroll_leave_days_reason_check
            CHECK (reason IN ('leave', 'absence', 'late') AND ((minutes IS NOT NULL) = (reason = 'late')) AND (minutes IS NULL OR minutes > 0));
    END IF;
    ALTER TABLE employees ADD COLUMN IF NOT EXISTS overtime_pay text;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'employees_overtime_pay_check' AND conrelid = 'employees'::regclass
    ) THEN
        ALTER TABLE employees ADD CONSTRAINT employees_overtime_pay_check CHECK (overtime_pay IN ('none'));
    END IF;
END
$erp$;
