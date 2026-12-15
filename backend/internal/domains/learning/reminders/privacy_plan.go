package reminders

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// PrivacyPlan is what account erasure and the portability export do with the
// member data in the tables this package owns. internal/app registers it in
// the account-data plan (internal/platform/privacy).
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "learning/reminders",
		ErasureRules: []privacy.ErasureRule{
			{Table: "public.learning_reminder_digests", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "public.learning_reminder_preferences", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "public.learning_engagement_email_preferences", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "public.learning_email_preference_changes", Column: "profile_id", Action: privacy.ErasureDelete},
		},
		ExportQueries: []privacy.ExportQuery{
			{
				Key: "reminder_preferences", Table: "public.learning_reminder_preferences",
				SQL: `select opted_in, cadence, timezone, quiet_hours_start, quiet_hours_end,
		                     opted_in_at, opted_out_at
		                from public.learning_reminder_preferences where profile_id = $1`,
			},
			{
				Key: "engagement_email_preferences", Table: "public.learning_engagement_email_preferences",
				SQL: `select product_updates, progress_summary, timezone, created_at, updated_at
		                from public.learning_engagement_email_preferences where profile_id = $1`,
			},
			{
				Key: "engagement_email_preference_changes", Table: "public.learning_email_preference_changes",
				SQL: `select category, opted_in, source, created_at
		                from public.learning_email_preference_changes where profile_id = $1
		                order by created_at desc`,
			},
		},
		ExportExempt: map[string]string{
			"public.learning_reminder_digests": "Send log for the reminder emails; the preference behind it is exported.",
		},
	}
}
