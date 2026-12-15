package games

import (
	"net/http"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestAchievementActionIgnoresClientNamedReward(t *testing.T) {
	store := &fakeStore{}
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "me"}})

	rec := serveGames(t, h, "POST", "/api/achievements/streak-10", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200: %s", rec.Code, rec.Body.String())
	}
	if len(store.unlockLog) != 0 {
		t.Fatalf("a caller with no recorded stats was granted %v", store.unlockLog)
	}
}

func TestAchievementEvaluationGrantsOnlyEarnedRules(t *testing.T) {
	store := &fakeStore{
		stats: []map[string]any{
			{"game_id": "duel", "matches_played": int32(9), "wins": int32(4), "best_streak": int32(6)},
			{"game_id": "mind-meld", "matches_played": int32(2), "wins": int32(0), "best_streak": int32(1)},
		},
		evidence: AchievementEvidence{RoomsHosted: 1, DailyEntries: 0, AcceptedFriends: 0},
	}
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "me"}})

	rec := serveGames(t, h, "POST", "/api/achievements/evaluate", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200: %s", rec.Code, rec.Body.String())
	}
	want := []string{"first-match", "first-win", "streak-5", "host"}
	if len(store.unlockLog) != len(want) {
		t.Fatalf("unlocked %v, want %v", store.unlockLog, want)
	}
	for i, id := range want {
		if store.unlockLog[i] != id {
			t.Fatalf("unlocked %v, want %v", store.unlockLog, want)
		}
	}
}

func TestAchievementEvaluationSkipsAlreadyHeld(t *testing.T) {
	store := &fakeStore{
		stats:    []map[string]any{{"matches_played": int32(1), "wins": int32(1)}},
		unlocked: []string{"first-match"},
	}
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "me"}})

	if rec := serveGames(t, h, "POST", "/api/achievements/evaluate", ""); rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	if len(store.unlockLog) != 1 || store.unlockLog[0] != "first-win" {
		t.Fatalf("unlocked %v, want [first-win]", store.unlockLog)
	}
}

func TestAchievementEvaluationRejectsAnonymous(t *testing.T) {
	store := &fakeStore{}
	h := NewHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "guest", IsAnonymous: true}})

	if rec := serveGames(t, h, "POST", "/api/achievements/evaluate", ""); rec.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", rec.Code)
	}
}
