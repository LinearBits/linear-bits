package reminders

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

var (
	errInvalidCadence       = errors.New("cadence must be daily or weekly")
	errInvalidTimezone      = errors.New("timezone must be a valid IANA name")
	errIncompleteQuietHours = errors.New("quiet hours need both a start and an end")
	errInvalidQuietHours    = errors.New("quiet hours must be HH:MM")
	errEqualQuietHours      = errors.New("quiet hours start and end must differ")
)

// ReminderRepository is the Postgres access layer for the learning reminder
// opt-in. The statements are hand-written rather than generated so they stay
// readable next to the column checks in 138_learning_review_reminders.sql.
type ReminderRepository struct {
	db       *database.DB
	profiles ProfilePort
}

func NewReminderRepository(db *database.DB, opts ...ReminderRepositoryOption) *ReminderRepository {
	r := &ReminderRepository{db: db}
	for _, opt := range opts {
		if opt != nil {
			opt(r)
		}
	}
	return r
}

// Get returns the stored opt-in, or the closed default when no row exists.
// Never having answered is not the same as having said yes.
func (r *ReminderRepository) Get(
	ctx context.Context,
	profileID string,
) (ReminderPreferences, error) {
	// No row: leave the zone empty so the client fills in the browser's own.
	// Answering "UTC" here meant a learner who first opted in from the
	// dashboard saved UTC, and their reminders landed at the wrong local hour.
	// Saving still normalizes an empty zone to UTC (normalizeReminderPreferences).
	preferences := ReminderPreferences{Cadence: "daily"}
	err := r.db.Pool().QueryRow(ctx, `
		select opted_in, cadence,
		  coalesce(nullif(btrim(timezone), ''), 'UTC'),
		  coalesce(to_char(quiet_hours_start, 'HH24:MI'), ''),
		  coalesce(to_char(quiet_hours_end, 'HH24:MI'), '')
		from learn.learning_reminder_preferences
		where profile_id=$1::uuid`,
		profileID,
	).Scan(
		&preferences.OptedIn,
		&preferences.Cadence,
		&preferences.Timezone,
		&preferences.QuietHoursStart,
		&preferences.QuietHoursEnd,
	)
	if database.IsNoRows(err) {
		return preferences, nil
	}
	if err != nil {
		return preferences, err
	}
	return preferences, nil
}

// Save upserts the opt-in. The unsubscribe token is minted once and kept across
// edits, so a link in an old digest keeps working.
func (r *ReminderRepository) Save(
	ctx context.Context,
	profileID string,
	in ReminderPreferences,
) (ReminderPreferences, error) {
	token, err := database.NewSessionToken()
	if err != nil {
		return in, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return in, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if r.profiles == nil {
		return in, errors.New("reminder profile port not configured")
	}
	found, err := r.profiles.LockProfileIDTx(ctx, tx, profileID)
	if err != nil {
		return in, err
	}
	if !found {
		return in, pgx.ErrNoRows
	}
	var previousOptedIn bool
	previousErr := tx.QueryRow(ctx, `select opted_in from learn.learning_reminder_preferences where profile_id=$1::uuid for update`, profileID).Scan(&previousOptedIn)
	if previousErr != nil && !errors.Is(previousErr, pgx.ErrNoRows) {
		return in, previousErr
	}
	var saved ReminderPreferences
	err = tx.QueryRow(ctx, `
		insert into learn.learning_reminder_preferences (
		  profile_id, opted_in, cadence, timezone,
		  quiet_hours_start, quiet_hours_end, unsubscribe_token,
		  opted_in_at, opted_out_at
		) values (
		  $1::uuid, $2, $3, $4,
		  nullif($5, '')::time, nullif($6, '')::time, $7,
		  case when $2 then now() end,
		  null
		)
		on conflict (profile_id) do update set
		  opted_in=excluded.opted_in,
		  cadence=excluded.cadence,
		  timezone=excluded.timezone,
		  quiet_hours_start=excluded.quiet_hours_start,
		  quiet_hours_end=excluded.quiet_hours_end,
		  opted_in_at=case when excluded.opted_in and not learning_reminder_preferences.opted_in
		    then now() else learning_reminder_preferences.opted_in_at end,
		  opted_out_at=case when excluded.opted_in then null
		    when learning_reminder_preferences.opted_in then now()
		    else learning_reminder_preferences.opted_out_at end,
		  updated_at=now()
		returning opted_in, cadence,
		  coalesce(nullif(btrim(timezone), ''), 'UTC'),
		  coalesce(to_char(quiet_hours_start, 'HH24:MI'), ''),
		  coalesce(to_char(quiet_hours_end, 'HH24:MI'), '')`,
		profileID, in.OptedIn, in.Cadence, in.Timezone,
		in.QuietHoursStart, in.QuietHoursEnd, token,
	).Scan(
		&saved.OptedIn,
		&saved.Cadence,
		&saved.Timezone,
		&saved.QuietHoursStart,
		&saved.QuietHoursEnd,
	)
	if err != nil {
		return in, err
	}
	if (previousErr == nil && previousOptedIn != saved.OptedIn) ||
		(errors.Is(previousErr, pgx.ErrNoRows) && saved.OptedIn) {
		if _, err = tx.Exec(ctx, `
insert into learn.learning_email_preference_changes (profile_id,category,opted_in,source)
values ($1::uuid,'review_digest',$2,'profile')`, profileID, saved.OptedIn); err != nil {
			return in, err
		}
	}
	if err = tx.Commit(ctx); err != nil {
		return in, err
	}
	return saved, nil
}

// OptOutByToken is the no-session unsubscribe. It reports whether a live opt-in
// was actually switched off; the caller answers identically either way so the
// route cannot be used to probe for valid tokens.
func (r *ReminderRepository) OptOutByToken(ctx context.Context, token string) (bool, error) {
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return false, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	var profileID string
	err = tx.QueryRow(ctx, `
		update learn.learning_reminder_preferences
		set opted_in=false, opted_out_at=now(), updated_at=now()
		where unsubscribe_token=$1 and opted_in
		returning profile_id::text`, token).Scan(&profileID)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	if _, err = tx.Exec(ctx, `
insert into learn.learning_email_preference_changes (profile_id,category,opted_in,source)
values ($1::uuid,'review_digest',false,'unsubscribe')`, profileID); err != nil {
		return false, err
	}
	if err = tx.Commit(ctx); err != nil {
		return false, err
	}
	return true, nil
}

var _ ReminderStore = (*ReminderRepository)(nil)
