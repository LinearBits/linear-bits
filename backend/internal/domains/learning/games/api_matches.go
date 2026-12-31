package games

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// Bounds on a submitted match result, which learn.submit_match_result stores
// and turns into ratings and XP as reported.
const (
	// A room holds at most 8 players (the capacity check on learn.rooms), so a
	// match has no more participants than that.
	maxMatchParticipants = 8
	maxMatchNameRunes    = 120
	// Scores stay inside the integer columns the function writes them to.
	maxMatchScore         = 1_000_000_000
	maxMatchMetadataBytes = 8 << 10
)

func (h *Handler) handleStatsMe(w http.ResponseWriter, r *http.Request) {
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if p == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return
	}
	stats, err := h.repo.GameStats(r.Context(), p.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if stats == nil {
		stats = []map[string]any{}
	}
	httputil.WriteJSON(w, http.StatusOK, stats)
}

func (h *Handler) handleMatchesMe(w http.ResponseWriter, r *http.Request) {
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if p == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return
	}
	limit := 25
	history, err := h.repo.MatchHistory(r.Context(), p.ID, limit)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if history == nil {
		history = []map[string]any{}
	}
	httputil.WriteJSON(w, http.StatusOK, history)
}

// matchParticipant mirrors the participant rows submit_match_result reads. Only
// ProfileID is security-relevant: it decides whose stats and leaderboard standing
// the row updates.
type matchParticipant struct {
	ProfileID   *string `json:"profile_id"`
	DisplayName string  `json:"display_name,omitempty"`
	Placement   *int    `json:"placement,omitempty"`
	Score       *int    `json:"score,omitempty"`
}

// bindParticipantsToCaller keeps the caller's own participant row and detaches
// every other row from its claimed account. The submitter reports the match it
// played in; each opponent's own client reports its own row. Without this any
// caller could post arbitrary placements for arbitrary profile IDs.
func bindParticipantsToCaller(
	raw json.RawMessage,
	profileID string,
) (json.RawMessage, error) {
	var rows []matchParticipant
	if err := json.Unmarshal(raw, &rows); err != nil {
		return nil, err
	}
	sawCaller := false
	for i := range rows {
		if rows[i].ProfileID != nil && *rows[i].ProfileID == profileID {
			// XP and stats are awarded per row: a caller listed eight times
			// collected eight results from one match.
			if sawCaller {
				return nil, matchRefusal("a player can appear in a match only once")
			}
			sawCaller = true
			continue
		}
		rows[i].ProfileID = nil
	}
	if !sawCaller {
		return nil, errNotAParticipant
	}
	if err := validateMatchParticipants(rows); err != nil {
		return nil, err
	}
	return json.Marshal(rows)
}

var errNotAParticipant = errors.New("caller is not a participant in this match")

// matchRefusal is the reason a submitted result was turned away, written for
// the caller (it becomes the 400 body).
type matchRefusal string

func (e matchRefusal) Error() string { return string(e) }

// validateMatchParticipants holds each reported row to the match it belongs to.
// submit_match_result trusts what it is given: a placement of -60000000 against
// one opponent became a rating change of about +1.9 billion, and an unbounded
// score or name was stored as sent. Placements are bounded by the number of
// rows (ties allowed), so a claim can still be wrong but no longer absurd.
func validateMatchParticipants(rows []matchParticipant) error {
	if len(rows) < 2 {
		return matchRefusal("a match requires at least 2 participants")
	}
	if len(rows) > maxMatchParticipants {
		return matchRefusal(fmt.Sprintf("a match has at most %d participants", maxMatchParticipants))
	}
	for _, row := range rows {
		if utf8.RuneCountInString(row.DisplayName) > maxMatchNameRunes {
			return matchRefusal(fmt.Sprintf("display_name must be %d characters or fewer", maxMatchNameRunes))
		}
		if !storableText(row.DisplayName) {
			return matchRefusal("display_name contains characters that cannot be stored")
		}
		if row.Placement != nil && (*row.Placement < 1 || *row.Placement > len(rows)) {
			return matchRefusal(fmt.Sprintf("placement must be between 1 and %d", len(rows)))
		}
		if row.Score != nil && (*row.Score < -maxMatchScore || *row.Score > maxMatchScore) {
			return matchRefusal(fmt.Sprintf("score must be between %d and %d", -maxMatchScore, maxMatchScore))
		}
	}
	return nil
}

func (h *Handler) handleSubmitMatch(w http.ResponseWriter, r *http.Request) {
	// Match results feed stats, leaderboards and achievements, so the writer has
	// to be an identified caller and may only write its own row.
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	// Anonymous guests are excluded too: a throwaway session that can post match
	// results farms XP straight onto the global leaderboard.
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return
	}
	hourlyLimit, dailyLimit := h.effectiveMatchLimits(r.Context())
	if h.matchLimit != nil && !h.matchLimit.AllowWithLimit(p.ID, hourlyLimit, time.Hour) {
		w.Header().Set("Retry-After", "60")
		httputil.WriteErr(w, http.StatusTooManyRequests, "too many match results")
		return
	}
	var body struct {
		GameID       string          `json:"gameId"`
		RoomCode     *string         `json:"roomCode"`
		Mode         string          `json:"mode"`
		Participants json.RawMessage `json:"participants"`
		Metadata     json.RawMessage `json:"metadata"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteDecodeErr(w, err, "invalid json", "this match result is too large")
		return
	}
	participants, err := bindParticipantsToCaller(body.Participants, p.ID)
	if err != nil {
		var refusal matchRefusal
		switch {
		case errors.Is(err, errNotAParticipant):
			httputil.WriteErr(w, http.StatusForbidden, "caller must be a match participant")
		case errors.As(err, &refusal):
			httputil.WriteErr(w, http.StatusBadRequest, refusal.Error())
		default:
			httputil.WriteErr(w, http.StatusBadRequest, "invalid participants")
		}
		return
	}
	room := ""
	if body.RoomCode != nil {
		room = *body.RoomCode
	}
	if len(room) > maxRoomCodeLen {
		httputil.WriteErr(w, http.StatusBadRequest, fmt.Sprintf("roomCode must be %d characters or fewer", maxRoomCodeLen))
		return
	}
	if !storableText(room) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid roomCode")
		return
	}
	// The table refuses anything else (and an empty mode) with a 500.
	if !validMatchMode(body.Mode) {
		httputil.WriteErr(w, http.StatusBadRequest, "mode must be duel, ffa or tournament")
		return
	}
	if len(body.Metadata) > maxMatchMetadataBytes {
		httputil.WriteErr(w, http.StatusBadRequest, fmt.Sprintf("metadata must be %d bytes or fewer", maxMatchMetadataBytes))
		return
	}
	// A result for a game the catalog does not list would still rate its caller
	// and open a leaderboard under whatever name was sent. The id is bounded
	// first so the lookup never carries a megabyte of caller text.
	if body.GameID == "" || len(body.GameID) > maxGameIDLen || !storableText(body.GameID) {
		httputil.WriteErr(w, http.StatusBadRequest, "unknown game")
		return
	}
	game, err := h.repo.GetGame(r.Context(), body.GameID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if game == nil {
		httputil.WriteErr(w, http.StatusBadRequest, "unknown game")
		return
	}
	if gameRetired(game) {
		httputil.WriteErr(w, http.StatusBadRequest, "game is no longer rated")
		return
	}
	meta := body.Metadata
	if meta == nil {
		meta = json.RawMessage(`{}`)
	}
	if meta, err = database.JSONBSafe(meta); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid metadata")
		return
	}
	// The in-process bucket is per replica; the recorded count is the
	// ceiling every replica shares.
	recent, err := h.repo.RecentMatchResults(r.Context(), p.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if recent >= dailyLimit || (h.dailyResults != nil && !h.dailyResults.AllowWithLimit(p.ID, dailyLimit, 24*time.Hour)) {
		w.Header().Set("Retry-After", "3600")
		httputil.WriteErr(w, http.StatusTooManyRequests, "daily match result limit reached")
		return
	}
	var out json.RawMessage
	if budgeted, ok := h.repo.(dailyMatchBudgetStore); ok {
		out, err = budgeted.SubmitMatchResultWithinDailyLimit(
			r.Context(), p.ID, body.GameID, room, body.Mode, participants, meta, dailyLimit,
		)
	} else {
		out, err = h.repo.SubmitMatchResult(r.Context(), body.GameID, room, body.Mode, participants, meta)
	}
	if errors.Is(err, ErrDailyMatchLimit) {
		w.Header().Set("Retry-After", "3600")
		httputil.WriteErr(w, http.StatusTooManyRequests, "daily match result limit reached")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "submit failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}
