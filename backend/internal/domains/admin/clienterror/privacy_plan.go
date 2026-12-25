package clienterror

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// PrivacyPlan is what account erasure and the portability export do with the
// member data in the tables this package owns. internal/app registers it in
// the account-data plan (internal/platform/privacy).
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "admin/clienterror",
		ErasureRules: []privacy.ErasureRule{
			{
				Table: "platform.client_error_reports", Column: "profile_id", Action: privacy.ErasureScrub,
				SQL: `update platform.client_error_reports
		   set profile_id = null, client_ip = '', user_agent = ''
		 where profile_id = $1`,
				Reason: "The crash is still worth fixing. The IP address and user agent are " +
					"personal data and the profile link is what ties the stack to a human.",
			},
		},
	}
}
