package profile

import (
	"context"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/platform/database"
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

// LeaderboardProfilesByIDs batch-loads display fields for the requested profile IDs.
func (r *Repository) LeaderboardProfilesByIDs(ctx context.Context, ids []string) (map[string]LeaderboardProfile, error) {
	out := make(map[string]LeaderboardProfile, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	uuids := make([]pgtype.UUID, 0, len(ids))
	validIDs := make([]string, 0, len(ids))
	for _, id := range ids {
		uid, err := database.ParseUUID(id)
		if err != nil {
			continue
		}
		uuids = append(uuids, uid)
		validIDs = append(validIDs, database.PgUUIDString(uid))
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
			Level:       1,
		}
	}
	if r != nil && r.hydrators.LoadLearning != nil {
		balances, err := r.hydrators.LoadLearning(ctx, validIDs)
		if err != nil {
			return nil, err
		}
		for pid, p := range out {
			if b, ok := balances[pid]; ok {
				p.Level = b.Level
				p.XP = int64(b.XP)
				out[pid] = p
			}
		}
	}
	return out, nil
}
