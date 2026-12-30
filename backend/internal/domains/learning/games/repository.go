package games

import (
	"context"
	"encoding/json"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/domains/learning/games/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// LeaderboardProfile holds display fields hydrated from domains/identity/profile.
type LeaderboardProfile struct {
	ID          string
	DisplayName string
	AvatarSeed  string
	Level       int
	XP          int64
}

// ProfileLookup reads profile display and guest flags from domains/identity/profile.
type ProfileLookup interface {
	ProfileAnonymousStatus(ctx context.Context, id string) (exists bool, isAnonymous bool, err error)
	LeaderboardProfilesByIDs(ctx context.Context, ids []string) (map[string]LeaderboardProfile, error)
}

// AchievementStore reads and unlocks achievements owned by domains/learning/learning.
type AchievementStore interface {
	ListAchievements(ctx context.Context) ([]map[string]any, error)
	UnlockedAchievementIDs(ctx context.Context, profileID string) ([]string, error)
	UnlockAchievement(ctx context.Context, profileID, achID string) error
	UnlockAchievements(ctx context.Context, profileID string, achIDs []string) error
}

// DojoProgressStore resets Dojo aggregate rows owned by domains/learning/learning.
type DojoProgressStore interface {
	ResetDojoProgressRows(ctx context.Context, profileID string) (int64, error)
}

// LeaderboardScore holds a global XP/level entry owned by domains/learning/learning.
type LeaderboardScore struct {
	ProfileID string
	XP        int
	Level     int
}

// LearnerScoreStore reads global XP/level rankings owned by domains/learning/learning.
type LearnerScoreStore interface {
	GlobalLearnerScores(ctx context.Context, limit int) ([]LeaderboardScore, error)
}

// RepositoryOption configures optional domain ports on a games Repository.
type RepositoryOption func(*Repository)

// WithProfileLookup wires profile lookups into games leaderboards and friend checks.
func WithProfileLookup(lookup ProfileLookup) RepositoryOption {
	return func(r *Repository) {
		r.profiles = lookup
	}
}

// WithAchievementStore wires achievement storage owned by domains/learning/learning.
func WithAchievementStore(store AchievementStore) RepositoryOption {
	return func(r *Repository) {
		r.achievements = store
	}
}

// WithDojoProgressStore wires Dojo progress reset operations owned by domains/learning/learning.
func WithDojoProgressStore(store DojoProgressStore) RepositoryOption {
	return func(r *Repository) {
		r.dojoProgress = store
	}
}

// WithLearnerScoreStore wires global XP/level leaderboard reads owned by domains/learning/learning.
func WithLearnerScoreStore(store LearnerScoreStore) RepositoryOption {
	return func(r *Repository) {
		r.learnerScores = store
	}
}

type Repository struct {
	db            *database.DB
	q             *sqlcgen.Queries
	profiles      ProfileLookup
	achievements  AchievementStore
	dojoProgress  DojoProgressStore
	learnerScores LearnerScoreStore
}

func NewRepository(db *database.DB, opts ...RepositoryOption) *Repository {
	r := &Repository{db: db, q: sqlcgen.New(db.Pool())}
	for _, opt := range opts {
		if opt != nil {
			opt(r)
		}
	}
	return r
}

func (r *Repository) GameStats(ctx context.Context, profileID string) ([]map[string]any, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	rows, err := r.q.GameStatsByProfile(ctx, uid)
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
	rows, err := r.q.MatchHistory(ctx, sqlcgen.MatchHistoryParams{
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
	n, err := r.q.CountRecentMatchResults(ctx, uid)
	return int(n), err
}

func (r *Repository) SubmitMatchResult(ctx context.Context, game, room, mode string, participants json.RawMessage, metadata json.RawMessage) (json.RawMessage, error) {
	if len(metadata) == 0 {
		metadata = json.RawMessage("{}")
	}
	out, err := r.q.SubmitMatchResult(ctx, sqlcgen.SubmitMatchResultParams{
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
	qtx := r.q.WithTx(tx)
	recent, err := qtx.CountRecentMatchResults(ctx, uid)
	if err != nil {
		return nil, err
	}
	if int(recent) >= dailyLimit {
		return nil, ErrDailyMatchLimit
	}
	out, err := qtx.SubmitMatchResult(ctx, sqlcgen.SubmitMatchResultParams{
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
	rows, err := r.q.LeaderboardGameRows(ctx, sqlcgen.LeaderboardGameRowsParams{
		Game:     game,
		RowLimit: int32(limit),
	})
	if err != nil {
		return nil, err
	}
	ids := make([]string, len(rows))
	for i, row := range rows {
		ids[i] = database.PgUUIDString(row.ProfileID)
	}
	var profiles map[string]LeaderboardProfile
	if r.profiles != nil && len(ids) > 0 {
		profiles, err = r.profiles.LeaderboardProfilesByIDs(ctx, ids)
		if err != nil {
			return nil, err
		}
	}
	out := make([]map[string]any, len(rows))
	for i, row := range rows {
		out[i] = leaderboardGameToMap(row, profiles[ids[i]])
	}
	return out, nil
}

func (r *Repository) LeaderboardGlobal(ctx context.Context, limit int) ([]map[string]any, error) {
	if limit <= 0 {
		limit = 50
	}
	if r.learnerScores == nil {
		return []map[string]any{}, nil
	}
	scores, err := r.learnerScores.GlobalLearnerScores(ctx, limit)
	if err != nil {
		return nil, err
	}
	ids := make([]string, len(scores))
	for i, row := range scores {
		ids[i] = row.ProfileID
	}
	var profiles map[string]LeaderboardProfile
	if r.profiles != nil && len(ids) > 0 {
		profiles, err = r.profiles.LeaderboardProfilesByIDs(ctx, ids)
		if err != nil {
			return nil, err
		}
	}
	out := make([]map[string]any, len(scores))
	for i, row := range scores {
		p := profiles[ids[i]]
		p.ID = ids[i]
		p.XP = int64(row.XP)
		if row.Level > 0 {
			p.Level = row.Level
		} else {
			p.Level = 1
		}
		out[i] = leaderboardGlobalToMap(i+1, p)
	}
	return out, nil
}

func (r *Repository) LeaderboardRecent(ctx context.Context, since time.Time, game *string, limit int) ([]map[string]any, error) {
	var gameArg pgtype.Text
	if game != nil {
		gameArg = pgtype.Text{String: *game, Valid: true}
	}
	rows, err := r.q.LeaderboardRecentRows(ctx, sqlcgen.LeaderboardRecentRowsParams{
		Since:    pgtype.Timestamptz{Time: since, Valid: true},
		Game:     gameArg,
		RowLimit: int32(limit),
	})
	if err != nil {
		return nil, err
	}
	ids := make([]string, len(rows))
	for i, row := range rows {
		ids[i] = database.PgUUIDString(row.ProfileID)
	}
	var profiles map[string]LeaderboardProfile
	if r.profiles != nil && len(ids) > 0 {
		profiles, err = r.profiles.LeaderboardProfilesByIDs(ctx, ids)
		if err != nil {
			return nil, err
		}
	}
	out := make([]map[string]any, len(rows))
	for i, row := range rows {
		out[i] = leaderboardRecentToMap(row, profiles[ids[i]])
	}
	return out, nil
}

func (r *Repository) ListAchievements(ctx context.Context) ([]map[string]any, error) {
	if r.achievements == nil {
		return []map[string]any{}, nil
	}
	return r.achievements.ListAchievements(ctx)
}

func (r *Repository) UnlockedAchievementIDs(ctx context.Context, profileID string) ([]string, error) {
	if r.achievements == nil {
		return []string{}, nil
	}
	return r.achievements.UnlockedAchievementIDs(ctx, profileID)
}

func (r *Repository) UnlockAchievement(ctx context.Context, profileID, achID string) error {
	if r.achievements == nil {
		return nil
	}
	return r.achievements.UnlockAchievement(ctx, profileID, achID)
}

// UnlockAchievements unlocks multiple achievements for a profile in one round-trip.
func (r *Repository) UnlockAchievements(ctx context.Context, profileID string, achIDs []string) error {
	if r.achievements == nil || len(achIDs) == 0 {
		return nil
	}
	return r.achievements.UnlockAchievements(ctx, profileID, achIDs)
}

func (r *Repository) AchievementEvidence(ctx context.Context, profileID string) (AchievementEvidence, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return AchievementEvidence{}, err
	}
	row, err := r.q.AchievementEvidence(ctx, uid)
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
	room, err := r.q.UpsertRoom(ctx, sqlcgen.UpsertRoomParams{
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
	room, err := r.q.GetRoom(ctx, code)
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
	rows, err := r.q.ListPublicRooms(ctx, int32(limit))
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
	return r.q.TouchRoom(ctx, code)
}

// maxIncomingFriendRequests bounds the pending requests addressed to one
// profile that its friend list carries, newest first: each requester is
// capped per day, but not how many requesters there are.
const maxIncomingFriendRequests = 100

// listFriendsQuery is db/queries/friends.sql ListFriends with the incoming
// pending requests bounded.
const listFriendsQuery = `
select f.profile_id, f.friend_profile_id, f.status, f.created_at, false as incoming
from learn.friends f
where f.profile_id = $1
union all
select * from (
  select f.profile_id, f.friend_profile_id, f.status, f.created_at, true as incoming
  from learn.friends f
  where f.friend_profile_id = $1 and f.status = 'pending' and f.profile_id <> $1
  order by f.created_at desc
  limit $2
) incoming
order by created_at desc`
