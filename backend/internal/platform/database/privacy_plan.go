package database

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// PrivacyPlan covers tables owned by platform/database that carry user
// identifiers without a foreign key to identity.users.
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "platform/database",
		ErasureRules: []privacy.ErasureRule{
			{
				Table:    "platform.linearml_news_impression_features",
				Column:   "owner_id",
				Action:   privacy.ErasureDelete,
				Optional: true,
				SQL:      "delete from platform.linearml_news_impression_features where owner_id = $1::text",
			},
		},
		ExportExempt: map[string]string{
			"platform.linearml_news_impression_features": "Derived ranking telemetry features, not user-authored portable content.",
		},
	}
}
