package games

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// PrivacyPlan is what account erasure and the portability export do with the
// member data in the tables this package owns. internal/app registers it in
// the account-data plan (internal/platform/privacy).
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "learning/games",
		ErasureRules: []privacy.ErasureRule{
			{Table: "public.friends", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "public.friends", Column: "friend_profile_id", Action: privacy.ErasureDelete},
			{Table: "public.daily_challenge_attempts", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "public.daily_challenge_scores", Column: "profile_id", Action: privacy.ErasureDelete},
		},
		ExportExempt: map[string]string{
			// Someone else is the subject, so it is not this person's data to port.
			"public.friends":                  "Names another account. Exporting it would hand over a third party's identifier.",
			"public.daily_challenge_attempts": "Single-use nonces; the outcome is in daily_challenge_scores.",
			"public.daily_challenge_scores":   "Leaderboard scores, visible in-product and derived from attempts.",
		},
	}
}
