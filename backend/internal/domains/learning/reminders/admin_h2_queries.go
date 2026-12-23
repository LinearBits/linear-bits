package reminders

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
)

// AdminReminderPrefView holds a learner's review-reminder preferences for admin inspection.
type AdminReminderPrefView struct {
	OptedIn         bool
	Cadence         string
	Timezone        string
	QuietHoursStart *string
	QuietHoursEnd   *string
	OptedInAt       *time.Time
	OptedOutAt      *time.Time
	UpdatedAt       time.Time
}

// GetAdminPreferenceForProfile returns the learner's reminder preference row if the table exists.
func GetAdminPreferenceForProfile(
	ctx context.Context,
	pool *pgxpool.Pool,
	uid pgtype.UUID,
) (view AdminReminderPrefView, found, available bool, err error) {
	if err = pool.QueryRow(ctx, `select to_regclass('public.learning_reminder_preferences') is not null`).Scan(&available); err != nil {
		return view, false, false, err
	}
	if !available {
		return view, false, false, nil
	}
	err = pool.QueryRow(ctx, `
select opted_in, cadence, timezone, quiet_hours_start::text, quiet_hours_end::text,
       opted_in_at, opted_out_at, updated_at
from public.learning_reminder_preferences where profile_id = $1`, uid).
		Scan(&view.OptedIn, &view.Cadence, &view.Timezone, &view.QuietHoursStart,
			&view.QuietHoursEnd, &view.OptedInAt, &view.OptedOutAt, &view.UpdatedAt)
	if database.IsNoRows(err) {
		return view, false, true, nil
	}
	if err != nil {
		return view, false, true, err
	}
	return view, true, true, nil
}
