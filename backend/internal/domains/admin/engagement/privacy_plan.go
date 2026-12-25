package engagement

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// PrivacyPlan describes erasure and export of member data and operator
// attribution on tables owned by admin/engagement.
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "admin/engagement",
		ErasureRules: []privacy.ErasureRule{
			{Table: "platform.admin_product_update_starters", Column: "updated_by", Action: privacy.ErasureScrub,
				Reason: "The shared campaign template remains, but the updating operator's attribution is removed."},
			{Table: "platform.admin_product_update_campaigns", Column: "created_by", Action: privacy.ErasureScrub,
				Reason: "The product announcement remains, but its operator attribution is removed."},
			{Table: "platform.admin_product_update_campaigns", Column: "cursor_profile_id", Action: privacy.ErasureScrub,
				Reason: "The campaign delivery cursor may point to this person; clearing it also preserves campaign progress."},
			{Table: "platform.product_engagement_events", Column: "profile_id", Action: privacy.ErasureDelete},
		},
		ExportQueries: []privacy.ExportQuery{
			{
				Key: "engagement_events", Table: "platform.product_engagement_events",
				SQL: `select id, session_id, name, section, feature, action, outcome,
                     problem_id, room_id, plan_id, pattern, content_id, created_at
                from platform.product_engagement_events where profile_id = $1
                order by created_at desc`,
			},
		},
	}
}
