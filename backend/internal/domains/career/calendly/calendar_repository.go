package calendly

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/domains/career/calendly/sqlcgen"
)

const (
	calendarStatusActive = "active"
	calendarStatusReauth = "reauth_required"
)

// calendarConnection is an owner's grant for one provider and the choices they
// made for it. CredentialsEnc never leaves the server.
type calendarConnection struct {
	ProfileID              string
	Provider               string
	AccountEmail           string
	CredentialsEnc         []byte
	Scopes                 []string
	Status                 string
	CheckConflicts         bool
	ConflictCalendarIDs    []string
	AddBookings            bool
	WriteCalendarID        string
	SyncAvailability       bool
	AvailabilityCalendarID string
	AvailabilityPending    bool
	AvailabilitySyncedAt   *time.Time
	LastError              string
	ConnectedAt            time.Time
}

type calendarOAuthState struct {
	ProfileID   string
	Provider    string
	VerifierEnc []byte
	ReturnTo    string
	ExpiresAt   time.Time
}

type calendarLinkKind string

const (
	calendarLinkBooking      calendarLinkKind = "booking"
	calendarLinkAvailability calendarLinkKind = "availability"
)

// calendarLink ties one LinearBits record to its event in a connected calendar.
type calendarLink struct {
	ProfileID    string
	Provider     string
	Kind         calendarLinkKind
	SourceKey    string
	AccountEmail string
	CalendarID   string
	EventID      string
	Fingerprint  string
}

func (l *calendarLink) onAccount(conn *calendarConnection) bool {
	return l != nil && strings.EqualFold(l.AccountEmail, conn.AccountEmail)
}

type calendarSettingsPatch struct {
	CheckConflicts         *bool
	ConflictCalendarIDs    *[]string
	AddBookings            *bool
	WriteCalendarID        *string
	SyncAvailability       *bool
	AvailabilityCalendarID *string
}

// availabilitySync is one claimed availability copy. DueAt and LockedUntil are
// the values the claim saw: finishing clears only that request, so an edit
// made while the sync ran is synced again, and a worker whose lock was taken
// over changes nothing.
type availabilitySync struct {
	Connection  calendarConnection
	DueAt       time.Time
	LockedUntil time.Time
	Attempts    int
}

// calendarStore is the persistence calendar connections need. *Repository
// implements it; handlers type-assert so test stores stay small.
type calendarStore interface {
	CalendarConnections(ctx context.Context, profileID string) ([]calendarConnection, error)
	CalendarConnection(ctx context.Context, profileID, provider string) (*calendarConnection, error)
	SaveCalendarConnection(ctx context.Context, conn calendarConnection) error
	UpdateCalendarCredential(ctx context.Context, profileID, provider string, previous, next []byte) error
	MarkCalendarReauth(ctx context.Context, profileID, provider, message string) error
	UpdateCalendarSettings(ctx context.Context, profileID, provider string, patch calendarSettingsPatch) (*calendarConnection, error)
	DeleteCalendarConnection(ctx context.Context, profileID, provider string) (*calendarConnection, error)

	SaveCalendarOAuthState(ctx context.Context, stateHash []byte, state calendarOAuthState) error
	ConsumeCalendarOAuthState(ctx context.Context, stateHash []byte) (*calendarOAuthState, error)

	CalendarLink(ctx context.Context, profileID, provider string, kind calendarLinkKind, sourceKey string) (*calendarLink, error)
	CalendarLinks(ctx context.Context, profileID, provider string, kind calendarLinkKind) ([]calendarLink, error)
	SaveCalendarLink(ctx context.Context, link calendarLink) error
	DeleteCalendarLink(ctx context.Context, link calendarLink) error

	EnqueueUpcomingCalendarSync(ctx context.Context, profileID string, connectedAt time.Time) (int64, error)
	QueueAvailabilitySync(ctx context.Context, profileID, provider string) error
	ClaimAvailabilitySyncs(ctx context.Context, limit int, lease time.Duration) ([]availabilitySync, error)
	FinishAvailabilitySync(ctx context.Context, sync availabilitySync) error
	// FailAvailabilitySync tries again after retryAfter, or drops the request
	// when retryAfter is zero.
	FailAvailabilitySync(ctx context.Context, sync availabilitySync, retryAfter time.Duration, message string) error
	SchedulingTimezone(ctx context.Context, profileID string) (string, error)
}

var _ calendarStore = (*Repository)(nil)

const calendarConnectionColumns = `c.profile_id::text, c.provider, c.account_email, c.credentials_enc, c.scopes, c.status,
  c.check_conflicts, c.conflict_calendar_ids, c.add_bookings, c.write_calendar_id,
  c.sync_availability, c.availability_calendar_id, c.availability_sync_due_at is not null, c.availability_synced_at,
  coalesce(c.last_error, ''), c.connected_at`

func calendarConnectionFields(c *calendarConnection) []any {
	return []any{&c.ProfileID, &c.Provider, &c.AccountEmail, &c.CredentialsEnc, &c.Scopes, &c.Status,
		&c.CheckConflicts, &c.ConflictCalendarIDs, &c.AddBookings, &c.WriteCalendarID,
		&c.SyncAvailability, &c.AvailabilityCalendarID, &c.AvailabilityPending, &c.AvailabilitySyncedAt,
		&c.LastError, &c.ConnectedAt}
}

func scanCalendarConnection(row pgx.Row) (*calendarConnection, error) {
	var c calendarConnection
	err := row.Scan(calendarConnectionFields(&c)...)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &c, nil
}

func (r *Repository) CalendarConnections(ctx context.Context, profileID string) ([]calendarConnection, error) {
	rows, err := r.db.Pool().Query(ctx, `
select `+calendarConnectionColumns+`
from collab.calendly_calendar_connections c where c.profile_id = $1::uuid order by c.provider`, profileID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (calendarConnection, error) {
		var c calendarConnection
		err := row.Scan(calendarConnectionFields(&c)...)
		return c, err
	})
}

func (r *Repository) CalendarConnection(ctx context.Context, profileID, provider string) (*calendarConnection, error) {
	return scanCalendarConnection(r.db.Pool().QueryRow(ctx, `
select `+calendarConnectionColumns+`
from collab.calendly_calendar_connections c where c.profile_id = $1::uuid and c.provider = $2`, profileID, provider))
}

// SaveCalendarConnection stores a fresh grant and queues the availability
// copy. Reconnecting the same account keeps the owner's choices; a different
// account starts from the defaults, since its calendar ids mean nothing here.
func (r *Repository) SaveCalendarConnection(ctx context.Context, c calendarConnection) error {
	_, err := r.db.Pool().Exec(ctx, `
insert into collab.calendly_calendar_connections as cur
  (profile_id, provider, account_email, credentials_enc, scopes, status, availability_sync_due_at)
values ($1::uuid, $2, $3, $4, $5, 'active', now())
on conflict (profile_id, provider) do update set
  credentials_enc = excluded.credentials_enc,
  scopes = excluded.scopes,
  status = 'active',
  last_error = null,
  connected_at = now(),
  updated_at = now(),
  availability_sync_due_at = now(),
  availability_sync_attempts = 0,
  check_conflicts = (lower(cur.account_email) is distinct from lower(excluded.account_email)) or cur.check_conflicts,
  conflict_calendar_ids = case when lower(cur.account_email) is not distinct from lower(excluded.account_email) then cur.conflict_calendar_ids else '{primary}' end,
  add_bookings = (lower(cur.account_email) is distinct from lower(excluded.account_email)) or cur.add_bookings,
  write_calendar_id = case when lower(cur.account_email) is not distinct from lower(excluded.account_email) then cur.write_calendar_id else 'primary' end,
  sync_availability = (lower(cur.account_email) is distinct from lower(excluded.account_email)) or cur.sync_availability,
  availability_calendar_id = case when lower(cur.account_email) is not distinct from lower(excluded.account_email) then cur.availability_calendar_id else 'primary' end,
  availability_synced_at = case when lower(cur.account_email) is not distinct from lower(excluded.account_email) then cur.availability_synced_at end,
  account_email = excluded.account_email`,
		c.ProfileID, c.Provider, c.AccountEmail, c.CredentialsEnc, c.Scopes)
	return err
}

// UpdateCalendarCredential swaps in a refreshed token only while the row still
// holds the one it was refreshed from, so a refresh racing a reconnect cannot
// overwrite the newer grant.
func (r *Repository) UpdateCalendarCredential(ctx context.Context, profileID, provider string, previous, next []byte) error {
	_, err := r.db.Pool().Exec(ctx, `
update collab.calendly_calendar_connections
set credentials_enc = $4, updated_at = now()
where profile_id = $1::uuid and provider = $2 and credentials_enc = $3`, profileID, provider, previous, next)
	return err
}

func (r *Repository) MarkCalendarReauth(ctx context.Context, profileID, provider, message string) error {
	_, err := r.db.Pool().Exec(ctx, `
update collab.calendly_calendar_connections
set status = 'reauth_required', last_error = left($3, 500), updated_at = now()
where profile_id = $1::uuid and provider = $2`, profileID, provider, message)
	return err
}

func (r *Repository) UpdateCalendarSettings(ctx context.Context, profileID, provider string, p calendarSettingsPatch) (*calendarConnection, error) {
	var conflictIDs []string
	if p.ConflictCalendarIDs != nil {
		conflictIDs = *p.ConflictCalendarIDs
	}
	availabilityChanged := p.SyncAvailability != nil || p.AvailabilityCalendarID != nil
	return scanCalendarConnection(r.db.Pool().QueryRow(ctx, `
update collab.calendly_calendar_connections c set
  check_conflicts = coalesce($3, c.check_conflicts),
  conflict_calendar_ids = case when $4 then $5::text[] else c.conflict_calendar_ids end,
  add_bookings = coalesce($6, c.add_bookings),
  write_calendar_id = coalesce($7, c.write_calendar_id),
  sync_availability = coalesce($8, c.sync_availability),
  availability_calendar_id = coalesce($9, c.availability_calendar_id),
  availability_sync_due_at = case when $10 then now() else c.availability_sync_due_at end,
  availability_sync_attempts = case when $10 then 0 else c.availability_sync_attempts end,
  last_error = case when $10 and c.status = 'active' then null else c.last_error end,
  updated_at = now()
where c.profile_id = $1::uuid and c.provider = $2
returning `+calendarConnectionColumns,
		profileID, provider, p.CheckConflicts, p.ConflictCalendarIDs != nil, conflictIDs, p.AddBookings, p.WriteCalendarID,
		p.SyncAvailability, p.AvailabilityCalendarID, availabilityChanged))
}

// DeleteCalendarConnection removes the grant and returns what it held, so the
// caller can clear its events and revoke the token.
func (r *Repository) DeleteCalendarConnection(ctx context.Context, profileID, provider string) (*calendarConnection, error) {
	return scanCalendarConnection(r.db.Pool().QueryRow(ctx, `
delete from collab.calendly_calendar_connections c where c.profile_id = $1::uuid and c.provider = $2
returning `+calendarConnectionColumns, profileID, provider))
}

func (r *Repository) SaveCalendarOAuthState(ctx context.Context, stateHash []byte, s calendarOAuthState) error {
	return pgx.BeginFunc(ctx, r.db.Pool(), func(tx pgx.Tx) error {
		// A profile holds a handful of live attempts at most; expired ones go here.
		if _, err := tx.Exec(ctx, `
delete from collab.calendly_calendar_oauth_states
where expires_at < now()
   or (profile_id = $1::uuid and state_hash not in (
     select state_hash from collab.calendly_calendar_oauth_states
     where profile_id = $1::uuid order by created_at desc limit 4))`, s.ProfileID); err != nil {
			return err
		}
		_, err := tx.Exec(ctx, `
insert into collab.calendly_calendar_oauth_states (state_hash, profile_id, provider, verifier_enc, return_to, expires_at)
values ($1, $2::uuid, $3, $4, $5, $6)`, stateHash, s.ProfileID, s.Provider, s.VerifierEnc, s.ReturnTo, s.ExpiresAt)
		return err
	})
}

// ConsumeCalendarOAuthState deletes and returns an unexpired state; a second
// callback with the same state finds nothing.
func (r *Repository) ConsumeCalendarOAuthState(ctx context.Context, stateHash []byte) (*calendarOAuthState, error) {
	var s calendarOAuthState
	err := r.db.Pool().QueryRow(ctx, `
delete from collab.calendly_calendar_oauth_states
where state_hash = $1 and expires_at > now()
returning profile_id::text, provider, verifier_enc, return_to, expires_at`, stateHash).
		Scan(&s.ProfileID, &s.Provider, &s.VerifierEnc, &s.ReturnTo, &s.ExpiresAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &s, nil
}

const calendarLinkSelect = `
select profile_id::text, provider, kind, source_key, account_email, calendar_id, event_id, fingerprint
from collab.calendly_calendar_links where profile_id = $1::uuid and provider = $2 and kind = $3`

func scanCalendarLink(row pgx.CollectableRow) (calendarLink, error) {
	var l calendarLink
	err := row.Scan(&l.ProfileID, &l.Provider, &l.Kind, &l.SourceKey, &l.AccountEmail, &l.CalendarID, &l.EventID, &l.Fingerprint)
	return l, err
}

func (r *Repository) CalendarLinks(ctx context.Context, profileID, provider string, kind calendarLinkKind) ([]calendarLink, error) {
	rows, err := r.db.Pool().Query(ctx, calendarLinkSelect+" order by source_key", profileID, provider, kind)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, scanCalendarLink)
}

func (r *Repository) CalendarLink(ctx context.Context, profileID, provider string, kind calendarLinkKind, sourceKey string) (*calendarLink, error) {
	rows, err := r.db.Pool().Query(ctx, calendarLinkSelect+" and source_key = $4", profileID, provider, kind, sourceKey)
	if err != nil {
		return nil, err
	}
	link, err := pgx.CollectExactlyOneRow(rows, scanCalendarLink)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &link, nil
}

func (r *Repository) SaveCalendarLink(ctx context.Context, l calendarLink) error {
	_, err := r.db.Pool().Exec(ctx, `
insert into collab.calendly_calendar_links
  (profile_id, provider, kind, source_key, account_email, calendar_id, event_id, fingerprint, updated_at)
values ($1::uuid, $2, $3, $4, $5, $6, $7, $8, now())
on conflict (profile_id, provider, kind, source_key) do update set
  account_email = excluded.account_email, calendar_id = excluded.calendar_id,
  event_id = excluded.event_id, fingerprint = excluded.fingerprint, updated_at = now()`,
		l.ProfileID, l.Provider, l.Kind, l.SourceKey, l.AccountEmail, l.CalendarID, l.EventID, l.Fingerprint)
	return err
}

func (r *Repository) DeleteCalendarLink(ctx context.Context, l calendarLink) error {
	_, err := r.db.Pool().Exec(ctx, `
delete from collab.calendly_calendar_links
where profile_id = $1::uuid and provider = $2 and kind = $3 and source_key = $4`,
		l.ProfileID, l.Provider, l.Kind, l.SourceKey)
	return err
}

const calendarSyncEnqueueBatch = 500

// EnqueueUpcomingCalendarSync queues all of the owner's upcoming meetings after
// a connect, and canceled ones that still have an event somewhere, using keyset
// pagination so owners with more than 500 bookings are fully synced.
func (r *Repository) EnqueueUpcomingCalendarSync(ctx context.Context, profileID string, connectedAt time.Time) (int64, error) {
	stamp := connectedAt.UTC().Format(time.RFC3339Nano)
	var (
		total       int64
		cursorStart *time.Time
		cursorID    string
	)
	for {
		if err := ctx.Err(); err != nil {
			return total, err
		}
		var (
			pageCount int
			inserted  int64
			nextStart *time.Time
			nextID    *string
		)
		if err := r.db.Pool().QueryRow(ctx, `
with page as (
  select b.id, b.owner_profile_id, b.appointment_start
  from collab.appointments b
  where b.owner_profile_id = $1::uuid and b.event_type_id is not null and b.appointment_end > now()
    and (b.status = 'confirmed'
         or exists (select 1 from collab.calendly_calendar_links l
                    where l.profile_id = b.owner_profile_id and l.kind = 'booking' and l.source_key = b.id))
    and ($3::timestamptz is null or (b.appointment_start, b.id) > ($3::timestamptz, $4::text))
  order by b.appointment_start asc, b.id asc
  limit $5
), ins as (
  insert into collab.calendly_booking_outbox (booking_id, effect_kind, payload, dedupe_key)
  select p.id, 'calendar_sync',
         jsonb_build_object('booking', jsonb_build_object('id', p.id::text, 'ownerProfileId', p.owner_profile_id::text)),
         p.id::text || ':calendar_sync:connect:' || $2
  from page p
  on conflict (dedupe_key) do nothing
  returning 1
)
select (select count(*)::int from page),
       (select count(*)::bigint from ins),
       (select p.appointment_start from page p order by p.appointment_start desc, p.id desc limit 1),
       (select p.id::text from page p order by p.appointment_start desc, p.id desc limit 1)`,
			profileID, stamp, cursorStart, cursorID, calendarSyncEnqueueBatch).
			Scan(&pageCount, &inserted, &nextStart, &nextID); err != nil {
			return total, err
		}
		total += inserted
		if pageCount < calendarSyncEnqueueBatch || nextStart == nil || nextID == nil {
			break
		}
		cursorStart = nextStart
		cursorID = *nextID
	}
	return total, nil
}

// queueEventTypeCalendarSync queues what an event type change alters in the
// owner's calendars: its title and location are on every upcoming meeting, and
// its timezone decides when the weekly hours fall. Each part is a no-op for an
// owner with nothing connected.
func queueEventTypeCalendarSync(ctx context.Context, q sqlcgen.DBTX, ownerID, eventTypeID string, updatedAt time.Time, p EventTypePatch) error {
	if p.Title != nil || p.Location != nil {
		stamp := updatedAt.UTC().Format(time.RFC3339Nano)
		var (
			cursorStart *time.Time
			cursorID    string
		)
		for {
			if err := ctx.Err(); err != nil {
				return err
			}
			var (
				pageCount int
				nextStart *time.Time
				nextID    *string
			)
			if err := q.QueryRow(ctx, `
with page as (
  select b.id, b.owner_profile_id, b.appointment_start
  from collab.appointments b
  where b.owner_profile_id = $1::uuid and b.event_type_id = $2::uuid
    and b.status = 'confirmed' and b.appointment_end > now()
    and exists (select 1 from collab.calendly_calendar_connections c where c.profile_id = b.owner_profile_id)
    and ($4::timestamptz is null or (b.appointment_start, b.id) > ($4::timestamptz, $5::text))
  order by b.appointment_start asc, b.id asc
  limit $6
), ins as (
  insert into collab.calendly_booking_outbox (booking_id, effect_kind, payload, dedupe_key)
  select p.id, 'calendar_sync',
         jsonb_build_object('booking', jsonb_build_object('id', p.id::text, 'ownerProfileId', p.owner_profile_id::text)),
         p.id::text || ':calendar_sync:event_type:' || $3
  from page p
  on conflict (dedupe_key) do nothing
  returning 1
)
select (select count(*)::int from page),
       (select p.appointment_start from page p order by p.appointment_start desc, p.id desc limit 1),
       (select p.id::text from page p order by p.appointment_start desc, p.id desc limit 1)`,
				ownerID, eventTypeID, stamp, cursorStart, cursorID, calendarSyncEnqueueBatch).
				Scan(&pageCount, &nextStart, &nextID); err != nil {
				return err
			}
			if pageCount < calendarSyncEnqueueBatch || nextStart == nil || nextID == nil {
				break
			}
			cursorStart = nextStart
			cursorID = *nextID
		}
	}
	if p.Timezone != nil || p.Status != nil {
		return queueAvailabilitySync(ctx, q, ownerID)
	}
	return nil
}

// queueAvailabilitySync marks the availability copy due on every calendar the
// owner sends it to. Call it in the transaction that changes the availability.
func queueAvailabilitySync(ctx context.Context, q sqlcgen.DBTX, ownerID string) error {
	_, err := q.Exec(ctx, `
update collab.calendly_calendar_connections
set availability_sync_due_at = clock_timestamp(), availability_sync_attempts = 0
where profile_id = $1::uuid and sync_availability`, ownerID)
	return err
}

func (r *Repository) QueueAvailabilitySync(ctx context.Context, profileID, provider string) error {
	_, err := r.db.Pool().Exec(ctx, `
update collab.calendly_calendar_connections
set availability_sync_due_at = clock_timestamp(), availability_sync_attempts = 0
where profile_id = $1::uuid and provider = $2`, profileID, provider)
	return err
}

func (r *Repository) ClaimAvailabilitySyncs(ctx context.Context, limit int, lease time.Duration) ([]availabilitySync, error) {
	rows, err := r.db.Pool().Query(ctx, `
with due as (
  select profile_id, provider
  from collab.calendly_calendar_connections
  where availability_sync_due_at <= clock_timestamp() and status = 'active'
    and (availability_sync_locked_until is null or availability_sync_locked_until < clock_timestamp())
  order by availability_sync_due_at
  limit $1
  for update skip locked
)
update collab.calendly_calendar_connections c
set availability_sync_locked_until = clock_timestamp() + $2::bigint * interval '1 second',
    availability_sync_attempts = c.availability_sync_attempts + 1
from due where c.profile_id = due.profile_id and c.provider = due.provider
returning `+calendarConnectionColumns+`,
  c.availability_sync_due_at, c.availability_sync_locked_until, c.availability_sync_attempts`, limit, int64(lease/time.Second))
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (availabilitySync, error) {
		var s availabilitySync
		err := row.Scan(append(calendarConnectionFields(&s.Connection), &s.DueAt, &s.LockedUntil, &s.Attempts)...)
		return s, err
	})
}

func (r *Repository) FinishAvailabilitySync(ctx context.Context, s availabilitySync) error {
	_, err := r.db.Pool().Exec(ctx, `
update collab.calendly_calendar_connections
set availability_sync_due_at = nullif(availability_sync_due_at, $3), availability_sync_locked_until = null,
    availability_sync_attempts = 0, availability_synced_at = now(),
    last_error = case when status = 'active' then null else last_error end
where profile_id = $1::uuid and provider = $2 and availability_sync_locked_until = $4`,
		s.Connection.ProfileID, s.Connection.Provider, s.DueAt, s.LockedUntil)
	return err
}

func (r *Repository) FailAvailabilitySync(ctx context.Context, s availabilitySync, retryAfter time.Duration, message string) error {
	_, err := r.db.Pool().Exec(ctx, `
update collab.calendly_calendar_connections
set availability_sync_due_at = case
      when availability_sync_due_at <> $3 then availability_sync_due_at
      when $5::bigint > 0 then clock_timestamp() + $5::bigint * interval '1 second' end,
    availability_sync_locked_until = null,
    last_error = case when status = 'active' then nullif(left($6, 500), '') else last_error end
where profile_id = $1::uuid and provider = $2 and availability_sync_locked_until = $4`,
		s.Connection.ProfileID, s.Connection.Provider, s.DueAt, s.LockedUntil, int64(retryAfter/time.Second), message)
	return err
}

// SchedulingTimezone is the zone most of the owner's active event types use,
// or empty when they have none. Weekly hours carry no zone of their own: each
// event type reads them on its own clock.
func (r *Repository) SchedulingTimezone(ctx context.Context, profileID string) (string, error) {
	var zone string
	err := r.db.Pool().QueryRow(ctx, `
select timezone from collab.calendly_event_types
where owner_profile_id = $1::uuid and status = 'active'
group by timezone order by count(*) desc, max(updated_at) desc limit 1`, profileID).Scan(&zone)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", nil
	}
	return zone, err
}
