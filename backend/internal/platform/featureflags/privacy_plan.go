package featureflags

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// PrivacyPlan is what account erasure does with operator attributions in
// tables owned by platform/featureflags.
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "platform/featureflags",
		ErasureRules: []privacy.ErasureRule{
			{Table: "platform.feature_flag_overrides", Column: "updated_by", Action: privacy.ErasureScrub,
				Reason: "Operator attribution on a platform-wide setting."},
		},
	}
}
