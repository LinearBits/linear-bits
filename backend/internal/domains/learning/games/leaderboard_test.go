package games

import (
	"net/http"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestLeaderboardRecentClampsWindow(t *testing.T) {
	store := &fakeStore{}
	h := NewHandler(store, fakeAuth{})

	rec := serveGames(t, h, "GET", "/api/leaderboard/recent?since=1970-01-01T00:00:00Z", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200: %s", rec.Code, rec.Body.String())
	}
	oldest := time.Now().Add(-maxRecentLeaderboardWindow)
	if store.recentSince.Before(oldest.Add(-time.Minute)) {
		t.Fatalf("since = %s, want clamped to about %s", store.recentSince, oldest)
	}
}

func TestLeaderboardRecentKeepsWindowsInsideTheCap(t *testing.T) {
	store := &fakeStore{}
	h := NewHandler(store, fakeAuth{})
	want := time.Now().Add(-2 * time.Hour).UTC().Truncate(time.Second)

	rec := serveGames(t, h, "GET", "/api/leaderboard/recent?since="+want.Format(time.RFC3339), "")
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	if !store.recentSince.Equal(want) {
		t.Fatalf("since = %s, want %s untouched", store.recentSince, want)
	}
}

func TestSubmitMatchRejectsAnonymousProfiles(t *testing.T) {
	store := &fakeStore{}
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "guest", IsAnonymous: true}})

	rec := postMatch(h, `{"gameId": "duel", "mode": "duel", "participants": [
		{"profile_id": "guest", "placement": 1, "score": 999}
	]}`)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401: %s", rec.Code, rec.Body.String())
	}
	if len(store.submittedParticipants) != 0 {
		t.Fatalf("anonymous submit reached the store: %s", store.submittedParticipants)
	}
}
