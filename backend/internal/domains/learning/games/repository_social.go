package games

import (
	"context"
	"errors"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

func (r *Repository) ListFriends(ctx context.Context, profileID string) ([]map[string]any, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	rows, err := r.db.Pool().Query(ctx, listFriendsQuery, uid, maxIncomingFriendRequests)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []map[string]any{}
	for rows.Next() {
		var row postgres.ListFriendsRow
		if err := rows.Scan(&row.ProfileID, &row.FriendProfileID, &row.Status, &row.CreatedAt, &row.Incoming); err != nil {
			return nil, err
		}
		out = append(out, friendToMap(row))
	}
	return out, rows.Err()
}

// maxFriendRequestsPerDay bounds the pending requests one profile can send in
// a day; nobody befriends fifty people a day by hand.
const maxFriendRequestsPerDay = 50

func (r *Repository) AddFriend(ctx context.Context, profileID, friendID, status string) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return ErrInvalidFriendID
	}
	fid, err := database.ParseUUID(friendID)
	if err != nil {
		return ErrInvalidFriendID
	}
	// Compared parsed, not as text: one id has several accepted spellings.
	if uid.Bytes == fid.Bytes {
		return nil
	}
	target, err := r.db.Q.GetProfileByID(ctx, fid)
	if err != nil {
		if database.IsNoRows(err) {
			return ErrFriendNotFound
		}
		return err
	}
	// A guest profile is throwaway and has no inbox to answer from.
	if target.IsAnonymous {
		return ErrFriendNotFound
	}
	if status == "pending" {
		tx, err := r.db.Pool().Begin(ctx)
		if err != nil {
			return err
		}
		defer tx.Rollback(ctx) //nolint:errcheck
		if _, err := tx.Exec(ctx,
			`select pg_advisory_xact_lock(hashtextextended('games-friend-budget:' || $1::uuid::text, 0))`, uid); err != nil {
			return err
		}
		qtx := r.db.Q.WithTx(tx)
		sent, err := qtx.CountRecentFriendRequests(ctx, uid)
		if err != nil {
			return err
		}
		if sent >= maxFriendRequestsPerDay {
			return ErrFriendRequestLimit
		}
		if err := qtx.AddFriend(ctx, postgres.AddFriendParams{
			ProfileID:       uid,
			FriendProfileID: fid,
			Status:          status,
		}); err != nil {
			return err
		}
		return tx.Commit(ctx)
	}
	return r.db.Q.AddFriend(ctx, postgres.AddFriendParams{
		ProfileID:       uid,
		FriendProfileID: fid,
		Status:          status,
	})
}

// AcceptFriend settles the pending request and writes the reciprocal row in
// one transaction, so a failed second write can never leave a friendship that
// only the requester sees.
func (r *Repository) AcceptFriend(ctx context.Context, profileID, requesterID string) (bool, error) {
	uid, requester, err := parseFriendPair(profileID, requesterID)
	if err != nil {
		return false, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	qtx := r.db.Q.WithTx(tx)
	rows, err := qtx.AcceptFriendRequest(ctx, postgres.AcceptFriendRequestParams{
		RequesterID: requester,
		ProfileID:   uid,
	})
	if err != nil || rows == 0 {
		return false, err
	}
	if err := qtx.AddFriend(ctx, postgres.AddFriendParams{
		ProfileID:       uid,
		FriendProfileID: requester,
		Status:          "accepted",
	}); err != nil {
		return false, err
	}
	return true, tx.Commit(ctx)
}

func (r *Repository) DeclineFriend(ctx context.Context, profileID, requesterID string) (bool, error) {
	uid, requester, err := parseFriendPair(profileID, requesterID)
	if err != nil {
		return false, err
	}
	rows, err := r.db.Q.DeclineFriendRequest(ctx, postgres.DeclineFriendRequestParams{
		RequesterID: requester,
		ProfileID:   uid,
	})
	return rows > 0, err
}

func parseFriendPair(profileID, requesterID string) (pgtype.UUID, pgtype.UUID, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return uid, pgtype.UUID{}, err
	}
	requester, err := database.ParseUUID(requesterID)
	if err != nil {
		return uid, requester, err
	}
	return uid, requester, nil
}

func (r *Repository) GetOrCreateDailyChallenge(ctx context.Context, date string) (map[string]any, error) {
	var d pgtype.Date
	if err := d.Scan(date); err != nil {
		return nil, err
	}
	row, err := r.db.Q.GetOrCreateDailyChallenge(ctx, d)
	if err != nil {
		return nil, err
	}
	return dailyChallengeToMap(row), nil
}

func (r *Repository) GetDailyChallenge(ctx context.Context, date string) (map[string]any, error) {
	var d pgtype.Date
	if err := d.Scan(date); err != nil {
		return nil, err
	}
	row, err := r.db.Q.GetDailyChallenge(ctx, d)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return dailyChallengeToMap(row), nil
}

func (r *Repository) StartDailyAttempt(ctx context.Context, profileID, date, nonce string) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	var d pgtype.Date
	if err := d.Scan(date); err != nil {
		return err
	}
	return r.db.Q.StartDailyAttempt(ctx, postgres.StartDailyAttemptParams{
		Nonce:         nonce,
		ProfileID:     uid,
		ChallengeDate: d,
	})
}

// OpenDailyAttempt implements Store. It rides daily_challenge_attempts_profile_idx.
func (r *Repository) OpenDailyAttempt(ctx context.Context, profileID, date string) (string, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return "", err
	}
	var d pgtype.Date
	if err := d.Scan(date); err != nil {
		return "", err
	}
	var nonce string
	err = r.db.Pool().QueryRow(ctx, `
select nonce from public.daily_challenge_attempts
where profile_id = $1 and challenge_date = $2 and consumed_at is null
order by created_at desc
limit 1`, uid, d).Scan(&nonce)
	if database.IsNoRows(err) {
		return "", nil
	}
	return nonce, err
}

func (r *Repository) DailyAttemptByNonce(ctx context.Context, nonce string) (*DailyAttempt, error) {
	row, err := r.db.Q.DailyAttemptByNonce(ctx, nonce)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &DailyAttempt{
		ProfileID: database.PgUUIDString(row.ProfileID),
		Date:      database.PgDateString(row.ChallengeDate),
		Consumed:  row.ConsumedAt.Valid,
	}, nil
}

// DailyScore implements Store: the profile's leaderboard score for date.
func (r *Repository) DailyScore(ctx context.Context, profileID, date string) (int, bool, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return 0, false, err
	}
	var d pgtype.Date
	if err := d.Scan(date); err != nil {
		return 0, false, err
	}
	var score int32
	err = r.db.Pool().QueryRow(ctx, `
select score from public.daily_challenge_scores
where challenge_date = $1 and profile_id = $2`, d, uid).Scan(&score)
	if database.IsNoRows(err) {
		return 0, false, nil
	}
	if err != nil {
		return 0, false, err
	}
	return int(score), true, nil
}

// ScoreDailyAttempt consumes the one-shot attempt and records its score in one
// transaction. Scored is false when the attempt was already consumed. A failed
// score write rolls the consumption back, so the learner keeps the attempt
// instead of losing it with nothing recorded.
//
// The first scored play of the day is kept (insert, do nothing on conflict),
// so a replay is practice and never raises the leaderboard. This deliberately
// bypasses public.submit_daily_score, which keeps greatest() (migration 002).
func (r *Repository) ScoreDailyAttempt(ctx context.Context, nonce, profileID, date string, score int) (DailyScoreResult, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return DailyScoreResult{}, err
	}
	var d pgtype.Date
	if err := d.Scan(date); err != nil {
		return DailyScoreResult{}, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return DailyScoreResult{}, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	qtx := r.db.Q.WithTx(tx)
	rows, err := qtx.ConsumeDailyAttempt(ctx, postgres.ConsumeDailyAttemptParams{
		Nonce:     nonce,
		ProfileID: uid,
	})
	if err != nil || rows == 0 {
		return DailyScoreResult{}, err
	}
	tag, err := tx.Exec(ctx, `
insert into public.daily_challenge_scores (challenge_date, profile_id, score)
values ($1, $2, $3)
on conflict (challenge_date, profile_id) do nothing`, d, uid, int32(score))
	if err != nil {
		return DailyScoreResult{}, err
	}
	out := DailyScoreResult{Scored: true, Counted: tag.RowsAffected() == 1, Standing: score}
	if !out.Counted {
		var standing int32
		if err := tx.QueryRow(ctx, `
select score from public.daily_challenge_scores
where challenge_date = $1 and profile_id = $2`, d, uid).Scan(&standing); err != nil {
			return DailyScoreResult{}, err
		}
		out.Standing = int(standing)
	}
	return out, tx.Commit(ctx)
}

// ResetDojoProgress deletes the profile's Dojo aggregate rows, the
// `dojo:<gameId>` rows the Dojo progress sync keeps in problem_progress.
func (r *Repository) ResetDojoProgress(ctx context.Context, profileID string) (int64, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return 0, err
	}
	tag, err := r.db.Pool().Exec(ctx, `
delete from public.problem_progress
where profile_id = $1 and problem_id like 'dojo:%'`, uid)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}

func (r *Repository) ListGames(ctx context.Context) ([]map[string]any, error) {
	rows, err := r.db.Q.ListActiveGames(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]map[string]any, 0, len(rows))
	for _, g := range rows {
		out = append(out, listActiveGameRowToMap(g))
	}
	return out, nil
}

func (r *Repository) GetGame(ctx context.Context, id string) (map[string]any, error) {
	g, err := r.db.Q.GetGameByID(ctx, id)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, err
	}
	m := getGameByIDRowToMap(g)
	return m, nil
}

func gameStatToMap(s postgres.GameStat) map[string]any {
	return map[string]any{
		"profile_id":     database.PgUUIDString(s.ProfileID),
		"game_id":        s.GameID,
		"mmr":            s.Mmr,
		"wins":           s.Wins,
		"losses":         s.Losses,
		"draws":          s.Draws,
		"streak":         s.Streak,
		"best_streak":    s.BestStreak,
		"matches_played": s.MatchesPlayed,
		"updated_at":     database.PgTimestamptzRFC3339(s.UpdatedAt),
	}
}

func roomToMap(r postgres.Room) map[string]any {
	return map[string]any{
		"code":            r.Code,
		"host_profile_id": database.PgUUIDString(r.HostProfileID),
		"title":           database.PgTextString(r.Title),
		"game_id":         database.PgTextString(r.GameID),
		"mode":            r.Mode,
		"capacity":        r.Capacity,
		"is_public":       r.IsPublic,
		"created_at":      database.PgTimestamptzRFC3339(r.CreatedAt),
		"last_active_at":  database.PgTimestamptzRFC3339(r.LastActiveAt),
	}
}

func friendToMap(f postgres.ListFriendsRow) map[string]any {
	direction := "outgoing"
	if f.Incoming {
		direction = "incoming"
	}
	return map[string]any{
		"profile_id":        database.PgUUIDString(f.ProfileID),
		"friend_profile_id": database.PgUUIDString(f.FriendProfileID),
		"status":            f.Status,
		"direction":         direction,
		"created_at":        database.PgTimestamptzRFC3339(f.CreatedAt),
	}
}

func achievementToMap(a postgres.ListAchievementsRow) map[string]any {
	return map[string]any{
		"id":          a.ID,
		"title":       a.Title,
		"description": a.Description,
		"icon":        a.Icon,
		"points":      a.Points,
		"sort_order":  a.SortOrder,
	}
}

func dailyChallengeToMap(d postgres.DailyChallenge) map[string]any {
	return map[string]any{
		"challenge_date": database.PgDateString(d.ChallengeDate),
		"game_id":        d.GameID,
		"seed":           d.Seed,
		"config":         database.JSONBytesToAny(d.Config),
		"created_at":     database.PgTimestamptzRFC3339(d.CreatedAt),
	}
}

func matchHistoryToMap(r postgres.MatchHistoryRow) map[string]any {
	return map[string]any{
		"id":           database.PgUUIDString(r.ID),
		"match_id":     database.PgUUIDString(r.MatchID),
		"profile_id":   database.PgUUIDString(r.ProfileID),
		"display_name": r.DisplayName,
		"placement":    r.Placement,
		"score":        r.Score,
		"mmr_before":   database.PgInt4Int(r.MmrBefore),
		"mmr_after":    database.PgInt4Int(r.MmrAfter),
		"created_at":   database.PgTimestamptzRFC3339(r.CreatedAt),
		"match":        database.JSONBytesToAny(r.Match),
	}
}

func leaderboardGameToMap(r postgres.LeaderboardGameRow) map[string]any {
	return map[string]any{
		"rank":           r.Rank,
		"profile_id":     database.PgUUIDString(r.ProfileID),
		"display_name":   r.DisplayName,
		"avatar_seed":    r.AvatarSeed,
		"level":          database.PgInt4Int(r.Level),
		"mmr":            r.Mmr,
		"wins":           r.Wins,
		"losses":         r.Losses,
		"matches_played": r.MatchesPlayed,
	}
}

func leaderboardGlobalToMap(r postgres.LeaderboardGlobalAccountsRow) map[string]any {
	return map[string]any{
		"rank":         r.Rank,
		"profile_id":   database.PgUUIDString(r.ProfileID),
		"display_name": r.DisplayName,
		"avatar_seed":  r.AvatarSeed,
		"level":        database.PgInt4Int(r.Level),
		"xp":           r.Xp,
	}
}

func leaderboardRecentToMap(r postgres.LeaderboardRecentRow) map[string]any {
	return map[string]any{
		"rank":         r.Rank,
		"profile_id":   database.PgUUIDString(r.ProfileID),
		"display_name": r.DisplayName,
		"avatar_seed":  r.AvatarSeed,
		"level":        database.PgInt4Int(r.Level),
		"wins":         r.Wins,
	}
}
