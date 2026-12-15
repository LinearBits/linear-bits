package profile

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

var erasureCalendarRules = []privacy.ErasureRule{
	{Table: "crm_ops.appointments", Column: "owner_profile_id", Action: privacy.ErasureDelete},
	{
		Table: "crm_ops.appointments", Column: "booker_profile_id", Action: privacy.ErasureScrub,
		SQL: `update crm_ops.appointments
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
}
