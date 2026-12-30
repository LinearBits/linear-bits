package admin

import (
	"context"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5/pgconn"

	"github.com/LinearBits/linear-bits/internal/platform/privacy"
)

// PrivacyPlan declares erasure and export rules for the account-data tables
// owned by admin/admin. internal/app/privacyplan registers it in the unified
// account-data plan.
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "admin/admin",
		ErasureRules: []privacy.ErasureRule{
			{Table: "platform.guest_purge_failures", Column: "profile_id", Action: privacy.ErasureDelete},
			{
				Table: "platform.comp_invitations", Column: "redeemed_by_profile_id", Action: privacy.ErasureScrub,
				SQL: `update platform.comp_invitations
   set email = '', note = '', token_hash = null
 where redeemed_by_profile_id = $1`,
				Reason: "The grant is a financial record and stays, but email is the address " +
					"the invitation was sent to and token_hash still opens it. token_hash is " +
					"nulled rather than blanked: it is unique, and NULL is the one value its " +
					"index does not cover.",
			},
			{Table: "platform.comp_invitations", Column: "granted_by_profile_id", Action: privacy.ErasureScrub,
				Reason: "Operator attribution on somebody else's grant."},
			{Table: "platform.comp_invitations", Column: "revoked_by_profile_id", Action: privacy.ErasureScrub,
				Reason: "Operator attribution on somebody else's grant."},
			{Table: "platform.comp_invitations", Column: "referrer_profile_id", Action: privacy.ErasureScrub,
				Reason: "The claimant's free week is their record; the referrer link is this person's and goes. " +
					"An unpaid referrer week is forfeited with it, which erasure of the referrer implies anyway."},
			{Table: "platform.referral_codes", Column: "profile_id", Action: privacy.ErasureDelete},
			// The marker that a milestone bonus was paid. The bonus itself is a comp
			// row (redeemed_by_profile_id, scrubbed above) and stays as the ledger.
			{Table: "platform.referral_milestone_awards", Column: "profile_id", Action: privacy.ErasureDelete},
			{Table: "platform.referral_program", Column: "updated_by_profile_id", Action: privacy.ErasureScrub,
				Reason: "Operator attribution on the program's settings row, which is not this person's data."},
			{Table: "platform.analytics_integration_configs", Column: "updated_by", Action: privacy.ErasureScrub,
				Reason: "Operator attribution on platform-wide analytics configuration."},
			{Table: "platform.admin_platform_report_settings", Column: "updated_by", Action: privacy.ErasureScrub,
				Reason: "Operator attribution on platform-wide report delivery settings."},
			{Table: "platform.admin_platform_report_runs", Column: "requested_by", Action: privacy.ErasureScrub,
				Reason: "Operator attribution on a durable aggregate report delivery audit."},
		},
		ExportQueries: []privacy.ExportQuery{
			{
				// The code they hand out. The claims made with it are other people's
				// records and stay with those accounts.
				Key: "referral_code", Table: "platform.referral_codes",
				SQL: `select code, created_at, disabled_at from platform.referral_codes where profile_id = $1`,
			},
			{
				Key: "referral_milestone_awards", Table: "platform.referral_milestone_awards",
				SQL: `select referrals, reward, awarded_at from platform.referral_milestone_awards
                where profile_id = $1 order by referrals`,
			},
		},
		ExportExempt: map[string]string{
			"platform.guest_purge_failures": "The retention sweeper's retry ledger for a guest it could not purge; an internal error message, nothing the person provided.",
		},
	}
}

// unclaimedCompInvitationsByEmailSQL clears and revokes gift invitations sent to
// a verified address that were never redeemed.
const unclaimedCompInvitationsByEmailSQL = `
update platform.comp_invitations
   set email = '', note = '', token_hash = null,
       revoked_at = coalesce(revoked_at, now())
 where redeemed_at is null
   and lower(email) = lower(btrim($1))`

// EraseUnclaimedCompInvitationsByEmail runs inside the erasure transaction,
// using the account's pre-erasure verified email address.
func EraseUnclaimedCompInvitationsByEmail(ctx context.Context, db interface {
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
}, verifiedEmail string) error {
	email := strings.ToLower(strings.TrimSpace(verifiedEmail))
	if email == "" {
		return nil
	}
	if _, err := db.Exec(ctx, unclaimedCompInvitationsByEmailSQL, email); err != nil {
		return fmt.Errorf("erase unclaimed comp invitations: %w", err)
	}
	return nil
}
