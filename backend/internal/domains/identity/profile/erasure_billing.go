package profile

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

var erasureBillingRules = []privacy.ErasureRule{
	{Table: "billing.subscription_events", Column: "profile_id", Action: privacy.ErasureRetain,
		Reason: "Subscription lifecycle history, needed to answer a chargeback."},
	{Table: "billing.refunds", Column: "profile_id", Action: privacy.ErasureRetain,
		Reason: "Record of money returned. Legal obligation (tax/accounting)."},
	{Table: "billing.refunds", Column: "actor_profile_id", Action: privacy.ErasureRetain,
		Reason: "Which operator issued the refund. Financial control; the operator is a different person from the erased account in every case that matters, and where it is not, the profiles row is already anonymised."},
	{Table: "billing.checkout_starts", Column: "profile_id", Action: privacy.ErasureDelete},
	{Table: "billing.promo_redemptions", Column: "profile_id", Action: privacy.ErasureScrub,
		Reason: "A promo code's redemption counts (capacity, conversion) stay with the code; " +
			"the link to this person goes. The row is exported first as promo_redemptions."},
	{Table: "billing.promo_codes", Column: "created_by_profile_id", Action: privacy.ErasureScrub,
		Reason: "Operator attribution on a promo code, which is not this person's data."},
}
