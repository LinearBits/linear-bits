package profile

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

var erasureSupportRules = []privacy.ErasureRule{
	{Table: "identity.users", Column: "suspended_by_user_id", Action: privacy.ErasureScrub,
		Reason: "Operator attribution on somebody else's account suspension; the suspension itself stays."},
	{Table: "platform.linearml_news_impression_features", Column: "owner_id", Action: privacy.ErasureDelete, Optional: true,
		SQL: "delete from platform.linearml_news_impression_features where owner_id = $1::text"},
}
