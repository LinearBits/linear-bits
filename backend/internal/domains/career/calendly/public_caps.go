package calendly

import (
	"context"
	"errors"
	"net/http"
	"regexp"
	"strings"

	"github.com/LinearBits/linear-bits/shared/httputil"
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
func writePublicCapRefusal(w http.ResponseWriter, r *http.Request, err error) bool {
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
	problem := httputil.NewProblem(r, status, "", msg)
	problem.Reason = reason
	httputil.WriteProblem(w, r, problem)
	return true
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
