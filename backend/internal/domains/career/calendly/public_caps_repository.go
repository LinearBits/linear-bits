package calendly

import (
	"context"
	"strings"

	"github.com/jackc/pgx/v5"
)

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

// ProfileHasVerifiedPhone reports whether profileID proved ownership of
// phoneE164 via OTP sign-in.
func (r *Repository) ProfileHasVerifiedPhone(ctx context.Context, profileID, phoneE164 string) (bool, error) {
	var verified bool
	err := r.db.Pool().QueryRow(ctx, `
select exists (
  select 1 from public.auth_identities
  where profile_id = $1::uuid and provider = 'phone' and phone_verified and phone_e164 = $2
)`, profileID, phoneE164).Scan(&verified)
	return verified, err
}
