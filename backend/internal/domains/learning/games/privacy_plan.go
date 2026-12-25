package games

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// PrivacyPlan is what account erasure and the portability export do with the
// member data in the tables this package owns. internal/app registers it in
// the account-data plan (internal/platform/privacy).
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "learning/games",
		ErasureRules: []privacy.ErasureRule{
			{Table: "learn.friends", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.friends", Column: "friend_profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.daily_challenge_attempts", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.daily_challenge_scores", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "learn.game_stats", Column: "profile_id", Action: privacy.ErasureDelete},
			{
				Table: "learn.match_participants", Column: "profile_id", Action: privacy.ErasureScrub,
				SQL: `update learn.match_participants
   set profile_id = null, display_name = ''
 where profile_id = $1`,
				Reason: "The match is the other players' history too, so the result stays. " +
					"display_name is a denormalised copy of this person's name and goes.",
			},
			{Table: "learn.matches", Column: "winner_profile_id", Action: privacy.ErasureScrub,
				Reason: "The match result belongs to everyone who played it; only the winner link is dropped."},
			{Table: "learn.rooms", Column: "host_profile_id", Action: privacy.ErasureScrub,
				Reason: "A room outlives its host; the room itself carries no personal data."},
		},
		ExportQueries: []privacy.ExportQuery{
			{
				Key: "game_stats", Table: "learn.game_stats",
				SQL: `select game_id, mmr, wins, losses, draws, streak, best_streak,
                     matches_played, updated_at
                from learn.game_stats where profile_id = $1`,
			},
		},
		ExportExempt: map[string]string{
			// Someone else is the subject, so it is not this person's data to port.
			"learn.friends":                  "Names another account. Exporting it would hand over a third party's identifier.",
			"learn.daily_challenge_attempts": "Single-use nonces; the outcome is in daily_challenge_scores.",
			"learn.daily_challenge_scores":   "Leaderboard scores, visible in-product and derived from attempts.",
		},
	}
}
