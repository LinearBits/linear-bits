package notificationemail

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5/pgtype"
)

// CandidatePreferenceRow includes quiet hours for the admin user-detail view.
type CandidatePreferenceRow struct {
	Event           string
	Channel         string
	Cadence         string
	Enabled         bool
	Timezone        string
	QuietHoursStart *string
	QuietHoursEnd   *string
	UpdatedAt       time.Time
}

// HasPreferencesTable reports whether platform.notification_preferences exists.
func HasPreferencesTable(ctx context.Context, db DBTX) (bool, error) {
	var ok bool
	err := db.QueryRow(ctx, `select to_regclass('platform.notification_preferences') is not null`).Scan(&ok)
	return ok, err
}

// ListCandidatePreferences returns up to limit candidate-workspace notification prefs for uid.
func ListCandidatePreferences(ctx context.Context, db DBTX, uid pgtype.UUID, limit int) ([]CandidatePreferenceRow, error) {
	if limit <= 0 {
		limit = 200
	}
	rows, err := db.Query(ctx, `
select event, channel, cadence, enabled, timezone, quiet_hours_start::text, quiet_hours_end::text, updated_at
from platform.notification_preferences
where profile_id = $1 and workspace = 'candidate'
order by event, channel limit $2`, uid, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []CandidatePreferenceRow{}
	for rows.Next() {
		var r CandidatePreferenceRow
		if err := rows.Scan(&r.Event, &r.Channel, &r.Cadence, &r.Enabled, &r.Timezone, &r.QuietHoursStart, &r.QuietHoursEnd, &r.UpdatedAt); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}
