package learning

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/domains/learning/learning/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// ListAchievements returns the ordered catalog of learning achievements.
func (r *Repository) ListAchievements(ctx context.Context) ([]map[string]any, error) {
	rows, err := r.q.ListAchievements(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]map[string]any, len(rows))
	for i, a := range rows {
		out[i] = map[string]any{
			"id":          a.ID,
			"title":       a.Title,
			"description": a.Description,
			"icon":        a.Icon,
			"points":      a.Points,
			"sort_order":  a.SortOrder,
		}
	}
	return out, nil
}

// UnlockedAchievementIDs returns achievement ids already unlocked by profileID.
func (r *Repository) UnlockedAchievementIDs(ctx context.Context, profileID string) ([]string, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	return r.q.UnlockedAchievementIDs(ctx, uid)
}

// UnlockAchievement records a single unlocked achievement for profileID.
func (r *Repository) UnlockAchievement(ctx context.Context, profileID, achID string) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	return r.q.UnlockAchievement(ctx, sqlcgen.UnlockAchievementParams{
		ProfileID:     uid,
		AchievementID: achID,
	})
}

// UnlockAchievements unlocks multiple achievements for a profile in one round-trip.
func (r *Repository) UnlockAchievements(ctx context.Context, profileID string, achIDs []string) error {
	if len(achIDs) == 0 {
		return nil
	}
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	_, err = r.db.Pool().Exec(ctx, `
insert into public.profile_achievements (profile_id, achievement_id)
select $1, unnest($2::text[])
on conflict (profile_id, achievement_id) do nothing`, uid, achIDs)
	return err
}
