package billing

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// PrivacyPlan is what account erasure and the portability export do with the
// member data in the tables this package owns. internal/app registers it in
// the account-data plan (internal/platform/privacy).
//
// CancelForAccountClosure runs first and hands a company on to another admin,
// so the seat deleted here is never the only thing keeping a company running.
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "commerce/billing",
		ErasureRules: []privacy.ErasureRule{
			{Table: "billing.accounts", Column: "user_id", Action: privacy.ErasureDelete},
			{Table: "billing.company_members", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "billing.company_exclusions", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "billing.company_accounts", Column: "created_by_profile_id", Action: privacy.ErasureScrub,
				Reason: "The company is another legal person's account and outlives whoever set it up; only who that was is cleared."},
			{Table: "billing.company_invitations", Column: "accepted_by_profile_id", Action: privacy.ErasureDelete,
				SQL: `delete from billing.company_invitations where accepted_by_profile_id = $1`},
			{Table: "billing.company_invitations", Column: "invited_by_profile_id", Action: privacy.ErasureScrub,
				Reason: "The invitation belongs to the person it was sent to; only who sent it is cleared."},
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
			{Table: "billing.stripe_webhook_events", Column: "dismissed_by", Action: privacy.ErasureScrub,
				Reason: "Operator attribution on a dismissed failed Stripe webhook."},
		},
		ExportQueries: []privacy.ExportQuery{
			{
				Key: "company_seat", Table: "billing.company_members",
				SQL: `select a.name::text as company, m.role, m.has_seat, m.joined_at
		                from billing.company_members m join billing.company_accounts a on a.id = m.company_id
		                where m.profile_id = $1`,
			},
			{
				Key: "company_invitations", Table: "billing.company_invitations",
				SQL: `select a.name::text as company, i.email, i.role, i.created_at, i.accepted_at
		                from billing.company_invitations i join billing.company_accounts a on a.id = i.company_id
		                where i.accepted_by_profile_id = $1
		                order by i.created_at desc`,
			},
			{
				// Trials this person started with a promo code. Erasure keeps the rows
				// for the code's counts and drops the link, so they are exported here.
				Key: "promo_redemptions", Table: "billing.promo_redemptions",
				SQL: `select r.plan_id, r.interval, r.trial_days, r.status, r.started_at,
                     r.trial_started_at, r.converted_at, r.canceled_at,
                     (select c.code from billing.promo_codes c where c.id = r.promo_code_id) as promo_code
                from billing.promo_redemptions r where r.profile_id = $1
                order by r.started_at desc`,
			},
			{
				Key: "billing_refunds", Table: "billing.refunds",
				SQL: `select amount_cents, currency, reason, status, created_at
                from billing.refunds where profile_id = $1
                order by created_at desc`,
			},
		},
		ExportExempt: map[string]string{
			"billing.accounts":           "Account plan and subscription status are exported at top-level billing; Stripe customer/subscription identifiers and reconciliation telemetry are internal.",
			"billing.company_exclusions": "Only records that a person left a company, so its email domain does not add them back.",
			"billing.checkout_starts":    "Funnel telemetry: that a checkout session was opened, with no payment detail; the subscription history is exported.",
		},
	}
}
