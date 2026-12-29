// Package games handles multiplayer algorithmic games and matchmaking.
package games

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/realtime/hub"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/ratelimit"
)

var (
	ErrInvalidFriendID = errors.New("invalid friend id")
	ErrFriendNotFound  = errors.New("friend not found")
	// ErrFriendRequestLimit means the caller sent maxFriendRequestsPerDay
	// requests in the last day; leaderboard ids are public, so this bounds spam.
	ErrFriendRequestLimit = errors.New("friend request limit reached")
	// ErrDailyMatchLimit means the caller recorded matchResultsPerDay rated
	// results in the last 24h under the shared Postgres advisory lock.
	ErrDailyMatchLimit = errors.New("daily match result limit reached")
	// ErrRoomNotHost means the room code is already held by another host.
	ErrRoomNotHost = errors.New("room belongs to another host")
)

type dailyMatchBudgetStore interface {
	SubmitMatchResultWithinDailyLimit(
		ctx context.Context,
		profileID, game, room, mode string,
		participants, metadata json.RawMessage,
		dailyLimit int,
	) (json.RawMessage, error)
}

// Store defines the data access methods required by this domain.
type Store interface {
	GameStats(ctx context.Context, profileID string) ([]map[string]any, error)
	MatchHistory(ctx context.Context, profileID string, limit int) ([]map[string]any, error)
	SubmitMatchResult(ctx context.Context, game, room, mode string, participants json.RawMessage, metadata json.RawMessage) (json.RawMessage, error)
	// RecentMatchResults counts the results that rated profileID in the last day.
	RecentMatchResults(ctx context.Context, profileID string) (int, error)
	LeaderboardGame(ctx context.Context, game string, limit int) ([]map[string]any, error)
	LeaderboardGlobal(ctx context.Context, limit int) ([]map[string]any, error)
	LeaderboardRecent(ctx context.Context, since time.Time, game *string, limit int) ([]map[string]any, error)
	ListAchievements(ctx context.Context) ([]map[string]any, error)
	UnlockedAchievementIDs(ctx context.Context, profileID string) ([]string, error)
	UnlockAchievement(ctx context.Context, profileID, achID string) error
	AchievementEvidence(ctx context.Context, profileID string) (AchievementEvidence, error)
	UpsertRoom(ctx context.Context, row map[string]any) (map[string]any, error)
	GetRoom(ctx context.Context, code string) (map[string]any, error)
	ListPublicRooms(ctx context.Context, limit int) ([]map[string]any, error)
	TouchRoom(ctx context.Context, code string) error
	ListFriends(ctx context.Context, profileID string) ([]map[string]any, error)
	AddFriend(ctx context.Context, profileID, friendID, status string) error
	// AcceptFriend settles a pending request addressed to profileID and
	// writes the reciprocal accepted row atomically; false when none is pending.
	AcceptFriend(ctx context.Context, profileID, requesterID string) (bool, error)
	DeclineFriend(ctx context.Context, profileID, requesterID string) (bool, error)
	GetOrCreateDailyChallenge(ctx context.Context, date string) (map[string]any, error)
	GetDailyChallenge(ctx context.Context, date string) (map[string]any, error)
	StartDailyAttempt(ctx context.Context, profileID, date, nonce string) error
	// OpenDailyAttempt returns the profile's newest unscored ticket for date, or
	// "" when every ticket it holds has been scored.
	OpenDailyAttempt(ctx context.Context, profileID, date string) (string, error)
	DailyAttemptByNonce(ctx context.Context, nonce string) (*DailyAttempt, error)
	// DailyScore returns the profile's leaderboard score for date; false when
	// it has not scored a play that day.
	DailyScore(ctx context.Context, profileID, date string) (int, bool, error)
	// ScoreDailyAttempt atomically consumes a one-shot attempt and records its
	// score when it is the day's first; Scored is false when the attempt was
	// already consumed.
	ScoreDailyAttempt(ctx context.Context, nonce, profileID, date string, score int) (DailyScoreResult, error)
	ListGames(ctx context.Context) ([]map[string]any, error)
	GetGame(ctx context.Context, id string) (map[string]any, error)
	// ResetDojoProgress deletes the profile's Dojo game completions and returns
	// how many game rows it removed.
	ResetDojoProgress(ctx context.Context, profileID string) (int64, error)
}

type Handler struct {
	repo Store
	auth identitykit.Authenticator
	// boards caches the public leaderboards for a short time.
	boards leaderboardCache
	// matchLimit bounds result submissions per profile. A caller always wins
	// against the rows it detaches, so unbounded replays farmed XP and rating.
	matchLimit *ratelimit.Keyed
	// dailyResults caps the accepted results per profile per day; only a
	// result about to be recorded spends from it.
	dailyResults *ratelimit.Keyed
	// matchLimits optionally overrides the hourly/daily caps from runtime config.
	matchLimits func(ctx context.Context) (hourly, daily int)
}

// HandlerOption configures optional dependencies on a games Handler.
type HandlerOption func(*Handler)

// WithMatchLimits installs a live provider for per-profile hourly and daily match caps.
func WithMatchLimits(fn func(ctx context.Context) (hourly, daily int)) HandlerOption {
	return func(h *Handler) {
		h.matchLimits = fn
	}
}

func NewHandler(repo Store, auth identitykit.Authenticator, opts ...HandlerOption) *Handler {
	h := &Handler{
		repo: repo, auth: auth,
		matchLimit:   ratelimit.NewKeyed(matchSubmitsPerHour, time.Hour),
		dailyResults: ratelimit.NewKeyed(matchResultsPerDay, 24*time.Hour),
	}
	for _, opt := range opts {
		if opt != nil {
			opt(h)
		}
	}
	return h
}

func (h *Handler) effectiveMatchLimits(ctx context.Context) (int, int) {
	hourly, daily := matchSubmitsPerHour, matchResultsPerDay
	if h != nil && h.matchLimits != nil {
		if lHourly, lDaily := h.matchLimits(ctx); lHourly > 0 && lDaily > 0 {
			hourly, daily = lHourly, lDaily
		}
	}
	return hourly, daily
}

func (h *Handler) Register(mux httproute.Router) {
	savedGuest := httproute.With(mux, httproute.Entitlement(entitlementkit.FlagPersonalization), httproute.Access(httproute.Guest))
	saved := httproute.With(mux, httproute.Entitlement(entitlementkit.FlagPersonalization), httproute.Access(httproute.User))
	user := httproute.With(mux, httproute.Free(), httproute.Access(httproute.User))
	open := httproute.With(mux, httproute.Free(), httproute.Access(httproute.Public))
	delegated := httproute.With(mux, httproute.Free(), httproute.Access(httproute.Delegated))
	savedGuest.HandleFunc("GET /api/stats/me", h.handleStatsMe)
	savedGuest.HandleFunc("GET /api/matches/me", h.handleMatchesMe)
	saved.HandleFunc("POST /api/matches", h.handleSubmitMatch)

	open.HandleFunc("GET /api/leaderboard/game/{game}", h.handleLeaderboardGame)
	open.HandleFunc("GET /api/leaderboard/global", h.handleLeaderboardGlobal)
	open.HandleFunc("GET /api/leaderboard/recent", h.handleLeaderboardRecent)

	delegated.HandleFunc("GET /api/achievements", h.handleAchievements)
	user.HandleFunc("POST /api/achievements/evaluate", h.handleAchievementAction)
	user.HandleFunc("POST /api/achievements/{achID}", h.handleAchievementAction)

	open.HandleFunc("GET /api/rooms/public", h.handleRoomsPublic)
	delegated.HandleFunc("GET /api/rooms/{code}", h.handleGetRoom)
	user.HandleFunc("PUT /api/rooms/{code}", h.handleUpsertRoom)
	user.HandleFunc("POST /api/rooms/{code}/touch", h.handleRoomTouch)

	user.HandleFunc("GET /api/friends", h.handleGetFriends)
	user.HandleFunc("POST /api/friends", h.handleAddFriend)
	user.HandleFunc("POST /api/friends/{requesterID}/accept", h.handleAcceptFriend)
	user.HandleFunc("POST /api/friends/{requesterID}/decline", h.handleDeclineFriend)

	delegated.HandleFunc("GET /api/daily-challenge", h.handleDailyChallenge)
	user.HandleFunc("POST /api/daily-challenge/score", h.handleDailyScore)

	open.HandleFunc("GET /api/games", h.handleListGames)
	open.HandleFunc("GET /api/games/{id}", h.handleGetGame)

	user.HandleFunc("DELETE /api/dojo/progress", h.handleResetDojoProgress)
}

func (h *Handler) handleLeaderboardGame(w http.ResponseWriter, r *http.Request) {
	game := r.PathValue("game")
	// No catalog game id is longer than this; past it the key skips the cache
	// and every request is a fresh ranking query (see leaderboardKeyMax).
	if game == "" || len(game) > maxGameIDLen || !storableText(game) {
		httputil.WriteErr(w, http.StatusBadRequest, "unknown game")
		return
	}
	rows, err := h.boards.get(r.Context(), "game|"+game, func(ctx context.Context) ([]map[string]any, error) {
		return h.repo.LeaderboardGame(ctx, game, 50)
	})
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, rows)
}

func (h *Handler) handleLeaderboardGlobal(w http.ResponseWriter, r *http.Request) {
	rows, err := h.boards.get(r.Context(), "global", func(ctx context.Context) ([]map[string]any, error) {
		return h.repo.LeaderboardGlobal(ctx, 50)
	})
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, rows)
}

// maxRecentLeaderboardWindow caps how far back the unauthenticated recent board
// may reach. Without it a caller passes since=1970 and every request aggregates
// the whole match table.
const maxRecentLeaderboardWindow = 30 * 24 * time.Hour

func (h *Handler) handleLeaderboardRecent(w http.ResponseWriter, r *http.Request) {
	sinceStr := r.URL.Query().Get("since")
	since, err := time.Parse(time.RFC3339Nano, sinceStr)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid since")
		return
	}
	if oldest := time.Now().Add(-maxRecentLeaderboardWindow); since.Before(oldest) {
		since = oldest
	}
	var game *string
	if g := r.URL.Query().Get("game"); g != "" {
		if len(g) > maxGameIDLen || !storableText(g) {
			httputil.WriteErr(w, http.StatusBadRequest, "unknown game")
			return
		}
		game = &g
	}
	// Keyed by the minute the window opens: callers ask for "the last 24 hours" with
	// a fresh timestamp every time, and a second's difference changes nothing.
	key := "recent|" + since.UTC().Truncate(time.Minute).Format(time.RFC3339)
	if game != nil {
		key += "|" + *game
	}
	rows, err := h.boards.get(r.Context(), key, func(ctx context.Context) ([]map[string]any, error) {
		return h.repo.LeaderboardRecent(ctx, since, game, 50)
	})
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, rows)
}

func (h *Handler) handleAchievements(w http.ResponseWriter, r *http.Request) {
	if r.URL.Query().Get("unlocked") == "1" {
		p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
		if code != 0 {
			httputil.WriteErr(w, code, msg)
			return
		}
		if p == nil || p.IsAnonymous {
			httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
			return
		}
		ids, err := h.repo.UnlockedAchievementIDs(r.Context(), p.ID)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
			return
		}
		httputil.WriteJSON(w, http.StatusOK, ids)
		return
	}
	list, err := h.repo.ListAchievements(r.Context())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, list)
}

type achievementsResponse struct {
	Unlocked []string `json:"unlocked"`
}

type dojoResetResponse struct {
	Cleared int64 `json:"cleared"`
}

// handleAchievementAction re-evaluates the caller's achievements. The path id
// is ignored on purpose: the client may ask for an evaluation but naming the
// reward used to be enough to be granted it.
func (h *Handler) handleAchievementAction(w http.ResponseWriter, r *http.Request) {
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return
	}
	granted, err := h.evaluateAchievements(r.Context(), p.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "evaluation failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, achievementsResponse{Unlocked: granted})
}

// Bounds on the free-text columns of learn.rooms and learn.matches, neither of
// which has a length check. A room code is at most hub.MaxRoomCodeLength
// characters because that is as many as the realtime hub will keep (a longer one
// could never be joined); titles and game ids sit well above anything the lobby
// produces.
const (
	maxRoomTitleRunes = 120
	maxGameIDLen      = 64
	maxRoomCodeLen    = hub.MaxRoomCodeLength
	minRoomCapacity   = 2
)

// storableText reports whether Postgres will take s as a text parameter. It
// refuses NUL and invalid UTF-8 outright (SQLSTATE 22021), so caller text
// carrying either could only ever come back as a 500.
func storableText(s string) bool {
	return utf8.ValidString(s) && !strings.ContainsRune(s, 0)
}

// validMatchMode mirrors the mode check constraint shared by learn.rooms and
// learn.matches.
func validMatchMode(mode string) bool {
	switch mode {
	case "duel", "ffa", "tournament":
		return true
	}
	return false
}

func (h *Handler) handleListGames(w http.ResponseWriter, r *http.Request) {
	games, err := h.repo.ListGames(r.Context())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if games == nil {
		games = []map[string]any{}
	}
	httputil.WriteJSON(w, http.StatusOK, games)
}

// handleResetDojoProgress erases the caller's own Dojo completions. The
// progress sync only ever raises a game's completion total on the server, so a
// reset that cleared just the browser came back on the next pull.
func (h *Handler) handleResetDojoProgress(w http.ResponseWriter, r *http.Request) {
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return
	}
	cleared, err := h.repo.ResetDojoProgress(r.Context(), p.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "reset failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, dojoResetResponse{Cleared: cleared})
}

func (h *Handler) handleGetGame(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !storableText(id) {
		httputil.WriteErr(w, http.StatusNotFound, "game not found")
		return
	}
	game, err := h.repo.GetGame(r.Context(), id)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if game == nil {
		httputil.WriteErr(w, http.StatusNotFound, "game not found")
		return
	}
	if gameRetired(game) {
		httputil.WriteErr(w, http.StatusGone, "game retired")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, game)
}

// gameRetired reports whether the catalog row was deactivated: it stays for
// history, but takes no new rated results and is not served as playable.
func gameRetired(game map[string]any) bool {
	active, ok := game["active"].(bool)
	return ok && !active
}
