package admin

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/mail"
)

func formatCompExpiresIn(days int) string {
	if days == 1 {
		return "1 day"
	}
	return fmt.Sprintf("%d days", days)
}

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
	id, name, emailVerified, found, err := h.h1.Profiles.FindNonAnonProfileByEmail(ctx, email)
	if err != nil || !found {
		return compLookupTarget{}, err
	}
	verified := emailVerified
	if !verified {
		verified, err = h.h1.Auth.HasVerifiedAuthIdentityEmail(ctx, h.db.Pool(), id, email)
		if err != nil {
			return compLookupTarget{}, err
		}
	}
	return compLookupTarget{ID: id, Name: name, Verified: verified, Found: true}, nil
}

func (h *Handler) applyCompOnTx(
	ctx context.Context, tx pgx.Tx, profileID, planID, duration string,
) (compWindow, error) {
	return applyCompWithPorts(ctx, h.h1.Profiles, tx, profileID, planID, duration)
}

func applyCompWithPorts(
	ctx context.Context, profiles H1ProfilePort, tx pgx.Tx, profileID, planID, duration string,
) (compWindow, error) {
	if planID != "pro" {
		return compWindow{}, errCompInvalidPlan
	}
	if err := refuseWhileStripeIsBillingWith(ctx, profiles, tx, profileID); err != nil {
		return compWindow{}, err
	}
	_, currentPlan, status, existing, err := profiles.GetProfileBillingState(ctx, tx, profileID)
	if err != nil {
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
		return compWindow{From: from, Until: until}, nil
	}
	if err := profiles.ApplyCompBillingTx(ctx, tx, profileID, planID, until); err != nil {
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
			currentEmail, _, err := h.h1.Profiles.GetProfileEmailLower(ctx, tx, targetID)
			if err != nil {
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
			window, grantErr := h.applyCompOnTx(ctx, tx, targetID, planID, duration)
			if grantErr != nil {
				return grantErr
			}
			until = window.Until
			if _, err := tx.Exec(ctx, `
update platform.comp_invitations set revoked_at = now(), revoked_by_profile_id = $2::uuid
where lower(email) = $1 and redeemed_at is null and revoked_at is null`,
				email, actor.ID); err != nil {
				return err
			}
			return tx.QueryRow(ctx, `
insert into platform.comp_invitations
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
) (id string, expiresIn string, prior *compReplay, err error) {
	ttlDays := h.RuntimeLimits(ctx).CompInvitationTTLDays
	expiresIn = formatCompExpiresIn(ttlDays)
	expiresAt := time.Now().Add(time.Duration(ttlDays) * 24 * time.Hour)

	// Phase 1: insert the invitation row in a short transaction so SMTP I/O
	// never holds an open Postgres transaction. Previous invitations remain
	// claimable until the email is accepted.
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return "", expiresIn, nil, errors.Join(errCompSaveFailed, err)
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	// Only one pending row is allowed per address. Stage a replacement as
	// inactive until delivery, remembering exactly which link it supersedes.
	var previousID *string
	if err := tx.QueryRow(ctx, `
with pending as (
  select id from platform.comp_invitations
  where lower(email) = $1 and redeemed_at is null and revoked_at is null
)
insert into platform.comp_invitations
  (email, plan_id, duration, note, token_hash, granted_by_profile_id, expires_at, operation_ref, revoked_at)
values ($1, $2, $3, $4, $5, $6::uuid, $7, $8, case when exists (select 1 from pending) then now() end)
returning id::text, (select id::text from pending)`,
		email, planID, duration, note, hashCompToken(raw), actor.ID,
		expiresAt, nullableRef(opRef),
	).Scan(&id, &previousID); err != nil {
		// Two requests with one key raced past the lookup; the index let one in.
		// Nothing has been mailed yet on this side, so answer from the winner.
		if database.IsUniqueViolation(err) && opRef != "" {
			_ = tx.Rollback(ctx)
			if winner, lookupErr := findCompByOperationRef(ctx, h.db.Pool(), opRef); lookupErr == nil && winner != nil {
				return "", expiresIn, winner, errCompReplayed
			}
		}
		return "", expiresIn, nil, errors.Join(errCompSaveFailed, err)
	}
	if err := tx.Commit(ctx); err != nil {
		return "", expiresIn, nil, errors.Join(errCompSaveFailed, err)
	}

	if err := mailer.SendCompInvitation(ctx, email, mail.CompInvitationData{
		RedeemURL: base + "/redeem?token=" + raw,
		Duration:  compDurationLabel(duration),
		PlanName:  "Pro",
		Note:      note,
		ExpiresIn: expiresIn,
	}); err != nil {
		cleanCtx, cancelClean := detachedWriteContext(ctx)
		if _, delErr := h.db.Pool().Exec(cleanCtx, `
delete from platform.comp_invitations where id = $1::uuid and redeemed_at is null`, id); delErr != nil {
			slog.WarnContext(ctx, "admin: failed to roll back unsent comp invitation", "id", id, "error", delErr)
		}
		cancelClean()
		return "", expiresIn, nil, errors.Join(errCompMailSendFailed, err)
	}

	// Phase 2: the email is out, so finalize replacement revocation and audit
	// on a detached context even if the caller disconnected.
	commitCtx, cancelCommit := detachedWriteContext(ctx)
	defer cancelCommit()
	finalTx, err := h.db.Pool().Begin(commitCtx)
	if err != nil {
		slog.ErrorContext(ctx, "admin: comp invitation mailed but finalize begin failed", "id", id, "error", err)
		return "", expiresIn, nil, errors.Join(errCompReplaceFailed, err)
	}
	defer finalTx.Rollback(commitCtx) //nolint:errcheck
	if previousID != nil {
		// A redemption, revocation or newer replacement during delivery wins.
		old, err := finalTx.Exec(commitCtx, `
update platform.comp_invitations set revoked_at = now(), revoked_by_profile_id = $2::uuid
where id = $1::uuid and redeemed_at is null and revoked_at is null`, *previousID, actor.ID)
		if err != nil || old.RowsAffected() != 1 {
			return "", expiresIn, nil, errors.Join(errCompReplaceFailed, err)
		}
		next, err := finalTx.Exec(commitCtx, `
update platform.comp_invitations set revoked_at = null
where id = $1::uuid and redeemed_at is null and revoked_at is not null and revoked_by_profile_id is null`, id)
		if err != nil || next.RowsAffected() != 1 {
			return "", expiresIn, nil, errors.Join(errCompReplaceFailed, err)
		}
	}
	if err := insertAudit(commitCtx, finalTx, actor, r, auditEntry{
		Action: auditBilling, Resource: "comp_invitations", RecordID: id,
		Summary: fmt.Sprintf("Invited %s to %s of %s", email, compDurationLabel(duration), planID),
	}); err != nil {
		slog.ErrorContext(ctx, "admin: comp invitation mailed but audit write failed", "id", id, "error", err)
		return "", expiresIn, nil, errors.Join(errCompAuditFailed, err)
	}
	if err := finalTx.Commit(commitCtx); err != nil {
		slog.ErrorContext(ctx, "admin: comp invitation mailed but finalize commit failed", "id", id, "error", err)
		return "", expiresIn, nil, errors.Join(errCompSaveFailed, err)
	}
	return id, expiresIn, nil, nil
}

type compResendResult struct {
	Email     string
	Status    string
	ExpiresAt string
	ExpiresIn string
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

	// Phase 1: lock, verify, and rotate the token hash in a short transaction
	// so SMTP I/O never holds the FOR UPDATE row lock.
	var email, planID, duration, note, status, prevTokenHash string
	var prevExpiresAt time.Time
	if err := tx.QueryRow(ctx, `
select email, plan_id, duration, note, `+compStatusSQL+`, token_hash, expires_at
from platform.comp_invitations where id = $1::uuid for update`, id,
	).Scan(&email, &planID, &duration, &note, &status, &prevTokenHash, &prevExpiresAt); err != nil {
		if database.IsNoRows(err) {
			return compResendResult{}, errCompNotFound
		}
		return compResendResult{}, errors.Join(errCompLookupFailed, err)
	}
	if opRef != "" {
		expiresAt, found, err := audit.CompInviteExpiresAtByOpRef(ctx, tx, id, opRef)
		if err != nil {
			return compResendResult{}, errors.Join(errCompLookupFailed, err)
		}
		if found {
			return compResendResult{Email: email, Status: status, ExpiresAt: expiresAt, Replayed: true}, nil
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
	ttlDays := h.RuntimeLimits(ctx).CompInvitationTTLDays
	expiresIn := formatCompExpiresIn(ttlDays)
	expires := time.Now().Add(time.Duration(ttlDays) * 24 * time.Hour).UTC()
	newTokenHash := hashCompToken(raw)
	if _, err := tx.Exec(ctx, `
update platform.comp_invitations set token_hash = $2, expires_at = $3 where id = $1::uuid`,
		id, newTokenHash, expires); err != nil {
		return compResendResult{}, errors.Join(errCompSaveFailed, err)
	}
	if err := tx.Commit(ctx); err != nil {
		return compResendResult{}, errors.Join(errCompResendCommitFailed, err)
	}

	if err := mailer.SendCompInvitation(ctx, email, mail.CompInvitationData{
		RedeemURL: base + "/redeem?token=" + raw,
		Duration:  compDurationLabel(duration),
		PlanName:  "Pro",
		Note:      note,
		ExpiresIn: expiresIn,
	}); err != nil {
		restoreCtx, cancelRestore := detachedWriteContext(ctx)
		if _, restoreErr := h.db.Pool().Exec(restoreCtx, `
update platform.comp_invitations
set token_hash = $3, expires_at = $4
where id = $1::uuid and token_hash = $2 and redeemed_at is null and revoked_at is null`,
			id, newTokenHash, prevTokenHash, prevExpiresAt); restoreErr != nil {
			slog.WarnContext(ctx, "admin: failed to restore previous comp token after mail error", "id", id, "error", restoreErr)
		}
		cancelRestore()
		return compResendResult{}, errors.Join(errCompMailSendFailed, err)
	}

	// Phase 2: the email is out, so append the audit entry on a detached context.
	after, _ := json.Marshal(map[string]string{
		"operation_ref": opRef, "expires_at": expires.Format(time.RFC3339),
	})
	auditCtx, cancelAudit := detachedWriteContext(ctx)
	defer cancelAudit()
	if err := insertAudit(auditCtx, h.db.Pool(), actor, r, auditEntry{
		Action: auditBilling, Resource: "comp_invitations", RecordID: id,
		Summary: "Resent the invitation to " + email + " (previous link withdrawn)",
		After:   after,
	}); err != nil {
		slog.ErrorContext(ctx, "admin: comp resend mailed but audit write failed", "id", id, "error", err)
	}
	return compResendResult{
		Email: email, Status: "pending", ExpiresAt: expires.Format(time.RFC3339), ExpiresIn: expiresIn,
	}, nil
}
