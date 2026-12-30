package admin

import (
	"context"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type compRowQueryer interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}

func findCompByOperationRef(ctx context.Context, q compRowQueryer, ref string) (*compReplay, error) {
	if ref == "" {
		return nil, nil
	}
	var c compReplay
	err := q.QueryRow(ctx, `
select id::text, email, plan_id, duration, `+compStatusSQL+`, redeemed_at is not null, granted_until
from platform.comp_invitations where operation_ref = $1`, ref,
	).Scan(&c.ID, &c.Email, &c.PlanID, &c.Duration, &c.Status, &c.Applied, &c.GrantedUntil)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &c, nil
}

// compStatus derives the state rather than storing it, so a row cannot claim to
// be pending while its expiry has passed.
const compStatusSQL = `
case
  when revoked_at is not null then 'revoked'
  when redeemed_at is not null and granted_until is not null and granted_until <= now() then 'expired'
  when redeemed_at is not null then 'active'
  when expires_at <= now() then 'lapsed'
  else 'pending'
end`

var (
	errCompScanFailed         = errors.New("comp scan failed")
	errCompWithdrawNotClaim   = errors.New("invitation is no longer claimable")
	errCompWithdrawAuditFail  = errors.New("comp withdraw audit failed")
	errCompWithdrawFail       = errors.New("comp withdraw failed")
	errCompRevokeNoRecipient  = errors.New("gift has no recipient account")
	errCompRevokeNotFoundLive = errors.New("no live gift with that id")
)

func (h *Handler) listComps(
	ctx context.Context,
	whereSQL string,
	args []any,
	start, end int,
) ([]compRow, int, int, error) {
	const ledger = `
from (
  select i.*, ` + compStatusSQL + ` as status from platform.comp_invitations i
) c`
	var total, live int
	if err := h.db.Pool().QueryRow(ctx, `
select count(*) filter (where `+whereSQL+`), count(*) filter (where c.status in ('active', 'pending'))`+ledger,
		args...).Scan(&total, &live); err != nil {
		return nil, 0, 0, err
	}
	n := len(args)
	listArgs := append(append([]any{}, args...), start, end-start)
	rows, err := h.db.Pool().Query(ctx, `
select c.id::text, c.email, c.plan_id, c.duration, c.note, c.status,
       to_char(c.created_at, 'YYYY-MM-DD"T"HH24:MI:SSOF'),
       to_char(c.expires_at, 'YYYY-MM-DD"T"HH24:MI:SSOF'),
       to_char(c.redeemed_at, 'YYYY-MM-DD"T"HH24:MI:SSOF'),
       to_char(c.granted_until, 'YYYY-MM-DD"T"HH24:MI:SSOF'),
       to_char(c.revoked_at, 'YYYY-MM-DD"T"HH24:MI:SSOF'),
       coalesce(c.granted_by_profile_id::text, ''), coalesce(c.source, 'admin'), c.referrer_profile_id::text`+ledger+`
where `+whereSQL+`
order by c.created_at desc, c.id desc
offset $`+strconv.Itoa(n+1)+` limit $`+strconv.Itoa(n+2), listArgs...)
	if err != nil {
		return nil, 0, 0, err
	}
	defer rows.Close()
	out := make([]compRow, 0, 32)
	granterIDs := map[string]struct{}{}
	for rows.Next() {
		var c compRow
		var redeemed, granted, revoked *string
		if err := rows.Scan(&c.ID, &c.Email, &c.PlanID, &c.Duration, &c.Note, &c.Status,
			&c.CreatedAt, &c.ExpiresAt, &redeemed, &granted, &revoked, &c.GrantedBy,
			&c.Source, &c.ReferrerProfileID); err != nil {
			return nil, 0, 0, errors.Join(errCompScanFailed, err)
		}
		c.RedeemedAt, c.GrantedTill, c.RevokedAt = redeemed, granted, revoked
		if c.GrantedBy != "" {
			granterIDs[c.GrantedBy] = struct{}{}
		}
		out = append(out, c)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, 0, err
	}
	if len(granterIDs) > 0 {
		ids := make([]string, 0, len(granterIDs))
		for id := range granterIDs {
			ids = append(ids, id)
		}
		if summaries, err := h.h1.Profiles.ProfileSummariesByIDs(ctx, h.db.Pool(), ids); err == nil {
			for i := range out {
				if s, ok := summaries[out[i].GrantedBy]; ok {
					out[i].GrantedBy = s.Email
				} else {
					out[i].GrantedBy = ""
				}
			}
		}
	}
	return out, total, live, nil
}

type compRevokeResult struct {
	Withdrawn      bool
	RecipientEmail string
	AccessUntil    *time.Time
}

func (h *Handler) revokeCompTx(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	id string,
) (compRevokeResult, error) {
	var email string
	var redeemedAt *time.Time
	var redeemedBy *string
	if err := h.db.Pool().QueryRow(ctx, `
select email, redeemed_at, redeemed_by_profile_id::text
from platform.comp_invitations where id = $1::uuid and revoked_at is null`,
		id).Scan(&email, &redeemedAt, &redeemedBy); err != nil {
		if database.IsNoRows(err) {
			return compRevokeResult{}, errCompRevokeNotFoundLive
		}
		return compRevokeResult{}, errors.Join(errCompLookupFailed, err)
	}
	if redeemedAt == nil {
		tx, err := h.db.Pool().Begin(ctx)
		if err != nil {
			return compRevokeResult{}, errors.Join(errCompWithdrawFail, err)
		}
		defer tx.Rollback(ctx) //nolint:errcheck
		if err := tx.QueryRow(ctx, `
update platform.comp_invitations
set revoked_at = now(), revoked_by_profile_id = $2::uuid
where id = $1::uuid and redeemed_at is null and revoked_at is null and expires_at > now()
returning email`, id, actor.ID).Scan(&email); err != nil {
			if database.IsNoRows(err) {
				return compRevokeResult{}, errCompWithdrawNotClaim
			}
			return compRevokeResult{}, errors.Join(errCompWithdrawFail, err)
		}
		if err := insertAudit(ctx, tx, actor, r, auditEntry{
			Action: auditBilling, Resource: "comp_invitations", RecordID: id,
			Summary: "Withdrew the invitation sent to " + email,
		}); err != nil {
			return compRevokeResult{}, errors.Join(errCompWithdrawAuditFail, err)
		}
		if err := tx.Commit(ctx); err != nil {
			return compRevokeResult{}, errors.Join(errCompWithdrawFail, err)
		}
		return compRevokeResult{Withdrawn: true}, nil
	}
	if redeemedBy == nil || *redeemedBy == "" {
		return compRevokeResult{}, errCompRevokeNoRecipient
	}
	var res compRevokeResult
	committed, err := h.commitUserBillingMutationOnly(ctx, actor, r, *redeemedBy,
		"Revoked a complimentary access gift for "+email,
		func(tx pgx.Tx) error {
			var duration string
			var grantedUntil, grantedFrom, giftRedeemedAt *time.Time
			err := tx.QueryRow(ctx, `
select duration, granted_until, granted_from, redeemed_at from platform.comp_invitations
where id = $1::uuid and redeemed_by_profile_id = $2::uuid and revoked_at is null
  and (granted_until is null or granted_until > now()) for update`,
				id, *redeemedBy).Scan(&duration, &grantedUntil, &grantedFrom, &giftRedeemedAt)
			if database.IsNoRows(err) {
				return errCompNotRevocable
			}
			if err != nil {
				return err
			}
			var status string
			var periodEnd *time.Time
			res.RecipientEmail, _, status, periodEnd, err = h.h1.Profiles.GetProfileBillingState(ctx, tx, *redeemedBy)
			if err != nil {
				return err
			}
			// Only this gift. Ending every gift on the account, and the
			// recipient's unclaimed invitations with them, took away time an
			// operator never meant to revoke.
			if _, err := tx.Exec(ctx, `
update platform.comp_invitations
set revoked_at = now(), revoked_by_profile_id = $2::uuid
where id = $1::uuid`, id, actor.ID); err != nil {
				return err
			}
			now := time.Now().UTC()
			var unused time.Duration
			if grantedUntil != nil && giftRedeemedAt != nil {
				unused = compGiftUnused(duration, grantedFrom, grantedUntil.UTC(), giftRedeemedAt.UTC(), now)
			}
			if unused > 0 {
				// Gifts stacked after this one started where it ended; they
				// move up by the time it no longer covers.
				if _, err := tx.Exec(ctx, `
update platform.comp_invitations
set granted_until = granted_until - make_interval(secs => $3),
    granted_from = granted_from - make_interval(secs => $3)
where redeemed_by_profile_id = $1::uuid and id <> $2::uuid and revoked_at is null
  and redeemed_at is not null and granted_until > $4`,
					*redeemedBy, id, unused.Seconds(), *grantedUntil); err != nil {
					return err
				}
			}
			if !strings.EqualFold(strings.TrimSpace(status), "comp") || periodEnd == nil {
				// Not on a gift any more (Stripe, Free), or on open-ended
				// access set in user billing: the ledger row is all this
				// gift still controls.
				return insertAudit(ctx, tx, actor, r, auditEntry{
					Action: auditBilling, Resource: "comp_invitations", RecordID: id,
					Summary: "Revoked a free access gift for " + res.RecipientEmail + "; the account's plan was left as it was",
				})
			}
			newEnd := periodEnd.UTC().Add(-unused)
			if grantedUntil == nil {
				// A legacy gift with no recorded window: access ends only when
				// no other gift is still running.
				var others int
				if err := tx.QueryRow(ctx, `
select count(*) from platform.comp_invitations
where redeemed_by_profile_id = $1::uuid and id <> $2::uuid and revoked_at is null
  and redeemed_at is not null and (granted_until is null or granted_until > now())`,
					*redeemedBy, id).Scan(&others); err != nil {
					return err
				}
				if others == 0 {
					newEnd = now
				}
			}
			if newEnd.After(now) {
				if err := h.h1.Profiles.UpdateCompPeriodEndTx(ctx, tx, *redeemedBy, newEnd); err != nil {
					return err
				}
				res.AccessUntil = &newEnd
			} else if err := h.h1.Profiles.EndCompBillingTx(ctx, tx, *redeemedBy); err != nil {
				return err
			}
			summary := "Revoked a free access gift for " + res.RecipientEmail + "; free access ended"
			if res.AccessUntil != nil {
				summary = "Revoked a free access gift for " + res.RecipientEmail + "; other gifts run until " +
					res.AccessUntil.Format(time.RFC3339)
			}
			return insertAudit(ctx, tx, actor, r, auditEntry{
				Action: auditBilling, Resource: "comp_invitations", RecordID: id, Summary: summary,
			})
		})
	if errors.Is(err, errCompNotRevocable) || (!committed && err == nil) {
		return compRevokeResult{}, errCompNotRevocable
	}
	return res, err
}
