package notificationemail

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// PrivacyPlan is what account erasure and the portability export do with the
// notification email tables owned by platform/notificationemail.
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "platform/notificationemail",
		ErasureRules: []privacy.ErasureRule{
			{Table: "platform.notification_email_outbox", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "platform.notification_preferences", Column: "profile_id", Action: privacy.ErasureDelete},
		},
		ExportExempt: map[string]string{
			"platform.notification_email_outbox": "Delivery log for mail already received.",
			"platform.notification_preferences":  "Settings, carried by the settings block.",
		},
	}
}
