package profile

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

var erasureDocumentRules = []privacy.ErasureRule{
	{Table: "crm_ops.documents", Column: "author_profile_id", Action: privacy.ErasureScrub,
		Reason: "Published knowledge and studio articles outlive their author; only the profile attribution is removed."},
	{Table: "crm_ops.document_versions", Column: "author_profile_id", Action: privacy.ErasureScrub,
		Reason: "Document revision history stays for operational continuity; only the profile attribution is removed."},
	// The profiles row stays, anonymised, and still holds the personal room code,
	// which is a capability: knowing it is enough to join and write in the
	// owner's freeform room. The room's body is gone; a fresh code (the alphabet
	// and length of database.NewPersonalRoomCode) stops the old one from being
	// tied to the account any longer.
	{
		Table: "public.profiles", Column: "personal_room_code", Action: privacy.ErasureScrub,
		SQL: `update public.profiles
   set personal_room_code = (
         select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + get_byte(gen_random_bytes(1), 0) % 32, 1), '')
           from generate_series(1, 12))
 where id = $1`,
		Reason: "The account row is kept; the code on it let anyone who held it join and write in their room.",
	},
}
