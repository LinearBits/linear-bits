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
	{
		Table: "public.comp_invitations", Column: "redeemed_by_profile_id", Action: privacy.ErasureScrub,
		SQL: `update public.comp_invitations
   set email = '', note = '', token_hash = null
 where redeemed_by_profile_id = $1`,
		Reason: "The grant is a financial record and stays, but email is the address " +
			"the invitation was sent to and token_hash still opens it. token_hash is " +
			"nulled rather than blanked: it is unique, and NULL is the one value its " +
			"index does not cover.",
	},
	{Table: "public.comp_invitations", Column: "granted_by_profile_id", Action: privacy.ErasureScrub,
		Reason: "Operator attribution on somebody else's grant."},
	{Table: "public.comp_invitations", Column: "revoked_by_profile_id", Action: privacy.ErasureScrub,
		Reason: "Operator attribution on somebody else's grant."},
	{Table: "public.comp_invitations", Column: "referrer_profile_id", Action: privacy.ErasureScrub,
		Reason: "The claimant's free week is their record; the referrer link is this person's and goes. " +
			"An unpaid referrer week is forfeited with it, which erasure of the referrer implies anyway."},
	{Table: "public.referral_codes", Column: "profile_id", Action: privacy.ErasureDelete},
	// The marker that a milestone bonus was paid. The bonus itself is a comp
	// row (redeemed_by_profile_id, scrubbed above) and stays as the ledger.
	{Table: "public.referral_milestone_awards", Column: "profile_id", Action: privacy.ErasureDelete},
	{Table: "public.referral_program", Column: "updated_by_profile_id", Action: privacy.ErasureScrub,
		Reason: "Operator attribution on the program's settings row, which is not this person's data."},
}
