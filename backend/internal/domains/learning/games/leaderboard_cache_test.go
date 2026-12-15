package games

import (
	"context"
	"errors"
	"testing"
	"time"
)

func TestLeaderboardCacheServesAgainUntilItExpires(t *testing.T) {
	now := time.Date(2026, 10, 1, 12, 0, 0, 0, time.UTC)
	c := &leaderboardCache{now: func() time.Time { return now }}
	loads := 0
	load := func(context.Context) ([]map[string]any, error) {
		loads++
		return []map[string]any{{"n": loads}}, nil
	}
	for i := 0; i < 5; i++ {
		if _, err := c.get(context.Background(), "global", load); err != nil {
			t.Fatal(err)
		}
	}
	if loads != 1 {
		t.Fatalf("5 reads within the TTL loaded %d times", loads)
	}
	now = now.Add(leaderboardTTL + time.Second)
	rows, _ := c.get(context.Background(), "global", load)
	if loads != 2 || rows[0]["n"] != 2 {
		t.Fatalf("after expiry loads=%d rows=%v", loads, rows)
	}
}

func TestLeaderboardCacheNeverKeepsAFailureAndStaysBounded(t *testing.T) {
	c := &leaderboardCache{}
	boom := errors.New("db down")
	if _, err := c.get(context.Background(), "global", func(context.Context) ([]map[string]any, error) { return nil, boom }); !errors.Is(err, boom) {
		t.Fatalf("err = %v", err)
	}
	loads := 0
	if _, err := c.get(context.Background(), "global", func(context.Context) ([]map[string]any, error) { loads++; return nil, nil }); err != nil || loads != 1 {
		t.Fatalf("a failed load was cached: loads=%d err=%v", loads, err)
	}
	for i := 0; i < leaderboardCacheMax*3; i++ {
		key := "game|" + time.Duration(i).String()
		_, _ = c.get(context.Background(), key, func(context.Context) ([]map[string]any, error) { return nil, nil })
	}
	c.mu.Lock()
	n := len(c.entries)
	c.mu.Unlock()
	if n > leaderboardCacheMax {
		t.Fatalf("cache grew to %d entries", n)
	}
}

func TestLeaderboardHandlersShareOneQueryPerInterval(t *testing.T) {
	store := &countingBoardStore{}
	h := NewHandler(store, fakeAuth{})
	for i := 0; i < 4; i++ {
		serveGames(t, h, "GET", "/api/leaderboard/global", "")
		serveGames(t, h, "GET", "/api/leaderboard/game/duel", "")
	}
	if store.global != 1 || store.game != 1 {
		t.Fatalf("queries: global=%d game=%d, want 1 each", store.global, store.game)
	}
}

type countingBoardStore struct {
	fakeStore
	global, game int
}

func (s *countingBoardStore) LeaderboardGlobal(context.Context, int) ([]map[string]any, error) {
	s.global++
	return nil, nil
}
func (s *countingBoardStore) LeaderboardGame(context.Context, string, int) ([]map[string]any, error) {
	s.game++
	return nil, nil
}
