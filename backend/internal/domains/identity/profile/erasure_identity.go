package profile

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

var erasureIdentityRules = []privacy.ErasureRule{
	{Table: "public.auth_oauth_states", Column: "profile_id", Action: privacy.ErasureDelete},
	{Table: "public.auth_native_exchange_codes", Column: "profile_id", Action: privacy.ErasureDelete},
	{Table: "public.auth_otp_challenges", Column: "profile_id", Action: privacy.ErasureDelete},
	{Table: "public.profile_ai_integrations", Column: "profile_id", Action: privacy.ErasureDelete},
	{Table: "public.profile_ai_feature_routes", Column: "profile_id", Action: privacy.ErasureDelete},
	{Table: "public.profile_ai_usage_events", Column: "profile_id", Action: privacy.ErasureDelete},
	{Table: "public.ai_account_spend_days", Column: "profile_id", Action: privacy.ErasureDelete},
	{Table: "public.ai_account_reservations", Column: "profile_id", Action: privacy.ErasureDelete},
	{Table: "public.profile_storage_operations", Column: "profile_id", Action: privacy.ErasureDelete},
	{Table: "public.profile_storage_oauth_states", Column: "profile_id", Action: privacy.ErasureDelete},
	{Table: "public.profile_storage_integrations", Column: "profile_id", Action: privacy.ErasureDelete},
	{Table: "public.guest_purge_failures", Column: "profile_id", Action: privacy.ErasureDelete},
}
