package feedback

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// PrivacyPlan is what account erasure and the portability export do with the
// member data in the tables this package owns. internal/app registers it in
// the account-data plan (internal/platform/privacy).
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "enterprise/feedback",
		ErasureRules: []privacy.ErasureRule{
			{Table: "crm_ops.feedback_saved_replies", Column: "created_by", Action: privacy.ErasureScrub,
				Reason: "The shared reply remains available after its author leaves; only the operator attribution is removed."},
		},
	}
}
