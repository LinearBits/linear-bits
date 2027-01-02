package calendly

import (
	"context"
	"errors"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/domains/career/calendly/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// ---------------------------------------------------------------------------
// Bookings
// ---------------------------------------------------------------------------

// listBookingsLimit is how many bookings the list endpoint returns.
// ListCalendlyBookingsForOwner fetches one more row (`limit 501`) so an owner
// with exactly this many bookings is not told older ones were left out.
const listBookingsLimit = 500

func (r *Repository) ListBookings(ctx context.Context, ownerID string) ([]Booking, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	rows, err := r.q.ListCalendlyBookingsForOwner(ctx, uid)
	if err != nil {
		return nil, err
	}
	out := make([]Booking, len(rows))
	for i, row := range rows {
		out[i] = bkFromList(row)
	}
	return out, nil
}

func (r *Repository) GetBooking(ctx context.Context, id, ownerID string) (*Booking, error) {
	bid, ok := database.ResourceUUID(id)
	if !ok {
		return nil, nil
	}
	oid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	row, err := r.q.GetCalendlyBooking(ctx, sqlcgen.GetCalendlyBookingParams{ID: bid, OwnerID: oid})
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	b := bkFromGet(row)
	return &b, nil
}

func (r *Repository) GetBookingByToken(ctx context.Context, manageToken string) (*Booking, error) {
	if manageToken == "" || !utf8.ValidString(manageToken) || strings.ContainsRune(manageToken, 0) {
		return nil, nil
	}
	row, err := r.q.GetCalendlyBookingByToken(ctx, manageToken)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	b := bkFromGetByToken(row)
	return &b, nil
}

func (r *Repository) ConfirmedBookingsInRange(ctx context.Context, ownerID string, from, to time.Time) ([]Slot, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	rows, err := r.db.Pool().Query(ctx, `
select b.appointment_start, b.appointment_end, coalesce(et.buffer_before_min, 0), coalesce(et.buffer_after_min, 0)
from collab.appointments b
left join collab.calendly_event_types et on et.id = b.event_type_id
where b.owner_profile_id = $1
  and b.event_type_id is not null
  and b.status = 'confirmed'
  and (b.appointment_start - make_interval(mins => coalesce(et.buffer_before_min, 0))) < $2
  and (b.appointment_end + make_interval(mins => coalesce(et.buffer_after_min, 0))) > $3
order by b.appointment_start asc`, uid, tsUTC(to), tsUTC(from))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Slot{}
	for rows.Next() {
		var (
			startsAt, endsAt       pgtype.Timestamptz
			bufBeforeMin, bufAfter int32
		)
		if err := rows.Scan(&startsAt, &endsAt, &bufBeforeMin, &bufAfter); err != nil {
			return nil, err
		}
		out = append(out, Slot{
			StartUTC:      database.PgTimestamptzTime(startsAt),
			EndUTC:        database.PgTimestamptzTime(endsAt),
			BufferBefore:  time.Duration(bufBeforeMin) * time.Minute,
			BufferAfter:   time.Duration(bufAfter) * time.Minute,
			HasOwnBuffers: true,
		})
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return out, nil
}

func countBufferedCalendlyOverlap(
	ctx context.Context,
	tx pgx.Tx,
	ownerUUID pgtype.UUID,
	excludeID *pgtype.UUID,
	candStart, candEnd time.Time,
) (int64, error) {
	var ex any
	if excludeID != nil {
		ex = *excludeID
	}
	var cnt int64
	err := tx.QueryRow(ctx, `
select count(*)
from collab.appointments b
left join collab.calendly_event_types et on et.id = b.event_type_id
where b.owner_profile_id = $1
  and b.event_type_id is not null
  and b.status = 'confirmed'
  and ($2::uuid is null or b.id <> $2::uuid::text)
  and (b.appointment_start - make_interval(mins => coalesce(et.buffer_before_min, 0))) < $4
  and (b.appointment_end + make_interval(mins => coalesce(et.buffer_after_min, 0))) > $3`,
		ownerUUID, ex, tsUTC(candStart), tsUTC(candEnd)).Scan(&cnt)
	return cnt, err
}

// CreateBooking reserves a slot. It serializes concurrent reserves for the same
// owner via a transaction advisory lock and rejects overlaps with ErrSlotTaken.
func (r *Repository) CreateBooking(ctx context.Context, in BookingInput) (*Booking, error) {
	return r.createBooking(ctx, in, nil)
}

func (r *Repository) createBooking(ctx context.Context, in BookingInput, effects *bookingEffects) (*Booking, error) {
	token, err := database.NewSessionToken()
	if err != nil {
		return nil, err
	}
	etID, err := database.ParseUUID(in.EventTypeID)
	if err != nil {
		return nil, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	qtx := r.q.WithTx(tx)
	ownerUUID := optUUID(in.OwnerID)
	if strings.TrimSpace(in.OwnerID) != "" {
		if _, err := tx.Exec(ctx, "select pg_advisory_xact_lock(hashtextextended($1, 0))", "calendly-owner:"+in.OwnerID); err != nil {
			return nil, err
		}
		cnt, err := countBufferedCalendlyOverlap(ctx, tx, ownerUUID, nil, in.GuardStart, in.GuardEnd)
		if err != nil {
			return nil, err
		}
		if cnt > 0 {
			return nil, ErrSlotTaken
		}
	}
	if effects != nil {
		if err := enforceFutureBookingCaps(ctx, tx, in.EventTypeID, in.InviteeEmail, effects.Caps); err != nil {
			return nil, err
		}
		if err := enforceRecipientNotifyCap(ctx, tx, in.InviteeEmail, in.InviteePhone, effects.Caps.NotificationsPerRecipientDay); err != nil {
			return nil, err
		}
	}
	row, err := qtx.CreateCalendlyBooking(ctx, sqlcgen.CreateCalendlyBookingParams{
		EventTypeID:     etID,
		OwnerID:         ownerUUID,
		BookerID:        optUUID(in.BookerID),
		StartsAt:        tsUTC(in.StartsAt),
		EndsAt:          tsUTC(in.EndsAt),
		InviteeName:     in.InviteeName,
		InviteeEmail:    in.InviteeEmail,
		InviteePhone:    in.InviteePhone,
		InviteeNotes:    in.InviteeNotes,
		InviteeTimezone: in.InviteeTimezone,
		ManageToken:     token,
		JobID:           optUUID(in.JobID),
		ApplicationID:   optUUID(in.ApplicationID),
	})
	if err != nil {
		return nil, err
	}
	b := bkFromCreate(row)
	if effects != nil {
		queued := *effects
		if effects.ProvisionInterview && effects.InterviewBoardLimit != nil && r.boardProvisioner != nil {
			sessionID, err := r.boardProvisioner(ctx, tx, b.ID, in.OwnerID,
				interviewTitle(b, effects.EventType), *effects.InterviewBoardLimit)
			if err != nil {
				return nil, err
			}
			_, linked, err := linkProvisionedBookingInterview(ctx, tx, b.ID, in.OwnerID, sessionID)
			if err != nil {
				return nil, err
			}
			if !linked {
				return nil, errors.New("calendly: new booking could not be linked to its board")
			}
			b.InterviewSessionID = sessionID
			queued.ProvisionInterview = false
		}
		if err := enqueueBookingEffects(ctx, tx, b, queued); err != nil {
			return nil, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return &b, nil
}

func (r *Repository) CancelBooking(ctx context.Context, id, ownerID string) (bool, error) {
	bid, ok := database.ResourceUUID(id)
	if !ok {
		return false, nil
	}
	oid, err := database.ParseUUID(ownerID)
	if err != nil {
		return false, err
	}
	n, err := r.q.CancelCalendlyBooking(ctx, sqlcgen.CancelCalendlyBookingParams{ID: bid, OwnerID: oid})
	return n > 0, err
}

func (r *Repository) CancelBookingByToken(ctx context.Context, manageToken string) (bool, error) {
	n, err := r.q.CancelCalendlyBookingByToken(ctx, manageToken)
	return n > 0, err
}

// RescheduleBookingByToken moves a confirmed booking, guarding against overlaps
// with other bookings (excluding itself) under an owner advisory lock.
func (r *Repository) RescheduleBookingByToken(ctx context.Context, manageToken, ownerID, excludeID string, startsAt, endsAt, guardStart, guardEnd time.Time) (*Booking, error) {
	return r.rescheduleBookingByToken(ctx, manageToken, ownerID, excludeID, startsAt, endsAt, guardStart, guardEnd, nil)
}

func (r *Repository) rescheduleBookingByToken(ctx context.Context, manageToken, ownerID, excludeID string, startsAt, endsAt, guardStart, guardEnd time.Time, effects *bookingEffects) (*Booking, error) {
	owner, err := database.ParseUUID(strings.TrimSpace(ownerID))
	if err != nil {
		return nil, err
	}
	bookingID, err := database.ParseUUID(excludeID)
	if err != nil {
		return nil, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	qtx := r.q.WithTx(tx)
	if _, err := tx.Exec(ctx, "select pg_advisory_xact_lock(hashtextextended($1, 0))", "calendly-owner:"+database.PgUUIDString(owner)); err != nil {
		return nil, err
	}
	current, err := qtx.GetCalendlyBookingByToken(ctx, manageToken)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if current.Status != "confirmed" || current.OwnerProfileID != owner || current.ID != database.PgUUIDString(bookingID) {
		return nil, nil
	}
	booking := bkFromGetByToken(current)
	if booking.StartsAt.Equal(startsAt) {
		return &booking, nil
	}
	cnt, err := countBufferedCalendlyOverlap(ctx, tx, owner, &bookingID, guardStart, guardEnd)
	if err != nil {
		return nil, err
	}
	if cnt > 0 {
		return nil, ErrSlotTaken
	}
	if effects != nil && effects.Caps.NotificationsPerRecipientDay > 0 {
		if err := enforceRecipientNotifyCap(ctx, tx, current.InviteeEmail, current.InviteePhone, effects.Caps.NotificationsPerRecipientDay); err != nil {
			return nil, err
		}
	}
	row, err := qtx.RescheduleCalendlyBookingByToken(ctx, sqlcgen.RescheduleCalendlyBookingByTokenParams{
		StartsAt:    tsUTC(startsAt),
		EndsAt:      tsUTC(endsAt),
		ManageToken: manageToken,
	})
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	// Reschedule is an in-place UPDATE (same booking id), so the reminder ledger
	// must be cleared explicitly — otherwise reminders already sent for the old
	// time would suppress the reminders for the new time. Fail the reschedule
	// rather than commit it with reminders permanently suppressed.
	bid, err := database.ParseUUID(row.ID)
	if err != nil {
		return nil, err
	}
	if err := qtx.DeleteCalendlyRemindersForBooking(ctx, bid); err != nil {
		return nil, err
	}
	b := bkFromReschedule(row)
	if effects != nil {
		if err := enqueueBookingEffects(ctx, tx, b, *effects); err != nil {
			return nil, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return &b, nil
}

func (r *Repository) LinkBookingJob(ctx context.Context, id, ownerID, jobID, applicationID string) (*Booking, bool, error) {
	bid, ok := database.ResourceUUID(id)
	if !ok {
		return nil, false, nil
	}
	oid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, false, err
	}
	tag, err := r.db.Pool().Exec(ctx, `
update collab.appointments
set job_id = $1, application_id = $2
where id = $3::uuid::text and owner_profile_id = $4`,
		optUUID(jobID), optUUID(applicationID), bid, oid)
	if err != nil {
		return nil, false, err
	}
	if tag.RowsAffected() == 0 {
		return nil, false, nil
	}
	b, err := r.GetBooking(ctx, id, ownerID)
	return b, b != nil, err
}

func (r *Repository) LinkBookingInterview(ctx context.Context, id, ownerID, interviewSessionID string) (*Booking, bool, error) {
	bid, ok := database.ResourceUUID(id)
	if !ok {
		return nil, false, nil
	}
	oid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, false, err
	}
	tag, err := r.db.Pool().Exec(ctx, `
update collab.appointments
set interview_session_id = $1
where id = $2::uuid::text and owner_profile_id = $3`,
		optUUID(interviewSessionID), bid, oid)
	if err != nil {
		return nil, false, err
	}
	if tag.RowsAffected() == 0 {
		return nil, false, nil
	}
	b, err := r.GetBooking(ctx, id, ownerID)
	return b, b != nil, err
}

// ---------------------------------------------------------------------------
// Reminders + lifecycle + analytics
// ---------------------------------------------------------------------------

// UpcomingBookings returns confirmed bookings (any owner) starting within the
// reminder horizon that still owe an unclaimed, due lead. Bookings whose due
// reminders are already claimed are filtered out in SQL so they cannot fill the
// batch cap; the worker still decides which lead offsets are due.
func (r *Repository) UpcomingBookings(ctx context.Context, horizon time.Time, leads []int) ([]Booking, error) {
	leads32 := make([]int32, len(leads))
	for i, l := range leads {
		leads32[i] = int32(l)
	}
	rows, err := r.q.ListCalendlyUpcomingBookings(ctx, sqlcgen.ListCalendlyUpcomingBookingsParams{
		Horizon: tsUTC(horizon),
		Leads:   leads32,
	})
	if err != nil {
		return nil, err
	}
	out := make([]Booking, len(rows))
	for i, row := range rows {
		out[i] = bkFromUpcoming(row)
	}
	return out, nil
}

// DeliverReminder claims one (booking, lead) reminder and runs deliver while
// the claim row is still uncommitted, committing it only after a successful
// send. A crash or a failed send rolls the claim back, so the reminder stays
// owed instead of being marked sent forever. A second instance skips a claim
// in flight (the try-lock) rather than blocking on its uncommitted row.
func (r *Repository) DeliverReminder(ctx context.Context, bookingID string, leadMin int, deliver func(context.Context) error) (bool, error) {
	bid, err := database.ParseUUID(bookingID)
	if err != nil {
		return false, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return false, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	var locked bool
	key := bookingID + ":reminder:" + strconv.Itoa(leadMin)
	if err := tx.QueryRow(ctx, "select pg_try_advisory_xact_lock(hashtextextended($1, 0))", key).Scan(&locked); err != nil {
		return false, err
	}
	if !locked {
		return false, nil
	}
	n, err := r.q.WithTx(tx).ClaimCalendlyReminder(ctx, sqlcgen.ClaimCalendlyReminderParams{BookingID: bid, LeadMin: int32(leadMin)})
	if err != nil || n == 0 {
		return false, err
	}
	if err := deliver(ctx); err != nil {
		return true, err
	}
	// The send has happened: a commit on the send's own deadline, cancelled by a
	// slow provider, rolled the claim back and the next tick sent it again (an
	// SMS has no provider idempotency to absorb that).
	commitCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
	defer cancel()
	return true, tx.Commit(commitCtx)
}

// ClaimReminder atomically claims one (booking, lead) reminder, returning true
// only for the first claimant.
func (r *Repository) ClaimReminder(ctx context.Context, bookingID string, leadMin int) (bool, error) {
	bid, err := database.ParseUUID(bookingID)
	if err != nil {
		return false, err
	}
	n, err := r.q.ClaimCalendlyReminder(ctx, sqlcgen.ClaimCalendlyReminderParams{BookingID: bid, LeadMin: int32(leadMin)})
	return n > 0, err
}

// ClaimedReminderLeads reads the claim ledger for a batch of bookings in one
// query (served by the (booking_id, lead_min) primary key).
func (r *Repository) ClaimedReminderLeads(ctx context.Context, bookingIDs []string) (map[string]map[int]bool, error) {
	out := map[string]map[int]bool{}
	if len(bookingIDs) == 0 {
		return out, nil
	}
	ids := make([]string, 0, len(bookingIDs))
	parsed, err := database.ParseUUIDs(bookingIDs)
	if err != nil {
		return nil, err
	}
	for _, u := range parsed {
		ids = append(ids, database.PgUUIDString(u))
	}
	rows, err := r.db.Pool().Query(ctx, `
select booking_id::text, lead_min from collab.calendly_booking_reminders
where booking_id = any($1::text[])`, ids)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var lead int32
		if err := rows.Scan(&id, &lead); err != nil {
			return nil, err
		}
		if out[id] == nil {
			out[id] = map[int]bool{}
		}
		out[id][int(lead)] = true
	}
	return out, rows.Err()
}

// UpdateBookingStatus applies an owner-driven lifecycle transition (completed / no_show).
func (r *Repository) UpdateBookingStatus(ctx context.Context, id, ownerID, status string) (bool, error) {
	bid, ok := database.ResourceUUID(id)
	if !ok {
		return false, nil
	}
	oid, err := database.ParseUUID(ownerID)
	if err != nil {
		return false, err
	}
	n, err := r.q.SetCalendlyBookingStatus(ctx, sqlcgen.SetCalendlyBookingStatusParams{Status: status, ID: bid, OwnerID: oid})
	return n > 0, err
}

// BookingStats returns aggregate booking counts for the owner.
func (r *Repository) BookingStats(ctx context.Context, ownerID string) (*Stats, error) {
	oid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	row, err := r.q.CalendlyBookingStats(ctx, oid)
	if err != nil {
		return nil, err
	}
	return &Stats{
		Total:     int(row.Total),
		Confirmed: int(row.Confirmed),
		Canceled:  int(row.Canceled),
		Completed: int(row.Completed),
		NoShow:    int(row.NoShow),
		Upcoming:  int(row.Upcoming),
		Last30:    int(row.Last30),
	}, nil
}

// BookingsDaily returns per-day non-canceled booking counts for the trend
// chart, with days taken in the IANA zone tz.
func (r *Repository) BookingsDaily(ctx context.Context, ownerID, tz string) ([]DayCount, error) {
	oid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	rows, err := r.q.CalendlyBookingsDaily(ctx, sqlcgen.CalendlyBookingsDailyParams{OwnerID: oid, Tz: tz})
	if err != nil {
		return nil, err
	}
	out := make([]DayCount, len(rows))
	for i, row := range rows {
		out[i] = DayCount{Day: database.PgDateString(row.Day), Count: int(row.Count)}
	}
	return out, nil
}
