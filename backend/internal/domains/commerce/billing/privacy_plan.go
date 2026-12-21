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
			{Table: "billing.company_members", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "billing.company_exclusions", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "billing.company_accounts", Column: "created_by_profile_id", Action: privacy.ErasureScrub,
				Reason: "The company is another legal person's account and outlives whoever set it up; only who that was is cleared."},
			{Table: "billing.company_invitations", Column: "accepted_by_profile_id", Action: privacy.ErasureDelete,
				BeforeProfileScrub: true,
				SQL: `delete from billing.company_invitations i
				       where i.accepted_by_profile_id = $1
				          or (i.accepted_at is null and i.email = (
				                select lower(p.email) from public.profiles p
				                 where p.id = $1 and p.email_verified_at is not null))`},
			{Table: "billing.company_invitations", Column: "invited_by_profile_id", Action: privacy.ErasureScrub,
				Reason: "The invitation belongs to the person it was sent to; only who sent it is cleared."},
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
		},
		ExportExempt: map[string]string{
			"billing.company_exclusions": "Only records that a person left a company, so its email domain does not add them back.",
		},
	}
}
