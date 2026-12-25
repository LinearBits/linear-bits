package notifications

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// PrivacyPlan is what account erasure and the portability export do with the
// member data in tables owned by domains/enterprise/notifications.
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "enterprise/notifications",
		ErasureRules: []privacy.ErasureRule{
			{Table: "platform.notifications", Column: "profile_id", Action: privacy.ErasureDelete},
		},
		ExportExempt: map[string]string{
			"platform.notifications": "In-app notification inbox; underlying domain records are exported.",
		},
	}
}
