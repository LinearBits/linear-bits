package admin

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/jackc/pgx/v5"
)

// compOperationRef names the operator's intent so a retried gift lands once.
// Mirrors creditOperationRef, with one difference: a request without a key gets
// no ref at all rather than a random one, because the ref's only job here is to
// recognise a retry and a keyless request can never be one.
func compOperationRef(actor *identitykit.Profile, r *http.Request) string {
	key := strings.TrimSpace(r.Header.Get("Idempotency-Key"))
	if key == "" {
		return ""
	}
	actorID := "unknown"
	if actor != nil && strings.TrimSpace(actor.ID) != "" {
		actorID = actor.ID
	}
	sum := sha256.Sum256([]byte(key))
	return fmt.Sprintf("admin-comp:%s:%x", actorID, sum[:12])
}

// nullableRef stores a keyless gift as NULL, which the partial unique index on
// operation_ref leaves unconstrained.
func nullableRef(ref string) any {
	if ref == "" {
		return nil
	}
	return ref
}

// compReplay is the ledger row an earlier request with the same key wrote.
type compReplay struct {
	ID, Email, PlanID, Duration, Status string
	Applied                             bool
	GrantedUntil                        *time.Time
}

// matches reports whether the retry asks for the gift the key first named. A
// reused key with different terms is a client bug, and answering it with the
// earlier result would tell the operator a gift they never sent had landed.
func (c compReplay) matches(email, planID, duration string) bool {
	return strings.EqualFold(c.Email, email) && c.PlanID == planID && c.Duration == duration
}

func (c compReplay) response() map[string]any {
	out := map[string]any{
		"ok": true, "id": c.ID, "status": c.Status, "applied": c.Applied, "replayed": true,
	}
	if c.Applied {
		if c.GrantedUntil != nil {
			out["granted_until"] = c.GrantedUntil.UTC().Format(time.RFC3339)
		}
		out["message"] = fmt.Sprintf("%s of %s was already applied to %s by this request; nothing was added twice.",
			compDurationLabel(c.Duration), c.PlanID, c.Email)
	} else {
		out["message"] = fmt.Sprintf("The invitation to %s was already sent by this request; no second email went out.", c.Email)
	}
	return out
}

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
from public.comp_invitations where operation_ref = $1`, ref,
	).Scan(&c.ID, &c.Email, &c.PlanID, &c.Duration, &c.Status, &c.Applied, &c.GrantedUntil)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &c, nil
}

// writeCompReplay answers a retried request from the row the first one wrote.
// It reports whether it wrote a response.
func writeCompReplay(w http.ResponseWriter, prior *compReplay, email, planID, duration string) bool {
	if prior == nil {
		return false
	}
	if !prior.matches(email, planID, duration) {
		httputil.WriteErr(w, http.StatusConflict,
			"this Idempotency-Key was already used for a different gift")
		return true
	}
	httputil.WriteJSON(w, http.StatusOK, prior.response())
	return true
}

// compDurations maps the offers onto a period and the words the email
// uses for them. Keeping the phrasing here means the mail, the console and the
// audit log describe the same gift the same way.
var compDurations = map[string]struct {
	Label  string
	Extend func(time.Time) time.Time
}{
	"week":     {"a free week", func(t time.Time) time.Time { return t.AddDate(0, 0, 7) }},
	"two_week": {"two free weeks", func(t time.Time) time.Time { return t.AddDate(0, 0, 14) }},
	"month":    {"a free month", func(t time.Time) time.Time { return t.AddDate(0, 1, 0) }},
	"year":     {"a free year", func(t time.Time) time.Time { return t.AddDate(1, 0, 0) }},
}

func compDurationLabel(duration string) string {
	if d, ok := compDurations[duration]; ok {
		return d.Label
	}
	return "free access"
}

// compPeriodEnd extends from `from`, so gifting someone who already has comped
// time adds to it instead of cutting it short.
func compPeriodEnd(duration string, from time.Time) (time.Time, bool) {
	d, ok := compDurations[duration]
	if !ok {
		return time.Time{}, false
	}
	return d.Extend(from), true
}

// compGiftUnused is how much of one redeemed gift is still ahead at now. Gifts
// stack: each one's window runs from its recorded granted_from to its
// granted_until, and never starts before it was redeemed. Rows from before
// granted_from was recorded fall back to the duration ending at granted_until
// (inexact for month and year windows that crossed a short month). A gift of
// an unknown duration is read as starting at its redemption.
func compGiftUnused(duration string, from *time.Time, until, redeemedAt, now time.Time) time.Duration {
	start := redeemedAt
	switch {
	case from != nil:
		start = from.UTC()
	default:
		start = legacyCompGiftStart(duration, until, redeemedAt)
	}
	if start.Before(redeemedAt) {
		start = redeemedAt
	}
	if start.Before(now) {
		start = now
	}
	if !until.After(start) {
		return 0
	}
	return until.Sub(start)
}

func legacyCompGiftStart(duration string, until, redeemedAt time.Time) time.Time {
	start := redeemedAt
	switch duration {
	case "week":
		start = until.AddDate(0, 0, -7)
	case "two_week":
		start = until.AddDate(0, 0, -14)
	case "month":
		start = until.AddDate(0, -1, 0)
	case "year":
		start = until.AddDate(-1, 0, 0)
	}
	return start
}

func hashCompToken(raw string) string {
	sum := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(sum[:])
}

func newCompToken() (string, error) {
	buf := make([]byte, 32)
	if _, err := io.ReadFull(rand.Reader, buf); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(buf), nil
}

type compRow struct {
	ID          string  `json:"id"`
	Email       string  `json:"email"`
	PlanID      string  `json:"plan_id"`
	Duration    string  `json:"duration"`
	Note        string  `json:"note,omitempty"`
	Status      string  `json:"status"`
	CreatedAt   string  `json:"created_at"`
	ExpiresAt   string  `json:"expires_at"`
	RedeemedAt  *string `json:"redeemed_at,omitempty"`
	GrantedTill *string `json:"granted_until,omitempty"`
	RevokedAt   *string `json:"revoked_at,omitempty"`
	GrantedBy   string  `json:"granted_by,omitempty"`
	// Source is which door the comp came through: "admin" (console gift) or
	// "referral" (a member's share code). ReferrerProfileID names the member
	// whose code was redeemed and is null for admin gifts.
	Source            string  `json:"source"`
	ReferrerProfileID *string `json:"referrerProfileId"`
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

// compListStatuses are the derived states the ledger can be filtered to.
var compListStatuses = map[string]bool{
	"pending": true, "active": true, "expired": true, "lapsed": true, "revoked": true,
}

// buildCompListFilter filters the derived ledger (columns email and status of
// the compStatusSQL subquery). q matches the recipient address literally; an
// empty or "all" status keeps every row.
func buildCompListFilter(q, status string) (string, []any, error) {
	var f ledgerFilter
	q = strings.TrimSpace(q)
	if utf8.RuneCountInString(q) > 200 {
		return "", nil, errors.New("q must be at most 200 characters")
	}
	if q != "" {
		f.add("c.email ilike " + f.arg(likeContains(q)) + ` escape '\'`)
	}
	status = strings.TrimSpace(strings.ToLower(status))
	if status != "" && status != "all" {
		if !compListStatuses[status] {
			return "", nil, errors.New("status must be pending, active, expired, lapsed, revoked, or all")
		}
		f.add("c.status = " + f.arg(status))
	}
	return f.sql(), f.args, nil
}

func (h *Handler) handleListComps(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.ownerProfile(w, r); !ok {
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	whereSQL, args, err := buildCompListFilter(r.URL.Query().Get("q"), r.URL.Query().Get("status"))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	// Paged like the other console lists (_start/_end, capped at 200 a page).
	// Before this the ledger stopped at the newest 200 gifts and older ones were
	// unreachable. id breaks created_at ties so a page boundary never repeats or
	// skips a gift. total counts the filtered rows (what the pager walks); live
	// stays ledger-wide, because it is the header's "how much is out there".
	start, end := parsePagination(r)
	const ledger = `
from (
  select i.*, ` + compStatusSQL + ` as status from public.comp_invitations i
) c`
	var total, live int
	if err := h.db.Pool().QueryRow(r.Context(), `
select count(*) filter (where `+whereSQL+`), count(*) filter (where c.status in ('active', 'pending'))`+ledger,
		args...).Scan(&total, &live); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	n := len(args)
	listArgs := append(append([]any{}, args...), start, end-start)
	rows, err := h.db.Pool().Query(r.Context(), `
select c.id::text, c.email, c.plan_id, c.duration, c.note, c.status,
       to_char(c.created_at, 'YYYY-MM-DD"T"HH24:MI:SSOF'),
       to_char(c.expires_at, 'YYYY-MM-DD"T"HH24:MI:SSOF'),
       to_char(c.redeemed_at, 'YYYY-MM-DD"T"HH24:MI:SSOF'),
       to_char(c.granted_until, 'YYYY-MM-DD"T"HH24:MI:SSOF'),
       to_char(c.revoked_at, 'YYYY-MM-DD"T"HH24:MI:SSOF'),
       coalesce(p.email, ''), coalesce(c.source, 'admin'), c.referrer_profile_id::text`+ledger+`
left join public.profiles p on p.id = c.granted_by_profile_id
where `+whereSQL+`
order by c.created_at desc, c.id desc
offset $`+strconv.Itoa(n+1)+` limit $`+strconv.Itoa(n+2), listArgs...)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	defer rows.Close()
	out := make([]compRow, 0, 32)
	for rows.Next() {
		var c compRow
		var redeemed, granted, revoked *string
		if err := rows.Scan(&c.ID, &c.Email, &c.PlanID, &c.Duration, &c.Note, &c.Status,
			&c.CreatedAt, &c.ExpiresAt, &redeemed, &granted, &revoked, &c.GrantedBy,
			&c.Source, &c.ReferrerProfileID); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "scan failed")
			return
		}
		c.RedeemedAt, c.GrantedTill, c.RevokedAt = redeemed, granted, revoked
		out = append(out, c)
	}
	if err := rows.Err(); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"comps": out, "total": total, "live": live})
}

func (h *Handler) handleRevokeComp(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	if _, err := database.ParseUUID(id); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	var email string
	var redeemedAt *time.Time
	var redeemedBy *string
	if err := h.db.Pool().QueryRow(r.Context(), `
select email, redeemed_at, redeemed_by_profile_id::text
from public.comp_invitations where id = $1::uuid and revoked_at is null`,
		id).Scan(&email, &redeemedAt, &redeemedBy); err != nil {
		if database.IsNoRows(err) {
			httputil.WriteErr(w, http.StatusNotFound, "no live gift with that id")
			return
		}
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "lookup failed")
		return
	}
	if redeemedAt == nil {
		tx, err := h.db.Pool().Begin(r.Context())
		if err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "revoke failed")
			return
		}
		defer tx.Rollback(r.Context()) //nolint:errcheck
		if err := tx.QueryRow(r.Context(), `
update public.comp_invitations
set revoked_at = now(), revoked_by_profile_id = $2::uuid
where id = $1::uuid and redeemed_at is null and revoked_at is null and expires_at > now()
returning email`, id, actor.ID).Scan(&email); err != nil {
			if database.IsNoRows(err) {
				httputil.WriteErr(w, http.StatusNotFound, "invitation is no longer claimable")
				return
			}
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "revoke failed")
			return
		}
		if err := insertAudit(r.Context(), tx, actor, r, auditEntry{
			Action: auditBilling, Resource: "comp_invitations", RecordID: id,
			Summary: "Withdrew the invitation sent to " + email,
		}); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "audit failed")
			return
		}
		if err := tx.Commit(r.Context()); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "revoke failed")
			return
		}
		httputil.WriteJSON(w, http.StatusOK, map[string]any{
			"ok": true, "message": "Invitation withdrawn", "revoked_count": 1,
		})
		return
	}
	if redeemedBy == nil || *redeemedBy == "" {
		httputil.WriteErr(w, http.StatusInternalServerError, "gift has no recipient account")
		return
	}
	var recipientEmail string
	var accessUntil *time.Time
	committed, err := h.commitUserBillingMutationOnly(r.Context(), actor, r, *redeemedBy,
		"Revoked a complimentary access gift for "+email,
		func(tx pgx.Tx) error {
			var duration string
			var grantedUntil, grantedFrom, giftRedeemedAt *time.Time
			err := tx.QueryRow(r.Context(), `
select duration, granted_until, granted_from, redeemed_at from public.comp_invitations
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
			if err := tx.QueryRow(r.Context(), `
select lower(coalesce(email, '')), coalesce(subscription_status, ''), current_period_end
from public.profiles where id = $1::uuid`,
				*redeemedBy).Scan(&recipientEmail, &status, &periodEnd); err != nil {
				return err
			}
			// Only this gift. Ending every gift on the account, and the
			// recipient's unclaimed invitations with them, took away time an
			// operator never meant to revoke.
			if _, err := tx.Exec(r.Context(), `
update public.comp_invitations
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
				if _, err := tx.Exec(r.Context(), `
update public.comp_invitations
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
				return insertAudit(r.Context(), tx, actor, r, auditEntry{
					Action: auditBilling, Resource: "comp_invitations", RecordID: id,
					Summary: "Revoked a free access gift for " + recipientEmail + "; the account's plan was left as it was",
				})
			}
			newEnd := periodEnd.UTC().Add(-unused)
			if grantedUntil == nil {
				// A legacy gift with no recorded window: access ends only when
				// no other gift is still running.
				var others int
				if err := tx.QueryRow(r.Context(), `
select count(*) from public.comp_invitations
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
				if _, err := tx.Exec(r.Context(), `
update public.profiles set current_period_end = $2, updated_at = now()
where id = $1::uuid and subscription_status = 'comp'`, *redeemedBy, newEnd); err != nil {
					return err
				}
				accessUntil = &newEnd
			} else if _, err := tx.Exec(r.Context(), `
update public.profiles
set plan_id = 'free', subscription_status = 'none', current_period_end = null, updated_at = now()
where id = $1::uuid and subscription_status = 'comp'`, *redeemedBy); err != nil {
				return err
			}
			summary := "Revoked a free access gift for " + recipientEmail + "; free access ended"
			if accessUntil != nil {
				summary = "Revoked a free access gift for " + recipientEmail + "; other gifts run until " +
					accessUntil.Format(time.RFC3339)
			}
			return insertAudit(r.Context(), tx, actor, r, auditEntry{
				Action: auditBilling, Resource: "comp_invitations", RecordID: id, Summary: summary,
			})
		})
	if errors.Is(err, errCompNotRevocable) || (!committed && err == nil) {
		httputil.WriteErr(w, http.StatusNotFound, "gift is no longer active")
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not withdraw the access")
		return
	}
	out := map[string]any{
		"ok": true, "message": "Revoked the gift. Free access for " + recipientEmail + " has ended.",
		"revoked_count": 1,
	}
	if accessUntil != nil {
		out["message"] = "Revoked the gift. " + recipientEmail + " keeps free access until " +
			accessUntil.Format("Jan 2, 2006") + " from their other gifts."
		out["access_until"] = accessUntil.Format(time.RFC3339)
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}
