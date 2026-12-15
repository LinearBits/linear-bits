package calendly

import (
	"context"
	"errors"
	"net/http"
	"regexp"
	"strings"

	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/jackc/pgx/v5"
)

// publicBookingCaps bounds what anyone holding a public link can make the
// scheduler do: hold the owner's slots, and send mail and SMS to whatever
// address they type. Every count is read from the database inside the booking
// transaction, so a cap holds across replicas. The zero value caps nothing —
// owner, admin, and cancel writes pass it.
type publicBookingCaps struct {
	FutureBookingsPerLink    int
	FutureBookingsPerInvitee int
	// NotificationsPerRecipientDay bounds the booking notifications queued in
	// the last 24 hours to one invitee email, and separately to one phone.
	// Reschedule applies only this cap: it moves a booking rather than adding one.
	NotificationsPerRecipientDay int
}

var defaultPublicBookingCaps = publicBookingCaps{
	FutureBookingsPerLink:        100,
	FutureBookingsPerInvitee:     3,
	NotificationsPerRecipientDay: 10,
}

var (
	errLinkBookingCap     = errors.New("calendly: link holds its maximum of upcoming bookings")
	errInviteeBookingCap  = errors.New("calendly: invitee holds the maximum of upcoming bookings on this link")
	errRecipientNotifyCap = errors.New("calendly: recipient reached the daily booking notification cap")
)

// writePublicCapRefusal answers a write a public cap refused, with a stable
// reason the client can branch on. It reports false for any other error.
func writePublicCapRefusal(w http.ResponseWriter, err error) bool {
	var status int
	var reason, msg string
	switch {
	case errors.Is(err, errInviteeBookingCap):
		status, reason = http.StatusConflict, "booking_invitee_limit"
		msg = "this email already has the maximum number of upcoming bookings on this link"
	case errors.Is(err, errLinkBookingCap):
		status, reason = http.StatusConflict, "booking_link_limit"
		msg = "this link is not taking more bookings right now"
	case errors.Is(err, errRecipientNotifyCap):
		status, reason = http.StatusTooManyRequests, "booking_notification_limit"
		msg = "too many booking changes for this contact today — try again tomorrow"
	default:
		return false
	}
	httputil.WriteJSON(w, status, map[string]string{"error": msg, "reason": reason})
	return true
}

// enforceFutureBookingCaps must run under the owner's advisory lock, which
// every reserve on the link takes, so two concurrent reserves cannot both see
// room for one more.
func enforceFutureBookingCaps(ctx context.Context, tx pgx.Tx, eventTypeID, email string, caps publicBookingCaps) error {
	if caps.FutureBookingsPerLink <= 0 && caps.FutureBookingsPerInvitee <= 0 {
		return nil
	}
	var link, invitee int
	if err := tx.QueryRow(ctx, `
select count(*), count(*) filter (where lower(invitee_email) = lower($2::text))
from crm_ops.appointments
where event_type_id = $1::uuid and status = 'confirmed' and appointment_start > now()`,
		eventTypeID, strings.TrimSpace(email)).Scan(&link, &invitee); err != nil {
		return err
	}
	if caps.FutureBookingsPerInvitee > 0 && invitee >= caps.FutureBookingsPerInvitee {
		return errInviteeBookingCap
	}
	if caps.FutureBookingsPerLink > 0 && link >= caps.FutureBookingsPerLink {
		return errLinkBookingCap
	}
	return nil
}

// enforceRecipientNotifyCap counts the outbox, the ledger of every booking
// notification, so a reserve/cancel loop against one victim stops at the cap
// whichever links and replicas it goes through. Phones compare by digits so
// re-punctuating a number does not reset its count. A notification's SMS row
// is skipped: its email row (always queued) already counts it once.
func enforceRecipientNotifyCap(ctx context.Context, tx pgx.Tx, email, phone string, limit int) error {
	if limit <= 0 {
		return nil
	}
	var byEmail, byPhone int
	if err := tx.QueryRow(ctx, `
select count(*) filter (where $1::text <> '' and lower(payload->'booking'->>'inviteeEmail') = lower($1::text)),
       count(*) filter (where $2::text <> '' and regexp_replace(payload->'booking'->>'inviteePhone', '[^0-9]', '', 'g') = $2::text)
from crm_ops.calendly_booking_outbox
where created_at > now() - interval '1 day'
  and effect_kind in ('notify_created', 'notify_canceled', 'notify_rescheduled')
  and coalesce(payload->>'channel', '') <> 'sms'`,
		strings.TrimSpace(email), phoneDigits(phone)).Scan(&byEmail, &byPhone); err != nil {
		return err
	}
	if byEmail >= limit || byPhone >= limit {
		return errRecipientNotifyCap
	}
	return nil
}

func phoneDigits(phone string) string {
	var b strings.Builder
	for _, r := range phone {
		if r >= '0' && r <= '9' {
			b.WriteRune(r)
		}
	}
	return b.String()
}

var e164Pattern = regexp.MustCompile(`^\+[1-9][0-9]{7,14}$`)

// e164 reduces a typed phone to E.164 when it is one: a leading +, then digits
// with only spacing punctuation between them. Anything else — an extension, a
// local number — returns "" and so never matches a verified phone.
func e164(phone string) string {
	phone = strings.TrimSpace(phone)
	if !strings.HasPrefix(phone, "+") {
		return ""
	}
	var b strings.Builder
	b.WriteByte('+')
	for _, r := range phone[1:] {
		switch {
		case r >= '0' && r <= '9':
			b.WriteRune(r)
		case r == ' ' || r == '-' || r == '(' || r == ')' || r == '.':
		default:
			return ""
		}
	}
	if out := b.String(); e164Pattern.MatchString(out) {
		return out
	}
	return ""
}

// phoneVerifier answers whether a profile proved it owns a phone number by
// signing in with it (the phone provider links an identity only after an OTP).
type phoneVerifier interface {
	ProfileHasVerifiedPhone(ctx context.Context, profileID, phoneE164 string) (bool, error)
}

func (r *Repository) ProfileHasVerifiedPhone(ctx context.Context, profileID, phoneE164 string) (bool, error) {
	var verified bool
	err := r.db.Pool().QueryRow(ctx, `
select exists (
  select 1 from public.auth_identities
  where profile_id = $1::uuid and provider = 'phone' and phone_verified and phone_e164 = $2
)`, profileID, phoneE164).Scan(&verified)
	return verified, err
}

// verifiedSMSTo returns the number a booking's SMS may go to, or "" for none.
// Anyone can type any number into a public link, and texting it is what an
// SMS-pumping run bills, so only the phone a signed-in booker proved by phone
// sign-in is texted; every other booking falls back to email. A lookup error
// is returned so the delivery retries rather than silently dropping the SMS.
func (h *Handler) verifiedSMSTo(ctx context.Context, bk Booking) (string, error) {
	phone := e164(bk.InviteePhone)
	if phone == "" || bk.BookerProfileID == "" {
		return "", nil
	}
	verifier, ok := h.repo.(phoneVerifier)
	if !ok {
		return "", nil
	}
	verified, err := verifier.ProfileHasVerifiedPhone(ctx, bk.BookerProfileID, phone)
	if err != nil || !verified {
		return "", err
	}
	return phone, nil
}
