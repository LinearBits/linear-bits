package calendly

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/shared/mail"
	"github.com/jackc/pgx/v5"
)

const (
	effectNotifyCreated     = "notify_created"
	effectNotifyCanceled    = "notify_canceled"
	effectNotifyRescheduled = "notify_rescheduled"
	effectCreateInterview   = "create_interview"
	effectCalendarSync      = "calendar_sync"

	bookingEffectBatch       = 50
	bookingEffectMaxAttempts = 10
	bookingEffectLease       = 2 * time.Minute
	bookingEffectTick        = 2 * time.Second
	// bookingEffectDispatchTimeout bounds one effect's whole dispatch (owner
	// lookup, delivery, interview provisioning). The lease is renewed right
	// before each dispatch, so this must stay well inside bookingEffectLease or
	// another worker could reclaim the row mid-delivery and send it twice.
	bookingEffectDispatchTimeout = 30 * time.Second
)

// errBookingEffectLeaseLost means this worker no longer holds a claimed
// effect's lease: it expired or another worker reclaimed the row.
var errBookingEffectLeaseLost = errors.New("calendly: booking effect lease lost")

type bookingEffects struct {
	EventType           EventType
	Notification        NotificationKind
	ProvisionInterview  bool
	InterviewBoardLimit *int
	Caps                publicBookingCaps
}

type bookingEffectPayload struct {
	Booking   Booking   `json:"booking"`
	EventType EventType `json:"eventType"`
	// Channel scopes a notification effect to one delivery channel
	// (channelEmail or channelSMS); empty, as on rows queued before the split,
	// fans out to every channel.
	Channel string `json:"channel,omitempty"`
}

type bookingEffect struct {
	ID           int64
	Kind         string
	Payload      bookingEffectPayload
	PayloadError string
	Attempts     int
}

type bookingEffectWriter interface {
	CreateBookingWithEffects(context.Context, BookingInput, bookingEffects) (*Booking, error)
	CancelBookingWithEffects(context.Context, string, string, bookingEffects) (*Booking, bool, error)
	CancelBookingByTokenWithEffects(context.Context, string, bookingEffects) (*Booking, bool, error)
	RescheduleBookingByTokenWithEffects(context.Context, string, string, string, time.Time, time.Time, time.Time, time.Time, bookingEffects) (*Booking, error)
}

type bookingEffectQueue interface {
	ClaimBookingEffects(context.Context, string, int, time.Duration) ([]bookingEffect, error)
	RenewBookingEffect(context.Context, int64, string, time.Duration) error
	CompleteBookingEffect(context.Context, int64, string) error
	FailBookingEffect(context.Context, int64, string, time.Duration, string, bool) error
	DeferBookingEffect(context.Context, int64, string, time.Duration, string) error
}

type idempotentInterviewCreator interface {
	CreateInterviewSessionForBooking(context.Context, string, string, string) (string, error)
}

// bookingInterviewEnder ends the interview board provisioned for a booking.
type bookingInterviewEnder interface {
	EndBookingInterview(context.Context, string) error
}

type provisionedInterviewLinker interface {
	LinkProvisionedBookingInterview(ctx context.Context, id, ownerID, interviewSessionID string) (status string, linked bool, err error)
}

// LinkProvisionedBookingInterview links the board the worker created only
// while the booking still has none. The worker checks for a link before it
// provisions; an owner who linked a board of their own in between had it
// overwritten by the unconditional link. linked is false when no row matched.
func (r *Repository) LinkProvisionedBookingInterview(ctx context.Context, id, ownerID, interviewSessionID string) (string, bool, error) {
	return linkProvisionedBookingInterview(ctx, r.db.Pool(), id, ownerID, interviewSessionID)
}

func linkProvisionedBookingInterview(ctx context.Context, q postgres.DBTX, id, ownerID, interviewSessionID string) (string, bool, error) {
	var status string
	err := q.QueryRow(ctx, `
update crm_ops.appointments
set interview_session_id = $3::uuid
where id = $1::uuid::text and owner_profile_id = $2::uuid and interview_session_id is null
returning status`, id, ownerID, interviewSessionID).Scan(&status)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", false, nil
	}
	if err != nil {
		return "", false, err
	}
	return status, true, nil
}

func (r *Repository) CreateBookingWithEffects(ctx context.Context, in BookingInput, effects bookingEffects) (*Booking, error) {
	return r.createBooking(ctx, in, &effects)
}

func (r *Repository) CancelBookingWithEffects(ctx context.Context, id, ownerID string, effects bookingEffects) (*Booking, bool, error) {
	bid, ok := database.ResourceUUID(id)
	if !ok {
		return nil, false, nil
	}
	oid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, false, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, false, err
	}
	defer tx.Rollback(ctx)
	qtx := r.db.Q.WithTx(tx)
	n, err := qtx.CancelCalendlyBooking(ctx, postgres.CancelCalendlyBookingParams{ID: bid, OwnerID: oid})
	if err != nil || n == 0 {
		return nil, false, err
	}
	row, err := qtx.GetCalendlyBooking(ctx, postgres.GetCalendlyBookingParams{ID: bid, OwnerID: oid})
	if err != nil {
		return nil, false, err
	}
	bk := bkFromGet(row)
	if err := endBookingInterviewTx(ctx, tx, bk.ID); err != nil {
		return nil, false, err
	}
	if err := enqueueBookingEffects(ctx, tx, bk, effects); err != nil {
		return nil, false, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, false, err
	}
	return &bk, true, nil
}

func (r *Repository) CancelBookingByTokenWithEffects(ctx context.Context, manageToken string, effects bookingEffects) (*Booking, bool, error) {
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, false, err
	}
	defer tx.Rollback(ctx)
	qtx := r.db.Q.WithTx(tx)
	n, err := qtx.CancelCalendlyBookingByToken(ctx, manageToken)
	if err != nil || n == 0 {
		return nil, false, err
	}
	row, err := qtx.GetCalendlyBookingByToken(ctx, manageToken)
	if err != nil {
		return nil, false, err
	}
	bk := bkFromGetByToken(row)
	if err := endBookingInterviewTx(ctx, tx, bk.ID); err != nil {
		return nil, false, err
	}
	if err := enqueueBookingEffects(ctx, tx, bk, effects); err != nil {
		return nil, false, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, false, err
	}
	return &bk, true, nil
}

func (r *Repository) RescheduleBookingByTokenWithEffects(ctx context.Context, manageToken, ownerID, excludeID string, startsAt, endsAt, guardStart, guardEnd time.Time, effects bookingEffects) (*Booking, error) {
	return r.rescheduleBookingByToken(ctx, manageToken, ownerID, excludeID, startsAt, endsAt, guardStart, guardEnd, &effects)
}

func enqueueBookingEffects(ctx context.Context, tx pgx.Tx, booking Booking, effects bookingEffects) error {
	insert := func(kind, dedupe, channel string) error {
		payload, err := json.Marshal(bookingEffectPayload{Booking: booking, EventType: effects.EventType, Channel: channel})
		if err != nil {
			return err
		}
		_, err = tx.Exec(ctx, `
insert into crm_ops.calendly_booking_outbox (booking_id, effect_kind, payload, dedupe_key)
values ($1::uuid::text, $2, $3::jsonb, $4)
on conflict (dedupe_key) do nothing`, booking.ID, kind, payload, dedupe)
		return err
	}
	if effects.Notification != "" {
		kind := "notify_" + string(effects.Notification)
		switch kind {
		case effectNotifyCreated, effectNotifyCanceled, effectNotifyRescheduled:
		default:
			return fmt.Errorf("calendly: unsupported booking notification %q", effects.Notification)
		}
		version := booking.UpdatedAt.UTC().Format(time.RFC3339Nano)
		dedupe := booking.ID + ":" + kind + ":" + version
		// One effect per channel, so each retries on its own: a shared effect
		// had to count a delivered SMS (which has no provider idempotency) as
		// success and drop the failed email and its .ics invite for good. The
		// SMS row is only queued when verifiedSMSTo could find a number.
		if err := insert(kind, dedupe+":"+channelEmail, channelEmail); err != nil {
			return err
		}
		if e164(booking.InviteePhone) != "" && booking.BookerProfileID != "" {
			if err := insert(kind, dedupe+":"+channelSMS, channelSMS); err != nil {
				return err
			}
		}
		// Every created/canceled/rescheduled booking re-syncs the owner's
		// Google calendar, queued only for owners who connected one.
		if _, err := tx.Exec(ctx, `
insert into crm_ops.calendly_booking_outbox (booking_id, effect_kind, payload, dedupe_key)
select $1::uuid::text, $2, jsonb_build_object('booking', jsonb_build_object('id', $1::uuid::text, 'ownerProfileId', $3::uuid::text)), $4
where exists (select 1 from crm_ops.calendly_calendar_connections where profile_id = $3::uuid)
on conflict (dedupe_key) do nothing`, booking.ID, effectCalendarSync, booking.OwnerProfileID, booking.ID+":"+effectCalendarSync+":"+version); err != nil {
			return err
		}
	}
	if effects.ProvisionInterview {
		if err := insert(effectCreateInterview, booking.ID+":"+effectCreateInterview, ""); err != nil {
			return err
		}
	}
	return nil
}

// endBookingInterviewTx ends the interview board provisioned for a booking in
// the cancel's own transaction, so a canceled booking never keeps a live guest
// link. Same write as interview.EndInterviewSession, keyed by booking.
func endBookingInterviewTx(ctx context.Context, tx pgx.Tx, bookingID string) error {
	_, err := tx.Exec(ctx, endBookingInterviewSQL, bookingID)
	return err
}

const endBookingInterviewSQL = `
update public.interview_sessions
set status = 'ended', ended_at = coalesce(ended_at, now()), updated_at = now()
where calendly_booking_id = $1::uuid::text and status <> 'ended'`

// EndBookingInterview is endBookingInterviewTx outside a cancel, for a board
// the worker provisioned after the booking was canceled.
func (r *Repository) EndBookingInterview(ctx context.Context, bookingID string) error {
	_, err := r.db.Pool().Exec(ctx, endBookingInterviewSQL, bookingID)
	return err
}

func (r *Repository) ClaimBookingEffects(ctx context.Context, workerID string, limit int, lease time.Duration) ([]bookingEffect, error) {
	if limit <= 0 || limit > bookingEffectBatch {
		limit = bookingEffectBatch
	}
	rows, err := r.db.Pool().Query(ctx, `
with candidates as (
  select id
  from crm_ops.calendly_booking_outbox
  where delivered_at is null
    and dead_lettered_at is null
    and next_attempt_at <= now()
    and (locked_at is null or locked_at < now() - ($3::bigint * interval '1 second'))
  order by next_attempt_at, id
  limit $1
  for update skip locked
)
update crm_ops.calendly_booking_outbox as outbox
set locked_at = now(), locked_by = $2, attempts = outbox.attempts + 1, updated_at = now()
from candidates
where outbox.id = candidates.id
returning outbox.id, outbox.effect_kind, outbox.payload, outbox.attempts`, limit, workerID, int64(lease/time.Second))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	effects := make([]bookingEffect, 0, limit)
	for rows.Next() {
		var effect bookingEffect
		var payload []byte
		if err := rows.Scan(&effect.ID, &effect.Kind, &payload, &effect.Attempts); err != nil {
			return nil, err
		}
		if err := json.Unmarshal(payload, &effect.Payload); err != nil {
			effect.PayloadError = err.Error()
		}
		effects = append(effects, effect)
	}
	return effects, rows.Err()
}

// RenewBookingEffect restarts a claimed effect's lease while this worker still
// holds the row. A batch is claimed at once and then delivered one by one, so
// without renewal the tail of a slow batch outlives its lease and a second
// worker re-delivers it (SMS has no provider-side idempotency to absorb that).
//
// The row is still this worker's once its lease has run out, until another
// worker reclaims it (which rewrites locked_by under the row lock, so this
// update then matches nothing). Refusing an expired-but-unclaimed lease left
// the tail of a slow batch skipped with the attempt its claim had already
// counted, and a few slow passes walked a confirmation that was never sent to
// the dead letter. The lease length is no longer consulted.
func (r *Repository) RenewBookingEffect(ctx context.Context, id int64, workerID string, _ time.Duration) error {
	tag, err := r.db.Pool().Exec(ctx, `
update crm_ops.calendly_booking_outbox
set locked_at = now(), updated_at = now()
where id = $1 and locked_by = $2
  and delivered_at is null and dead_lettered_at is null`, id, workerID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() != 1 {
		return errBookingEffectLeaseLost
	}
	return nil
}

// finishedBookingPayload is what a delivered or dead-lettered effect keeps of
// its payload. The row is never dispatched again, but it stayed for good with
// the invitee's name and notes and the manage token, a bearer capability for
// the booking. The address and phone stay until the retention sweeper prunes
// the row: enforceRecipientNotifyCap counts a day of notices by them.
const finishedBookingPayload = `payload #- '{booking,manageToken}' #- '{booking,inviteeName}' #- '{booking,inviteeNotes}'`

func (r *Repository) CompleteBookingEffect(ctx context.Context, id int64, workerID string) error {
	tag, err := r.db.Pool().Exec(ctx, `
update crm_ops.calendly_booking_outbox
set delivered_at = now(), locked_at = null, locked_by = null, last_error = null, updated_at = now(),
    payload = `+finishedBookingPayload+`
where id = $1 and locked_by = $2 and delivered_at is null and dead_lettered_at is null`, id, workerID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() != 1 {
		return errors.New("calendly: booking effect lease lost before completion")
	}
	return nil
}

func (r *Repository) FailBookingEffect(ctx context.Context, id int64, workerID string, retryAfter time.Duration, message string, deadLetter bool) error {
	tag, err := r.db.Pool().Exec(ctx, `
update crm_ops.calendly_booking_outbox
set next_attempt_at = case when $5 then next_attempt_at else now() + ($3::bigint * interval '1 second') end,
    dead_lettered_at = case when $5 then now() else null end,
    payload = case when $5 then `+finishedBookingPayload+` else payload end,
    last_error = left($4, 2000), locked_at = null, locked_by = null, updated_at = now()
where id = $1 and locked_by = $2 and delivered_at is null and dead_lettered_at is null`,
		id, workerID, int64(retryAfter/time.Second), message, deadLetter)
	if err != nil {
		return err
	}
	if tag.RowsAffected() != 1 {
		return errors.New("calendly: booking effect lease lost before failure update")
	}
	return nil
}

// DeferBookingEffect releases the lease and hands back the attempt the claim
// counted: a send the daily cap refused never reached the provider. Counted,
// a few capped claims walked the effect to the limit, and the first ordinary
// failure after midnight dead-lettered the confirmation.
func (r *Repository) DeferBookingEffect(ctx context.Context, id int64, workerID string, retryAfter time.Duration, message string) error {
	tag, err := r.db.Pool().Exec(ctx, `
update crm_ops.calendly_booking_outbox
set next_attempt_at = now() + ($3::bigint * interval '1 second'),
    attempts = greatest(attempts - 1, 0),
    last_error = left($4, 2000), locked_at = null, locked_by = null, updated_at = now()
where id = $1 and locked_by = $2 and delivered_at is null and dead_lettered_at is null`,
		id, workerID, int64(retryAfter/time.Second), message)
	if err != nil {
		return err
	}
	if tag.RowsAffected() != 1 {
		return errors.New("calendly: booking effect lease lost before deferral")
	}
	return nil
}

func (h *Handler) RunBookingEffectWorker(ctx context.Context) {
	if h == nil {
		return
	}
	queue, ok := h.repo.(bookingEffectQueue)
	if !ok {
		return
	}
	workerID := fmt.Sprintf("%d-%d", os.Getpid(), time.Now().UnixNano())
	slog.Info("calendly: booking effect worker started")
	h.runBookingEffectPass(ctx, queue, workerID)
	ticker := time.NewTicker(bookingEffectTick)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			slog.Info("calendly: booking effect worker stopped")
			return
		case <-ticker.C:
			h.runBookingEffectPass(ctx, queue, workerID)
		}
	}
}

func (h *Handler) runBookingEffectPass(ctx context.Context, queue bookingEffectQueue, workerID string) {
	effects, err := queue.ClaimBookingEffects(ctx, workerID, bookingEffectBatch, bookingEffectLease)
	if err != nil {
		slog.Warn("calendly: booking effect claim failed", "error", err)
		return
	}
	for _, effect := range effects {
		if err := queue.RenewBookingEffect(ctx, effect.ID, workerID, bookingEffectLease); err != nil {
			// Not ours any more (or the renewal itself failed): whoever holds the
			// row now delivers it, and an unrenewed row is reclaimed after expiry.
			slog.Warn("calendly: booking effect lease not renewed, skipping", "effectId", effect.ID, "error", err)
			continue
		}
		dispatchCtx, cancel := context.WithTimeout(ctx, bookingEffectDispatchTimeout)
		err := h.dispatchBookingEffect(dispatchCtx, effect)
		cancel()
		if err == nil {
			if completeErr := queue.CompleteBookingEffect(ctx, effect.ID, workerID); completeErr != nil {
				slog.Warn("calendly: booking effect completion failed", "effectId", effect.ID, "error", completeErr)
			}
			continue
		}
		if errors.Is(err, mail.ErrDailySendCap) {
			// The cap is a per-UTC-day count, so every retry before midnight is
			// refused too; walking the effect to the dead letter would lose the mail.
			now := time.Now().UTC()
			midnight := now.Truncate(24 * time.Hour).Add(24 * time.Hour)
			if deferErr := queue.DeferBookingEffect(ctx, effect.ID, workerID, midnight.Sub(now), err.Error()); deferErr != nil {
				slog.Warn("calendly: booking effect deferral failed", "effectId", effect.ID, "error", deferErr)
			}
			slog.Warn("calendly: booking effect held for the daily send cap", "effectId", effect.ID, "kind", effect.Kind)
			continue
		}
		deadLetter := effect.Attempts >= bookingEffectMaxAttempts || errors.Is(err, errPermanentDelivery)
		retryAfter := bookingEffectRetry(effect.Attempts)
		if failErr := queue.FailBookingEffect(ctx, effect.ID, workerID, retryAfter, err.Error(), deadLetter); failErr != nil {
			slog.Warn("calendly: booking effect failure update failed", "effectId", effect.ID, "error", failErr)
		}
		if deadLetter {
			slog.Error("calendly: booking effect dead-lettered", "effectId", effect.ID, "kind", effect.Kind, "error", err)
		} else {
			slog.Warn("calendly: booking effect will retry", "effectId", effect.ID, "kind", effect.Kind, "attempt", effect.Attempts, "error", err)
		}
	}
}

func bookingEffectRetry(attempt int) time.Duration {
	if attempt < 1 {
		attempt = 1
	}
	delay := 5 * time.Second
	for i := 1; i < attempt && delay < 30*time.Minute; i++ {
		delay *= 2
	}
	if delay > 30*time.Minute {
		return 30 * time.Minute
	}
	return delay
}

func (h *Handler) dispatchBookingEffect(ctx context.Context, effect bookingEffect) error {
	if effect.PayloadError != "" {
		return errors.New("calendly: invalid booking effect payload: " + effect.PayloadError)
	}
	bk := effect.Payload.Booking
	et := effect.Payload.EventType
	switch effect.Kind {
	case effectNotifyCreated, effectNotifyCanceled, effectNotifyRescheduled:
		if h.notifier == nil {
			return errors.New("calendly: notifier unavailable")
		}
		if effect.Kind != effectNotifyCanceled {
			stale, err := h.bookingNoticeStale(ctx, bk)
			if err != nil {
				return err
			}
			if stale {
				slog.Info("calendly: dropping stale booking notice", "effectId", effect.ID, "kind", effect.Kind, "bookingId", bk.ID)
				return nil
			}
		}
		kind := NotificationKind(strings.TrimPrefix(effect.Kind, "notify_"))
		ev := NotificationEvent{
			Kind: kind, Booking: bk, EventType: et, Channel: effect.Payload.Channel,
			ManageURL: h.manageURL(bk.ManageToken), IdempotencyKey: fmt.Sprintf("calendly-%d", effect.ID),
		}
		if ev.Channel != channelEmail {
			smsTo, err := h.verifiedSMSTo(ctx, bk)
			if err != nil {
				return err
			}
			ev.SMSTo = smsTo
		}
		if et.OwnerProfileID != "" && h.profiles != nil {
			p, err := h.profiles.ProfileByID(ctx, et.OwnerProfileID)
			if err != nil {
				return err
			}
			if p != nil {
				ev.OwnerEmail, ev.OwnerName = p.Email, p.DisplayName
			}
		}
		deliveryCtx, cancel := context.WithTimeout(ctx, 20*time.Second)
		defer cancel()
		err := deliver(deliveryCtx, h.notifier, ev)
		// One change is queued once per channel; the email effect always exists,
		// so it alone announces the change in-app.
		if err == nil && h.events != nil && effect.Payload.Channel != channelSMS {
			action := strings.TrimPrefix(effect.Kind, "notify_")
			payload := domainevents.BookingChangedPayload{
				BookingID:          bk.ID,
				EventTypeID:        bk.EventTypeID,
				Action:             action,
				InterviewSessionID: bk.InterviewSessionID,
			}
			if et.OwnerProfileID != "" {
				domainevents.Publish(h.events, domainevents.BookingChanged, et.OwnerProfileID, payload)
			}
			if bk.BookerProfileID != "" && bk.BookerProfileID != et.OwnerProfileID {
				domainevents.Publish(h.events, domainevents.BookingChanged, bk.BookerProfileID, payload)
			}
		}
		return err
	case effectCreateInterview:
		if bk.InterviewSessionID != "" {
			return nil
		}
		current, err := h.repo.GetBooking(ctx, bk.ID, bk.OwnerProfileID)
		if err != nil {
			return err
		}
		if current == nil {
			return errors.New("calendly: booking missing during interview provisioning")
		}
		if current.Status != "confirmed" || current.InterviewSessionID != "" {
			return nil
		}
		creator, ok := h.interviews.(idempotentInterviewCreator)
		if !ok {
			return errors.New("calendly: idempotent interview provisioner unavailable")
		}
		sessionID, err := creator.CreateInterviewSessionForBooking(ctx, bk.ID, et.OwnerProfileID, interviewTitle(bk, et))
		if err != nil {
			return err
		}
		if sessionID == "" {
			return errors.New("calendly: interview provisioner returned an empty session id")
		}
		linker, ok := h.repo.(provisionedInterviewLinker)
		if !ok {
			return errors.New("calendly: interview link unavailable")
		}
		status, linked, err := linker.LinkProvisionedBookingInterview(ctx, bk.ID, et.OwnerProfileID, sessionID)
		if err != nil {
			return err
		}
		if !linked {
			after, err := h.repo.GetBooking(ctx, bk.ID, bk.OwnerProfileID)
			if err != nil {
				return err
			}
			if after != nil && after.InterviewSessionID != "" {
				// The owner linked a board of their own meanwhile; theirs stands.
				return nil
			}
			return errors.New("calendly: booking disappeared before interview link")
		}
		// A cancel that committed after the status check above missed this
		// board (it did not exist yet); the link's row reflects that cancel.
		if status != "confirmed" {
			if ender, ok := h.repo.(bookingInterviewEnder); ok {
				return ender.EndBookingInterview(ctx, bk.ID)
			}
		}
		return nil
	case effectCalendarSync:
		return h.syncBookingToGoogle(ctx, bk.ID, bk.OwnerProfileID)
	default:
		return fmt.Errorf("calendly: unsupported booking effect %q", effect.Kind)
	}
}

// bookingNoticeStale reports whether a queued created/rescheduled notice no
// longer describes the booking: it was canceled or closed, or moved to another
// slot (whose own notice is queued), since it was enqueued. A retry that lands
// after the cancel notice must not tell the invitee the booking stands.
// updated_at is not the version here: linking the interview board bumps it.
func (h *Handler) bookingNoticeStale(ctx context.Context, queued Booking) (bool, error) {
	current, err := h.repo.GetBooking(ctx, queued.ID, queued.OwnerProfileID)
	if err != nil {
		return false, err
	}
	return current == nil || current.Status != "confirmed" ||
		!current.StartsAt.Equal(queued.StartsAt) || !current.EndsAt.Equal(queued.EndsAt), nil
}

var _ bookingEffectWriter = (*Repository)(nil)
var _ bookingEffectQueue = (*Repository)(nil)
var _ bookingInterviewEnder = (*Repository)(nil)
