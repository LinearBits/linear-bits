package learndrip

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// PrivacyPlan is what account erasure and the portability export do with the
// member data in the tables this package owns. internal/app registers it in
// the account-data plan (internal/platform/privacy).
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "learning/learndrip",
		ErasureRules: []privacy.ErasureRule{
			{Table: "public.learning_onboarding_drip", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "public.learning_lifecycle_mail", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "public.learning_winback_offer", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "public.learning_drip_preferences", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "public.learning_year_offer", Column: "profile_id", Action: privacy.ErasureDelete},
		},
		ExportExempt: map[string]string{
			"public.learning_lifecycle_mail":   "Send latch for lifecycle mail; the mails themselves are the portable record.",
			"public.learning_winback_offer":    "Send latch for the post-cancellation mail; the mail itself is the portable record.",
			"public.learning_onboarding_drip":  "Scheduled onboarding-mail timestamps; the messages are already in the inbox.",
			"public.learning_drip_preferences": "Unsubscribe token and opt-out time for the onboarding mail.",
			"public.learning_year_offer":       "Latch for one weekly→year offer mail; the message is already in the inbox.",
		},
	}
}
