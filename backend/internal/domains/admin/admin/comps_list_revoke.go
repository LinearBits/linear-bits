package admin

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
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
	out, total, live, err := h.listComps(r.Context(), whereSQL, args, start, end)
	if errors.Is(err, errCompScanFailed) {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "scan failed")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, compsListResponse{Comps: out, Total: total, Live: live})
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
	res, err := h.revokeCompTx(r.Context(), actor, r, id)
	if err != nil {
		switch {
		case errors.Is(err, errCompRevokeNotFoundLive):
			httputil.WriteErr(w, http.StatusNotFound, "no live gift with that id")
		case errors.Is(err, errCompLookupFailed):
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "lookup failed")
		case errors.Is(err, errCompWithdrawNotClaim):
			httputil.WriteErr(w, http.StatusNotFound, "invitation is no longer claimable")
		case errors.Is(err, errCompWithdrawAuditFail):
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "audit failed")
		case errors.Is(err, errCompWithdrawFail):
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "revoke failed")
		case errors.Is(err, errCompRevokeNoRecipient):
			httputil.WriteErr(w, http.StatusInternalServerError, "gift has no recipient account")
		case errors.Is(err, errCompNotRevocable):
			httputil.WriteErr(w, http.StatusNotFound, "gift is no longer active")
		default:
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not withdraw the access")
		}
		return
	}
	if res.Withdrawn {
		httputil.WriteJSON(w, http.StatusOK, compWithdrawResponse{
			OK: true, Message: "Invitation withdrawn", RevokedCount: 1,
		})
		return
	}
	out := map[string]any{
		"ok": true, "message": "Revoked the gift. Free access for " + res.RecipientEmail + " has ended.",
		"revoked_count": 1,
	}
	if res.AccessUntil != nil {
		out["message"] = "Revoked the gift. " + res.RecipientEmail + " keeps free access until " +
			res.AccessUntil.Format("Jan 2, 2006") + " from their other gifts."
		out["access_until"] = res.AccessUntil.Format(time.RFC3339)
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}
