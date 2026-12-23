package admin

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/mail"
	"github.com/jackc/pgx/v5"
)

// compAddressVerifiedSQL is true when profile p's owner has proved its email
// address: an activation link, or a sign-in provider that verified the same
// address. Anyone can register an address they do not own, so a gift to an
// unproven one would land on whoever typed it in first.
const compAddressVerifiedSQL = `(p.email_verified_at is not null or exists (
  select 1 from public.auth_identities i
  where i.profile_id = p.id and i.email_verified
    and lower(btrim(i.email)) = lower(btrim(p.email))))`

var (
	errCompLookupFailed       = errors.New("comp lookup failed")
	errCompReplaceFailed      = errors.New("comp replace failed")
	errCompSaveFailed         = errors.New("comp save failed")
	errCompAuditFailed        = errors.New("comp audit failed")
	errCompMailSendFailed     = errors.New("comp mail send failed")
	errCompNotFound           = errors.New("comp not found")
	errCompNotPending         = errors.New("comp not pending")
	errCompTokenMintFailed    = errors.New("comp token mint failed")
	errCompResendBeginFailed  = errors.New("comp resend begin failed")
	errCompResendCommitFailed = errors.New("comp resend commit failed")
)

type compLookupTarget struct {
	ID       string
	Name     string
	Verified bool
	Found    bool
}

func (h *Handler) lookupCompRecipient(ctx context.Context, email string) (compLookupTarget, error) {
	var target compLookupTarget
	err := h.db.Pool().QueryRow(ctx,
		`select p.id::text, coalesce(p.display_name, ''), `+compAddressVerifiedSQL+`
		 from public.profiles p
		 where lower(coalesce(p.email, '')) = $1 and p.is_anonymous = false limit 1`, email,
	).Scan(&target.ID, &target.Name, &target.Verified)
	if database.IsNoRows(err) {
		return compLookupTarget{}, nil
	}
	if err != nil {
		return compLookupTarget{}, err
	}
	target.Found = true
	return target, nil
}

func applyCompOnTx(
	ctx context.Context, tx pgx.Tx, profileID, planID, duration string,
) (compWindow, error) {
	if planID != "pro" {
		return compWindow{}, errCompInvalidPlan
	}
	if err := refuseWhileStripeIsBilling(ctx, tx, profileID); err != nil {
		return compWindow{}, err
	}
	var currentPlan, status string
	var existing *time.Time
	if err := tx.QueryRow(ctx,
		`select coalesce(plan_id, ''), coalesce(subscription_status, ''), current_period_end
		 from public.profiles where id = $1::uuid`, profileID,
	).Scan(&currentPlan, &status, &existing); err != nil {
		return compWindow{}, err
	}
	now := time.Now().UTC()
	from := now
	if existing != nil && existing.After(from) {
		from = existing.UTC()
	}
	until, ok := compPeriodEnd(duration, from)
	if !ok {
		return compWindow{}, fmt.Errorf("invalid duration")
	}
	if compAccessIsOpenEnded(currentPlan, status, existing, now) {
		// Rewriting open-ended Pro (set in user billing) as a dated comp cut it
		// down to this gift's window. The ledger row is all the gift adds, as
		// a revoke already assumes for such an account.
		return compWindow{From: from, Until: until}, nil
	}
	_, err := tx.Exec(ctx, `
update public.profiles
set plan_id = $2, subscription_status = 'comp', current_period_end = $3, updated_at = now()
where id = $1::uuid`, profileID, planID, until)
	if err != nil {
		return compWindow{}, err
	}
	return compWindow{From: from, Until: until}, nil
}

func (h *Handler) grantCompToExistingUserTx(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	targetID, email, planID, duration, note, opRef string,
) (id string, until time.Time, prior *compReplay, committed bool, err error) {
	committed, err = h.commitUserBillingMutationOnly(ctx, actor, r, targetID,
		fmt.Sprintf("Granted %s of %s to %s", compDurationLabel(duration), planID, targetID),
		func(tx pgx.Tx) error {
			var currentEmail string
			if err := tx.QueryRow(ctx,
				`select lower(coalesce(email, '')) from public.profiles where id = $1::uuid`,
				targetID).Scan(&currentEmail); err != nil {
				return err
			}
			if currentEmail != email {
				return errCompRecipientChanged
			}
			// The profile row is locked by now, so two requests carrying one
			// key run in turn and the second finds the first one's row here.
			// Returning an error rolls this transaction back untouched.
			var lookupErr error
			if prior, lookupErr = findCompByOperationRef(ctx, tx, opRef); lookupErr != nil {
				return lookupErr
			}
			if prior != nil {
				return errCompReplayed
			}
			window, grantErr := applyCompOnTx(ctx, tx, targetID, planID, duration)
			if grantErr != nil {
				return grantErr
			}
			until = window.Until
			if _, err := tx.Exec(ctx, `
update public.comp_invitations set revoked_at = now(), revoked_by_profile_id = $2::uuid
where lower(email) = $1 and redeemed_at is null and revoked_at is null`,
				email, actor.ID); err != nil {
				return err
			}
			return tx.QueryRow(ctx, `
insert into public.comp_invitations
  (email, plan_id, duration, note, granted_by_profile_id, expires_at,
   redeemed_at, redeemed_by_profile_id, granted_until, operation_ref, granted_from)
values ($1, $2, $3, $4, $5::uuid, now(), now(), $6::uuid, $7, $8, $9)
returning id::text`,
				email, planID, duration, note, actor.ID, targetID, until, nullableRef(opRef), window.From).Scan(&id)
		})
	return id, until, prior, committed, err
}

func (h *Handler) inviteCompByEmailTx(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	mailer compMailer,
	base, email, planID, duration, note, opRef, raw string,
) (id string, prior *compReplay, err error) {
	// Keep the previous link claimable if the replacement email fails.
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return "", nil, errors.Join(errCompSaveFailed, err)
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if _, err := tx.Exec(ctx, `
update public.comp_invitations set revoked_at = now(), revoked_by_profile_id = $2::uuid
where lower(email) = $1 and redeemed_at is null and revoked_at is null`,
		email, actor.ID,
	); err != nil {
		return "", nil, errors.Join(errCompReplaceFailed, err)
	}
	if err := tx.QueryRow(ctx, `
insert into public.comp_invitations
  (email, plan_id, duration, note, token_hash, granted_by_profile_id, expires_at, operation_ref)
values ($1, $2, $3, $4, $5, $6::uuid, $7, $8)
returning id::text`,
		email, planID, duration, note, hashCompToken(raw), actor.ID,
		time.Now().Add(time.Duration(h.RuntimeLimits(ctx).CompInvitationTTLDays)*24*time.Hour), nullableRef(opRef),
	).Scan(&id); err != nil {
		// Two requests with one key raced past the lookup; the index let one in.
		// Nothing has been mailed yet on this side, so answer from the winner.
		if database.IsUniqueViolation(err) && opRef != "" {
			_ = tx.Rollback(ctx)
			if winner, lookupErr := findCompByOperationRef(ctx, h.db.Pool(), opRef); lookupErr == nil && winner != nil {
				return "", winner, errCompReplayed
			}
		}
		return "", nil, errors.Join(errCompSaveFailed, err)
	}
	if err := insertAudit(ctx, tx, actor, r, auditEntry{
		Action: auditBilling, Resource: "comp_invitations", RecordID: id,
		Summary: fmt.Sprintf("Invited %s to %s of %s", email, compDurationLabel(duration), planID),
	}); err != nil {
		return "", nil, errors.Join(errCompAuditFailed, err)
	}
	if err := mailer.SendCompInvitation(ctx, email, mail.CompInvitationData{
		RedeemURL: base + "/redeem?token=" + raw,
		Duration:  compDurationLabel(duration),
		PlanName:  "Pro",
		Note:      note,
		ExpiresIn: "30 days",
	}); err != nil {
		return "", nil, errors.Join(errCompMailSendFailed, err)
	}
	// The email is out, so its row must commit even if the request ends now.
	commitCtx, cancelCommit := detachedWriteContext(ctx)
	defer cancelCommit()
	if err := tx.Commit(commitCtx); err != nil {
		return "", nil, errors.Join(errCompSaveFailed, err)
	}
	return id, nil, nil
}

type compResendResult struct {
	Email     string
	Status    string
	ExpiresAt string
	Replayed  bool
}

func (h *Handler) resendCompTx(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	mailer compMailer,
	base, id, opRef string,
) (compResendResult, error) {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return compResendResult{}, errors.Join(errCompResendBeginFailed, err)
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	// The row lock serialises two requests carrying one key: the second waits
	// here, then finds the first one's audit row below.
	var email, planID, duration, note, status string
	if err := tx.QueryRow(ctx, `
select email, plan_id, duration, note, `+compStatusSQL+`
from public.comp_invitations where id = $1::uuid for update`, id,
	).Scan(&email, &planID, &duration, &note, &status); err != nil {
		if database.IsNoRows(err) {
			return compResendResult{}, errCompNotFound
		}
		return compResendResult{}, errors.Join(errCompLookupFailed, err)
	}
	if opRef != "" {
		var expiresAt string
		err := tx.QueryRow(ctx, `
select coalesce(after_json->>'expires_at', '') from kernel.audit_logs
where resource = 'comp_invitations' and record_id = $1 and after_json->>'operation_ref' = $2
limit 1`, id, opRef).Scan(&expiresAt)
		if err == nil {
			return compResendResult{Email: email, Status: status, ExpiresAt: expiresAt, Replayed: true}, nil
		}
		if !database.IsNoRows(err) {
			return compResendResult{}, errors.Join(errCompLookupFailed, err)
		}
	}
	if status != "pending" {
		return compResendResult{Status: status}, errCompNotPending
	}
	if planID != "pro" {
		return compResendResult{}, errCompInvalidPlan
	}
	raw, err := newCompToken()
	if err != nil {
		return compResendResult{}, errors.Join(errCompTokenMintFailed, err)
	}
	expires := time.Now().Add(time.Duration(h.RuntimeLimits(ctx).CompInvitationTTLDays) * 24 * time.Hour).UTC()
	if _, err := tx.Exec(ctx, `
update public.comp_invitations set token_hash = $2, expires_at = $3 where id = $1::uuid`,
		id, hashCompToken(raw), expires); err != nil {
		return compResendResult{}, errors.Join(errCompSaveFailed, err)
	}
	after, _ := json.Marshal(map[string]string{
		"operation_ref": opRef, "expires_at": expires.Format(time.RFC3339),
	})
	if err := insertAudit(ctx, tx, actor, r, auditEntry{
		Action: auditBilling, Resource: "comp_invitations", RecordID: id,
		Summary: "Resent the invitation to " + email + " (previous link withdrawn)",
		After:   after,
	}); err != nil {
		return compResendResult{}, errors.Join(errCompAuditFailed, err)
	}
	if err := mailer.SendCompInvitation(ctx, email, mail.CompInvitationData{
		RedeemURL: base + "/redeem?token=" + raw,
		Duration:  compDurationLabel(duration),
		PlanName:  "Pro",
		Note:      note,
		ExpiresIn: "30 days",
	}); err != nil {
		return compResendResult{}, errors.Join(errCompMailSendFailed, err)
	}
	commitCtx, cancelCommit := detachedWriteContext(ctx)
	defer cancelCommit()
	if err := tx.Commit(commitCtx); err != nil {
		return compResendResult{}, errors.Join(errCompResendCommitFailed, err)
	}
	return compResendResult{
		Email: email, Status: "pending", ExpiresAt: expires.Format(time.RFC3339),
	}, nil
}
