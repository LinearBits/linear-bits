package learning

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// placedProblemsStore is the slice of content.Store the problem gate reads:
// which catalog items place a problem. Anything else it is asked for panics on
// the nil embedded interface, which is the signal that the gate grew a new
// dependency this test must model.
type placedProblemsStore struct {
	content.Store
	placements map[string][]string
}

func (s placedProblemsStore) PublicItemIDsByProblemIDs(
	_ context.Context, ids []string,
) (map[string][]string, error) {
	out := make(map[string][]string, len(ids))
	for _, id := range ids {
		if items, ok := s.placements[id]; ok {
			out[id] = items
		}
	}
	return out, nil
}

// realCatalogGate is the production problem gate (content.Handler) over a
// catalog that places exactly one problem, "two-sum".
func realCatalogGate() *content.Handler {
	gate := content.NewHandler(placedProblemsStore{placements: map[string][]string{
		"two-sum": {"arrays-two-sum"},
	}}, nil, content.WithEntitlementEngine(entitlement.NewMemoryEngine(nil, nil, map[string]entitlement.EntitlementDef{
		entitlementkit.FlagLearn: {Key: entitlementkit.FlagLearn, Kind: "flag"},
	})))
	return gate
}

func freeSignedInLearner() *identitykit.Profile {
	return &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111", PlanID: "free", SubscriptionStatus: "none"}
}

func proSignedInLearner() *identitykit.Profile {
	return &identitykit.Profile{ID: "22222222-2222-4222-8222-222222222222", PlanID: "pro", SubscriptionStatus: "active"}
}

func dojoProgressEngine() *entitlement.Engine {
	return entitlement.NewMemoryEngine(nil, []entitlement.GrantRule{{
		SourceKind: entitlement.RuleSourcePlan, SourceID: "pro",
		EntitlementKey: entitlementkit.FlagPersonalization,
	}}, map[string]entitlement.EntitlementDef{
		entitlementkit.FlagPersonalization: {Key: entitlementkit.FlagPersonalization, Kind: "flag", Active: true},
	})
}

// The Dojo hub mirrors one aggregate row per game under `dojo:<gameId>` for
// Pro cross-device restore. They have no catalog placement; personalization
// determines whether the account may sync them.
func TestPutProgressStoresDojoAggregateRowsForProAccounts(t *testing.T) {
	store := &runEvidenceStore{}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: proSignedInLearner()}))
	h.problemGate = realCatalogGate()
	h.applyEntitlementEngine(dojoProgressEngine())

	req := httptest.NewRequest(http.MethodPut, "/api/progress", strings.NewReader(`{
		"problems": [
			{"problemId": "two-sum", "attempts": 1, "correct": 1},
			{"problemId": "dojo:two-pointers", "attempts": 1, "correct": 3},
			{"problemId": "dojo:problem:two-sum", "attempts": 1, "correct": 2},
			{"problemId": "dojo:problem-arcade:no-such-problem", "attempts": 1, "correct": 1},
			{"problemId": "not-in-the-catalog", "attempts": 1, "correct": 1}
		]
	}`))
	rec := httptest.NewRecorder()
	h.handlePutProgress(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("put progress returned %d: %s", rec.Code, rec.Body.String())
	}
	stored := map[string]ProblemProgressDTO{}
	for _, row := range store.got {
		stored[row.ProblemID] = row
	}
	for _, id := range []string{"two-sum", "dojo:two-pointers", "dojo:problem:two-sum", "dojo:problem-arcade:no-such-problem"} {
		if _, ok := stored[id]; !ok {
			t.Errorf("row %q never reached the store: %+v", id, store.got)
		}
	}
	// The exemption is for the dojo namespace only: an id that is neither a placed
	// problem nor a dojo aggregate is still refused.
	if _, ok := stored["not-in-the-catalog"]; ok {
		t.Errorf("an unknown catalog id was stored: %+v", stored["not-in-the-catalog"])
	}
	// A dojo row stays a client-mirrored counter: it cannot latch evidence.
	if row := stored["dojo:two-pointers"]; row.Mastered || row.RunPassed {
		t.Errorf("dojo row latched trusted fields: %+v", row)
	}
}

type progressListStore struct {
	Store
	rows []ProblemProgressDTO
}

func (s progressListStore) ListProgress(context.Context, string, int) ([]ProblemProgressDTO, error) {
	return s.rows, nil
}

func TestGetProgressReturnsDojoAggregateRowsToProAccounts(t *testing.T) {
	h := openEvidence(NewHandler(progressListStore{rows: []ProblemProgressDTO{
		{ProblemID: "two-sum", Attempts: 2, Correct: 2},
		{ProblemID: "dojo:binary-search", Attempts: 4, Correct: 9},
		{ProblemID: "retired-problem", Attempts: 1, Correct: 1},
	}}, gradeTestAuth{profile: proSignedInLearner()}))
	h.problemGate = realCatalogGate()
	h.applyEntitlementEngine(dojoProgressEngine())

	rec := httptest.NewRecorder()
	h.handleGetProgress(rec, httptest.NewRequest(http.MethodGet, "/api/progress", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("get progress returned %d: %s", rec.Code, rec.Body.String())
	}
	var body struct {
		Problems []ProblemProgressDTO `json:"problems"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	got := map[string]bool{}
	for _, row := range body.Problems {
		got[row.ProblemID] = true
	}
	if !got["two-sum"] || !got["dojo:binary-search"] {
		t.Errorf("rows returned = %+v; want the placed problem and the dojo aggregate", body.Problems)
	}
	if got["retired-problem"] {
		t.Errorf("a row for a problem with no placement was returned: %+v", body.Problems)
	}
}

func TestFreeStarterAndLapsedProCannotSyncDojoAggregateRows(t *testing.T) {
	for _, viewer := range []*identitykit.Profile{
		freeSignedInLearner(),
		{ID: "33333333-3333-4333-8333-333333333333", PlanID: "starter", SubscriptionStatus: "active"},
		{ID: "44444444-4444-4444-8444-444444444444", PlanID: "pro", SubscriptionStatus: "canceled"},
	} {
		t.Run(viewer.ID, func(t *testing.T) {
			store := &runEvidenceStore{}
			h := openEvidence(NewHandler(store, gradeTestAuth{profile: viewer}))
			h.problemGate = realCatalogGate()
			h.applyEntitlementEngine(dojoProgressEngine())
			rec := httptest.NewRecorder()
			h.handlePutProgress(rec, httptest.NewRequest(http.MethodPut, "/api/progress", strings.NewReader(`{
				"problems":[{"problemId":"two-sum","attempts":1,"correct":1},
				{"problemId":"dojo:two-pointers","attempts":1,"correct":1}]
			}`)))
			if rec.Code != http.StatusOK || len(store.got) != 1 || store.got[0].ProblemID != "two-sum" {
				t.Fatalf("%s stored Dojo progress: status=%d rows=%+v", viewer.PlanID, rec.Code, store.got)
			}

			read := openEvidence(NewHandler(progressListStore{rows: []ProblemProgressDTO{
				{ProblemID: "two-sum"}, {ProblemID: "dojo:two-pointers"},
			}}, gradeTestAuth{profile: viewer}))
			read.problemGate = realCatalogGate()
			read.applyEntitlementEngine(dojoProgressEngine())
			rec = httptest.NewRecorder()
			read.handleGetProgress(rec, httptest.NewRequest(http.MethodGet, "/api/progress", nil))
			var body struct {
				Problems []ProblemProgressDTO `json:"problems"`
			}
			if rec.Code != http.StatusOK || json.Unmarshal(rec.Body.Bytes(), &body) != nil ||
				len(body.Problems) != 1 || body.Problems[0].ProblemID != "two-sum" {
				t.Fatalf("%s read Dojo progress: status=%d body=%s", viewer.PlanID, rec.Code, rec.Body.String())
			}
		})
	}
}

func TestAdminCanSyncDojoProgressWithoutAPlanGrant(t *testing.T) {
	viewer := &identitykit.Profile{ID: "55555555-5555-4555-8555-555555555555", PlanID: "free", IsAdmin: true}
	store := &runEvidenceStore{}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: viewer}))
	h.problemGate = realCatalogGate()
	h.applyEntitlementEngine(dojoProgressEngine())
	rec := httptest.NewRecorder()
	h.handlePutProgress(rec, httptest.NewRequest(http.MethodPut, "/api/progress", strings.NewReader(`{
		"problems":[{"problemId":"dojo:binary-search","attempts":1,"correct":1}]
	}`)))
	if rec.Code != http.StatusOK || len(store.got) != 1 || store.got[0].ProblemID != "dojo:binary-search" {
		t.Fatalf("admin Dojo sync: status=%d rows=%+v", rec.Code, store.got)
	}
}

// Once Dojo aggregate rows reach the table for every account, the educator
// snapshot reads them as practice on a catalog item called "dojo:two-pointers".
// They are counters of the learner's own play, not catalog evidence, and an
// educator's timeline has no item to link them to.
func TestLearnerSnapshotLeavesDojoAggregatesOutOfPracticeEvidence(t *testing.T) {
	pool := softLatchTestPool(t)
	ctx := context.Background()
	learner := softLatchTestOwner(t, pool, "Educator snapshot dojo test")
	repo := TestRepository(database.NewDB(pool))
	now := time.Now().UTC().Truncate(time.Millisecond)
	if _, err := repo.UpsertProgress(ctx, learner, []ProblemProgressDTO{
		{ProblemID: "two-sum", Attempts: 1, Correct: 1, LastAttemptAt: &now, UpdatedAt: now},
		{ProblemID: "dojo:two-pointers", Attempts: 1, Correct: 3, LastAttemptAt: &now, UpdatedAt: now},
	}); err != nil {
		t.Fatal(err)
	}

	snapshot, err := repo.learnerSnapshot(ctx,
		CoachingPeer{ID: learner, DisplayName: "Dojo learner"},
		LearnerSharing{Scopes: []string{"progress"}})
	if err != nil {
		t.Fatal(err)
	}
	var practiced []string
	for _, evidence := range snapshot.EvidenceTimeline {
		practiced = append(practiced, evidence.ItemID)
	}
	if !slices.Contains(practiced, "two-sum") {
		t.Fatalf("catalog practice missing from the timeline: %v", practiced)
	}
	for _, id := range practiced {
		if strings.HasPrefix(id, "dojo:") {
			t.Fatalf("dojo aggregate listed as practice evidence: %v", practiced)
		}
	}
}

// dojoCapStore is the slice of the progress store the dojo cap reads and writes.
type dojoCapStore struct {
	Store
	stored     map[string]ProblemProgressDTO // rows the account already has
	dojoRows   int                           // what CountDojoProgress reports
	countErr   error
	countCalls int
	got        []ProblemProgressDTO
}

func (s *dojoCapStore) ListProgressByIDs(_ context.Context, _ string, ids []string) ([]ProblemProgressDTO, error) {
	var out []ProblemProgressDTO
	for _, id := range ids {
		if row, ok := s.stored[id]; ok {
			out = append(out, row)
		}
	}
	return out, nil
}

func (s *dojoCapStore) CountDojoProgress(context.Context, string) (int, error) {
	s.countCalls++
	return s.dojoRows, s.countErr
}

func (s *dojoCapStore) UpsertProgress(_ context.Context, _ string, items []ProblemProgressDTO) ([]ProblemProgressDTO, error) {
	s.got = append(s.got, items...)
	return items, nil
}

func (s *dojoCapStore) ImportGuestSnapshot(_ context.Context, _ string, snapshot GuestSnapshot) (map[string]int, error) {
	s.got = append(s.got, snapshot.Progress...)
	return map[string]int{"progress": len(snapshot.Progress)}, nil
}

func (s *dojoCapStore) storedIDs() []string {
	ids := make([]string, 0, len(s.got))
	for _, row := range s.got {
		ids = append(ids, row.ProblemID)
	}
	return ids
}

func putProgressRows(t *testing.T, store Store, ids ...string) *httptest.ResponseRecorder {
	t.Helper()
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: proSignedInLearner()}))
	h.problemGate = realCatalogGate()
	h.applyEntitlementEngine(dojoProgressEngine())
	rows := make([]map[string]any, len(ids))
	for i, id := range ids {
		rows[i] = map[string]any{"problemId": id, "attempts": 1, "correct": 1}
	}
	raw, err := json.Marshal(map[string]any{"problems": rows})
	if err != nil {
		t.Fatal(err)
	}
	rec := httptest.NewRecorder()
	h.handlePutProgress(rec, httptest.NewRequest(http.MethodPut, "/api/progress", strings.NewReader(string(raw))))
	return rec
}

// Exempting the dojo namespace from the catalog gate removed the only bound on
// how many distinct ids an account could create (before, every stored id had
// to be a placed problem). At the ceiling, ids the account does not already
// have are dropped the way paywalled rows are, and rows it does have keep
// updating, so a full account never stops syncing the games it plays.
func TestPutProgressDropsNewDojoRowsOnceTheAccountIsAtTheCap(t *testing.T) {
	store := &dojoCapStore{
		stored:   map[string]ProblemProgressDTO{"dojo:binary-search": {ProblemID: "dojo:binary-search", Attempts: 2, Correct: 3}},
		dojoRows: maxDojoProgressRows,
	}
	rec := putProgressRows(t, store, "dojo:binary-search", "dojo:invented-1", "two-sum", "dojo:invented-2")
	if rec.Code != http.StatusOK {
		t.Fatalf("a full account got %d, want the batch accepted: %s", rec.Code, rec.Body.String())
	}
	if got := store.storedIDs(); !slices.Equal(got, []string{"dojo:binary-search", "two-sum"}) {
		t.Fatalf("stored %v; want the existing dojo row and the problem row only", got)
	}
}

func TestGuestImportDropsNewDojoRowsOnceTheAccountIsAtTheCap(t *testing.T) {
	store := &dojoCapStore{
		stored:   map[string]ProblemProgressDTO{"dojo:binary-search": {ProblemID: "dojo:binary-search", Attempts: 2, Correct: 3}},
		dojoRows: maxDojoProgressRows - 1,
	}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: proSignedInLearner()}))
	h.problemGate = realCatalogGate()
	h.applyEntitlementEngine(dojoProgressEngine())
	rec := httptest.NewRecorder()
	h.handleGuestImport(rec, httptest.NewRequest(http.MethodPost, "/api/learning/guest-import", strings.NewReader(`{
		"progress": [
			{"problemId": "dojo:binary-search", "attempts": 3, "correct": 4},
			{"problemId": "dojo:new-1", "attempts": 1, "correct": 1},
			{"problemId": "dojo:new-2", "attempts": 1, "correct": 1},
			{"problemId": "two-sum", "attempts": 1, "correct": 1}
		]
	}`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("guest import returned %d: %s", rec.Code, rec.Body.String())
	}
	if got := store.storedIDs(); !slices.Equal(got, []string{"dojo:binary-search", "dojo:new-1", "two-sum"}) {
		t.Fatalf("guest import stored %v; want existing dojo row, 1 new dojo row within cap, and placed problem", got)
	}
}

func TestPutProgressKeepsTheNewDojoRowsThatFitTheCap(t *testing.T) {
	store := &dojoCapStore{dojoRows: maxDojoProgressRows - 2}
	rec := putProgressRows(t, store, "dojo:a", "dojo:b", "dojo:c", "dojo:d", "two-sum")
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d: %s", rec.Code, rec.Body.String())
	}
	// Two slots left: the first two new ids in batch order take them.
	if got := store.storedIDs(); !slices.Equal(got, []string{"dojo:a", "dojo:b", "two-sum"}) {
		t.Fatalf("stored %v", got)
	}
}

func TestPutProgressCountsARepeatedNewDojoIDOnce(t *testing.T) {
	store := &dojoCapStore{dojoRows: maxDojoProgressRows - 1}
	putProgressRows(t, store, "dojo:a", "dojo:a", "dojo:b")
	if got := store.storedIDs(); !slices.Equal(got, []string{"dojo:a", "dojo:a"}) {
		t.Fatalf("stored %v; the repeated id is one row and takes the single free slot", got)
	}
}

func TestPutProgressBelowTheDojoCapIsUnaffected(t *testing.T) {
	store := &dojoCapStore{
		stored:   map[string]ProblemProgressDTO{"dojo:vim": {ProblemID: "dojo:vim", Attempts: 1, Correct: 1}},
		dojoRows: 40,
	}
	rec := putProgressRows(t, store, "dojo:vim", "dojo:backtrack", "dojo:problem:two-sum", "two-sum")
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d: %s", rec.Code, rec.Body.String())
	}
	want := []string{"dojo:vim", "dojo:backtrack", "dojo:problem:two-sum", "two-sum"}
	if got := store.storedIDs(); !slices.Equal(got, want) {
		t.Fatalf("stored %v, want %v", got, want)
	}
}

// The count is one query per push, and only when the push could add a row.
func TestPutProgressOnlyCountsDojoRowsWhenAPushCouldAddOne(t *testing.T) {
	store := &dojoCapStore{
		stored:   map[string]ProblemProgressDTO{"dojo:vim": {ProblemID: "dojo:vim", Attempts: 1, Correct: 1}},
		dojoRows: maxDojoProgressRows,
	}
	putProgressRows(t, store, "two-sum")
	putProgressRows(t, store, "dojo:vim", "two-sum")
	if store.countCalls != 0 {
		t.Fatalf("counted dojo rows %d times for pushes that add none", store.countCalls)
	}
	putProgressRows(t, store, "dojo:new-1", "dojo:new-2", "dojo:new-3")
	if store.countCalls != 1 {
		t.Fatalf("counted dojo rows %d times for one push, want 1", store.countCalls)
	}
}

func TestPutProgressFailsRatherThanGuessWhenTheDojoCountIsUnreadable(t *testing.T) {
	store := &dojoCapStore{countErr: errors.New("db down")}
	rec := putProgressRows(t, store, "dojo:new-1", "two-sum")
	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want 500: %s", rec.Code, rec.Body.String())
	}
	if len(store.got) != 0 {
		t.Fatalf("rows were stored without a count: %v", store.storedIDs())
	}
}

// The ceiling is derived from the Dojo ids the web client can emit. The authored
// problem Dojo set is the part that grows, so pin the arithmetic: if it grows
// until the ceiling stops leaving headroom, this fails before a learner does.
func TestDojoProgressCapLeavesHeadroomOverEveryEmittableRow(t *testing.T) {
	const catalogDojoGames = 59 // len(DOJO_GAME_DEFINITIONS) in linear-learn dojoRegistry.ts
	families := 3               // problem:, problem-game:, problem-arcade:
	emittable := catalogDojoGames + families*len(RecallDojoPluginIDs())
	if emittable < 1000 {
		t.Fatalf("recall dojo plugin ids look empty (%d emittable rows)", emittable)
	}
	if maxDojoProgressRows < emittable*3/2 {
		t.Fatalf("maxDojoProgressRows = %d leaves under 1.5x headroom over the %d rows the web client can emit; raise it (and the comment deriving it)",
			maxDojoProgressRows, emittable)
	}
}

func TestCountDojoProgressCountsOnlyThisAccountsDojoRows(t *testing.T) {
	pool := softLatchTestPool(t)
	ctx := context.Background()
	owner := softLatchTestOwner(t, pool, "Dojo count test")
	other := softLatchTestOwner(t, pool, "Dojo count other")
	repo := TestRepository(database.NewDB(pool))
	now := time.Now().UTC().Truncate(time.Millisecond)
	row := func(id string) ProblemProgressDTO {
		return ProblemProgressDTO{ProblemID: id, Attempts: 1, Correct: 1, LastAttemptAt: &now, UpdatedAt: now}
	}
	if _, err := repo.UpsertProgress(ctx, owner, []ProblemProgressDTO{
		row("dojo:vim"), row("dojo:problem:two-sum"), row("two-sum"), row("not-dojo:vim"),
	}); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.UpsertProgress(ctx, other, []ProblemProgressDTO{row("dojo:vim"), row("dojo:backtrack"), row("dojo:heap")}); err != nil {
		t.Fatal(err)
	}
	got, err := repo.CountDojoProgress(ctx, owner)
	if err != nil {
		t.Fatal(err)
	}
	if got != 2 {
		t.Fatalf("CountDojoProgress = %d, want 2 (dojo: prefix, this account only)", got)
	}
}
