ALTER TABLE attendance DROP CONSTRAINT attendance_employee_id_work_date_key;
CREATE UNIQUE INDEX attendance_employee_day_marker ON attendance (employee_id, work_date)
    WHERE clock_in IS NULL AND deleted_at IS NULL AND NOT archived;
CREATE UNIQUE INDEX attendance_employee_clock_in ON attendance (employee_id, clock_in)
    WHERE clock_in IS NOT NULL AND deleted_at IS NULL AND NOT archived;

ALTER TABLE timesheet_entries ADD COLUMN attendance_id text;
SET LOCAL app.bypass_rls = 'true';
WITH previous_entries AS (
    SELECT DISTINCT ON (a.id) e.id AS entry_id, a.id AS attendance_id
    FROM timesheet_entries e
    JOIN attendance a ON a.tenant_id = e.tenant_id AND a.company_id = e.company_id
        AND a.employee_id = e.employee_id AND a.work_date = e.work_date
    WHERE e.source = 'attendance' AND e.archived IS NOT TRUE AND e.voided IS NOT TRUE
    ORDER BY a.id, (e.status = 'active') DESC, e.updated_at DESC, e.id
)
UPDATE timesheet_entries e SET attendance_id = previous_entries.attendance_id
FROM previous_entries WHERE previous_entries.entry_id = e.id;

CREATE UNIQUE INDEX timesheet_entries_attendance_day ON timesheet_entries (attendance_id, employee_id, work_date)
    WHERE source = 'attendance' AND attendance_id IS NOT NULL;
