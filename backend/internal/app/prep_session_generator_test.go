//go:build !no_learn

package app

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	contentsqlc "github.com/LinearBits/linear-bits/internal/domains/learning/content/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	learningsqlc "github.com/LinearBits/linear-bits/internal/domains/learning/learning/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/domains/learning/prep"
)

const generatorTestOwner = "00000000-0000-0000-0000-000000000001"

type generatorTestCatalog struct {
	rows      []contentsqlc.ListSessionCandidateItemsRow
	progress  []learningsqlc.ListSessionProblemProgressRow
	courseIDs []string
	profileID pgtype.UUID
}

func (c *generatorTestCatalog) ListSessionCandidateItems(
	_ context.Context,
	courseIDs []string,
) ([]contentsqlc.ListSessionCandidateItemsRow, error) {
	c.courseIDs = courseIDs
	if courseIDs == nil {
		return c.rows, nil
	}
	out := []contentsqlc.ListSessionCandidateItemsRow{}
	for _, row := range c.rows {
		if slices.Contains(courseIDs, row.CourseID) {
			out = append(out, row)
		}
	}
	return out, nil
}

func (c *generatorTestCatalog) ListSessionProblemProgress(
	_ context.Context,
	profileID pgtype.UUID,
) ([]learningsqlc.ListSessionProblemProgressRow, error) {
	c.profileID = profileID
	return c.progress, nil
}

// masteredProgress builds mastered progress rows (attempted, passed) for the
// given problem ids — the server's mastered signal now rides on real rows.
func masteredProgress(ids ...string) []learningsqlc.ListSessionProblemProgressRow {
	rows := make([]learningsqlc.ListSessionProblemProgressRow, 0, len(ids))
	for _, id := range ids {
		rows = append(rows, learningsqlc.ListSessionProblemProgressRow{
			ProblemID: id, Attempts: 1, Correct: 1, Streak: 1, Mastered: true,
		})
	}
	return rows
}

// attemptedProgress builds one attempted-but-unmastered row. runPassed marks an
// attested pass (recent-pass exclusion when lastAttempt is recent).
func attemptedProgress(id string, attempts int32, runPassed bool, lastAttempt time.Time) learningsqlc.ListSessionProblemProgressRow {
	row := learningsqlc.ListSessionProblemProgressRow{
		ProblemID: id, Attempts: attempts, RunPassed: runPassed,
	}
	if !lastAttempt.IsZero() {
		row.LastAttemptAt = pgtype.Timestamptz{Time: lastAttempt, Valid: true}
		if runPassed {
			row.RunPassedAt = pgtype.Timestamptz{Time: lastAttempt, Valid: true}
		}
	}
	return row
}

type generatorTestSignals struct {
	due       []learning.ReviewCardDTO
	stats     []learning.SkillMasteryStat
	dueLimits []int
}

func (s *generatorTestSignals) ListDueReviews(
	_ context.Context,
	_ string,
	_ time.Time,
	limit int,
) ([]learning.ReviewCardDTO, error) {
	s.dueLimits = append(s.dueLimits, limit)
	if limit > 0 && len(s.due) > limit {
		return s.due[:limit], nil
	}
	return s.due, nil
}

func (s *generatorTestSignals) SkillMastery(
	context.Context,
	string,
	int,
) ([]learning.SkillMasteryStat, error) {
	return s.stats, nil
}

func candidateRow(
	id, courseID, difficulty string,
	minutes int32,
	skills, prereqs []string,
) contentsqlc.ListSessionCandidateItemsRow {
	return contentsqlc.ListSessionCandidateItemsRow{
		ID: id, ProblemID: id, CourseID: courseID, TopicID: "topic",
		Difficulty: difficulty, EstimatedMinutes: minutes,
		SkillIds: skills, Prereqs: prereqs,
	}
}

func generateTestDraft(
	t *testing.T,
	catalog *generatorTestCatalog,
	signals *generatorTestSignals,
	req prep.GenerateSessionRequest,
) *learning.SessionDraft {
	t.Helper()
	if req.Seed == "" {
		req.Seed = "seed-test"
	}
	if req.Now.IsZero() {
		req.Now = time.UnixMilli(1_700_000_000_000)
	}
	draft, err := NewSessionGenerator(catalog, signals).
		GenerateDraft(context.Background(), generatorTestOwner, req)
	if err != nil {
		t.Fatalf("GenerateDraft: %v", err)
	}
	return draft
}

func draftItemIDs(draft *learning.SessionDraft) []string {
	ids := make([]string, 0, len(draft.Items))
	for _, item := range draft.Items {
		ids = append(ids, item.ItemID)
	}
	return ids
}

func TestGenerateDraftMarksDueReviews(t *testing.T) {
	catalog := &generatorTestCatalog{rows: []contentsqlc.ListSessionCandidateItemsRow{
		candidateRow("two-sum", "prep-arrays", "Medium", 15, nil, nil),
		candidateRow("three-sum", "prep-arrays", "Medium", 15, nil, nil),
	}}
	signals := &generatorTestSignals{due: []learning.ReviewCardDTO{{ProblemID: "three-sum"}}}

	draft := generateTestDraft(t, catalog, signals, prep.GenerateSessionRequest{
		BudgetMinutes: 20, IncludeDueReviews: true,
	})
	if len(draft.Items) == 0 || draft.Items[0].ItemID != "three-sum" ||
		draft.Items[0].Reason != learning.SessionReasonOverdueReview {
		t.Fatalf("items=%+v", draft.Items)
	}
	if !catalog.profileID.Valid {
		t.Fatal("mastered lookup did not receive the owner uuid")
	}
}

func TestGenerateDraftSkipsDueReviewsWhenDisabled(t *testing.T) {
	catalog := &generatorTestCatalog{rows: []contentsqlc.ListSessionCandidateItemsRow{
		candidateRow("two-sum", "prep-arrays", "Medium", 15, nil, nil),
		candidateRow("three-sum", "prep-arrays", "Medium", 15, nil, nil),
	}}
	signals := &generatorTestSignals{due: []learning.ReviewCardDTO{{ProblemID: "three-sum"}}}

	draft := generateTestDraft(t, catalog, signals, prep.GenerateSessionRequest{BudgetMinutes: 20})
	for _, item := range draft.Items {
		if item.Reason == learning.SessionReasonOverdueReview {
			t.Fatalf("review-driven slot leaked while due reviews were disabled: %+v", draft.Items)
		}
	}
}

func TestGenerateDraftExcludesMasteredUntilIncluded(t *testing.T) {
	rows := []contentsqlc.ListSessionCandidateItemsRow{
		candidateRow("aced-already", "prep-arrays", "Easy", 12, nil, nil),
	}

	catalog := &generatorTestCatalog{rows: rows, progress: masteredProgress("aced-already")}
	draft := generateTestDraft(t, catalog, &generatorTestSignals{}, prep.GenerateSessionRequest{BudgetMinutes: 15})
	if !slices.Contains(draft.Warnings, learning.SessionWarningRelaxedMastered) {
		t.Fatalf("mastered item admitted without relaxation: %+v", draft.Warnings)
	}

	catalog = &generatorTestCatalog{rows: rows, progress: masteredProgress("aced-already")}
	draft = generateTestDraft(t, catalog, &generatorTestSignals{}, prep.GenerateSessionRequest{
		BudgetMinutes: 15, IncludeMastered: true,
	})
	if slices.Contains(draft.Warnings, learning.SessionWarningRelaxedMastered) {
		t.Fatalf("includeMastered still relaxed: %+v", draft.Warnings)
	}
	if !slices.Contains(draftItemIDs(draft), "aced-already") {
		t.Fatalf("items=%v", draft.Items)
	}
}

// An attested run latches under the catalog item id while the client's own row
// for the same work sits under the problem id. The progress read orders newest
// first, so the older client row used to overwrite the mastered one and the
// item came back as unmastered and not recently passed.
func TestGenerateDraftMergesItemAndProblemProgressRows(t *testing.T) {
	now := time.UnixMilli(1_700_000_000_000)
	row := candidateRow("pos-two-sum", "prep-arrays", "Easy", 12, nil, nil)
	row.ProblemID = "two-sum"
	attested := attemptedProgress("pos-two-sum", 3, true, now.Add(-time.Hour))
	attested.Mastered = true
	client := attemptedProgress("two-sum", 1, false, now.Add(-48*time.Hour))
	for _, progress := range [][]learningsqlc.ListSessionProblemProgressRow{
		{attested, client},
		{client, attested},
	} {
		catalog := &generatorTestCatalog{rows: []contentsqlc.ListSessionCandidateItemsRow{row}, progress: progress}
		draft := generateTestDraft(t, catalog, &generatorTestSignals{}, prep.GenerateSessionRequest{
			BudgetMinutes: 15, Now: now,
		})
		if !slices.Contains(draft.Warnings, learning.SessionWarningRelaxedMastered) {
			t.Fatalf("mastered item read as unmastered (order %s first): %+v",
				progress[0].ProblemID, draft.Warnings)
		}
	}
	got := mergeSessionItemProgress(
		learning.SessionItemProgress{Attempts: 1, LastAttemptAt: ptrInt64(5), LastCorrect: ptrBool(false)},
		learning.SessionItemProgress{Attempts: 3, Mastered: true, LastAttemptAt: ptrInt64(9), LastCorrect: ptrBool(true)},
	)
	if got.Attempts != 3 || !got.Mastered || *got.LastAttemptAt != 9 || !*got.LastCorrect {
		t.Fatalf("merged = %+v", got)
	}
}

func ptrInt64(v int64) *int64 { return &v }
func ptrBool(v bool) *bool    { return &v }

func TestGenerateDraftUnlocksMasteredPrereqs(t *testing.T) {
	catalog := &generatorTestCatalog{
		rows: []contentsqlc.ListSessionCandidateItemsRow{
			candidateRow("graph-clone", "prep-arrays", "Medium", 10, nil, []string{"graph-intro"}),
		},
		progress: masteredProgress("graph-intro"),
	}

	draft := generateTestDraft(t, catalog, &generatorTestSignals{}, prep.GenerateSessionRequest{BudgetMinutes: 15})
	if slices.Contains(draft.Warnings, learning.SessionWarningRelaxedLocked) {
		t.Fatalf("mastered prereq left item locked: %+v", draft.Warnings)
	}
	if !slices.Contains(draftItemIDs(draft), "graph-clone") {
		t.Fatalf("items=%v", draft.Items)
	}
}

// TestGenerateDraftFocusIsAppliedInAlgorithmNotDB pins the finding-1 fix: no
// DB-side course pre-filter (the full mixed pool is fetched with a nil filter),
// and the pure algorithm's inFocus filter keeps the draft inside focus.
func TestGenerateDraftFocusIsAppliedInAlgorithmNotDB(t *testing.T) {
	catalog := &generatorTestCatalog{rows: []contentsqlc.ListSessionCandidateItemsRow{
		candidateRow("arr-1", "prep-arrays", "Medium", 10, nil, nil),
		candidateRow("arr-2", "prep-arrays", "Medium", 10, nil, nil),
		candidateRow("str-1", "prep-strings", "Medium", 10, nil, nil),
		candidateRow("str-2", "prep-strings", "Medium", 10, nil, nil),
	}}

	draft := generateTestDraft(t, catalog, &generatorTestSignals{}, prep.GenerateSessionRequest{
		BudgetMinutes: 30, FocusCategories: []string{"arrays"},
	})
	if catalog.courseIDs != nil {
		t.Fatalf("expected nil course filter (no DB pre-filter), got %v", catalog.courseIDs)
	}
	if len(draft.Items) == 0 {
		t.Fatal("empty draft")
	}
	if slices.Contains(draft.Warnings, learning.SessionWarningFocusRelaxed) {
		t.Fatalf("focus should not have relaxed here: %+v", draft.Warnings)
	}
	for _, item := range draft.Items {
		if item.CategoryID != "arrays" {
			t.Fatalf("out-of-focus item leaked through: %+v", item)
		}
	}
}

// TestGenerateDraftFocusRelaxationReachable proves an over-narrow focus can
// still fall back to out-of-focus items server-side (R4) — impossible when a DB
// pre-filter hid them.
func TestGenerateDraftFocusRelaxationReachable(t *testing.T) {
	catalog := &generatorTestCatalog{rows: []contentsqlc.ListSessionCandidateItemsRow{
		candidateRow("arr-1", "prep-arrays", "Medium", 10, nil, nil),
		candidateRow("str-1", "prep-strings", "Medium", 10, nil, nil),
		candidateRow("str-2", "prep-strings", "Medium", 10, nil, nil),
		candidateRow("str-3", "prep-strings", "Medium", 10, nil, nil),
	}}

	draft := generateTestDraft(t, catalog, &generatorTestSignals{}, prep.GenerateSessionRequest{
		BudgetMinutes: 60, FocusCategories: []string{"arrays"},
	})
	if catalog.courseIDs != nil {
		t.Fatalf("expected nil course filter (no DB pre-filter), got %v", catalog.courseIDs)
	}
	if !slices.Contains(draft.Warnings, learning.SessionWarningFocusRelaxed) {
		t.Fatalf("focus relaxation unreachable server-side: %+v", draft.Warnings)
	}
}

// TestGenerateDraftFeedsFreshnessFromRealProgress pins finding 3: an
// attempted-but-unmastered item carries freshness, so a fresh (unattempted)
// rival outranks it in coverage. Before the fix, non-mastered attempts had no
// progress row and this ordering was impossible to express.
func TestGenerateDraftFeedsFreshnessFromRealProgress(t *testing.T) {
	now := time.UnixMilli(1_700_000_000_000)
	rows := []contentsqlc.ListSessionCandidateItemsRow{
		candidateRow("arr-fresh", "prep-arrays", "Medium", 10, nil, nil),
		candidateRow("arr-stale", "prep-arrays", "Medium", 10, nil, nil),
	}
	// Budget 15 leaves room for exactly one coverage pick; freshness (0.16 gap)
	// dominates jitter (<0.1), so the fresh item wins deterministically.
	catalog := &generatorTestCatalog{rows: rows, progress: []learningsqlc.ListSessionProblemProgressRow{
		attemptedProgress("arr-stale", 1, false, now.Add(-time.Hour)),
	}}
	draft := generateTestDraft(t, catalog, &generatorTestSignals{}, prep.GenerateSessionRequest{
		BudgetMinutes: 15, Now: now,
	})
	if ids := draftItemIDs(draft); len(ids) != 1 || ids[0] != "arr-fresh" {
		t.Fatalf("freshness signal not applied: items=%v", ids)
	}

	// Flip the recent attempt onto arr-fresh; the pick must follow the freshness.
	catalog = &generatorTestCatalog{rows: rows, progress: []learningsqlc.ListSessionProblemProgressRow{
		attemptedProgress("arr-fresh", 1, false, now.Add(-time.Hour)),
	}}
	draft = generateTestDraft(t, catalog, &generatorTestSignals{}, prep.GenerateSessionRequest{
		BudgetMinutes: 15, Now: now,
	})
	if ids := draftItemIDs(draft); len(ids) != 1 || ids[0] != "arr-stale" {
		t.Fatalf("freshness signal did not follow the attempt: items=%v", ids)
	}
}

// TestGenerateDraftRecentPassExclusionReachable proves attested run_passed +
// run_passed_at (epoch ms) plumbing: a recent pass is excluded from coverage
// and only re-enters via the relaxed_recent ladder.
func TestGenerateDraftRecentPassExclusionReachable(t *testing.T) {
	now := time.UnixMilli(1_700_000_000_000)
	catalog := &generatorTestCatalog{
		rows: []contentsqlc.ListSessionCandidateItemsRow{
			candidateRow("arr-passed", "prep-arrays", "Easy", 12, nil, nil),
		},
		progress: []learningsqlc.ListSessionProblemProgressRow{
			attemptedProgress("arr-passed", 3, true, now.Add(-time.Hour)),
		},
	}
	draft := generateTestDraft(t, catalog, &generatorTestSignals{}, prep.GenerateSessionRequest{
		BudgetMinutes: 15, Now: now,
	})
	if !slices.Contains(draft.Warnings, learning.SessionWarningRelaxedRecent) {
		t.Fatalf("recent pass was not excluded (run_passed/run_passed_at not fed): %+v", draft.Warnings)
	}
}

// TestGenerateDraftColdStartClearsWithAttempts pins that attempts (without any
// mastery) flip cold-start off. On a non-root category, cold start yields only
// the degenerate 'coverage' fallback, while a warm start actively covers it as
// a weak skill.
func TestGenerateDraftColdStartClearsWithAttempts(t *testing.T) {
	rows := []contentsqlc.ListSessionCandidateItemsRow{
		candidateRow("str-1", "prep-strings", "Medium", 10, nil, nil),
		candidateRow("str-2", "prep-strings", "Medium", 10, nil, nil),
	}

	cold := generateTestDraft(t, &generatorTestCatalog{rows: rows}, &generatorTestSignals{},
		prep.GenerateSessionRequest{BudgetMinutes: 15})
	if len(cold.Items) == 0 || cold.Items[0].Reason != learning.SessionReasonCoverage {
		t.Fatalf("cold start should degrade to coverage fallback: %+v", cold.Items)
	}

	warm := generateTestDraft(t, &generatorTestCatalog{
		rows:     rows,
		progress: []learningsqlc.ListSessionProblemProgressRow{attemptedProgress("str-1", 2, false, time.Time{})},
	}, &generatorTestSignals{}, prep.GenerateSessionRequest{BudgetMinutes: 15})
	if len(warm.Items) == 0 || warm.Items[0].Reason != learning.SessionReasonWeakSkill {
		t.Fatalf("attempts should clear cold start and cover the weak skill: %+v", warm.Items)
	}
}

func TestGenerateDraftUnknownFocusFallsBackToFullPool(t *testing.T) {
	catalog := &generatorTestCatalog{rows: []contentsqlc.ListSessionCandidateItemsRow{
		candidateRow("arr-1", "prep-arrays", "Easy", 10, nil, nil),
	}}

	draft := generateTestDraft(t, catalog, &generatorTestSignals{}, prep.GenerateSessionRequest{
		BudgetMinutes: 30, FocusCategories: []string{"definitely-not-a-category"},
	})
	if catalog.courseIDs != nil {
		t.Fatalf("courseIDs=%v", catalog.courseIDs)
	}
	if !slices.Contains(draft.Warnings, learning.SessionWarningFocusUnknown) {
		t.Fatalf("warnings=%v", draft.Warnings)
	}
}

func TestGenerateDraftIntersectsMasteryWithPoolSkills(t *testing.T) {
	catalog := &generatorTestCatalog{
		rows: []contentsqlc.ListSessionCandidateItemsRow{
			candidateRow("arr-1", "prep-arrays", "Medium", 10, []string{"skill-two-pointers"}, nil),
		},
		// One prior attempt clears cold start so the weak-skill label (which the
		// algorithm withholds during a first session) is reachable — the point
		// here is the mastery-intersection wiring, not cold start.
		progress: []learningsqlc.ListSessionProblemProgressRow{attemptedProgress("arr-1", 1, false, time.Time{})},
	}
	signals := &generatorTestSignals{stats: []learning.SkillMasteryStat{
		// A stray stat sharing a category id must not masquerade as category
		// mastery — only skills used by pool items count.
		{SkillID: "arrays", MasteryPct: 90},
		{SkillID: "skill-two-pointers", MasteryPct: 10},
	}}

	draft := generateTestDraft(t, catalog, signals, prep.GenerateSessionRequest{BudgetMinutes: 20})
	if len(draft.Items) != 1 || draft.Items[0].Reason != learning.SessionReasonWeakSkill {
		t.Fatalf("items=%+v", draft.Items)
	}
}

func TestGenerateDraftFiltersDifficulty(t *testing.T) {
	catalog := &generatorTestCatalog{rows: []contentsqlc.ListSessionCandidateItemsRow{
		candidateRow("easy-1", "prep-arrays", "Easy", 10, nil, nil),
		candidateRow("hard-1", "prep-arrays", "Hard", 10, nil, nil),
	}}

	draft := generateTestDraft(t, catalog, &generatorTestSignals{}, prep.GenerateSessionRequest{
		BudgetMinutes: 20, Difficulty: "Hard",
	})
	if len(draft.Items) == 0 {
		t.Fatal("empty draft")
	}
	for _, item := range draft.Items {
		if item.Difficulty != "Hard" {
			t.Fatalf("difficulty leaked through filter: %+v", item)
		}
	}
}

func TestGenerateDraftMapsReviewProblemIDToCatalogItemID(t *testing.T) {
	row := candidateRow("catalog-item", "prep-arrays", "Medium", 10, nil, nil)
	row.ProblemID = "problem-record"
	draft := generateTestDraft(t, &generatorTestCatalog{rows: []contentsqlc.ListSessionCandidateItemsRow{row}},
		&generatorTestSignals{due: []learning.ReviewCardDTO{{ProblemID: "problem-record"}}},
		prep.GenerateSessionRequest{BudgetMinutes: 15, IncludeDueReviews: true})
	if len(draft.Items) != 1 || draft.Items[0].ItemID != "catalog-item" || draft.Items[0].Reason != learning.SessionReasonOverdueReview {
		t.Fatalf("items=%+v", draft.Items)
	}
}

func TestGenerateDraftIgnoresDueCardsOutsideCandidatePool(t *testing.T) {
	catalog := &generatorTestCatalog{rows: []contentsqlc.ListSessionCandidateItemsRow{
		candidateRow("str-1", "prep-strings", "Medium", 10, nil, nil),
		candidateRow("str-2", "prep-strings", "Medium", 10, nil, nil),
	}}
	draft := generateTestDraft(t, catalog,
		&generatorTestSignals{due: []learning.ReviewCardDTO{{ProblemID: "removed-problem"}}},
		prep.GenerateSessionRequest{BudgetMinutes: 15, IncludeDueReviews: true})
	if len(draft.Items) == 0 || draft.Items[0].Reason != learning.SessionReasonCoverage {
		t.Fatalf("stale review changed cold-start ranking: %+v", draft.Items)
	}
}

func TestGenerateDraftWidensDueReadPastLockedCards(t *testing.T) {
	rows := []contentsqlc.ListSessionCandidateItemsRow{
		candidateRow("free-due", "prep-arrays", "Medium", 10, nil, nil),
		candidateRow("free-other", "prep-arrays", "Medium", 10, nil, nil),
	}
	due := make([]learning.ReviewCardDTO, 0, generatorDueReviewLimit+1)
	for i := 0; i < generatorDueReviewLimit; i++ {
		id := fmt.Sprintf("pro-%03d", i)
		rows = append(rows, candidateRow(id, "prep-arrays", "Medium", 10, nil, nil))
		due = append(due, learning.ReviewCardDTO{ProblemID: id})
	}
	due = append(due, learning.ReviewCardDTO{ProblemID: "free-due"})
	signals := &generatorTestSignals{due: due}
	draft := generateTestDraft(t, &generatorTestCatalog{rows: rows}, signals, prep.GenerateSessionRequest{
		BudgetMinutes: 15, IncludeDueReviews: true,
		ItemsLocked: func(ids []string) map[string]bool {
			out := make(map[string]bool, len(ids))
			for _, id := range ids {
				out[id] = strings.HasPrefix(id, "pro-")
			}
			return out
		},
	})
	if len(draft.Items) == 0 || draft.Items[0].ItemID != "free-due" ||
		draft.Items[0].Reason != learning.SessionReasonOverdueReview {
		t.Fatalf("open due card hidden behind locked ones: items=%+v limits=%v", draft.Items, signals.dueLimits)
	}
}

func TestGenerateDraftFailsClosedWithMissingDependencies(t *testing.T) {
	for name, generator := range map[string]*SessionGenerator{
		"nil receiver": nil,
		"nil catalog":  NewSessionGenerator(nil, &generatorTestSignals{}),
		"nil signals":  NewSessionGenerator(&generatorTestCatalog{}, nil),
	} {
		t.Run(name, func(t *testing.T) {
			_, err := generator.GenerateDraft(context.Background(), generatorTestOwner, prep.GenerateSessionRequest{})
			if !errors.Is(err, errSessionGeneratorUnavailable) {
				t.Fatalf("err=%v", err)
			}
		})
	}
}
