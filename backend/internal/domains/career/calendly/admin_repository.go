package calendly

import (
	"context"
	"encoding/json"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/domains/career/calendly/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

var _ adminSchedulingStore = (*Repository)(nil)

const adminBookingSelect = `
select b.id::text, b.event_type_id::text, et.title,
       coalesce(b.owner_profile_id::text, ''), '', '',
       b.appointment_start, b.appointment_end, b.invitee_name, b.invitee_email, b.invitee_timezone,
       b.status, coalesce(b.interview_session_id::text, ''), b.created_at, b.updated_at
from collab.appointments b
join collab.calendly_event_types et on et.id = b.event_type_id`

const adminEventTypeSelect = `
select et.id::text, coalesce(et.owner_profile_id::text, ''),
       '', '',
       et.link_enabled, et.status, et.title, et.description, et.duration_minutes,
       et.buffer_before_min, et.buffer_after_min, et.min_notice_min, et.max_advance_days,
       et.timezone, et.location, et.color, et.kind, et.created_at, et.updated_at
from collab.calendly_event_types et`

type rowScanner interface{ Scan(...any) error }

func scanAdminBooking(row rowScanner) (AdminBooking, error) {
	var b AdminBooking
	err := row.Scan(
		&b.ID, &b.EventTypeID, &b.EventTitle, &b.OwnerProfileID, &b.OwnerName, &b.OwnerEmail,
		&b.StartsAt, &b.EndsAt, &b.InviteeName, &b.InviteeEmail, &b.InviteeTimezone,
		&b.Status, &b.InterviewSessionID, &b.CreatedAt, &b.UpdatedAt,
	)
	return b, err
}

func scanAdminEventType(row rowScanner) (AdminEventType, error) {
	var et AdminEventType
	err := row.Scan(
		&et.ID, &et.OwnerProfileID, &et.OwnerName, &et.OwnerEmail, &et.LinkEnabled,
		&et.Status, &et.Title, &et.Description, &et.DurationMinutes, &et.BufferBeforeMin,
		&et.BufferAfterMin, &et.MinNoticeMin, &et.MaxAdvanceDays, &et.Timezone,
		&et.Location, &et.Color, &et.Kind, &et.CreatedAt, &et.UpdatedAt,
	)
	return et, err
}

// adminLikeEscaper makes the console search literal: an email's "_" or a "%"
// in a title is a character to find, not a wildcard. Backslash is ILIKE's
// default escape character.
var adminLikeEscaper = strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`)

func addAdminFilter(where *[]string, args *[]any, sql string, value any) {
	*args = append(*args, value)
	sql = strings.ReplaceAll(sql, "%d", strconv.Itoa(len(*args)))
	*where = append(*where, strings.ReplaceAll(sql, "%%", "%"))
}

func (r *Repository) ListAdminBookings(ctx context.Context, filter AdminBookingFilter) ([]AdminBooking, int, error) {
	where := []string{"true"}
	args := make([]any, 0, 8)
	if q := adminLikeEscaper.Replace(strings.TrimSpace(filter.Query)); q != "" {
		ownerIDs, err := r.searchProfileIDs(ctx, r.db.Pool(), q)
		if err != nil {
			return nil, 0, err
		}
		if len(ownerIDs) > 0 {
			addAdminFilter(&where, &args, "(b.invitee_name ilike '%%' || $%d || '%%' or b.invitee_email ilike '%%' || $%d || '%%' or et.title ilike '%%' || $%d || '%%' or b.owner_profile_id = any($%d::uuid[]))", q)
			args = append(args, ownerIDs)
			where[len(where)-1] = strings.Replace(where[len(where)-1], "$"+strconv.Itoa(len(args)-1)+"::uuid[]", "$"+strconv.Itoa(len(args))+"::uuid[]", 1)
		} else {
			addAdminFilter(&where, &args, "(b.invitee_name ilike '%%' || $%d || '%%' or b.invitee_email ilike '%%' || $%d || '%%' or et.title ilike '%%' || $%d || '%%')", q)
		}
	}
	if filter.Status != "" {
		addAdminFilter(&where, &args, "b.status = $%d", filter.Status)
	}
	if filter.OwnerProfileID != "" {
		addAdminFilter(&where, &args, "b.owner_profile_id = $%d::uuid", filter.OwnerProfileID)
	}
	if filter.EventTypeID != "" {
		addAdminFilter(&where, &args, "b.event_type_id = $%d::uuid", filter.EventTypeID)
	}
	if filter.From != nil {
		addAdminFilter(&where, &args, "b.appointment_start >= $%d", *filter.From)
	}
	if filter.To != nil {
		addAdminFilter(&where, &args, "b.appointment_start < $%d", *filter.To)
	}
	whereSQL := strings.Join(where, " and ")
	var total int
	countSQL := `select count(*) from collab.appointments b join collab.calendly_event_types et on et.id=b.event_type_id where ` + whereSQL
	if err := r.db.Pool().QueryRow(ctx, countSQL, args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	listArgs := append(append([]any{}, args...), filter.Offset, filter.Limit)
	query := adminBookingSelect + " where " + whereSQL + fmt.Sprintf(" order by b.appointment_start desc, b.id desc offset $%d limit $%d", len(args)+1, len(args)+2)
	rows, err := r.db.Pool().Query(ctx, query, listArgs...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	out := make([]AdminBooking, 0, filter.Limit)
	for rows.Next() {
		b, err := scanAdminBooking(rows)
		if err != nil {
			return nil, 0, err
		}
		out = append(out, b)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}
	if err := r.hydrateAdminBookings(ctx, r.db.Pool(), out); err != nil {
		return nil, 0, err
	}
	return out, total, nil
}

func (r *Repository) GetAdminBooking(ctx context.Context, id string) (*AdminBooking, error) {
	if _, ok := database.ResourceUUID(id); !ok {
		return nil, nil
	}
	b, err := scanAdminBooking(r.db.Pool().QueryRow(ctx, adminBookingSelect+" where b.id = $1::uuid::text", id))
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	slice := []AdminBooking{b}
	if err := r.hydrateAdminBookings(ctx, r.db.Pool(), slice); err != nil {
		return nil, err
	}
	b = slice[0]
	return &b, nil
}

func (r *Repository) ListAdminEventTypes(ctx context.Context, filter AdminEventTypeFilter) ([]AdminEventType, int, error) {
	where := []string{"true"}
	args := make([]any, 0, 4)
	if q := adminLikeEscaper.Replace(strings.TrimSpace(filter.Query)); q != "" {
		ownerIDs, err := r.searchProfileIDs(ctx, r.db.Pool(), q)
		if err != nil {
			return nil, 0, err
		}
		if len(ownerIDs) > 0 {
			addAdminFilter(&where, &args, "(et.title ilike '%%' || $%d || '%%' or et.description ilike '%%' || $%d || '%%' or et.owner_profile_id = any($%d::uuid[]))", q)
			args = append(args, ownerIDs)
			where[len(where)-1] = strings.Replace(where[len(where)-1], "$"+strconv.Itoa(len(args)-1)+"::uuid[]", "$"+strconv.Itoa(len(args))+"::uuid[]", 1)
		} else {
			addAdminFilter(&where, &args, "(et.title ilike '%%' || $%d || '%%' or et.description ilike '%%' || $%d || '%%')", q)
		}
	}
	if filter.Status != "" {
		addAdminFilter(&where, &args, "et.status = $%d", filter.Status)
	}
	if filter.OwnerProfileID != "" {
		addAdminFilter(&where, &args, "et.owner_profile_id = $%d::uuid", filter.OwnerProfileID)
	}
	whereSQL := strings.Join(where, " and ")
	var total int
	countSQL := `select count(*) from collab.calendly_event_types et where ` + whereSQL
	if err := r.db.Pool().QueryRow(ctx, countSQL, args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	listArgs := append(append([]any{}, args...), filter.Offset, filter.Limit)
	query := adminEventTypeSelect + " where " + whereSQL + fmt.Sprintf(" order by et.updated_at desc, et.id desc offset $%d limit $%d", len(args)+1, len(args)+2)
	rows, err := r.db.Pool().Query(ctx, query, listArgs...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	out := make([]AdminEventType, 0, filter.Limit)
	for rows.Next() {
		et, err := scanAdminEventType(rows)
		if err != nil {
			return nil, 0, err
		}
		out = append(out, et)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}
	if err := r.hydrateAdminEventTypes(ctx, r.db.Pool(), out); err != nil {
		return nil, 0, err
	}
	return out, total, nil
}

func (r *Repository) AdminCreateEventType(ctx context.Context, actor *identitykit.Profile, meta audit.RequestMeta, ownerID string, in EventTypeInput, linkEnabled *bool, status *string, reason string) (*AdminEventType, error) {
	ownerUUID, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, errAdminNotFound
	}
	token, err := database.NewSessionToken()
	if err != nil {
		return nil, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	ownerExists, err := r.profileExists(ctx, tx, ownerUUID)
	if err != nil {
		return nil, err
	}
	if !ownerExists {
		return nil, errAdminNotFound
	}
	row, err := r.q.WithTx(tx).CreateCalendlyEventType(ctx, sqlcgen.CreateCalendlyEventTypeParams{
		OwnerID: ownerUUID, PublicToken: token, Title: in.Title, Description: in.Description,
		DurationMinutes: int32(in.DurationMinutes), BufferBeforeMin: int32(in.BufferBeforeMin),
		BufferAfterMin: int32(in.BufferAfterMin), MinNoticeMin: int32(in.MinNoticeMin),
		MaxAdvanceDays: int32(in.MaxAdvanceDays), Timezone: in.Timezone, Location: in.Location,
		Color: in.Color, Kind: in.Kind, JobID: optUUID(in.JobID), ApplicationID: optUUID(in.ApplicationID),
		JobTitle: in.JobTitle, JobCompany: in.JobCompany,
	})
	if err != nil {
		return nil, err
	}
	if linkEnabled != nil || status != nil {
		_, err = r.q.WithTx(tx).UpdateCalendlyEventType(ctx, sqlcgen.UpdateCalendlyEventTypeParams{
			LinkEnabled: nBool(linkEnabled), Status: nText(status), ID: optUUID(row.ID), OwnerID: ownerUUID,
		})
		if err != nil {
			return nil, err
		}
	}
	et, err := r.adminEventTypeForID(ctx, tx, row.ID, false)
	if err != nil {
		return nil, err
	}
	if err := queueAvailabilitySync(ctx, tx, ownerID); err != nil {
		return nil, err
	}
	after, _ := json.Marshal(et)
	if err := audit.InsertWithMeta(ctx, tx, actor, meta, "create", "scheduling_event_type", et.ID, "Created event type: "+reason, nil, after); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return et, nil
}

func (r *Repository) AdminUpdateEventType(ctx context.Context, actor *identitykit.Profile, meta audit.RequestMeta, id string, patch EventTypePatch, reason string) (*AdminEventType, error) {
	if _, ok := database.ResourceUUID(id); !ok {
		return nil, errAdminNotFound
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	before, err := r.adminEventTypeForID(ctx, tx, id, true)
	if database.IsNoRows(err) {
		return nil, errAdminNotFound
	}
	if err != nil {
		return nil, err
	}
	if before.OwnerProfileID == "" {
		return nil, errAdminConflict
	}
	ownerUUID, err := database.ParseUUID(before.OwnerProfileID)
	if err != nil {
		return nil, err
	}
	_, err = r.q.WithTx(tx).UpdateCalendlyEventType(ctx, sqlcgen.UpdateCalendlyEventTypeParams{
		Title: nText(patch.Title), Description: nText(patch.Description), DurationMinutes: nInt(patch.DurationMinutes),
		BufferBeforeMin: nInt(patch.BufferBeforeMin), BufferAfterMin: nInt(patch.BufferAfterMin),
		MinNoticeMin: nInt(patch.MinNoticeMin), MaxAdvanceDays: nInt(patch.MaxAdvanceDays),
		Timezone: nText(patch.Timezone), Location: nText(patch.Location), Color: nText(patch.Color),
		Kind: nText(patch.Kind), LinkEnabled: nBool(patch.LinkEnabled), Status: nText(patch.Status),
		ID: optUUID(id), OwnerID: ownerUUID,
	})
	if database.IsNoRows(err) {
		return nil, errAdminNotFound
	}
	if err != nil {
		return nil, err
	}
	after, err := r.adminEventTypeForID(ctx, tx, id, false)
	if err != nil {
		return nil, err
	}
	if err := queueEventTypeCalendarSync(ctx, tx, before.OwnerProfileID, after.ID, after.UpdatedAt, patch); err != nil {
		return nil, err
	}
	beforeJSON, _ := json.Marshal(before)
	afterJSON, _ := json.Marshal(after)
	if err := audit.InsertWithMeta(ctx, tx, actor, meta, "update", "scheduling_event_type", id, "Updated event type: "+reason, beforeJSON, afterJSON); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return after, nil
}

func (r *Repository) adminEventTypeForID(ctx context.Context, tx pgx.Tx, id string, lock bool) (*AdminEventType, error) {
	query := adminEventTypeSelect + " where et.id = $1::uuid"
	if lock {
		query += " for update of et"
	}
	et, err := scanAdminEventType(tx.QueryRow(ctx, query, id))
	if err != nil {
		return nil, err
	}
	slice := []AdminEventType{et}
	if err := r.hydrateAdminEventTypes(ctx, tx, slice); err != nil {
		return nil, err
	}
	et = slice[0]
	return &et, nil
}

func (r *Repository) adminBookingForID(ctx context.Context, tx pgx.Tx, id string, lock bool) (*AdminBooking, error) {
	query := adminBookingSelect + " where b.id = $1::uuid::text"
	if lock {
		query += " for update of b"
	}
	b, err := scanAdminBooking(tx.QueryRow(ctx, query, id))
	if err != nil {
		return nil, err
	}
	slice := []AdminBooking{b}
	if err := r.hydrateAdminBookings(ctx, tx, slice); err != nil {
		return nil, err
	}
	b = slice[0]
	return &b, nil
}

func (r *Repository) beginAdminBookingMutation(ctx context.Context, id string) (pgx.Tx, *AdminBooking, error) {
	if _, ok := database.ResourceUUID(id); !ok {
		return nil, nil, errAdminNotFound
	}
	probe, err := r.GetAdminBooking(ctx, id)
	if err != nil {
		return nil, nil, err
	}
	if probe == nil {
		return nil, nil, errAdminNotFound
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, nil, err
	}
	if _, err := tx.Exec(ctx, "select pg_advisory_xact_lock(hashtextextended($1, 0))", probe.OwnerProfileID); err != nil {
		_ = tx.Rollback(ctx)
		return nil, nil, err
	}
	before, err := r.adminBookingForID(ctx, tx, id, true)
	if database.IsNoRows(err) {
		_ = tx.Rollback(ctx)
		return nil, nil, errAdminNotFound
	}
	if err != nil {
		_ = tx.Rollback(ctx)
		return nil, nil, err
	}
	return tx, before, nil
}

func (r *Repository) scanAdminBookingReturning(ctx context.Context, tx pgx.Tx, id string) (*AdminBooking, error) {
	return r.adminBookingForID(ctx, tx, id, false)
}

func (r *Repository) AdminCancelBooking(ctx context.Context, actor *identitykit.Profile, meta audit.RequestMeta, id, reason string) (*AdminBooking, error) {
	return r.adminCancelBooking(ctx, actor, meta, id, reason, nil)
}

func (r *Repository) AdminCancelBookingWithEffects(ctx context.Context, actor *identitykit.Profile, meta audit.RequestMeta, id, reason string, effects bookingEffects) (*AdminBooking, error) {
	return r.adminCancelBooking(ctx, actor, meta, id, reason, &effects)
}

func (r *Repository) adminCancelBooking(ctx context.Context, actor *identitykit.Profile, meta audit.RequestMeta, id, reason string, effects *bookingEffects) (*AdminBooking, error) {
	tx, before, err := r.beginAdminBookingMutation(ctx, id)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	// As on the owner and manage routes, a meeting that already ended is not
	// canceled: the invitee would be mailed a cancellation for the past.
	if before.Status != "confirmed" || !before.EndsAt.After(time.Now()) {
		return nil, errAdminConflict
	}
	tag, err := tx.Exec(ctx, "update collab.appointments set status='canceled',cancelled_at=now(),updated_at=now() where id=$1::uuid::text and status='confirmed' and appointment_end > now()", id)
	if err != nil {
		return nil, err
	}
	if tag.RowsAffected() != 1 {
		return nil, errAdminConflict
	}
	after, err := r.scanAdminBookingReturning(ctx, tx, id)
	if err != nil {
		return nil, err
	}
	if err := insertSchedulingAudit(ctx, tx, actor, meta, "cancel", id, "Canceled booking: "+reason, before, after); err != nil {
		return nil, err
	}
	ended, err := r.endBookingInterviewTx(ctx, tx, id)
	if err != nil {
		return nil, err
	}
	if effects != nil {
		var bk Booking
		if strings.TrimSpace(after.OwnerProfileID) != "" {
			bid, _ := database.ParseUUID(id)
			oid, err := database.ParseUUID(after.OwnerProfileID)
			if err != nil {
				return nil, err
			}
			row, err := r.q.WithTx(tx).GetCalendlyBooking(ctx, sqlcgen.GetCalendlyBookingParams{ID: bid, OwnerID: oid})
			if err != nil {
				return nil, err
			}
			bk = bkFromGet(row)
		} else {
			bk = Booking{
				ID:                 after.ID,
				EventTypeID:        after.EventTypeID,
				OwnerProfileID:     "",
				StartsAt:           after.StartsAt,
				EndsAt:             after.EndsAt,
				InviteeName:        after.InviteeName,
				InviteeEmail:       after.InviteeEmail,
				InviteeTimezone:    after.InviteeTimezone,
				Status:             after.Status,
				InterviewSessionID: after.InterviewSessionID,
				CreatedAt:          after.CreatedAt,
				UpdatedAt:          after.UpdatedAt,
			}
		}
		if err := enqueueBookingEffects(ctx, tx, bk, *effects); err != nil {
			return nil, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	r.notifyEndedInterviews(ctx, ended)
	return after, nil
}

func (r *Repository) AdminSetBookingStatus(ctx context.Context, actor *identitykit.Profile, meta audit.RequestMeta, id, status, reason string) (*AdminBooking, error) {
	tx, before, err := r.beginAdminBookingMutation(ctx, id)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if before.Status != "confirmed" || (status != "completed" && status != "no_show") {
		return nil, errAdminConflict
	}
	// Terminal bookkeeping is for a meeting that already happened, as on the
	// owner route: closing a future booking frees its slot and silences its
	// reminders without telling the invitee.
	if before.EndsAt.After(time.Now()) {
		return nil, errAdminConflict
	}
	tag, err := tx.Exec(ctx, "update collab.appointments set status=$1,updated_at=now() where id=$2::uuid::text and status='confirmed' and appointment_end <= now()", status, id)
	if err != nil {
		return nil, err
	}
	if tag.RowsAffected() != 1 {
		return nil, errAdminConflict
	}
	after, err := r.scanAdminBookingReturning(ctx, tx, id)
	if err != nil {
		return nil, err
	}
	if err := insertSchedulingAudit(ctx, tx, actor, meta, "status_change", id, "Marked booking "+status+": "+reason, before, after); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return after, nil
}

func (r *Repository) AdminRescheduleBooking(ctx context.Context, actor *identitykit.Profile, meta audit.RequestMeta, id string, startsAt, endsAt, guardStart, guardEnd time.Time, reason string) (*AdminBooking, error) {
	return r.adminRescheduleBooking(ctx, actor, meta, id, startsAt, endsAt, guardStart, guardEnd, reason, nil)
}

func (r *Repository) AdminRescheduleBookingWithEffects(ctx context.Context, actor *identitykit.Profile, meta audit.RequestMeta, id string, startsAt, endsAt, guardStart, guardEnd time.Time, reason string, effects bookingEffects) (*AdminBooking, error) {
	return r.adminRescheduleBooking(ctx, actor, meta, id, startsAt, endsAt, guardStart, guardEnd, reason, &effects)
}

func (r *Repository) adminRescheduleBooking(ctx context.Context, actor *identitykit.Profile, meta audit.RequestMeta, id string, startsAt, endsAt, guardStart, guardEnd time.Time, reason string, effects *bookingEffects) (*AdminBooking, error) {
	tx, before, err := r.beginAdminBookingMutation(ctx, id)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if before.Status != "confirmed" || !before.EndsAt.After(time.Now()) {
		return nil, errAdminConflict
	}
	ownerUUID, err := database.ParseUUID(before.OwnerProfileID)
	if err != nil {
		return nil, errAdminConflict
	}
	bid, _ := database.ParseUUID(id)
	count, err := countBufferedCalendlyOverlap(ctx, tx, ownerUUID, &bid, guardStart, guardEnd)
	if err != nil {
		return nil, err
	}
	if count > 0 {
		return nil, ErrSlotTaken
	}
	tag, err := tx.Exec(ctx, "update collab.appointments set appointment_start=$1,appointment_end=$2,updated_at=now() where id=$3::uuid::text and status='confirmed' and appointment_end > now()", startsAt, endsAt, id)
	if err != nil {
		return nil, err
	}
	if tag.RowsAffected() != 1 {
		return nil, errAdminConflict
	}
	if err := r.q.WithTx(tx).DeleteCalendlyRemindersForBooking(ctx, bid); err != nil {
		return nil, err
	}
	after, err := r.scanAdminBookingReturning(ctx, tx, id)
	if err != nil {
		return nil, err
	}
	if err := insertSchedulingAudit(ctx, tx, actor, meta, "reschedule", id, "Rescheduled booking: "+reason, before, after); err != nil {
		return nil, err
	}
	if effects != nil {
		oid, err := database.ParseUUID(after.OwnerProfileID)
		if err != nil {
			return nil, err
		}
		row, err := r.q.WithTx(tx).GetCalendlyBooking(ctx, sqlcgen.GetCalendlyBookingParams{ID: bid, OwnerID: oid})
		if err != nil {
			return nil, err
		}
		if err := enqueueBookingEffects(ctx, tx, bkFromGet(row), *effects); err != nil {
			return nil, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return after, nil
}

func insertSchedulingAudit(ctx context.Context, tx pgx.Tx, actor *identitykit.Profile, meta audit.RequestMeta, action, id, summary string, before, after *AdminBooking) error {
	beforeJSON, _ := json.Marshal(before)
	afterJSON, _ := json.Marshal(after)
	return audit.InsertWithMeta(ctx, tx, actor, meta, action, "scheduling_booking", id, summary, beforeJSON, afterJSON)
}
