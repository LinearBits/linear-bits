package games

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

// handleDailyChallenge serves the puzzle for a date. Only an identified caller
// asking for today can cause a row to be created: get_or_create_daily_challenge
// inserts, so an open create path let anyone materialise challenges for any
// date, past or future. Signed-in callers additionally receive a one-shot
// attempt ticket, which is the only way to submit a score.
func (h *Handler) handleDailyChallenge(w http.ResponseWriter, r *http.Request) {
	date := r.URL.Query().Get("date")
	today := time.Now().UTC().Format(dateLayout)
	if date == "" {
		date = today
	}
	if !validChallengeDate(date) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid date")
		return
	}
	// Guests may read the puzzle: a missing or stale session (401) is simply
	// "no profile". Anything else (suspended, outage) still surfaces.
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code == http.StatusUnauthorized {
		p, code = nil, 0
	}
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	// The admin's read-only view of a learner reads the puzzle but must not
	// create rows or mint attempt tickets in that learner's account.
	if auth, ok := h.auth.(interface{ IsImpersonating(context.Context) bool }); ok && p != nil && auth.IsImpersonating(r.Context()) {
		p = nil
	}
	var (
		row map[string]any
		err error
	)
	if date == today && p != nil {
		row, err = h.repo.GetOrCreateDailyChallenge(r.Context(), date)
	} else {
		row, err = h.repo.GetDailyChallenge(r.Context(), date)
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if row == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if date == today && p != nil && !p.IsAnonymous {
		// Every dashboard load reads this route, so a ticket the caller has not
		// played yet is handed back rather than minting a row per page view.
		nonce, err := h.repo.OpenDailyAttempt(r.Context(), p.ID, date)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
			return
		}
		if nonce == "" {
			if nonce, err = newAttemptNonce(); err != nil {
				httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
				return
			}
			if err := h.repo.StartDailyAttempt(r.Context(), p.ID, date, nonce); err != nil {
				httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
				return
			}
		}
		// A ticket after the day's scored play is practice: the client says
		// so before the learner starts, and the leaderboard keeps that score.
		standing, scored, err := h.repo.DailyScore(r.Context(), p.ID, date)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
			return
		}
		seed, _ := row["seed"].(string)
		attempt := map[string]any{"nonce": nonce, "rounds": dailyRounds(seed), "practice": scored}
		if scored {
			attempt["leaderboard_score"] = standing
		}
		row["attempt"] = attempt
	}
	publicRow := make(map[string]any, len(row))
	for k, v := range row {
		if k == "seed" {
			continue
		}
		publicRow[k] = v
	}
	httputil.WriteJSON(w, http.StatusOK, publicRow)
}

const maxDailyChallengeScore = 10_000

// handleDailyScore grades a daily-challenge submission. The caller sends the
// answers and the ticket it was issued; it never sends a score, and it cannot
// pick the date — a self-reported number for an arbitrary date made every
// historical leaderboard forgeable.
func (h *Handler) handleDailyScore(w http.ResponseWriter, r *http.Request) {
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return
	}
	var body struct {
		Date    string `json:"date"`
		Nonce   string `json:"nonce"`
		Answers []int  `json:"answers"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	if body.Nonce == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "missing attempt nonce")
		return
	}
	if !storableText(body.Nonce) {
		httputil.WriteErr(w, http.StatusForbidden, "unknown attempt")
		return
	}
	if len(body.Answers) > dailyChallengeRounds {
		httputil.WriteErr(w, http.StatusBadRequest, "too many answers")
		return
	}
	attempt, err := h.repo.DailyAttemptByNonce(r.Context(), body.Nonce)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "submit failed")
		return
	}
	if attempt == nil || attempt.ProfileID != p.ID {
		httputil.WriteErr(w, http.StatusForbidden, "unknown attempt")
		return
	}
	if body.Date != "" && body.Date != attempt.Date {
		httputil.WriteErr(w, http.StatusBadRequest, "date does not match attempt")
		return
	}
	challenge, err := h.repo.GetDailyChallenge(r.Context(), attempt.Date)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "submit failed")
		return
	}
	if challenge == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	seed, _ := challenge["seed"].(string)
	if strings.TrimSpace(seed) == "" {
		httputil.WriteErr(w, http.StatusInternalServerError, "invalid challenge seed")
		return
	}
	score, correct := scoreDailyAnswers(seed, body.Answers)
	result, err := h.repo.ScoreDailyAttempt(r.Context(), body.Nonce, p.ID, attempt.Date, score)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "submit failed")
		return
	}
	if !result.Scored {
		httputil.WriteErr(w, http.StatusConflict, "attempt already scored")
		return
	}
	// practice: a replay after the day's first scored play. It is graded, but
	// leaderboard_score stays the first play's score.
	httputil.WriteJSON(w, http.StatusOK, dailySubmitResponse{
		Date:             attempt.Date,
		Score:            score,
		Correct:          correct,
		Rounds:           dailyChallengeRounds,
		Practice:         !result.Counted,
		LeaderboardScore: result.Standing,
	})
}

type dailySubmitResponse struct {
	Date             string `json:"date"`
	Score            int    `json:"score"`
	Correct          int    `json:"correct"`
	Rounds           int    `json:"rounds"`
	Practice         bool   `json:"practice"`
	LeaderboardScore int    `json:"leaderboard_score"`
}
