package profile

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

var exportCalendarQueries = []privacy.ExportQuery{
	{
		Key: "calendar_bookings", Table: "crm_ops.appointments",
		SQL: `select appointment_start, appointment_end, status, invitee_name, invitee_email,
                     invitee_notes, invitee_timezone, created_at
                from crm_ops.appointments where owner_profile_id = $1
                order by appointment_start desc`,
	},
}
