package profile

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

var erasureGamesRules = []privacy.ErasureRule{
	{Table: "public.game_stats", Column: "profile_id", Action: privacy.ErasureDelete},
	{
		Table: "public.match_participants", Column: "profile_id", Action: privacy.ErasureScrub,
		SQL: `update public.match_participants
   set profile_id = null, display_name = ''
 where profile_id = $1`,
		Reason: "The match is the other players' history too, so the result stays. " +
			"display_name is a denormalised copy of this person's name and goes.",
	},
	{Table: "public.matches", Column: "winner_profile_id", Action: privacy.ErasureScrub,
		Reason: "The match result belongs to everyone who played it; only the winner link is dropped."},
	{Table: "public.rooms", Column: "host_profile_id", Action: privacy.ErasureScrub,
		Reason: "A room outlives its host; the room itself carries no personal data."},
}
