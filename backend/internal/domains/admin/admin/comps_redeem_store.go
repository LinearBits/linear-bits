package admin

import (
	"context"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func (h *Handler) loadCompPreviewByToken(ctx context.Context, tokenHash string) (planID, duration, note string, err error) {
	err = h.db.Pool().QueryRow(ctx, `
select plan_id, duration, note from platform.comp_invitations
where token_hash = $1 and redeemed_at is null and revoked_at is null and expires_at > now()`,
		tokenHash,
	).Scan(&planID, &duration, &note)
	return planID, duration, note, err
}

func (h *Handler) lookupActiveCompEmailByToken(ctx context.Context, tokenHash string) (string, error) {
	var invitedFor string
	err := h.db.Pool().QueryRow(ctx,
		`select email from platform.comp_invitations
		 where token_hash = $1 and redeemed_at is null and revoked_at is null and expires_at > now()`,
		tokenHash,
	).Scan(&invitedFor)
	return invitedFor, err
}

type compRedeemResult struct {
	ID       string
	Email    string
	PlanID   string
	Duration string
	Note     string
	Until    time.Time
}

func (h *Handler) redeemCompTx(
	ctx context.Context,
	p *identitykit.Profile,
	r *http.Request,
	tokenHash string,
) (compRedeemResult, bool, error) {
	var res compRedeemResult
	committed, err := h.commitUserBillingMutationOnly(ctx, p, r, p.ID,
		"Redeemed a free access invitation",
		func(tx pgx.Tx) error {
			currentEmail, emailVerified, err := h.h1.Profiles.GetProfileEmailLower(ctx, tx, p.ID)
			if err != nil {
				return err
			}
			verified := emailVerified
			if !verified {
				verified, err = h.h1.Auth.HasVerifiedAuthIdentityEmail(ctx, tx, p.ID, currentEmail)
				if err != nil {
					return err
				}
			}
			if !verified {
				return errCompUnverifiedEmail
			}
			claimErr := tx.QueryRow(ctx, `
update platform.comp_invitations
set redeemed_at = now(), redeemed_by_profile_id = $2::uuid
where token_hash = $1 and redeemed_at is null and revoked_at is null and expires_at > now()
  and lower(email) = lower($3)
returning id::text, email, plan_id, duration, note`,
				tokenHash, p.ID, currentEmail,
			).Scan(&res.ID, &res.Email, &res.PlanID, &res.Duration, &res.Note)
			if database.IsNoRows(claimErr) {
				return errCompNotClaimable
			}
			if claimErr != nil {
				return claimErr
			}
			window, grantErr := h.applyCompOnTx(ctx, tx, p.ID, res.PlanID, res.Duration)
			if grantErr != nil {
				return grantErr
			}
			res.Until = window.Until
			_, grantErr = tx.Exec(ctx,
				`update platform.comp_invitations set granted_until = $2, granted_from = $3 where id = $1::uuid`,
				res.ID, window.Until, window.From)
			return grantErr
		})
	return res, committed, err
}
