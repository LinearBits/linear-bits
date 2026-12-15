package entitlement

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// PrivacyPlan is what account erasure and the portability export do with the
// member data in the tables this package owns. internal/app registers it in
// the account-data plan (internal/platform/privacy).
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "commerce/entitlement",
		ErasureRules: []privacy.ErasureRule{
			// Retained under Art. 17(3)(b): these are the record of money moving, and
			// after the profiles row is anonymised they hold no direct identifier.
			{Table: "billing.grants", Column: "profile_id", Action: privacy.ErasureRetain,
				Reason: "Entitlement ledger backing a purchase. Access is already withdrawn by the subscription cancellation erasure performs first."},
			{Table: "billing.grants", Column: "revoked_by_profile_id", Action: privacy.ErasureScrub,
				Reason: "Operator attribution on somebody else's grant; the revocation and its reason stay."},
			{Table: "billing.purchases", Column: "profile_id", Action: privacy.ErasureRetain,
				Reason: "Record of a payment taken. Legal obligation (tax/accounting)."},
			{Table: "billing.subscription_items", Column: "profile_id", Action: privacy.ErasureRetain,
				Reason: "What the payment was for. Legal obligation (tax/accounting)."},
			{Table: "billing.meter_ledger", Column: "profile_id", Action: privacy.ErasureRetain,
				Reason: "Append-only record of metered spend against a paid allowance."},
			{Table: "billing.meter_balances", Column: "profile_id", Action: privacy.ErasureRetain,
				Reason: "Balance the ledger reconciles to; deleting it alone would make the ledger unauditable."},
		},
		ExportQueries: []privacy.ExportQuery{
			{
				// Payments, refunds and grants are kept after erasure as the record of
				// money moving (Art. 17(3)(b)), so the person can read them back here.
				// No Stripe ids, card data or operator notes.
				Key: "billing_purchases", Table: "billing.purchases",
				SQL: `select offer_id, amount_cents, status, created_at
		                from billing.purchases where profile_id = $1
		                order by created_at desc`,
			},
			{
				Key: "billing_grants", Table: "billing.grants",
				SQL: `select source_kind, entitlement_key, content_ref_type, content_ref_id, amount,
		                     starts_at, expires_at, revoked_at, created_at
		                from billing.grants where profile_id = $1
		                order by created_at desc`,
			},
		},
	}
}
