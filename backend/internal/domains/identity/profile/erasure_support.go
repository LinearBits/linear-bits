package profile

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

var erasureSupportRules = []privacy.ErasureRule{
	{Table: "identity.users", Column: "suspended_by_user_id", Action: privacy.ErasureScrub,
		Reason: "Operator attribution on somebody else's account suspension; the suspension itself stays."},
}
