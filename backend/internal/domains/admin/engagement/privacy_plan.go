package engagement

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// PrivacyPlan describes erasure of operator attribution on shared templates.
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "admin/engagement",
		ErasureRules: []privacy.ErasureRule{
			{Table: "public.admin_product_update_starters", Column: "updated_by", Action: privacy.ErasureScrub,
				Reason: "The shared campaign template remains, but the updating operator's attribution is removed."},
		},
	}
}
