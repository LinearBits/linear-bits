package profile

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

var erasureAuthoringRules = []privacy.ErasureRule{
	// Memory-room and scene edits are operator authoring. The content is the
	// product's, not the operator's, so it stays; the byline does not.
	{
		Table: "public.memory_room_annotations", Column: "updated_by_profile_id", Action: privacy.ErasureScrub,
		SQL: `update public.memory_room_annotations
   set updated_by_profile_id = null, updated_by_email = null
 where updated_by_profile_id = $1`,
		Reason: "Authored product content with an operator byline; updated_by_email is a direct identifier.",
	},
}
