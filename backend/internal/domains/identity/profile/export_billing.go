package profile

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

var exportBillingQueries = []privacy.ExportQuery{
	{
		// The code they hand out. The claims made with it are other people's
		// records and stay with those accounts.
		Key: "referral_code", Table: "public.referral_codes",
		SQL: `select code, created_at, disabled_at from public.referral_codes where profile_id = $1`,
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
	{
		Key: "referral_milestone_awards", Table: "public.referral_milestone_awards",
		SQL: `select referrals, reward, awarded_at from public.referral_milestone_awards
                where profile_id = $1 order by referrals`,
	},
}
