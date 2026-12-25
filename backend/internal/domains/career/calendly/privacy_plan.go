package calendly

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// PrivacyPlan is what account erasure and the portability export do with the
// member data in the tables this package owns. internal/app registers it in
// the account-data plan (internal/platform/privacy).
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "career/calendly",
		ErasureRules: []privacy.ErasureRule{
			// Their own calendar goes. A booking they made on somebody else's calendar
			// stays — that slot is the other person's record — but every invitee field
			// on it is this person's contact details and is cleared.
			//
			// The scrubs in this plan are plain UPDATEs, and an UPDATE that breaks a
			// constraint aborts the whole erasure only when a row matches, which is why
			// the recorder tests cannot see it. A NOT NULL column is cleared with ''
			// (or a fresh value, if it is unique), never NULL; the tests in
			// erasure_plan_integration_test.go run every one of them against the real
			// schema.
			{Table: "collab.calendly_availability_overrides", Column: "owner_profile_id", Action: privacy.ErasureDelete},
			{Table: "collab.calendly_availability_rules", Column: "owner_profile_id", Action: privacy.ErasureDelete},
			{Table: "collab.calendly_event_types", Column: "owner_profile_id", Action: privacy.ErasureDelete},
			{Table: "collab.calendly_calendar_oauth_states", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "collab.calendly_calendar_connections", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "collab.calendly_calendar_links", Column: "profile_id", Action: privacy.ErasureDelete},
			{
				// Before the scrub below, which drops the booker link this finds them by.
				Table: "collab.calendly_booking_outbox", Column: "booking_id", Action: privacy.ErasureDelete,
				SQL: `delete from collab.calendly_booking_outbox
		 where booking_id in (select id from collab.appointments where booker_profile_id = $1)`,
				Reason: "Notification payloads for bookings they made carry a copy of their " +
					"name, address, phone, notes and the manage token, which the booking " +
					"scrub below does not reach. Their own calendar's queue goes with its bookings.",
			},
			{Table: "collab.appointments", Column: "owner_profile_id", Action: privacy.ErasureDelete},
			{
				Table: "collab.appointments", Column: "booker_profile_id", Action: privacy.ErasureScrub,
				SQL: `update collab.appointments
   set booker_profile_id = null, invitee_name = '', invitee_email = '',
       invitee_phone = '', invitee_notes = '',
       manage_token = 'erased-' || gen_random_uuid()::text,
       updated_at = now()
 where booker_profile_id = $1`,
				Reason: "The slot belongs to whoever owns the calendar, so the row stays. The " +
					"invitee columns are this person's name, address and phone, and the " +
					"manage token would let anyone holding the old link act as them. It is " +
					"replaced rather than cleared because the column is unique, " +
					"and nobody can present a value they cannot guess.",
			},
		},
		ExportQueries: []privacy.ExportQuery{
			{
				Key: "calendar_bookings", Table: "collab.appointments",
				SQL: `select appointment_start, appointment_end, status, invitee_name, invitee_email,
                     invitee_notes, invitee_timezone, created_at
                from collab.appointments where owner_profile_id = $1
                order by appointment_start desc`,
			},
			{
				Key: "calendar_event_types", Table: "collab.calendly_event_types",
				SQL: `select title, description, duration_minutes, timezone, status, created_at
		                from collab.calendly_event_types where owner_profile_id = $1
		                order by created_at`,
			},
		},
		ExportExempt: map[string]string{
			// Derived or duplicated: exporting them would repeat what another key holds.
			"collab.calendly_availability_rules":     "Recurring availability, carried by calendar_event_types.",
			"collab.calendly_availability_overrides": "One-off availability edits, carried by calendar_event_types.",
			"collab.calendly_booking_outbox":         "Delivery queue for booking notices; the bookings are exported.",
			"collab.calendly_calendar_connections":   "Encrypted calendar credential and its sync settings.",
			"collab.calendly_calendar_links":         "Ids of the events copied to a connected calendar, which holds them.",
			"collab.calendly_calendar_oauth_states":  "Single-use OAuth state.",
		},
	}
}
