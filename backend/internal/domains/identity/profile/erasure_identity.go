package profile

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

var erasureIdentityRules = []privacy.ErasureRule{
	{Table: "identity.user_roles", Column: "user_id", Action: privacy.ErasureDelete},
	{Table: "identity.user_roles", Column: "granted_by_user_id", Action: privacy.ErasureScrub,
		Reason: "Operator attribution on another staff role grant."},
	{Table: "identity.profile_ai_integrations", Column: "profile_id", Action: privacy.ErasureDelete},
	{Table: "identity.profile_ai_feature_routes", Column: "profile_id", Action: privacy.ErasureDelete},
	{Table: "identity.profile_ai_usage_events", Column: "profile_id", Action: privacy.ErasureDelete},
	{Table: "identity.profile_storage_operations", Column: "profile_id", Action: privacy.ErasureDelete},
	{Table: "identity.profile_storage_oauth_states", Column: "profile_id", Action: privacy.ErasureDelete},
	{Table: "identity.profile_storage_integrations", Column: "profile_id", Action: privacy.ErasureDelete},
}
