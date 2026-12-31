//go:build !no_learn

package app

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	contentsqlc "github.com/LinearBits/linear-bits/internal/domains/learning/content/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	learningsqlc "github.com/LinearBits/linear-bits/internal/domains/learning/learning/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/domains/learning/prep"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/safe"
)

// Fetch caps: a session draft holds at most 10 items, so a couple hundred due
// cards / mastery rows is more than the ranking can consume.
const (
	generatorDueReviewLimit     = 200
	generatorDueReviewScanLimit = 5000
	generatorMasteryLimit       = 200
)

var errSessionGeneratorUnavailable = errors.New("session generator dependencies unavailable")

// GeneratorCatalog is the item-catalog and progress surface the generator reads.
type GeneratorCatalog interface {
	ListSessionCandidateItems(ctx context.Context, courseIDs []string) ([]contentsqlc.ListSessionCandidateItemsRow, error)
	ListSessionProblemProgress(ctx context.Context, profileID pgtype.UUID) ([]learningsqlc.ListSessionProblemProgressRow, error)
}

// GeneratorSignals is the learner-signal surface the generator reads.
// *learning.Repository implements it.
type GeneratorSignals interface {
	ListDueReviews(ctx context.Context, ownerID string, at time.Time, limit int) ([]learning.ReviewCardDTO, error)
	SkillMastery(ctx context.Context, ownerID string, limit int) ([]learning.SkillMasteryStat, error)
}

// SessionGenerator assembles the candidate pool and learner signals from the
// database, then delegates to the pure learning.GenerateSession algorithm.
type SessionGenerator struct {
	catalog GeneratorCatalog
	signals GeneratorSignals
}

func NewSessionGenerator(
	catalog GeneratorCatalog,
	signals GeneratorSignals,
) *SessionGenerator {
	return &SessionGenerator{catalog: catalog, signals: signals}
}

func (g *SessionGenerator) GenerateDraft(
	ctx context.Context,
	ownerID string,
	req prep.GenerateSessionRequest,
) (*learning.SessionDraft, error) {
	if g == nil || g.catalog == nil || g.signals == nil {
		return nil, errSessionGeneratorUnavailable
	}
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	// Fetch the full published problem pool (nil course filter). Focus scoping
	// and R4 focus-relaxation belong to the pure algorithm, matching the TS/guest
	// path — the ~380-row catalog makes a DB pre-filter pointless and would break
	// relaxation by hiding the out-of-focus items it needs to fall back to.
	//
	// The four reads are independent, so they run concurrently.
	var (
		rows         []contentsqlc.ListSessionCandidateItemsRow
		progressRows []learningsqlc.ListSessionProblemProgressRow
		dueCards     []learning.ReviewCardDTO
		masteryStats []learning.SkillMasteryStat
	)
	reads, _ := safe.NewErrGroup(ctx)
	reads.Go("prep.candidates", func(readCtx context.Context) (err error) {
		rows, err = g.catalog.ListSessionCandidateItems(readCtx, nil)
		return err
	})
	reads.Go("prep.progress", func(readCtx context.Context) (err error) {
		progressRows, err = g.catalog.ListSessionProblemProgress(readCtx, uid)
		return err
	})
	if req.IncludeDueReviews {
		reads.Go("prep.due_reviews", func(readCtx context.Context) (err error) {
			dueCards, err = g.signals.ListDueReviews(readCtx, ownerID, req.Now, generatorDueReviewLimit)
			return err
		})
	}
	reads.Go("prep.mastery", func(readCtx context.Context) (err error) {
		masteryStats, err = g.signals.SkillMastery(readCtx, ownerID, generatorMasteryLimit)
		return err
	})
	if err := reads.Wait(); err != nil {
		return nil, err
	}
	itemIDsForAccess := make([]string, 0, len(rows))
	for _, row := range rows {
		itemIDsForAccess = append(itemIDsForAccess, row.ID)
	}
	lockedItems := map[string]bool{}
	accessChecked := req.ItemsLocked != nil
	if req.ItemsLocked != nil {
		lockedItems = req.ItemsLocked(itemIDsForAccess)
	}

	// A mastered problem satisfies any prereq that references it, regardless of
	// IncludeMastered (that flag only governs re-admitting mastered items as
	// candidates, not prereq unlocking).
	masteredProblems := make(map[string]bool, len(progressRows))
	for _, row := range progressRows {
		if row.Mastered {
			masteredProblems[row.ProblemID] = true
		}
	}

	pool := make([]learning.SessionCandidate, 0, len(rows))
	poolCandidates := make(map[string]bool, len(rows))
	poolSkills := map[string]bool{}
	poolItemIDs := make(map[string]bool, len(rows))
	itemIDByProblemID := make(map[string]string, len(rows))
	masteredItems := make(map[string]bool, len(masteredProblems))
	for _, row := range rows {
		if row.ProblemID != "" && masteredProblems[row.ProblemID] {
			masteredItems[row.ID] = true
		}
		if req.Difficulty != "" && row.Difficulty != req.Difficulty {
			continue
		}
		poolItemIDs[row.ID] = true
		if row.ProblemID != "" {
			if _, exists := itemIDByProblemID[row.ProblemID]; !exists {
				itemIDByProblemID[row.ProblemID] = row.ID
			}
		}
	}
	for i, row := range rows {
		if req.Difficulty != "" && row.Difficulty != req.Difficulty {
			continue
		}
		// A mastered prereq is satisfied; the algorithm locks an item on any
		// prereq it cannot see as mastered, so satisfied ones are stripped.
		prereqs := make([]string, 0, len(row.Prereqs))
		for _, prereq := range row.Prereqs {
			if !masteredProblems[prereq] && !masteredItems[prereq] {
				prereqs = append(prereqs, prereq)
			}
		}
		var estimated *float64
		if row.EstimatedMinutes >= 1 {
			minutes := float64(row.EstimatedMinutes)
			estimated = &minutes
		}
		category := learning.SessionSourceToGroup[row.CourseID]
		if category == "" {
			category = row.CourseID
		}
		if accessChecked {
			locked, known := lockedItems[row.ID]
			if !known || locked {
				continue
			}
		}
		poolCandidates[row.ID] = true
		pool = append(pool, learning.SessionCandidate{
			ItemID:           row.ID,
			CategoryID:       category,
			Difficulty:       row.Difficulty,
			EstimatedMinutes: estimated,
			SkillIDs:         row.SkillIds,
			PrereqItemIDs:    prereqs,
			// The query orders by course, topic, sort_order, id — the row
			// index is the catalog curriculum order.
			SortOrder: i,
		})
		for _, skillID := range row.SkillIds {
			poolSkills[skillID] = true
		}
	}

	dueItemID := func(card learning.ReviewCardDTO) string {
		itemID := itemIDByProblemID[card.ProblemID]
		if itemID == "" && poolItemIDs[card.ProblemID] {
			itemID = card.ProblemID
		}
		return itemID
	}
	// Locked or filtered-out cards at the front of the due order must not hide
	// later candidates, so the read widens until enough usable cards are in
	// hand or the deck is exhausted.
	usableDue := func(cards []learning.ReviewCardDTO) int {
		seen := map[string]bool{}
		for _, card := range cards {
			if itemID := dueItemID(card); poolCandidates[itemID] {
				seen[itemID] = true
			}
		}
		return len(seen)
	}
	for scan := generatorDueReviewLimit; req.IncludeDueReviews && len(dueCards) >= scan &&
		scan < generatorDueReviewScanLimit && usableDue(dueCards) < generatorDueReviewLimit; {
		scan = min(scan*2, generatorDueReviewScanLimit)
		if dueCards, err = g.signals.ListDueReviews(ctx, ownerID, req.Now, scan); err != nil {
			return nil, err
		}
	}

	dueIDs := make([]string, 0, len(dueCards))
	seenDue := make(map[string]bool, len(dueCards))
	for _, card := range dueCards {
		itemID := dueItemID(card)
		if itemID != "" && !seenDue[itemID] {
			dueIDs = append(dueIDs, itemID)
			seenDue[itemID] = true
		}
	}
	// Intersect with pool skills so a stray skill id can never collide with a
	// category id in the algorithm's category-mastery lookup.
	masteryBySkill := make(map[string]int, len(masteryStats))
	for _, stat := range masteryStats {
		if poolSkills[stat.SkillID] {
			masteryBySkill[stat.SkillID] = stat.MasteryPct
		}
	}
	// Real per-item progress drives cold-start, freshness, and recent-pass
	// exclusion — not just the mastered subset. IncludeMastered lifts only the
	// mastered candidate exclusion; attempts / freshness stay truthful.
	progress := make(map[string]learning.SessionItemProgress, len(progressRows))
	for _, row := range progressRows {
		var lastAttemptAt *int64
		if row.LastAttemptAt.Valid {
			ms := row.LastAttemptAt.Time.UnixMilli()
			lastAttemptAt = &ms
		}
		// Recent-pass exclusion must not trust client-mirrored streak. Prefer
		// attested run_passed / run_passed_at from the runner HMAC path.
		lastCorrect := row.RunPassed
		if row.RunPassed && row.RunPassedAt.Valid {
			ms := row.RunPassedAt.Time.UnixMilli()
			lastAttemptAt = &ms
		}
		itemID := itemIDByProblemID[row.ProblemID]
		if itemID == "" && poolItemIDs[row.ProblemID] {
			itemID = row.ProblemID
		}
		if itemID == "" {
			continue
		}
		next := learning.SessionItemProgress{
			Attempts:      int(row.Attempts),
			Mastered:      row.Mastered && !req.IncludeMastered,
			LastAttemptAt: lastAttemptAt,
			LastCorrect:   &lastCorrect,
		}
		if prev, ok := progress[itemID]; ok {
			next = mergeSessionItemProgress(prev, next)
		}
		progress[itemID] = next
	}

	draft := learning.GenerateSession(learning.SessionRequest{
		BudgetMinutes:   req.BudgetMinutes,
		FocusCategories: req.FocusCategories,
		Seed:            req.Seed,
		Now:             req.Now.UnixMilli(),
	}, learning.SessionSignals{
		DueReviewItemIDs: dueIDs,
		MasteryBySkill:   masteryBySkill,
		ProgressByItem:   progress,
	}, pool, nil)
	return &draft, nil
}

// mergeSessionItemProgress folds two stored rows that name one item: an attested
// run latches under the item id while client pushes use the problem id. Each
// signal keeps its strongest value, so whichever row the read returned last
// cannot hide a mastered item or a recent pass.
func mergeSessionItemProgress(a, b learning.SessionItemProgress) learning.SessionItemProgress {
	out := learning.SessionItemProgress{
		Attempts:      max(a.Attempts, b.Attempts),
		Mastered:      a.Mastered || b.Mastered,
		LastAttemptAt: a.LastAttemptAt,
	}
	if b.LastAttemptAt != nil && (a.LastAttemptAt == nil || *b.LastAttemptAt > *a.LastAttemptAt) {
		out.LastAttemptAt = b.LastAttemptAt
	}
	passed := (a.LastCorrect != nil && *a.LastCorrect) || (b.LastCorrect != nil && *b.LastCorrect)
	out.LastCorrect = &passed
	return out
}
