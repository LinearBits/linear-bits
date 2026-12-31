package learning

import (
	"context"
	"maps"
	"regexp"
	"slices"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// Practice counters that add up across devices (gap analysis C10).
//
// PUT /api/progress merged absolute attempts/correct with greatest(), so two
// devices that practised one problem offline kept only the larger count. A
// current client also sends, per row, the attempts and correct answers it made
// since its last acknowledged push (attemptsDelta, correctDelta) under an id
// (incrementId). The server adds what the per-push soft latch allows (one
// attempt, one correct — three for a dojo row) to the stored counters, records
// the id with what it applied, and answers it in "applied"; the client keeps
// the rest for its next push under a new id. A retried id adds nothing and is
// answered with what it added the first time. Rows without an incrementId (old
// clients) keep the greatest() merge.

// progressPushRow is one PUT /api/progress row: the mirrored counters plus an
// optional increment.
type progressPushRow struct {
	ProblemProgressDTO
	AttemptsDelta int    `json:"attemptsDelta,omitempty"`
	CorrectDelta  int    `json:"correctDelta,omitempty"`
	IncrementID   string `json:"incrementId,omitempty"`
}

type progressPushRequest struct {
	Problems []progressPushRow `json:"problems"`
}

// progressIncrement is a validated client increment for one problem.
type progressIncrement struct {
	ID       string
	Attempts int
	Correct  int
}

// AppliedProgressIncrement is what the server added for one increment id.
type AppliedProgressIncrement struct {
	ProblemID   string `json:"problemId"`
	IncrementID string `json:"incrementId"`
	Attempts    int    `json:"attempts"`
	Correct     int    `json:"correct"`
}

// maxProgressIncrementDelta bounds one pushed delta; the latch applies far
// less, and the rest waits on the client.
const maxProgressIncrementDelta = maxProgressCounter

var incrementIDPattern = regexp.MustCompile(`^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`)

// split separates the mirrored rows from their increments, keyed by the
// canonical problem id the rest of the handler uses. A malformed increment is
// ignored (the row still merges as an absolute), never a reason to 400.
func (p progressPushRequest) split() ([]ProblemProgressDTO, map[string]progressIncrement) {
	rows := make([]ProblemProgressDTO, len(p.Problems))
	var (
		increments map[string]progressIncrement
		seenIncID  map[string]struct{}
	)
	for i, row := range p.Problems {
		rows[i] = row.ProblemProgressDTO
		id := strings.ToLower(strings.TrimSpace(row.IncrementID))
		if id == "" || !incrementIDPattern.MatchString(id) ||
			row.AttemptsDelta < 0 || row.CorrectDelta < 0 ||
			row.AttemptsDelta > maxProgressIncrementDelta || row.CorrectDelta > maxProgressIncrementDelta ||
			row.AttemptsDelta+row.CorrectDelta == 0 {
			continue
		}
		problemID, ok := cleanLearningItemID(row.ProblemID)
		if !ok {
			continue
		}
		if increments == nil {
			increments = make(map[string]progressIncrement)
			seenIncID = make(map[string]struct{})
		}
		if _, dup := increments[problemID]; dup {
			continue
		}
		if _, dupInc := seenIncID[id]; dupInc {
			continue
		}
		seenIncID[id] = struct{}{}
		increments[problemID] = progressIncrement{ID: id, Attempts: row.AttemptsDelta, Correct: row.CorrectDelta}
	}
	return rows, increments
}

// latchProgressIncrement is how much of an increment one push may add: the
// soft latch the absolute merge uses (attempts +1, correct +1, +3 on a dojo
// row), and never more correct answers than the row's attempts allow.
func latchProgressIncrement(problemID string, inc progressIncrement, storedAttempts, storedCorrect int) (attempts, correct int) {
	attempts = min(inc.Attempts, 1)
	correctLatch := 1
	if isDojoProgressID(problemID) {
		correctLatch = 3
	}
	correct = min(inc.Correct, correctLatch)
	attempts = min(attempts, max(0, maxProgressCounter-storedAttempts))
	if ceiling := progressCorrectCeiling(problemID, storedAttempts+attempts); storedCorrect+correct > ceiling {
		correct = max(0, ceiling-storedCorrect)
	}
	correct = min(correct, max(0, maxProgressCounter-storedCorrect))
	return attempts, correct
}

// applyIncrementFloors raises each incremented row to the stored counters plus
// what its increment added. The absolute the client sent stays a floor (the
// upsert keeps the greater), so a mirrored device never moves a count down.
func applyIncrementFloors(rows []ProblemProgressDTO, floors map[string][2]int) []ProblemProgressDTO {
	for i := range rows {
		floor, ok := floors[rows[i].ProblemID]
		if !ok {
			continue
		}
		rows[i].Attempts = max(rows[i].Attempts, floor[0])
		rows[i].Correct = max(rows[i].Correct, floor[1])
	}
	return rows
}

// progressIncrementStore is the optional store method behind increments. A
// store without it merges every row as an absolute and applies nothing.
type progressIncrementStore interface {
	UpsertProgressWithIncrements(
		ctx context.Context, ownerID string, rows []ProblemProgressDTO, increments map[string]progressIncrement,
	) ([]ProblemProgressDTO, []AppliedProgressIncrement, error)
}

// upsertProgressPush stores a soft-latched push, adding its increments when
// the store can.
func (h *Handler) upsertProgressPush(
	ctx context.Context, owner string, rows []ProblemProgressDTO, increments map[string]progressIncrement,
) ([]ProblemProgressDTO, []AppliedProgressIncrement, error) {
	live := make(map[string]progressIncrement, len(increments))
	for _, row := range rows {
		if inc, ok := increments[row.ProblemID]; ok {
			live[row.ProblemID] = inc
		}
	}
	if store, ok := h.repo.(progressIncrementStore); ok && len(live) > 0 {
		return store.UpsertProgressWithIncrements(ctx, owner, rows, live)
	}
	merged, err := h.repo.UpsertProgress(ctx, owner, rows)
	return merged, []AppliedProgressIncrement{}, err
}

// progressAdvanced reports whether a push moved any stored attempt count: a
// session, not a sync of counts the server already had.
func progressAdvanced(before map[string]ProblemProgressDTO, after []ProblemProgressDTO) bool {
	for _, row := range after {
		if row.Attempts > before[row.ProblemID].Attempts {
			return true
		}
	}
	return false
}

// UpsertProgressWithIncrements is UpsertProgress that also adds increments.
// One transaction under a per-learner lock, so two devices' pushes add up
// rather than both reading the same stored count.
func (r *Repository) UpsertProgressWithIncrements(
	ctx context.Context, ownerID string, rows []ProblemProgressDTO, increments map[string]progressIncrement,
) ([]ProblemProgressDTO, []AppliedProgressIncrement, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, nil, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if _, err := tx.Exec(ctx,
		`select pg_advisory_xact_lock(hashtextextended('learning_progress_increments:' || $1::text, 0))`, uid); err != nil {
		return nil, nil, err
	}
	ids := make([]string, 0, len(increments))
	incrementIDs := make([]string, 0, len(increments))
	for problemID, inc := range increments {
		ids = append(ids, problemID)
		incrementIDs = append(incrementIDs, inc.ID)
	}
	stored := make(map[string][2]int, len(ids))
	counters, err := tx.Query(ctx, `
select problem_id, attempts, correct from learn.problem_progress
where profile_id = $1 and problem_id = any($2::text[])`, uid, ids)
	if err != nil {
		return nil, nil, err
	}
	for counters.Next() {
		var id string
		var attempts, correct int
		if err := counters.Scan(&id, &attempts, &correct); err != nil {
			counters.Close()
			return nil, nil, err
		}
		stored[id] = [2]int{attempts, correct}
	}
	counters.Close()
	if err := counters.Err(); err != nil {
		return nil, nil, err
	}
	type priorIncrement struct {
		problemID string
		attempts  int
		correct   int
	}
	seen := make(map[string]priorIncrement, len(incrementIDs))
	replays, err := tx.Query(ctx, `
select increment_id::text, problem_id, attempts, correct from learn.learning_progress_increments
where profile_id = $1 and increment_id = any($2::uuid[])`, uid, incrementIDs)
	if err != nil {
		return nil, nil, err
	}
	for replays.Next() {
		var (
			id        string
			problemID string
			attempts  int
			correct   int
		)
		if err := replays.Scan(&id, &problemID, &attempts, &correct); err != nil {
			replays.Close()
			return nil, nil, err
		}
		seen[id] = priorIncrement{problemID: problemID, attempts: attempts, correct: correct}
	}
	replays.Close()
	if err := replays.Err(); err != nil {
		return nil, nil, err
	}

	floors := make(map[string][2]int, len(increments))
	applied := make([]AppliedProgressIncrement, 0, len(increments))
	usedIncID := make(map[string]struct{}, len(increments))
	for _, problemID := range slices.Sorted(maps.Keys(increments)) {
		inc := increments[problemID]
		if _, dup := usedIncID[inc.ID]; dup {
			continue
		}
		usedIncID[inc.ID] = struct{}{}
		if prior, replay := seen[inc.ID]; replay {
			if prior.problemID != problemID {
				continue
			}
			applied = append(applied, AppliedProgressIncrement{
				ProblemID: problemID, IncrementID: inc.ID, Attempts: prior.attempts, Correct: prior.correct,
			})
			continue
		}
		base := stored[problemID]
		attempts, correct := latchProgressIncrement(problemID, inc, base[0], base[1])
		floors[problemID] = [2]int{base[0] + attempts, base[1] + correct}
		if _, err := tx.Exec(ctx, `
insert into learn.learning_progress_increments (profile_id, increment_id, problem_id, attempts, correct)
values ($1, $2::uuid, $3, $4, $5)`, uid, inc.ID, problemID, attempts, correct); err != nil {
			return nil, nil, err
		}
		applied = append(applied, AppliedProgressIncrement{
			ProblemID: problemID, IncrementID: inc.ID, Attempts: attempts, Correct: correct,
		})
	}
	merged, err := upsertProgressRows(ctx, tx, uid, applyIncrementFloors(rows, floors))
	if err != nil {
		return nil, nil, err
	}
	if _, err := tx.Exec(ctx, `
delete from learn.learning_progress_increments
where profile_id = $1 and created_at < now() - interval '30 days'`, uid); err != nil {
		return nil, nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, nil, err
	}
	return merged, applied, nil
}

var _ progressIncrementStore = (*Repository)(nil)
