package learning

import (
	"encoding/json"
	"os"
	"path/filepath"
	"reflect"
	"strconv"
	"testing"
)

const (
	sessionTestNow  = int64(1_784_937_600_000)
	sessionTestHour = int64(3_600_000)
	sessionTestDay  = int64(86_400_000)
)

// sessionTestItem builds a candidate; difficulty "" and estimatedMinutes 0
// mean "unset" (the algorithm falls back to Medium / default minutes).
func sessionTestItem(itemID, categoryID, difficulty string, estimatedMinutes float64, sortOrder int) SessionCandidate {
	c := SessionCandidate{
		ItemID:        itemID,
		CategoryID:    categoryID,
		Difficulty:    difficulty,
		SkillIDs:      []string{categoryID},
		PrereqItemIDs: []string{},
		SortOrder:     sortOrder,
	}
	if estimatedMinutes > 0 {
		est := estimatedMinutes
		c.EstimatedMinutes = &est
	}
	return c
}

func sessionMediumItem(itemID, categoryID string) SessionCandidate {
	return sessionTestItem(itemID, categoryID, "Medium", 18, 0)
}

func sessionTestReq(budgetMinutes int) SessionRequest {
	return SessionRequest{BudgetMinutes: budgetMinutes, Seed: "seed-1", Now: sessionTestNow}
}

func sessionTestSig() SessionSignals {
	return SessionSignals{
		DueReviewItemIDs: []string{},
		MasteryBySkill:   map[string]int{},
		ProgressByItem:   map[string]SessionItemProgress{},
	}
}

func sessionAttempted() SessionItemProgress {
	at := sessionTestNow - 100*sessionTestHour
	correct := false
	return SessionItemProgress{Attempts: 1, Mastered: false, LastAttemptAt: &at, LastCorrect: &correct}
}

func hasSessionWarning(draft SessionDraft, warning SessionWarning) bool {
	for _, w := range draft.Warnings {
		if w == warning {
			return true
		}
	}
	return false
}

func sessionItemIDs(draft SessionDraft) []string {
	ids := make([]string, 0, len(draft.Items))
	for _, item := range draft.Items {
		ids = append(ids, item.ItemID)
	}
	return ids
}

func TestSessionDeterminismPrimitives(t *testing.T) {
	vectors := []struct {
		input string
		want  uint32
	}{
		{"", 2166136261},
		{"a", 3826002220},
		{"user-42:2026-07-24:0", 775365100},
	}
	for _, v := range vectors {
		if got := fnv1a32(v.input); got != v.want {
			t.Fatalf("fnv1a32(%q) = %d, want %d", v.input, got, v.want)
		}
	}
	rng := mulberry32(fnv1a32("user-42:2026-07-24:0"))
	for i, want := range []float64{0.5276784072630107, 0.8457741374149919, 0.9464544772636145} {
		if got := rng(); got != want {
			t.Fatalf("mulberry32 float %d = %v, want %v", i, got, want)
		}
	}
}

func TestSessionSeedStability(t *testing.T) {
	pool := []SessionCandidate{
		sessionMediumItem("arr-a", "arrays"),
		sessionMediumItem("arr-b", "arrays"),
		sessionMediumItem("arr-c", "arrays"),
		sessionMediumItem("arr-d", "arrays"),
	}
	signals := sessionTestSig()
	signals.DueReviewItemIDs = []string{"ghost-review"}
	signals.MasteryBySkill = map[string]int{"arrays": 50}

	first := GenerateSession(sessionTestReq(60), signals, pool, nil)
	second := GenerateSession(sessionTestReq(60), signals, pool, nil)
	if !reflect.DeepEqual(first, second) {
		t.Fatalf("same seed drafts differ:\n%+v\n%+v", first, second)
	}

	reseededReq := sessionTestReq(60)
	reseededReq.Seed = "seed-2"
	reseeded := GenerateSession(reseededReq, signals, pool, nil)
	if len(reseeded.Items) != 2 || reseeded.TotalMinutes != 36 {
		t.Fatalf("reseeded draft invalid: %+v", reseeded)
	}
	if reseeded.Items[0].ItemID == reseeded.Items[1].ItemID {
		t.Fatalf("reseeded draft repeats an item: %+v", reseeded.Items)
	}
}

func TestSessionBudgetCeiling(t *testing.T) {
	pool := []SessionCandidate{
		sessionMediumItem("arr-a", "arrays"),
		sessionMediumItem("arr-b", "arrays"),
		sessionMediumItem("arr-c", "arrays"),
		sessionMediumItem("arr-d", "arrays"),
		sessionMediumItem("str-a", "strings"),
		sessionMediumItem("str-b", "strings"),
		sessionMediumItem("str-c", "strings"),
		sessionMediumItem("str-d", "strings"),
	}
	signals := sessionTestSig()
	signals.DueReviewItemIDs = []string{"ghost-review"}
	signals.MasteryBySkill = map[string]int{"arrays": 40, "strings": 45}
	draft := GenerateSession(sessionTestReq(50), signals, pool, nil)
	if draft.TotalMinutes > 55 {
		t.Fatalf("total %d exceeds budget+slack 55", draft.TotalMinutes)
	}
	if draft.TotalMinutes != 54 {
		t.Fatalf("total = %d, want 54", draft.TotalMinutes)
	}
	if hasSessionWarning(draft, SessionWarningOverflow) {
		t.Fatalf("unexpected overflow warning: %v", draft.Warnings)
	}
}

func TestSessionReviewCap(t *testing.T) {
	ids := []string{"rev-1", "rev-2", "rev-3", "rev-4", "rev-5"}
	pool := make([]SessionCandidate, 0, len(ids))
	for _, id := range ids {
		pool = append(pool, sessionTestItem(id, "arrays", "Medium", 10, 0))
	}
	signals := sessionTestSig()
	signals.DueReviewItemIDs = ids
	draft := GenerateSession(sessionTestReq(30), signals, pool, nil)
	reviews := []SessionDraftItem{}
	for _, item := range draft.Items {
		if item.Reason == SessionReasonOverdueReview {
			reviews = append(reviews, item)
		}
	}
	if len(reviews) != 1 || reviews[0].ItemID != "rev-1" {
		t.Fatalf("want exactly review rev-1, got %+v", reviews)
	}
	if draft.Items[0].Reason != SessionReasonOverdueReview {
		t.Fatalf("first item should be the review, got %+v", draft.Items[0])
	}
}

func TestSessionReviewsFirst(t *testing.T) {
	pool := []SessionCandidate{
		sessionTestItem("due-1", "arrays", "Medium", 10, 0),
		sessionTestItem("due-2", "arrays", "Medium", 10, 0),
		sessionMediumItem("arr-a", "arrays"),
		sessionMediumItem("str-a", "strings"),
		sessionMediumItem("str-b", "strings"),
	}
	signals := sessionTestSig()
	signals.DueReviewItemIDs = []string{"due-1", "due-2"}
	signals.MasteryBySkill = map[string]int{"arrays": 50, "strings": 55}
	draft := GenerateSession(sessionTestReq(60), signals, pool, nil)
	if draft.Items[0].ItemID != "due-1" || draft.Items[0].Reason != SessionReasonOverdueReview {
		t.Fatalf("items[0] = %+v, want due-1 review", draft.Items[0])
	}
	if draft.Items[1].ItemID != "due-2" || draft.Items[1].Reason != SessionReasonOverdueReview {
		t.Fatalf("items[1] = %+v, want due-2 review", draft.Items[1])
	}
	for _, item := range draft.Items[2:] {
		if item.Reason == SessionReasonOverdueReview {
			t.Fatalf("review after coverage: %+v", draft.Items)
		}
	}
}

func TestSessionColdStart(t *testing.T) {
	pool := []SessionCandidate{
		sessionTestItem("arr-e2", "arrays", "Easy", 10, 1),
		sessionTestItem("arr-e1", "arrays", "Easy", 10, 2),
		sessionTestItem("arr-m1", "arrays", "Medium", 18, 3),
		sessionTestItem("arr-h1", "arrays", "Hard", 25, 4),
		sessionTestItem("gr-e", "graphs", "Easy", 10, 1),
		sessionTestItem("gr-m", "graphs", "Medium", 18, 2),
		sessionTestItem("math-e", "math", "Easy", 10, 1),
		sessionTestItem("str-e", "strings", "Easy", 10, 1),
	}
	draft := GenerateSession(sessionTestReq(60), sessionTestSig(), pool, nil)
	want := []string{"arr-e2", "arr-e1", "gr-e", "math-e", "arr-m1"}
	if got := sessionItemIDs(draft); !reflect.DeepEqual(got, want) {
		t.Fatalf("cold-start ids = %v, want %v", got, want)
	}
	if draft.Items[0].Reason != SessionReasonWarmup {
		t.Fatalf("items[0] should be warmup: %+v", draft.Items[0])
	}
	for _, item := range draft.Items {
		if item.CategoryID == "strings" {
			t.Fatalf("non-root category strings selected: %+v", draft.Items)
		}
		if item.Difficulty == "Hard" || item.Reason == SessionReasonStretch {
			t.Fatalf("cold start must avoid Hard/stretch: %+v", item)
		}
		// A fresh user has zero evidence, so catMastery is the all-defaults mean
		// (50, <80). Reasons must stay warmup/coverage only — never weak_skill.
		if item.Reason != SessionReasonWarmup && item.Reason != SessionReasonCoverage {
			t.Fatalf("cold start reason must be warmup/coverage, got %+v", item)
		}
	}
}

func TestSessionFocusRespected(t *testing.T) {
	pool := []SessionCandidate{
		sessionTestItem("arr-due", "arrays", "Medium", 10, 0),
		sessionTestItem("str-a", "strings", "Medium", 12, 0),
		sessionTestItem("str-b", "strings", "Medium", 12, 0),
		sessionTestItem("str-c", "strings", "Medium", 12, 0),
	}
	req := sessionTestReq(30)
	req.FocusCategories = []string{"strings"}
	signals := sessionTestSig()
	signals.DueReviewItemIDs = []string{"arr-due"}
	signals.MasteryBySkill = map[string]int{"strings": 50}
	draft := GenerateSession(req, signals, pool, nil)
	if len(draft.Items) == 0 {
		t.Fatal("focused draft should not be empty")
	}
	for _, item := range draft.Items {
		if item.CategoryID != "strings" {
			t.Fatalf("out-of-focus item picked: %+v", item)
		}
		if item.Reason == SessionReasonOverdueReview {
			t.Fatalf("out-of-focus review admitted: %+v", item)
		}
	}
	if !hasSessionWarning(draft, SessionWarningUnderfilled) {
		t.Fatalf("want underfilled warning, got %v", draft.Warnings)
	}
	if hasSessionWarning(draft, SessionWarningFocusRelaxed) || hasSessionWarning(draft, SessionWarningFocusUnknown) {
		t.Fatalf("unexpected focus warnings: %v", draft.Warnings)
	}
}

func TestSessionWeakCategoryFirst(t *testing.T) {
	pool := []SessionCandidate{
		sessionMediumItem("arr-a1", "arrays"),
		sessionMediumItem("arr-a2", "arrays"),
		sessionMediumItem("str-s1", "strings"),
		sessionMediumItem("str-s2", "strings"),
	}
	signals := sessionTestSig()
	signals.MasteryBySkill = map[string]int{"arrays": 30, "strings": 90}
	signals.ProgressByItem = map[string]SessionItemProgress{
		"arr-a1": sessionAttempted(),
		"str-s1": sessionAttempted(),
	}
	draft := GenerateSession(sessionTestReq(45), signals, pool, nil)
	if draft.Items[0].CategoryID != "arrays" || draft.Items[0].Reason != SessionReasonWeakSkill {
		t.Fatalf("items[0] = %+v, want weak arrays", draft.Items[0])
	}
	if draft.Items[1].CategoryID != "strings" || draft.Items[1].Reason != SessionReasonCoverage {
		t.Fatalf("items[1] = %+v, want strings coverage", draft.Items[1])
	}
}

func TestSessionRecentPassExclusion(t *testing.T) {
	pool := []SessionCandidate{
		sessionTestItem("arr-rec", "arrays", "Medium", 10, 0),
		sessionTestItem("arr-o1", "arrays", "Medium", 10, 0),
		sessionTestItem("arr-o2", "arrays", "Medium", 10, 0),
	}
	recentAt := sessionTestNow - sessionTestHour
	correct := true
	recentPass := map[string]SessionItemProgress{
		"arr-rec": {Attempts: 1, Mastered: false, LastAttemptAt: &recentAt, LastCorrect: &correct},
	}

	asReview := sessionTestSig()
	asReview.DueReviewItemIDs = []string{"arr-rec"}
	asReview.MasteryBySkill = map[string]int{"arrays": 50}
	asReview.ProgressByItem = recentPass
	reviewDraft := GenerateSession(sessionTestReq(30), asReview, pool, nil)
	if reviewDraft.Items[0].ItemID != "arr-rec" || reviewDraft.Items[0].Reason != SessionReasonOverdueReview {
		t.Fatalf("recent pass should still be reviewable: %+v", reviewDraft.Items)
	}

	asCoverage := sessionTestSig()
	asCoverage.MasteryBySkill = map[string]int{"arrays": 50}
	asCoverage.ProgressByItem = recentPass
	coverageDraft := GenerateSession(sessionTestReq(30), asCoverage, pool, nil)
	for _, item := range coverageDraft.Items {
		if item.ItemID == "arr-rec" {
			t.Fatalf("recent pass leaked into coverage: %+v", coverageDraft.Items)
		}
	}
	if hasSessionWarning(coverageDraft, SessionWarningRelaxedRecent) {
		t.Fatalf("unexpected relaxed_recent warning: %v", coverageDraft.Warnings)
	}
}

func TestSessionTinyBudgetOverflow(t *testing.T) {
	draft := GenerateSession(sessionTestReq(15), sessionTestSig(), []SessionCandidate{
		sessionMediumItem("arr-only", "arrays"),
	}, nil)
	if len(draft.Items) != 1 || draft.Items[0].ItemID != "arr-only" || draft.Items[0].Reason != SessionReasonCoverage {
		t.Fatalf("tiny budget draft = %+v", draft.Items)
	}
	if draft.TotalMinutes != 18 {
		t.Fatalf("total = %d, want 18", draft.TotalMinutes)
	}
	if !reflect.DeepEqual(draft.Warnings, []SessionWarning{SessionWarningOverflow}) {
		t.Fatalf("warnings = %v, want [overflow]", draft.Warnings)
	}
}

func TestSessionMissingMetadataDefaults(t *testing.T) {
	pool := []SessionCandidate{
		sessionTestItem("arr-nometa", "arrays", "", 0, 0),
		sessionTestItem("arr-easy", "arrays", "Easy", 0, 0),
		sessionTestItem("arr-hard", "arrays", "Hard", 0, 0),
	}
	signals := sessionTestSig()
	signals.MasteryBySkill = map[string]int{"arrays": 50}
	signals.ProgressByItem = map[string]SessionItemProgress{"arr-nometa": sessionAttempted()}
	draft := GenerateSession(sessionTestReq(60), signals, pool, nil)
	want := []string{"arr-easy", "arr-nometa", "arr-hard"}
	if got := sessionItemIDs(draft); !reflect.DeepEqual(got, want) {
		t.Fatalf("ids = %v, want %v", got, want)
	}
	if draft.Items[0].Difficulty != "Easy" || draft.Items[0].EstimatedMinutes != 12 ||
		draft.Items[0].Reason != SessionReasonWarmup {
		t.Fatalf("items[0] = %+v", draft.Items[0])
	}
	if draft.Items[1].Difficulty != "Medium" || draft.Items[1].EstimatedMinutes != 18 {
		t.Fatalf("items[1] = %+v", draft.Items[1])
	}
	if draft.Items[2].Difficulty != "Hard" || draft.Items[2].EstimatedMinutes != 25 {
		t.Fatalf("items[2] = %+v", draft.Items[2])
	}
}

func TestSessionStretch(t *testing.T) {
	pool := []SessionCandidate{
		sessionMediumItem("arr-m1", "arrays"),
		sessionMediumItem("arr-m2", "arrays"),
		sessionTestItem("arr-h1", "arrays", "Hard", 25, 0),
	}
	signals := sessionTestSig()
	signals.MasteryBySkill = map[string]int{"arrays": 75}
	signals.ProgressByItem = map[string]SessionItemProgress{"arr-h1": sessionAttempted()}
	draft := GenerateSession(sessionTestReq(60), signals, pool, nil)
	if len(draft.Items) != 3 {
		t.Fatalf("want 3 items, got %+v", draft.Items)
	}
	stretchCount := 0
	for _, item := range draft.Items {
		if item.Reason == SessionReasonStretch {
			stretchCount++
		}
	}
	if stretchCount != 1 {
		t.Fatalf("want exactly one stretch, got %d", stretchCount)
	}
	last := draft.Items[2]
	if last.ItemID != "arr-h1" || last.Difficulty != "Hard" || last.Reason != SessionReasonStretch {
		t.Fatalf("last item = %+v, want arr-h1 Hard stretch", last)
	}
}

func TestSessionRelaxationAndPoolExhausted(t *testing.T) {
	masteredAt := sessionTestNow - 5*sessionTestDay
	correct := false
	mastered := SessionItemProgress{Attempts: 2, Mastered: true, LastAttemptAt: &masteredAt, LastCorrect: &correct}
	signals := sessionTestSig()
	signals.MasteryBySkill = map[string]int{"arrays": 95}
	signals.ProgressByItem = map[string]SessionItemProgress{
		"arr-m1": mastered,
		"arr-m2": mastered,
		"arr-m3": mastered,
	}
	relaxedDraft := GenerateSession(sessionTestReq(30), signals, []SessionCandidate{
		sessionMediumItem("arr-m1", "arrays"),
		sessionMediumItem("arr-m2", "arrays"),
		sessionMediumItem("arr-m3", "arrays"),
	}, nil)
	wantWarnings := []SessionWarning{SessionWarningRelaxedMastered, SessionWarningUnderfilled}
	if !reflect.DeepEqual(relaxedDraft.Warnings, wantWarnings) {
		t.Fatalf("warnings = %v, want %v", relaxedDraft.Warnings, wantWarnings)
	}
	if len(relaxedDraft.Items) != 1 || relaxedDraft.Items[0].Reason != SessionReasonCoverage {
		t.Fatalf("relaxed draft items = %+v", relaxedDraft.Items)
	}

	emptyDraft := GenerateSession(sessionTestReq(30), sessionTestSig(), []SessionCandidate{}, nil)
	if len(emptyDraft.Items) != 0 {
		t.Fatalf("empty pool should pick nothing: %+v", emptyDraft.Items)
	}
	if !reflect.DeepEqual(emptyDraft.Warnings, []SessionWarning{SessionWarningPoolExhausted}) {
		t.Fatalf("warnings = %v, want [pool_exhausted]", emptyDraft.Warnings)
	}
}

func TestSessionPerCategoryCapAndMaxItems(t *testing.T) {
	categories := []string{"arrays", "graphs", "hash-maps", "math", "strings"}
	pool := []SessionCandidate{}
	mastery := map[string]int{}
	for _, category := range categories {
		mastery[category] = 50
		for n := 1; n <= 4; n++ {
			pool = append(pool, sessionTestItem(category+"-"+string(rune('0'+n)), category, "Medium", 10, 0))
		}
	}
	signals := sessionTestSig()
	signals.DueReviewItemIDs = []string{"arrays-1", "arrays-2"}
	signals.MasteryBySkill = mastery
	draft := GenerateSession(sessionTestReq(120), signals, pool, nil)
	if len(draft.Items) != 10 {
		t.Fatalf("want MAX_ITEMS 10, got %d", len(draft.Items))
	}
	if draft.TotalMinutes != 100 {
		t.Fatalf("total = %d, want 100", draft.TotalMinutes)
	}
	byCategory := map[string]int{}
	for _, item := range draft.Items {
		byCategory[item.CategoryID]++
	}
	if byCategory["arrays"] != 3 {
		t.Fatalf("arrays count = %d, want 3", byCategory["arrays"])
	}
	for category, count := range byCategory {
		if count > 3 {
			t.Fatalf("category %s exceeds cap: %d", category, count)
		}
	}
}

func TestSessionStretchRespectsPerCategoryCap(t *testing.T) {
	// arrays reaches the cap of 3 via one review + two coverage picks, leaving a
	// Hard arrays item that stretch would otherwise take as a 4th arrays pick.
	pool := []SessionCandidate{
		sessionTestItem("arr-rev", "arrays", "Medium", 12, 0),
		sessionTestItem("arr-m1", "arrays", "Medium", 12, 0),
		sessionTestItem("arr-m2", "arrays", "Medium", 12, 0),
		sessionTestItem("arr-m3", "arrays", "Medium", 12, 0),
		sessionTestItem("arr-h1", "arrays", "Hard", 25, 0),
	}
	signals := sessionTestSig()
	signals.DueReviewItemIDs = []string{"arr-rev"}
	signals.MasteryBySkill = map[string]int{"arrays": 50}
	draft := GenerateSession(sessionTestReq(60), signals, pool, nil)

	arraysCount := 0
	for _, item := range draft.Items {
		if item.CategoryID == "arrays" {
			arraysCount++
		}
		if item.Reason == SessionReasonStretch {
			t.Fatalf("stretch bypassed the per-category cap: %+v", draft.Items)
		}
		if item.Difficulty == "Hard" {
			t.Fatalf("capped-category Hard stretch admitted: %+v", item)
		}
	}
	if arraysCount != 3 {
		t.Fatalf("arrays count = %d, want 3", arraysCount)
	}
	if draft.Items[0].ItemID != "arr-rev" || draft.Items[0].Reason != SessionReasonOverdueReview {
		t.Fatalf("items[0] = %+v, want arr-rev review", draft.Items[0])
	}
}

func TestSessionMLRerankContainment(t *testing.T) {
	pool := []SessionCandidate{
		sessionTestItem("arr-due", "arrays", "Medium", 12, 0),
		sessionTestItem("arr-a", "arrays", "Medium", 15, 0),
		sessionTestItem("arr-b", "arrays", "Medium", 15, 0),
		sessionTestItem("str-a", "strings", "Medium", 15, 0),
		sessionTestItem("str-b", "strings", "Medium", 15, 0),
	}
	signals := sessionTestSig()
	signals.DueReviewItemIDs = []string{"arr-due"}
	signals.MasteryBySkill = map[string]int{"arrays": 50, "strings": 55}

	det := GenerateSession(sessionTestReq(60), signals, pool, nil)
	if det.PolicyVersion != SessionPolicyDeterministic {
		t.Fatalf("policy = %s, want deterministic", det.PolicyVersion)
	}
	// Layout is review, arrays coverage, strings coverage, arrays coverage.
	wantLayout := []string{"arrays", "arrays", "strings", "arrays"}
	for i, item := range det.Items {
		if item.CategoryID != wantLayout[i] {
			t.Fatalf("unexpected deterministic layout: %+v", det.Items)
		}
	}
	arraysCoverage := []string{det.Items[1].ItemID, det.Items[3].ItemID}

	// Empty score map must not flip the policy.
	unchanged := GenerateSession(sessionTestReq(60), signals, pool, map[string]float64{})
	if !reflect.DeepEqual(unchanged, det) {
		t.Fatalf("empty mlScores changed the draft:\n%+v\n%+v", unchanged, det)
	}

	// Nonempty-but-inapplicable map (no key matches a pool candidate) must keep
	// both the deterministic policy and the deterministic ordering.
	inapplicable := GenerateSession(sessionTestReq(60), signals, pool, map[string]float64{"coverage:ghost": 9})
	if !reflect.DeepEqual(inapplicable, det) {
		t.Fatalf("inapplicable mlScores changed the draft:\n%+v\n%+v", inapplicable, det)
	}
	if inapplicable.PolicyVersion != SessionPolicyDeterministic {
		t.Fatalf("inapplicable policy = %s, want deterministic", inapplicable.PolicyVersion)
	}

	// Boost the arrays item that deterministically came second.
	boosted := arraysCoverage[1]
	ml := GenerateSession(sessionTestReq(60), signals, pool, map[string]float64{"coverage:" + boosted: 1})
	if ml.PolicyVersion != SessionPolicyLearned {
		t.Fatalf("policy = %s, want learned", ml.PolicyVersion)
	}
	if !reflect.DeepEqual(ml.Items[0], det.Items[0]) {
		t.Fatalf("review pick changed under ml: %+v", ml.Items[0])
	}
	if !reflect.DeepEqual(ml.Items[2], det.Items[2]) {
		t.Fatalf("strings pick changed under ml: %+v vs %+v", ml.Items[2], det.Items[2])
	}
	if ml.Items[1].ItemID != boosted || ml.Items[3].ItemID != arraysCoverage[0] {
		t.Fatalf("arrays coverage should flip to [%s %s], got %+v", boosted, arraysCoverage[0], ml.Items)
	}
	if ml.TotalMinutes != det.TotalMinutes {
		t.Fatalf("total changed under ml: %d vs %d", ml.TotalMinutes, det.TotalMinutes)
	}

	// Missing-key vs present-key tie: a present key (even a very low one)
	// outranks a missing key (treated as -inf), so the keyed item leads.
	keyedFirst := arraysCoverage[0]
	present := GenerateSession(sessionTestReq(60), signals, pool, map[string]float64{"coverage:" + keyedFirst: -100})
	if present.PolicyVersion != SessionPolicyLearned {
		t.Fatalf("present-key policy = %s, want learned", present.PolicyVersion)
	}
	if present.Items[1].ItemID != keyedFirst || present.Items[3].ItemID != arraysCoverage[1] {
		t.Fatalf("present key should lead arrays coverage, got %+v", present.Items)
	}
}

func TestSessionGoldenVector(t *testing.T) {
	raw, err := os.ReadFile(filepath.Join("testdata", "sessionGoldenVector.json"))
	if err != nil {
		t.Fatalf("read golden vector: %v", err)
	}
	var fixture struct {
		Request  SessionRequest     `json:"request"`
		Signals  SessionSignals     `json:"signals"`
		Pool     []SessionCandidate `json:"pool"`
		Expected SessionDraft       `json:"expected"`
	}
	if err := json.Unmarshal(raw, &fixture); err != nil {
		t.Fatalf("decode golden vector: %v", err)
	}
	got := GenerateSession(fixture.Request, fixture.Signals, fixture.Pool, nil)
	if !reflect.DeepEqual(got, fixture.Expected) {
		gotJSON, _ := json.MarshalIndent(got, "", "  ")
		wantJSON, _ := json.MarshalIndent(fixture.Expected, "", "  ")
		t.Fatalf("golden vector mismatch\ngot:\n%s\nwant:\n%s", gotJSON, wantJSON)
	}
}

func TestSessionCompareIDsCodePointParity(t *testing.T) {
	// U+F8FF (BMP, in E000..FFFF) vs U+1F600 (supplementary plane). Go compares
	// strings by UTF-8 bytes, which equals code-point order, so the BMP id sorts
	// first. The TS compareIds (codePointAt iteration) must agree — this pins the
	// exact pair both runtimes are checked against.
	bmp := "item-\uf8ff"
	supplementary := "item-\U0001f600"
	if !(bmp < supplementary) {
		t.Fatalf("Go byte order: expected %q < %q (code-point parity with TS compareIds)", bmp, supplementary)
	}
	if supplementary < bmp {
		t.Fatalf("Go byte order: expected %q > %q", supplementary, bmp)
	}
}

func TestSessionSharedScenarios(t *testing.T) {
	raw, err := os.ReadFile(filepath.Join("testdata", "sessionScenarios.json"))
	if err != nil {
		t.Fatalf("read shared scenarios: %v", err)
	}
	var scenarios []struct {
		Name     string             `json:"name"`
		Request  SessionRequest     `json:"request"`
		Signals  SessionSignals     `json:"signals"`
		Pool     []SessionCandidate `json:"pool"`
		MLScores map[string]float64 `json:"mlScores"`
		Expected SessionDraft       `json:"expected"`
	}
	if err := json.Unmarshal(raw, &scenarios); err != nil {
		t.Fatalf("decode shared scenarios: %v", err)
	}

	byName := map[string]SessionDraft{}
	for _, s := range scenarios {
		got := GenerateSession(s.Request, s.Signals, s.Pool, s.MLScores)
		if !reflect.DeepEqual(got, s.Expected) {
			gotJSON, _ := json.MarshalIndent(got, "", "  ")
			wantJSON, _ := json.MarshalIndent(s.Expected, "", "  ")
			t.Fatalf("scenario %s mismatch\ngot:\n%s\nwant:\n%s", s.Name, gotJSON, wantJSON)
		}
		byName[s.Name] = s.Expected
	}

	for _, name := range []string{
		"relaxed_recent", "relaxed_locked", "focus_drop_jitter",
		"stretch_demote_lt70", "stretch_demote_ge70",
		"ml_flip", "ml_present_beats_missing", "ml_inapplicable_nonempty",
	} {
		if _, ok := byName[name]; !ok {
			t.Fatalf("missing required scenario %q", name)
		}
	}

	stretchItems := func(d SessionDraft) []SessionDraftItem {
		out := []SessionDraftItem{}
		for _, item := range d.Items {
			if item.Reason == SessionReasonStretch {
				out = append(out, item)
			}
		}
		return out
	}
	arraysAt := func(d SessionDraft, idx int) string {
		arr := []string{}
		for _, item := range d.Items {
			if item.CategoryID == "arrays" {
				arr = append(arr, item.ItemID)
			}
		}
		if idx >= len(arr) {
			return ""
		}
		return arr[idx]
	}

	// R1 / R2 relaxation admission.
	if !hasSessionWarning(byName["relaxed_recent"], SessionWarningRelaxedRecent) {
		t.Fatalf("relaxed_recent missing warning: %v", byName["relaxed_recent"].Warnings)
	}
	if !hasSessionWarning(byName["relaxed_locked"], SessionWarningRelaxedLocked) ||
		hasSessionWarning(byName["relaxed_locked"], SessionWarningRelaxedRecent) {
		t.Fatalf("relaxed_locked warnings wrong: %v", byName["relaxed_locked"].Warnings)
	}

	// R4 focus drop with out-of-focus continuation.
	r4 := byName["focus_drop_jitter"]
	if !hasSessionWarning(r4, SessionWarningFocusRelaxed) {
		t.Fatalf("focus_drop_jitter missing focus_relaxed: %v", r4.Warnings)
	}
	if r4.Items[0].Reason != SessionReasonWarmup || r4.Items[0].CategoryID != "arrays" {
		t.Fatalf("focus_drop_jitter items[0] = %+v", r4.Items[0])
	}
	sawStrings := false
	for _, item := range r4.Items {
		if item.CategoryID == "strings" {
			sawStrings = true
		}
	}
	if !sawStrings {
		t.Fatalf("focus_drop_jitter never admitted out-of-focus strings: %+v", r4.Items)
	}

	// Stretch demotion in [45,60): <70 demotes rank 2 -> Medium; >=70 keeps Hard.
	if demoted := stretchItems(byName["stretch_demote_lt70"]); len(demoted) != 1 || demoted[0].Difficulty != sessionDiffMedium {
		t.Fatalf("stretch_demote_lt70 stretch = %+v, want one Medium", demoted)
	}
	if kept := stretchItems(byName["stretch_demote_ge70"]); len(kept) != 1 || kept[0].Difficulty != sessionDiffHard {
		t.Fatalf("stretch_demote_ge70 stretch = %+v, want one Hard", kept)
	}

	// padML policy + containment.
	if byName["ml_flip"].PolicyVersion != SessionPolicyLearned {
		t.Fatalf("ml_flip policy = %s, want learned", byName["ml_flip"].PolicyVersion)
	}
	if byName["ml_flip"].Items[0].Reason != SessionReasonOverdueReview {
		t.Fatalf("ml_flip items[0] = %+v, want review first", byName["ml_flip"].Items[0])
	}
	if byName["ml_present_beats_missing"].PolicyVersion != SessionPolicyLearned {
		t.Fatalf("ml_present_beats_missing policy = %s, want learned", byName["ml_present_beats_missing"].PolicyVersion)
	}
	if byName["ml_inapplicable_nonempty"].PolicyVersion != SessionPolicyDeterministic {
		t.Fatalf("ml_inapplicable_nonempty policy = %s, want deterministic", byName["ml_inapplicable_nonempty"].PolicyVersion)
	}
	if got := arraysAt(byName["ml_flip"], 1); got != "arr-b" {
		t.Fatalf("ml_flip arrays[1] = %s, want arr-b (present key leads)", got)
	}
	if got := arraysAt(byName["ml_inapplicable_nonempty"], 1); got != "arr-a" {
		t.Fatalf("ml_inapplicable arrays[1] = %s, want arr-a (natural order)", got)
	}
}

func TestSessionCategoryGroupingFixture(t *testing.T) {
	raw, err := os.ReadFile(filepath.Join("testdata", "categoryGrouping.json"))
	if err != nil {
		t.Fatalf("read category grouping fixture: %v", err)
	}
	var fixture struct {
		SourceToGroup  map[string]string `json:"sourceToGroup"`
		GroupOrder     []string          `json:"groupOrder"`
		RootCategories []string          `json:"rootCategories"`
	}
	if err := json.Unmarshal(raw, &fixture); err != nil {
		t.Fatalf("decode category grouping fixture: %v", err)
	}
	if !reflect.DeepEqual(SessionSourceToGroup, fixture.SourceToGroup) {
		t.Fatalf("SessionSourceToGroup drifted from fixture")
	}
	if !reflect.DeepEqual(SessionGroupOrder, fixture.GroupOrder) {
		t.Fatalf("SessionGroupOrder drifted from fixture: %v", SessionGroupOrder)
	}
	if !reflect.DeepEqual(SessionRootCategories, fixture.RootCategories) {
		t.Fatalf("SessionRootCategories drifted from fixture: %v", SessionRootCategories)
	}
}

// Dropping the focus brings new categories into play. Their mastery must be
// averaged over the widened baseline (the TS generator reads the reassigned
// binding); the Go lookup kept the focus-only slice, so a weak out-of-focus
// category with no direct masteryBySkill entry was labelled plain coverage.
func TestSessionFocusRelaxedCategoryMasteryUsesWidenedBaseline(t *testing.T) {
	req := sessionTestReq(60)
	req.FocusCategories = []string{"arrays"}
	signals := sessionTestSig()
	signals.MasteryBySkill["string-skill"] = 20
	signals.ProgressByItem["elsewhere"] = sessionAttempted()
	weakString := func(id string) SessionCandidate {
		c := sessionMediumItem(id, "strings")
		c.SkillIDs = []string{"string-skill"}
		return c
	}
	pool := []SessionCandidate{
		sessionMediumItem("arrays-1", "arrays"),
		weakString("strings-1"),
		weakString("strings-2"),
	}
	draft := GenerateSession(req, signals, pool, nil)
	if !hasSessionWarning(draft, SessionWarningFocusRelaxed) {
		t.Fatalf("expected focus_relaxed, got %v", draft.Warnings)
	}
	sawStrings := false
	for _, item := range draft.Items {
		if item.CategoryID != "strings" {
			continue
		}
		sawStrings = true
		if item.Reason != SessionReasonWeakSkill {
			t.Fatalf("out-of-focus weak category item %s reason = %s, want %s",
				item.ItemID, item.Reason, SessionReasonWeakSkill)
		}
	}
	if !sawStrings {
		t.Fatalf("focus relaxation admitted no strings items: %+v", draft.Items)
	}
}

func BenchmarkGenerateSession(b *testing.B) {
	pool := make([]SessionCandidate, 2000)
	signals := sessionTestSig()
	signals.MasteryBySkill["arrays"] = 32
	for i := range pool {
		pool[i] = sessionTestItem(strconv.Itoa(i), "arrays", "Easy", 8, len(pool)-i)
	}
	for _, name := range []string{"cold", "returning"} {
		b.Run(name, func(b *testing.B) {
			if name == "returning" {
				signals.ProgressByItem["0"] = sessionAttempted()
			}
			req := sessionTestReq(60)
			b.ReportAllocs()
			for b.Loop() {
				GenerateSession(req, signals, pool, nil)
			}
		})
	}
}
