package games

import (
	"context"
	"encoding/json"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/jackc/pgx/v5/pgtype"
)

type Repository struct{ db *database.DB }

func NewRepository(db *database.DB) *Repository { return &Repository{db: db} }

func (r *Repository) GameStats(ctx context.Context, profileID string) ([]map[string]any, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	rows, err := r.db.Q.GameStatsByProfile(ctx, uid)
	if err != nil {
		return nil, err
	}
	out := make([]map[string]any, len(rows))
	for i, row := range rows {
		out[i] = gameStatToMap(row)
	}
	return out, nil
}

func (r *Repository) MatchHistory(ctx context.Context, profileID string, limit int) ([]map[string]any, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	rows, err := r.db.Q.MatchHistory(ctx, postgres.MatchHistoryParams{
		ProfileID: uid,
		RowLimit:  int32(limit),
	})
	if err != nil {
		return nil, err
	}
	out := make([]map[string]any, len(rows))
	for i, row := range rows {
		out[i] = matchHistoryToMap(row)
	}
	return out, nil
}

func (r *Repository) RecentMatchResults(ctx context.Context, profileID string) (int, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return 0, err
	}
	n, err := r.db.Q.CountRecentMatchResults(ctx, uid)
	return int(n), err
}

func (r *Repository) SubmitMatchResult(ctx context.Context, game, room, mode string, participants json.RawMessage, metadata json.RawMessage) (json.RawMessage, error) {
	if len(metadata) == 0 {
		metadata = json.RawMessage("{}")
	}
	out, err := r.db.Q.SubmitMatchResult(ctx, postgres.SubmitMatchResultParams{
		Game:         game,
		Room:         room,
		Mode:         mode,
		Participants: []byte(participants),
		Metadata:     []byte(metadata),
	})
	if err != nil {
		return nil, err
	}
	return json.RawMessage(out), nil
}

func (r *Repository) SubmitMatchResultWithinDailyLimit(
	ctx context.Context,
	profileID, game, room, mode string,
	participants, metadata json.RawMessage,
	dailyLimit int,
) (json.RawMessage, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	if len(metadata) == 0 {
		metadata = json.RawMessage("{}")
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if _, err := tx.Exec(ctx,
		`select pg_advisory_xact_lock(hashtextextended('games-match-budget:' || $1::uuid::text, 0))`, uid); err != nil {
		return nil, err
	}
	qtx := r.db.Q.WithTx(tx)
	recent, err := qtx.CountRecentMatchResults(ctx, uid)
	if err != nil {
		return nil, err
	}
	if int(recent) >= dailyLimit {
		return nil, ErrDailyMatchLimit
	}
	out, err := qtx.SubmitMatchResult(ctx, postgres.SubmitMatchResultParams{
		Game:         game,
		Room:         room,
		Mode:         mode,
		Participants: []byte(participants),
		Metadata:     []byte(metadata),
	})
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return json.RawMessage(out), nil
}

func (r *Repository) LeaderboardGame(ctx context.Context, game string, limit int) ([]map[string]any, error) {
	rows, err := r.db.Q.LeaderboardGame(ctx, postgres.LeaderboardGameParams{
		Game:     game,
		RowLimit: int32(limit),
	})
	if err != nil {
		return nil, err
	}
	out := make([]map[string]any, len(rows))
	for i, row := range rows {
		out[i] = leaderboardGameToMap(row)
	}
	return out, nil
}

func (r *Repository) LeaderboardGlobal(ctx context.Context, limit int) ([]map[string]any, error) {
	rows, err := r.db.Q.LeaderboardGlobalAccounts(ctx, int32(limit))
	if err != nil {
		return nil, err
	}
	out := make([]map[string]any, len(rows))
	for i, row := range rows {
		out[i] = leaderboardGlobalToMap(row)
	}
	return out, nil
}

func (r *Repository) LeaderboardRecent(ctx context.Context, since time.Time, game *string, limit int) ([]map[string]any, error) {
	var gameArg pgtype.Text
	if game != nil {
		gameArg = pgtype.Text{String: *game, Valid: true}
	}
	rows, err := r.db.Q.LeaderboardRecent(ctx, postgres.LeaderboardRecentParams{
		Since:    pgtype.Timestamptz{Time: since, Valid: true},
		Game:     gameArg,
		RowLimit: int32(limit),
	})
	if err != nil {
		return nil, err
	}
	out := make([]map[string]any, len(rows))
	for i, row := range rows {
		out[i] = leaderboardRecentToMap(row)
	}
	return out, nil
}

func (r *Repository) ListAchievements(ctx context.Context) ([]map[string]any, error) {
	rows, err := r.db.Q.ListAchievements(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]map[string]any, len(rows))
	for i, row := range rows {
		out[i] = achievementToMap(row)
	}
	return out, nil
}

func (r *Repository) UnlockedAchievementIDs(ctx context.Context, profileID string) ([]string, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	return r.db.Q.UnlockedAchievementIDs(ctx, uid)
}

func (r *Repository) UnlockAchievement(ctx context.Context, profileID, achID string) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	return r.db.Q.UnlockAchievement(ctx, postgres.UnlockAchievementParams{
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

func (r *Repository) AchievementEvidence(ctx context.Context, profileID string) (AchievementEvidence, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return AchievementEvidence{}, err
	}
	row, err := r.db.Q.AchievementEvidence(ctx, uid)
	if err != nil {
		return AchievementEvidence{}, err
	}
	return AchievementEvidence{
		RoomsHosted:     int(row.RoomsHosted),
		DailyEntries:    int(row.DailyEntries),
		AcceptedFriends: int(row.AcceptedFriends),
	}, nil
}

func (r *Repository) UpsertRoom(ctx context.Context, row map[string]any) (map[string]any, error) {
	code, _ := row["code"].(string)
	hostID, _ := row["host_profile_id"].(string)
	title, _ := row["title"].(string)
	gameID, _ := row["game_id"].(string)
	// Absent settings stay null so a partial update (a rename) keeps the room's
	// mode, capacity and visibility; the query applies defaults on insert only.
	var mode pgtype.Text
	if v, _ := row["mode"].(string); v != "" {
		mode = pgtype.Text{String: v, Valid: true}
	}
	var capacity pgtype.Int4
	if v, _ := row["capacity"].(float64); v != 0 {
		capacity = pgtype.Int4{Int32: int32(v), Valid: true}
	}
	var isPublic pgtype.Bool
	if v, ok := row["is_public"].(bool); ok {
		isPublic = pgtype.Bool{Bool: v, Valid: true}
	}
	var hostPtr pgtype.UUID
	if hostID != "" {
		uid, err := database.ParseUUID(hostID)
		if err != nil {
			return nil, err
		}
		hostPtr = uid
	}
	room, err := r.db.Q.UpsertRoom(ctx, postgres.UpsertRoomParams{
		Code:          code,
		HostProfileID: hostPtr,
		Title:         title,
		GameID:        gameID,
		Mode:          mode,
		Capacity:      capacity,
		IsPublic:      isPublic,
	})
	if database.IsNoRows(err) {
		return nil, ErrRoomNotHost
	}
	if err != nil {
		return nil, err
	}
	out := roomToMap(room)
	return out, nil
}

func (r *Repository) GetRoom(ctx context.Context, code string) (map[string]any, error) {
	room, err := r.db.Q.GetRoom(ctx, code)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	out := roomToMap(room)
	return out, nil
}

func (r *Repository) ListPublicRooms(ctx context.Context, limit int) ([]map[string]any, error) {
	rows, err := r.db.Q.ListPublicRooms(ctx, int32(limit))
	if err != nil {
		return nil, err
	}
	out := make([]map[string]any, len(rows))
	for i, row := range rows {
		out[i] = roomToMap(row)
	}
	return out, nil
}

func (r *Repository) TouchRoom(ctx context.Context, code string) error {
	return r.db.Q.TouchRoom(ctx, code)
}

// maxIncomingFriendRequests bounds the pending requests addressed to one
// profile that its friend list carries, newest first: each requester is
// capped per day, but not how many requesters there are.
const maxIncomingFriendRequests = 100

// listFriendsQuery is db/queries/friends.sql ListFriends with the incoming
// pending requests bounded.
const listFriendsQuery = `
select f.profile_id, f.friend_profile_id, f.status, f.created_at, false as incoming
from public.friends f
where f.profile_id = $1
union all
select * from (
  select f.profile_id, f.friend_profile_id, f.status, f.created_at, true as incoming
  from public.friends f
  where f.friend_profile_id = $1 and f.status = 'pending' and f.profile_id <> $1
  order by f.created_at desc
  limit $2
) incoming
order by created_at desc`
