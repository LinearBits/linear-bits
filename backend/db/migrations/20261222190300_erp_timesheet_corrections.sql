-- Correcting a timesheet after it was sent or approved. An attendance record
-- whose hours could not reach its timesheet names that timesheet, and an
-- approved timesheet nothing was paid from can be reopened with a reason.
-- Days already paid are corrected with a pay item (payroll_pay_items).

DO $erp$
BEGIN
    ALTER TABLE attendance ADD COLUMN IF NOT EXISTS timesheet_locked_id text;
    ALTER TABLE attendance DROP CONSTRAINT IF EXISTS attendance_timesheet_locked_scope_fkey;
    ALTER TABLE attendance ADD CONSTRAINT attendance_timesheet_locked_scope_fkey
        FOREIGN KEY (tenant_id, company_id, timesheet_locked_id)
        REFERENCES timesheets (tenant_id, company_id, id) ON DELETE SET NULL (timesheet_locked_id);
    CREATE INDEX IF NOT EXISTS attendance_timesheet_locked_idx
        ON attendance (tenant_id, company_id, timesheet_locked_id) WHERE timesheet_locked_id IS NOT NULL;

    ALTER TABLE timesheets ADD COLUMN IF NOT EXISTS reopened_at timestamptz;
    ALTER TABLE timesheets ADD COLUMN IF NOT EXISTS reopened_by_id text;
    ALTER TABLE timesheets ADD COLUMN IF NOT EXISTS reopen_reason text;
END
$erp$;
