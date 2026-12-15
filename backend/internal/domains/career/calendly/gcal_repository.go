package calendly

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
)

// googleCalendarConnection is an owner's stored Google Calendar grant and the
// choices they made for it. CredentialsEnc never leaves the server.
type googleCalendarConnection struct {
	ProfileID           string
	AccountEmail        string
	CredentialsEnc      []byte
	Scopes              []string
	Status              string
	CheckConflicts      bool
	ConflictCalendarIDs []string
	AddBookings         bool
	WriteCalendarID     string
	LastError           string
	ConnectedAt         time.Time
	UpdatedAt           time.Time
}

type googleCalendarOAuthState struct {
	ProfileID   string
	VerifierEnc []byte
	ReturnTo    string
	ExpiresAt   time.Time
}

type bookingCalendarEvent struct {
	BookingID    string
	AccountEmail string
	CalendarID   string
	EventID      string
}

type googleCalendarSettingsPatch struct {
	CheckConflicts      *bool
	ConflictCalendarIDs *[]string
	AddBookings         *bool
	WriteCalendarID     *string
}

// googleCalendarStore is the persistence the Google Calendar connector needs.
// *Repository implements it; handlers type-assert so test stores stay small.
type googleCalendarStore interface {
	GoogleCalendarConnection(ctx context.Context, profileID string) (*googleCalendarConnection, error)
	SaveGoogleCalendarConnection(ctx context.Context, conn googleCalendarConnection) error
	UpdateGoogleCalendarCredential(ctx context.Context, profileID string, previous, next []byte) error
	MarkGoogleCalendarReauth(ctx context.Context, profileID, message string) error
	UpdateGoogleCalendarSettings(ctx context.Context, profileID string, patch googleCalendarSettingsPatch) (*googleCalendarConnection, error)
	DeleteGoogleCalendarConnection(ctx context.Context, profileID string) (*googleCalendarConnection, error)
	SaveGoogleCalendarOAuthState(ctx context.Context, stateHash []byte, state googleCalendarOAuthState) error
	ConsumeGoogleCalendarOAuthState(ctx context.Context, stateHash []byte) (*googleCalendarOAuthState, error)
	BookingCalendarEvent(ctx context.Context, bookingID string) (*bookingCalendarEvent, error)
	SaveBookingCalendarEvent(ctx context.Context, ev bookingCalendarEvent) error
	DeleteBookingCalendarEvent(ctx context.Context, bookingID string) error
	EnqueueUpcomingCalendarSync(ctx context.Context, profileID string, connectedAt time.Time) (int64, error)
}

var _ googleCalendarStore = (*Repository)(nil)

const googleCalendarConnectionColumns = `profile_id::text, account_email, credentials_enc, scopes, status,
  check_conflicts, conflict_calendar_ids, add_bookings, write_calendar_id, coalesce(last_error, ''),
  connected_at, updated_at`

func scanGoogleCalendarConnection(row pgx.Row) (*googleCalendarConnection, error) {
	var c googleCalendarConnection
	err := row.Scan(&c.ProfileID, &c.AccountEmail, &c.CredentialsEnc, &c.Scopes, &c.Status,
		&c.CheckConflicts, &c.ConflictCalendarIDs, &c.AddBookings, &c.WriteCalendarID, &c.LastError,
		&c.ConnectedAt, &c.UpdatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &c, nil
}

func (r *Repository) GoogleCalendarConnection(ctx context.Context, profileID string) (*googleCalendarConnection, error) {
	return scanGoogleCalendarConnection(r.db.Pool().QueryRow(ctx, `
select `+googleCalendarConnectionColumns+`
from crm_ops.calendly_calendar_connections where profile_id = $1::uuid`, profileID))
}

// SaveGoogleCalendarConnection stores a fresh grant. Reconnecting the same
// Google account keeps the owner's calendar choices; a different account
// starts from the defaults, since its calendar ids mean nothing here.
func (r *Repository) SaveGoogleCalendarConnection(ctx context.Context, c googleCalendarConnection) error {
	_, err := r.db.Pool().Exec(ctx, `
insert into crm_ops.calendly_calendar_connections
  (profile_id, account_email, credentials_enc, scopes, status, last_error, connected_at, updated_at)
values ($1::uuid, $2, $3, $4, 'active', null, now(), now())
on conflict (profile_id) do update set
  credentials_enc = excluded.credentials_enc,
  scopes = excluded.scopes,
  status = 'active',
  last_error = null,
  connected_at = now(),
  updated_at = now(),
  check_conflicts = case when calendly_calendar_connections.account_email = excluded.account_email
    then calendly_calendar_connections.check_conflicts else true end,
  conflict_calendar_ids = case when calendly_calendar_connections.account_email = excluded.account_email
    then calendly_calendar_connections.conflict_calendar_ids else '{primary}' end,
  add_bookings = case when calendly_calendar_connections.account_email = excluded.account_email
    then calendly_calendar_connections.add_bookings else true end,
  write_calendar_id = case when calendly_calendar_connections.account_email = excluded.account_email
    then calendly_calendar_connections.write_calendar_id else 'primary' end,
  account_email = excluded.account_email`,
		c.ProfileID, c.AccountEmail, c.CredentialsEnc, c.Scopes)
	return err
}

// UpdateGoogleCalendarCredential swaps in a refreshed token only while the
// row still holds the one it was refreshed from, so a refresh racing a
// reconnect cannot overwrite the newer grant.
func (r *Repository) UpdateGoogleCalendarCredential(ctx context.Context, profileID string, previous, next []byte) error {
	_, err := r.db.Pool().Exec(ctx, `
update crm_ops.calendly_calendar_connections
set credentials_enc = $3, updated_at = now()
where profile_id = $1::uuid and credentials_enc = $2`, profileID, previous, next)
	return err
}

func (r *Repository) MarkGoogleCalendarReauth(ctx context.Context, profileID, message string) error {
	_, err := r.db.Pool().Exec(ctx, `
update crm_ops.calendly_calendar_connections
set status = 'reauth_required', last_error = left($2, 500), updated_at = now()
where profile_id = $1::uuid`, profileID, message)
	return err
}

func (r *Repository) UpdateGoogleCalendarSettings(ctx context.Context, profileID string, p googleCalendarSettingsPatch) (*googleCalendarConnection, error) {
	var conflictIDs []string
	if p.ConflictCalendarIDs != nil {
		conflictIDs = *p.ConflictCalendarIDs
	}
	return scanGoogleCalendarConnection(r.db.Pool().QueryRow(ctx, `
update crm_ops.calendly_calendar_connections set
  check_conflicts = coalesce($2, check_conflicts),
  conflict_calendar_ids = case when $3 then $4::text[] else conflict_calendar_ids end,
  add_bookings = coalesce($5, add_bookings),
  write_calendar_id = coalesce($6, write_calendar_id),
  updated_at = now()
where profile_id = $1::uuid
returning `+googleCalendarConnectionColumns,
		profileID, p.CheckConflicts, p.ConflictCalendarIDs != nil, conflictIDs, p.AddBookings, p.WriteCalendarID))
}

// DeleteGoogleCalendarConnection removes the grant and returns what it held,
// so the caller can revoke the token at Google.
func (r *Repository) DeleteGoogleCalendarConnection(ctx context.Context, profileID string) (*googleCalendarConnection, error) {
	return scanGoogleCalendarConnection(r.db.Pool().QueryRow(ctx, `
delete from crm_ops.calendly_calendar_connections where profile_id = $1::uuid
returning `+googleCalendarConnectionColumns, profileID))
}

func (r *Repository) SaveGoogleCalendarOAuthState(ctx context.Context, stateHash []byte, s googleCalendarOAuthState) error {
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	// A profile holds a handful of live attempts at most; expired ones go here.
	if _, err := tx.Exec(ctx, `
delete from crm_ops.calendly_calendar_oauth_states
where expires_at < now()
   or (profile_id = $1::uuid and state_hash not in (
     select state_hash from crm_ops.calendly_calendar_oauth_states
     where profile_id = $1::uuid order by created_at desc limit 4))`, s.ProfileID); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `
insert into crm_ops.calendly_calendar_oauth_states (state_hash, profile_id, verifier_enc, return_to, expires_at)
values ($1, $2::uuid, $3, $4, $5)`, stateHash, s.ProfileID, s.VerifierEnc, s.ReturnTo, s.ExpiresAt); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// ConsumeGoogleCalendarOAuthState deletes and returns an unexpired state; a
// second callback with the same state finds nothing.
func (r *Repository) ConsumeGoogleCalendarOAuthState(ctx context.Context, stateHash []byte) (*googleCalendarOAuthState, error) {
	var s googleCalendarOAuthState
	err := r.db.Pool().QueryRow(ctx, `
delete from crm_ops.calendly_calendar_oauth_states
where state_hash = $1 and expires_at > now()
returning profile_id::text, verifier_enc, return_to, expires_at`, stateHash).
		Scan(&s.ProfileID, &s.VerifierEnc, &s.ReturnTo, &s.ExpiresAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &s, nil
}

func (r *Repository) BookingCalendarEvent(ctx context.Context, bookingID string) (*bookingCalendarEvent, error) {
	var ev bookingCalendarEvent
	err := r.db.Pool().QueryRow(ctx, `
select booking_id::text, account_email, calendar_id, event_id
from crm_ops.calendly_booking_calendar_events where booking_id = $1::uuid::text`, bookingID).
		Scan(&ev.BookingID, &ev.AccountEmail, &ev.CalendarID, &ev.EventID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &ev, nil
}

func (r *Repository) SaveBookingCalendarEvent(ctx context.Context, ev bookingCalendarEvent) error {
	_, err := r.db.Pool().Exec(ctx, `
insert into crm_ops.calendly_booking_calendar_events (booking_id, account_email, calendar_id, event_id, updated_at)
values ($1::uuid::text, $2, $3, $4, now())
on conflict (booking_id) do update set
  account_email = excluded.account_email, calendar_id = excluded.calendar_id,
  event_id = excluded.event_id, updated_at = now()`,
		ev.BookingID, ev.AccountEmail, ev.CalendarID, ev.EventID)
	return err
}

func (r *Repository) DeleteBookingCalendarEvent(ctx context.Context, bookingID string) error {
	_, err := r.db.Pool().Exec(ctx, `delete from crm_ops.calendly_booking_calendar_events where booking_id = $1::uuid::text`, bookingID)
	return err
}

func (r *Repository) EnqueueUpcomingCalendarSync(ctx context.Context, profileID string, connectedAt time.Time) (int64, error) {
	tag, err := r.db.Pool().Exec(ctx, `
insert into crm_ops.calendly_booking_outbox (tenant_id, booking_id, effect_kind, payload, dedupe_key)
select b.tenant_id, b.id, 'calendar_sync',
       jsonb_build_object('booking', jsonb_build_object('id', b.id::text, 'ownerProfileId', b.owner_profile_id::text)),
       b.id::text || ':calendar_sync:connect:' || $2
from crm_ops.appointments b
where b.owner_profile_id = $1::uuid and b.event_type_id is not null and b.appointment_end > now()
  and (b.status = 'confirmed'
       or exists (select 1 from crm_ops.calendly_booking_calendar_events e where e.booking_id = b.id))
order by b.appointment_start
limit 500
on conflict (dedupe_key) do nothing`, profileID, connectedAt.UTC().Format(time.RFC3339Nano))
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}
