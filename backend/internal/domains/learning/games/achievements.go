package games

import (
	"context"

	"github.com/LinearBits/linear-bits/shared/safe"
)

// AchievementEvidence is the recorded, server-written activity an earn rule may
// grade. Nothing here is client-supplied: rooms are hosted through the room
// upsert, daily entries through a server-scored attempt, and friendships need
// the other side to accept.
type AchievementEvidence struct {
	RoomsHosted     int
	DailyEntries    int
	AcceptedFriends int
}

// achievementFacts is the flattened view of everything the earn rules read.
type achievementFacts struct {
	matchesPlayed   int
	wins            int
	gamesPlayed     int
	bestStreak      int
	roomsHosted     int
	dailyEntries    int
	acceptedFriends int
}

// achievementRules is the whole grant authority. "spectator" is deliberately
// absent: nothing records that a profile watched a match, so there is no
// evidence to grade and the server must not hand it out on request.
var achievementRules = map[string]func(achievementFacts) bool{
	"first-match": func(f achievementFacts) bool { return f.matchesPlayed >= 1 },
	"first-win":   func(f achievementFacts) bool { return f.wins >= 1 },
	"streak-5":    func(f achievementFacts) bool { return f.bestStreak >= 5 },
	"streak-10":   func(f achievementFacts) bool { return f.bestStreak >= 10 },
	"all-rounder": func(f achievementFacts) bool { return f.gamesPlayed >= 3 },
	"host":        func(f achievementFacts) bool { return f.roomsHosted >= 1 },
	"daily":       func(f achievementFacts) bool { return f.dailyEntries >= 1 },
	"social":      func(f achievementFacts) bool { return f.acceptedFriends >= 1 },
}

// statInt reads a stat column out of the repository's map projection. The
// pgtype-backed values arrive as int32/int64 depending on the column, so the
// concrete type cannot be assumed at the call site.
func statInt(row map[string]any, key string) int {
	switch value := row[key].(type) {
	case int:
		return value
	case int32:
		return int(value)
	case int64:
		return int(value)
	case float64:
		return int(value)
	default:
		return 0
	}
}

func factsFrom(stats []map[string]any, evidence AchievementEvidence) achievementFacts {
	facts := achievementFacts{
		roomsHosted:     evidence.RoomsHosted,
		dailyEntries:    evidence.DailyEntries,
		acceptedFriends: evidence.AcceptedFriends,
	}
	for _, row := range stats {
		played := statInt(row, "matches_played")
		facts.matchesPlayed += played
		facts.wins += statInt(row, "wins")
		if played > 0 {
			facts.gamesPlayed++
		}
		if best := statInt(row, "best_streak"); best > facts.bestStreak {
			facts.bestStreak = best
		}
	}
	return facts
}

// evaluateAchievements is the only path that unlocks an achievement. The client
// may ask for an evaluation but never names the reward: it used to POST any
// known achievement id and have it granted outright.
func (h *Handler) evaluateAchievements(ctx context.Context, profileID string) ([]string, error) {
	var (
		stats    []map[string]any
		evidence AchievementEvidence
		already  []string
	)
	g, _ := safe.NewErrGroup(ctx)
	g.Go("games.stats", func(gctx context.Context) error {
		var err error
		stats, err = h.repo.GameStats(gctx, profileID)
		return err
	})
	g.Go("games.evidence", func(gctx context.Context) error {
		var err error
		evidence, err = h.repo.AchievementEvidence(gctx, profileID)
		return err
	})
	g.Go("games.unlocked", func(gctx context.Context) error {
		var err error
		already, err = h.repo.UnlockedAchievementIDs(gctx, profileID)
		return err
	})
	if err := g.Wait(); err != nil {
		return nil, err
	}
	held := make(map[string]bool, len(already))
	for _, id := range already {
		held[id] = true
	}
	facts := factsFrom(stats, evidence)
	granted := []string{}
	for _, id := range achievementIDsInOrder {
		if held[id] || !achievementRules[id](facts) {
			continue
		}
		granted = append(granted, id)
	}
	if len(granted) == 0 {
		return granted, nil
	}
	type batchUnlockStore interface {
		UnlockAchievements(ctx context.Context, profileID string, achIDs []string) error
	}
	if batch, ok := h.repo.(batchUnlockStore); ok && len(granted) > 1 {
		if err := batch.UnlockAchievements(ctx, profileID, granted); err != nil {
			return nil, err
		}
		return granted, nil
	}
	for _, id := range granted {
		if err := h.repo.UnlockAchievement(ctx, profileID, id); err != nil {
			return nil, err
		}
	}
	return granted, nil
}

// achievementIDsInOrder keeps the granted list deterministic; map iteration
// order would otherwise scramble the response and the tests.
var achievementIDsInOrder = []string{
	"first-match", "first-win", "streak-5", "streak-10",
	"all-rounder", "host", "daily", "social",
}
