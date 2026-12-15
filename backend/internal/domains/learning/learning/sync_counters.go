package learning

import (
	"errors"
	"strings"
	"time"
)

// validateReviewCounters bounds the two client-supplied counters on a review
// card. Both write paths (PUT /api/reviews and POST /api/reviews/grade) share
// it so neither can be hardened without the other.
func validateReviewCounters(reps, intervalDays int) error {
	if reps < 0 || intervalDays < 0 {
		return errors.New("reps and intervalDays must be non-negative")
	}
	if reps > maxReviewReps {
		return errors.New("reps out of range")
	}
	if intervalDays > maxReviewInterval {
		return errors.New("intervalDays out of range")
	}
	return nil
}

// reviewRepsIndex maps problemId → stored reps for sync soft-latch checks.
func reviewRepsIndex(cards []ReviewCardDTO) map[string]int {
	out := make(map[string]int, len(cards))
	for _, c := range cards {
		if c.ProblemID == "" {
			continue
		}
		if prev, ok := out[c.ProblemID]; ok && prev >= c.Reps {
			continue
		}
		out[c.ProblemID] = c.Reps
	}
	return out
}

// maxSyncReviewReps is the highest reps a mirror sync may write for one card:
// stored+1 (or 1 for a brand-new card). Larger jumps belong on /api/reviews/grade.
func maxSyncReviewReps(storedReps int) int {
	if storedReps < 0 {
		storedReps = 0
	}
	return storedReps + 1
}

// clampSyncReviewReps soft-latches mirrored reps to stored+1 so an offline
// snapshot cannot mint the review badge in one push. Clamping rather than
// rejecting: a 400 is non-retryable on the client, so one offline deck that ran
// ahead used to park the whole review sync in a permanent error for the session.
func clampSyncReviewReps(cards []ReviewCardDTO, stored map[string]int) []ReviewCardDTO {
	for i := range cards {
		max := maxSyncReviewReps(stored[cards[i].ProblemID])
		if cards[i].Reps > max {
			cards[i].Reps = max
		}
	}
	return cards
}

// reviewCardIndex maps problemId → stored card for sync scheduling soft-latch.
func reviewCardIndex(cards []ReviewCardDTO) map[string]ReviewCardDTO {
	out := make(map[string]ReviewCardDTO, len(cards))
	for _, c := range cards {
		if c.ProblemID == "" {
			continue
		}
		out[c.ProblemID] = c
	}
	return out
}

// prepareSyncReviewSchedule keeps the stored schedule for a card the push does
// not advance, and carries the client's own schedule forward for one it does
// (a new card, or one at higher reps than the server has seen). The mirror is
// the only scheduler a learner without /api/reviews/grade has, so blanking its
// FSRS state stranded those decks at reps=1 with a due pinned to the first
// review. A preserved blob must still parse as an FSRS card, and a preserved
// due may not predate the event window.
func prepareSyncReviewSchedule(cards []ReviewCardDTO, stored map[string]ReviewCardDTO, now time.Time) []ReviewCardDTO {
	if now.IsZero() {
		now = time.Now().UTC()
	} else {
		now = now.UTC()
	}
	earliestDue := now.Add(-maxEventOccurredPast)
	for i := range cards {
		if prev, ok := stored[cards[i].ProblemID]; ok && cards[i].Reps <= prev.Reps {
			cards[i].Fsrs = nil
			cards[i].Due = prev.Due
			cards[i].IntervalDays = prev.IntervalDays
			continue
		}
		if _, err := decodeMemoryFSRSCard(cards[i].Fsrs); err != nil {
			cards[i].Fsrs = nil
		}
		if cards[i].Due.Before(earliestDue) {
			cards[i].Due = earliestDue
		}
	}
	return cards
}

// deferExcessNewReviewCards keeps every already-scheduled card and the first
// max brand-new ones, returning the problem ids of the new cards held back.
// Refusing the whole batch instead (400, non-retryable) wedged a deck with a
// backlog of more than max unsynced cards forever; deferring keeps the
// anti-minting cap per request while the client drains the rest next sync.
func deferExcessNewReviewCards(
	cards []ReviewCardDTO,
	stored map[string]int,
	max int,
) ([]ReviewCardDTO, []string) {
	kept := make([]ReviewCardDTO, 0, len(cards))
	var deferred []string
	admitted := make(map[string]bool)
	for _, c := range cards {
		if _, ok := stored[c.ProblemID]; ok || c.ProblemID == "" || admitted[c.ProblemID] {
			kept = append(kept, c)
			continue
		}
		if len(admitted) >= max {
			deferred = append(deferred, c.ProblemID)
			continue
		}
		admitted[c.ProblemID] = true
		kept = append(kept, c)
	}
	return kept, deferred
}

func isDojoProgressID(problemID string) bool {
	return strings.HasPrefix(problemID, "dojo:") && len(problemID) > len("dojo:")
}

func progressCorrectCeiling(problemID string, attempts int) int {
	if !isDojoProgressID(problemID) {
		return attempts
	}
	if attempts >= (maxProgressCounter+2)/3 {
		return maxProgressCounter
	}
	return attempts * 3
}

// validateProgressCounters bounds client-mirrored problem_progress counters.
// Dojo aggregate rows store total stars in correct (up to three per completed
// level in attempts); ordinary problem rows keep the one-correct-per-attempt
// invariant.
func validateProgressCounters(problemID string, attempts, correct, streak, bestStreak int) error {
	if attempts < 0 || correct < 0 || streak < 0 || bestStreak < 0 {
		return errors.New("attempts and reps must be non-negative")
	}
	if attempts > maxProgressCounter || correct > maxProgressCounter ||
		streak > maxProgressCounter || bestStreak > maxProgressCounter {
		return errors.New("progress counters out of range")
	}
	if correct > progressCorrectCeiling(problemID, attempts) {
		return errors.New("correct cannot exceed attempts")
	}
	return nil
}

// clampProgressCounters bounds guest-import progress rows without failing the
// whole snapshot — import is best-effort and oversized offline stats are
// truncated rather than rejected.
func clampProgressCounters(items []ProblemProgressDTO) []ProblemProgressDTO {
	for i := range items {
		if items[i].Attempts > maxProgressCounter {
			items[i].Attempts = maxProgressCounter
		}
		if items[i].Correct > maxProgressCounter {
			items[i].Correct = maxProgressCounter
		}
		if items[i].Streak > maxProgressCounter {
			items[i].Streak = maxProgressCounter
		}
		if items[i].BestStreak > maxProgressCounter {
			items[i].BestStreak = maxProgressCounter
		}
		if ceiling := progressCorrectCeiling(items[i].ProblemID, items[i].Attempts); items[i].Correct > ceiling {
			items[i].Correct = ceiling
		}
		if items[i].Attempts < 0 {
			items[i].Attempts = 0
		}
		if items[i].Correct < 0 {
			items[i].Correct = 0
		}
		if items[i].Streak < 0 {
			items[i].Streak = 0
		}
		if items[i].BestStreak < 0 {
			items[i].BestStreak = 0
		}
	}
	return items
}
