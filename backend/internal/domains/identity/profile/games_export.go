package profile

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgtype"
)

// LeaderboardProfile holds display fields for games leaderboards.
type LeaderboardProfile struct {
	ID          string
	DisplayName string
	AvatarSeed  string
	Level       int
	XP          int64
}

// ProfileAnonymousStatus reports whether a profile exists and whether it is a guest.
func (r *Repository) ProfileAnonymousStatus(ctx context.Context, id string) (exists bool, isAnonymous bool, err error) {
	uid, err := database.ParseUUID(id)
	if err != nil {
		return false, false, err
	}
	row, err := r.q.GetProfileByID(ctx, uid)
	if database.IsNoRows(err) {
		return false, false, nil
	}
	if err != nil {
		return false, false, err
	}
	return true, row.IsAnonymous, nil
}

// LeaderboardGlobalAccounts returns top non-anonymous profiles ordered by XP.
func (r *Repository) LeaderboardGlobalAccounts(ctx context.Context, limit int) ([]LeaderboardProfile, error) {
	rows, err := r.q.LeaderboardGlobalAccounts(ctx, int32(limit))
	if err != nil {
		return nil, err
	}
	out := make([]LeaderboardProfile, len(rows))
	for i, row := range rows {
		out[i] = LeaderboardProfile{
			ID:          database.PgUUIDString(row.ProfileID),
			DisplayName: row.DisplayName,
			AvatarSeed:  row.AvatarSeed,
			Level:       database.PgInt4Int(row.Level),
			XP:          int64(row.Xp),
		}
	}
	return out, nil
}

// LeaderboardProfilesByIDs batch-loads display fields for the requested profile IDs.
func (r *Repository) LeaderboardProfilesByIDs(ctx context.Context, ids []string) (map[string]LeaderboardProfile, error) {
	out := make(map[string]LeaderboardProfile, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	uuids := make([]pgtype.UUID, 0, len(ids))
	for _, id := range ids {
		uid, err := database.ParseUUID(id)
		if err != nil {
			continue
		}
		uuids = append(uuids, uid)
	}
	if len(uuids) == 0 {
		return out, nil
	}
	rows, err := r.q.LeaderboardProfilesByIDs(ctx, uuids)
	if err != nil {
		return nil, err
	}
	for _, row := range rows {
		pid := database.PgUUIDString(row.ID)
		out[pid] = LeaderboardProfile{
			ID:          pid,
			DisplayName: row.DisplayName,
			AvatarSeed:  row.AvatarSeed,
			Level:       database.PgInt4Int(row.Level),
		}
	}
	return out, nil
}
