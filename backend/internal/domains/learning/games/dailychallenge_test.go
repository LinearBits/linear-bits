package games

import (
	"context"
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func todayUTC() string { return time.Now().UTC().Format(dateLayout) }

func issueAttempt(t *testing.T, h *Handler, store *fakeStore) string {
	t.Helper()
	rec := serveGames(t, h, "GET", "/api/daily-challenge", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("challenge status = %d: %s", rec.Code, rec.Body.String())
	}
	var body struct {
		Attempt struct {
			Nonce string `json:"nonce"`
		} `json:"attempt"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode challenge: %v", err)
	}
	if body.Attempt.Nonce == "" {
		t.Fatal("signed-in caller was served no attempt ticket")
	}
	if len(store.startedNonce) == 0 {
		t.Fatal("attempt was not recorded")
	}
	return body.Attempt.Nonce
}

func answersFor(seed string, correct int) string {
	specs := dailyRoundSpecs(seed)
	parts := make([]string, len(specs))
	for i, spec := range specs {
		value := spec.answer
		if i >= correct {
			value = spec.answer + 1
		}
		parts[i] = strconv.Itoa(value)
	}
	return "[" + strings.Join(parts, ",") + "]"
}

func TestDailyChallengeRejectsUnauthenticatedInsert(t *testing.T) {
	store := &fakeStore{}
	h := NewHandler(store, fakeAuth{})

	rec := serveGames(t, h, "GET", "/api/daily-challenge?date=2020-01-01", "")
	if rec.Code != http.StatusNotFound {
		t.Fatalf("status = %d, want 404: %s", rec.Code, rec.Body.String())
	}
	if len(store.createdDates) != 0 {
		t.Fatalf("unauthenticated caller created challenges for %v", store.createdDates)
	}
}

// The real authenticator answers a session-less request with 401; the daily
// puzzle is guest-readable, so that must read as "no profile", not a refusal.
func TestDailyChallengeTreatsMissingSessionAsGuest(t *testing.T) {
	store := &fakeStore{}
	h := NewHandler(store, fakeAuth{code: http.StatusUnauthorized, msg: "missing session"})

	rec := serveGames(t, h, "GET", "/api/daily-challenge?date=2020-01-01", "")
	if rec.Code != http.StatusNotFound {
		t.Fatalf("status = %d, want 404 (guest read): %s", rec.Code, rec.Body.String())
	}
	if len(store.createdDates) != 0 {
		t.Fatalf("guest created challenges for %v", store.createdDates)
	}

	h = NewHandler(store, fakeAuth{code: http.StatusForbidden, msg: "account suspended"})
	rec = serveGames(t, h, "GET", "/api/daily-challenge", "")
	if rec.Code != http.StatusForbidden {
		t.Fatalf("suspended status = %d, want 403", rec.Code)
	}
}

func TestDailyChallengeDoesNotCreatePastDatesForSignedInCallers(t *testing.T) {
	store := &fakeStore{}
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "me"}})

	rec := serveGames(t, h, "GET", "/api/daily-challenge?date=2020-01-01", "")
	if rec.Code != http.StatusNotFound {
		t.Fatalf("status = %d, want 404", rec.Code)
	}
	if len(store.createdDates) != 0 {
		t.Fatalf("created challenges for %v", store.createdDates)
	}
}

func TestDailyScoreIsServerComputedFromAnswers(t *testing.T) {
	store := &fakeStore{}
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "me"}})
	nonce := issueAttempt(t, h, store)
	seed := store.challenges[todayUTC()]["seed"].(string)

	body := `{"nonce":"` + nonce + `","answers":` + answersFor(seed, 3) + `,"score":10000}`
	rec := serveGames(t, h, "POST", "/api/daily-challenge/score", body)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200: %s", rec.Code, rec.Body.String())
	}
	if len(store.dailyScores) != 1 {
		t.Fatalf("want one recorded score, got %v", store.dailyScores)
	}
	got := store.dailyScores[0]
	if got.score != 3*dailyRoundPoints {
		t.Fatalf("score = %d, want %d (client-claimed 10000 must be ignored)", got.score, 3*dailyRoundPoints)
	}
	if got.date != todayUTC() {
		t.Fatalf("date = %q, want %q", got.date, todayUTC())
	}
}

func TestDailyScoreRequiresAnIssuedAttempt(t *testing.T) {
	store := &fakeStore{}
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "me"}})

	rec := serveGames(t, h, "POST", "/api/daily-challenge/score", `{"date":"2020-01-01","score":10000}`)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", rec.Code)
	}
	rec = serveGames(t, h, "POST", "/api/daily-challenge/score", `{"nonce":"forged","answers":[1]}`)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("forged nonce: status = %d, want 403", rec.Code)
	}
	if len(store.dailyScores) != 0 {
		t.Fatalf("a score was recorded without an attempt: %v", store.dailyScores)
	}
}

func TestDailyScoreRejectsAnotherDateAndReplay(t *testing.T) {
	store := &fakeStore{}
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "me"}})
	nonce := issueAttempt(t, h, store)
	seed := store.challenges[todayUTC()]["seed"].(string)
	answers := answersFor(seed, dailyChallengeRounds)

	backdated := `{"nonce":"` + nonce + `","date":"2020-01-01","answers":` + answers + `}`
	if rec := serveGames(t, h, "POST", "/api/daily-challenge/score", backdated); rec.Code != http.StatusBadRequest {
		t.Fatalf("backdated submit: status = %d, want 400", rec.Code)
	}
	if len(store.dailyScores) != 0 {
		t.Fatalf("backdated submit recorded %v", store.dailyScores)
	}

	valid := `{"nonce":"` + nonce + `","answers":` + answers + `}`
	if rec := serveGames(t, h, "POST", "/api/daily-challenge/score", valid); rec.Code != http.StatusOK {
		t.Fatalf("first submit: status = %d, want 200", rec.Code)
	}
	if rec := serveGames(t, h, "POST", "/api/daily-challenge/score", valid); rec.Code != http.StatusConflict {
		t.Fatalf("replay: status = %d, want 409", rec.Code)
	}
	if len(store.dailyScores) != 1 {
		t.Fatalf("want one recorded score after replay, got %v", store.dailyScores)
	}
}

func TestDailyScoreRejectsAttemptOfAnotherProfile(t *testing.T) {
	store := &fakeStore{}
	owner := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "owner"}})
	nonce := issueAttempt(t, owner, store)
	seed := store.challenges[todayUTC()]["seed"].(string)

	thief := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "thief"}})
	body := `{"nonce":"` + nonce + `","answers":` + answersFor(seed, dailyChallengeRounds) + `}`
	if rec := serveGames(t, thief, "POST", "/api/daily-challenge/score", body); rec.Code != http.StatusForbidden {
		t.Fatalf("status = %d, want 403", rec.Code)
	}
	if len(store.dailyScores) != 0 {
		t.Fatalf("stolen attempt recorded %v", store.dailyScores)
	}
}

func TestDailyChallengeWithdrawsAttemptFromAnonymous(t *testing.T) {
	store := &fakeStore{}
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "guest", IsAnonymous: true}})

	rec := serveGames(t, h, "GET", "/api/daily-challenge", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	if strings.Contains(rec.Body.String(), "attempt") {
		t.Fatalf("anonymous caller received an attempt: %s", rec.Body.String())
	}
}

func TestDailyChallengeReusesAnUnplayedTicketAcrossLoads(t *testing.T) {
	store := &fakeStore{}
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "me"}})
	first := issueAttempt(t, h, store)
	if again := issueAttempt(t, h, store); again != first {
		t.Fatalf("second load minted %q, want the open ticket %q", again, first)
	}
	if len(store.startedNonce) != 1 {
		t.Fatalf("two loads recorded %d tickets, want 1", len(store.startedNonce))
	}
	seed := store.challenges[todayUTC()]["seed"].(string)
	body := `{"nonce":"` + first + `","answers":` + answersFor(seed, 1) + `}`
	if rec := serveGames(t, h, "POST", "/api/daily-challenge/score", body); rec.Code != http.StatusOK {
		t.Fatalf("submit: status = %d: %s", rec.Code, rec.Body.String())
	}
	if next := issueAttempt(t, h, store); next == first {
		t.Fatal("a scored ticket was handed out again")
	}
}

// The day's first scored play is the leaderboard entry. A later ticket is
// still served and graded, but it is labelled practice before and after play
// and never raises the standing score, even when the replay is perfect.
func TestDailyReplayIsPracticeAndKeepsTheFirstScore(t *testing.T) {
	store := &fakeStore{}
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "me"}})
	seed := ""
	submit := func(nonce string, correct int) map[string]any {
		t.Helper()
		body := `{"nonce":"` + nonce + `","answers":` + answersFor(seed, correct) + `}`
		rec := serveGames(t, h, "POST", "/api/daily-challenge/score", body)
		if rec.Code != http.StatusOK {
			t.Fatalf("submit: status = %d: %s", rec.Code, rec.Body.String())
		}
		var out map[string]any
		if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
			t.Fatal(err)
		}
		return out
	}
	challenge := func() map[string]any {
		t.Helper()
		rec := serveGames(t, h, "GET", "/api/daily-challenge", "")
		var body struct {
			Attempt map[string]any `json:"attempt"`
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
			t.Fatal(err)
		}
		return body.Attempt
	}

	first := challenge()
	seed = store.challenges[todayUTC()]["seed"].(string)
	if first["practice"] != false {
		t.Fatalf("the day's first ticket must count: %+v", first)
	}
	if got := submit(first["nonce"].(string), 2); got["practice"] != false ||
		got["leaderboard_score"] != float64(2*dailyRoundPoints) {
		t.Fatalf("first play = %+v, want a counted score of %d", got, 2*dailyRoundPoints)
	}

	replay := challenge()
	if replay["practice"] != true || replay["leaderboard_score"] != float64(2*dailyRoundPoints) {
		t.Fatalf("replay ticket = %+v, want practice standing at %d", replay, 2*dailyRoundPoints)
	}
	got := submit(replay["nonce"].(string), dailyChallengeRounds)
	if got["practice"] != true || got["score"] != float64(maxDailyChallengeScore) ||
		got["leaderboard_score"] != float64(2*dailyRoundPoints) {
		t.Fatalf("replay = %+v, want a graded practice play leaving %d", got, 2*dailyRoundPoints)
	}
	if standing, _, _ := store.DailyScore(t.Context(), "me", todayUTC()); standing != 2*dailyRoundPoints {
		t.Fatalf("leaderboard score = %d, want the first play's %d", standing, 2*dailyRoundPoints)
	}
}

type viewAsAuth struct{ fakeAuth }

func (viewAsAuth) IsImpersonating(context.Context) bool { return true }

// An admin viewing a learner's account must not create the day's challenge or
// mint an attempt ticket in that account just by loading the dashboard.
func TestDailyChallengeIsReadOnlyUnderViewAs(t *testing.T) {
	store := &fakeStore{challenges: map[string]map[string]any{
		todayUTC(): {"challenge_date": todayUTC(), "game_id": "number-duel", "seed": "seed"},
	}}
	h := NewHandler(store, viewAsAuth{fakeAuth{profile: &identitykit.Profile{ID: "learner"}}})

	rec := serveGames(t, h, "GET", "/api/daily-challenge", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d: %s", rec.Code, rec.Body.String())
	}
	if len(store.startedNonce) != 0 || len(store.createdDates) != 0 {
		t.Fatalf("view-as minted tickets %v / created %v", store.startedNonce, store.createdDates)
	}
	if strings.Contains(rec.Body.String(), `"attempt"`) {
		t.Fatalf("view-as response carries an attempt: %s", rec.Body.String())
	}
}
