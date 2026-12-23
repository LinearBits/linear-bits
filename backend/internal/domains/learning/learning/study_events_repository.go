package learning

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// CountStudyEventsInWindow returns the number of study events and distinct UTC
// active days recorded for profileID in (since, until].
func (r *Repository) CountStudyEventsInWindow(ctx context.Context, profileID string, since, until time.Time) (eventsCount, activeUTCDays int, err error) {
	oid, err := database.ParseUUID(profileID)
	if err != nil {
		return 0, 0, err
	}
	err = r.db.Pool().QueryRow(ctx, `
		select count(*)::int,
		       count(distinct date(created_at at time zone 'UTC'))::int
		from public.study_events
		where profile_id = $1
		  and created_at > $2
		  and created_at <= $3`,
		oid, since, until,
	).Scan(&eventsCount, &activeUTCDays)
	if err != nil {
		return 0, 0, err
	}
	return eventsCount, activeUTCDays, nil
}
