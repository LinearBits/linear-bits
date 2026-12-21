package learning

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// learning_activity_time_zones: the zone the learner's client last reported
// to GET /api/learning/streak, the calendar server-side streaks are counted on.

func (r *Repository) ActivityTimeZone(ctx context.Context, profileID string) (string, error) {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return "", err
	}
	var zone string
	err = r.reader().QueryRow(ctx,
		`select time_zone from public.learning_activity_time_zones where profile_id = $1`, pid).Scan(&zone)
	if database.IsNoRows(err) {
		return "", nil
	}
	return zone, err
}

func (r *Repository) SaveActivityTimeZone(ctx context.Context, profileID, zone string) error {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	_, err = r.db.Pool().Exec(ctx, `
insert into public.learning_activity_time_zones (profile_id, time_zone, updated_at)
values ($1, $2, now())
on conflict (profile_id) do update set time_zone = excluded.time_zone, updated_at = now()
where public.learning_activity_time_zones.time_zone is distinct from excluded.time_zone`, pid, zone)
	return err
}

// zoneLocation is the location of a stored zone, or UTC. Server-side streaks
// (certificate evidence) are counted in it.
func zoneLocation(zone string) *time.Location {
	if loc, ok := parseLearnerZone(zone); ok {
		return loc
	}
	return time.UTC
}
