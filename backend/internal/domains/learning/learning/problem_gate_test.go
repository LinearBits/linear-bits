package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type evidenceGateTestStore struct {
	legacyBoundaryStore
	attempts []AttemptDTO
}

func (s *evidenceGateTestStore) InsertAttempts(_ context.Context, _ string, attempts []AttemptDTO) ([]string, error) {
	s.attempts = append(s.attempts, attempts...)
	return nil, nil
}

func TestProgressPushDropsItemsUnknownToTheCatalogGate(t *testing.T) {
	store := &evidenceGateTestStore{}
	h := &Handler{
		repo:        store,
		auth:        httpBoundaryAuth{profile: &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111"}},
		problemGate: &recordingGate{locked: map[string]bool{"known-free": false}},
	}
	rec := httptest.NewRecorder()
	h.handlePutProgress(rec, httptest.NewRequest(http.MethodPut, "/api/progress", strings.NewReader(`{
		"problems":[{"problemId":"known-free","attempts":1,"correct":1},{"problemId":"unknown-item","attempts":1,"correct":1}]
	}`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var body struct {
		Problems []ProblemProgressDTO `json:"problems"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if len(body.Problems) != 1 || body.Problems[0].ProblemID != "known-free" {
		t.Fatalf("unknown catalog item reached progress storage: %+v", body.Problems)
	}
}

func TestAttemptPushReportsItemsUnknownToTheCatalogGateAsLocked(t *testing.T) {
	store := &evidenceGateTestStore{}
	h := &Handler{
		repo:        store,
		auth:        httpBoundaryAuth{profile: &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111"}},
		problemGate: &recordingGate{locked: map[string]bool{"known-free": false}},
	}
	rec := httptest.NewRecorder()
	h.handlePostAttempts(rec, httptest.NewRequest(http.MethodPost, "/api/progress/attempts", strings.NewReader(`{
		"attempts":[
			{"id":"11111111-1111-4111-8111-111111111111","problemId":"known-free","kind":"quiz"},
			{"id":"22222222-2222-4222-8222-222222222222","problemId":"unknown-item","kind":"quiz"}
		]
	}`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var body struct {
		Locked []string `json:"locked"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if len(store.attempts) != 1 || store.attempts[0].ProblemID != "known-free" ||
		len(body.Locked) != 1 || body.Locked[0] != "22222222-2222-4222-8222-222222222222" {
		t.Fatalf("unknown catalog attempt was accepted: attempts=%+v locked=%v", store.attempts, body.Locked)
	}
}

func TestReviewPushKeepsUnknownCatalogCardsPending(t *testing.T) {
	store := &evidenceGateTestStore{}
	h := &Handler{
		repo:        store,
		auth:        httpBoundaryAuth{profile: &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111"}},
		problemGate: &recordingGate{locked: map[string]bool{"known-free": false}},
	}
	rec := httptest.NewRecorder()
	h.handlePutReviews(rec, httptest.NewRequest(http.MethodPut, "/api/reviews", strings.NewReader(`{
		"cards":[
			{"problemId":"known-free","due":"2026-10-17T00:00:00Z"},
			{"problemId":"unknown-item","due":"2026-10-17T00:00:00Z"}
		]
	}`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var body struct {
		LockedPending []string `json:"lockedPending"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if len(body.LockedPending) != 1 || body.LockedPending[0] != "unknown-item" {
		t.Fatalf("unknown card was treated as stored: lockedPending=%v", body.LockedPending)
	}
}

func TestGuestImportDropsUnknownProblemEvidenceAndGatesDojoProgress(t *testing.T) {
	h := &Handler{problemGate: &recordingGate{locked: map[string]bool{"known-free": false}}}
	locks, err := h.guestImportProblemLocks(context.Background(), &identitykit.Profile{ID: "learner"},
		[]string{"known-free", "unknown-item", "dojo:two-pointers"})
	if err != nil {
		t.Fatal(err)
	}
	items := []ProblemProgressDTO{
		{ProblemID: "known-free"}, {ProblemID: "unknown-item"}, {ProblemID: "dojo:two-pointers"},
	}
	progress := filterGuestImportProgress(items, locks, false)
	if len(progress) != 1 || progress[0].ProblemID != "known-free" {
		t.Fatalf("Free import accepted unknown evidence or Dojo progress: %+v", progress)
	}
	progress = filterGuestImportProgress(items, locks, true)
	if len(progress) != 2 || progress[1].ProblemID != "dojo:two-pointers" {
		t.Fatalf("Pro import lost Dojo progress: %+v", progress)
	}
	reviews := filterGuestImportReviews([]ReviewCardDTO{{ProblemID: "known-free"}, {ProblemID: "unknown-item"}}, locks)
	if len(reviews) != 1 || reviews[0].ProblemID != "known-free" {
		t.Fatalf("guest review filter accepted unknown evidence: %+v", reviews)
	}
	cards := filterGuestImportMemoryCards([]ProblemMemoryCardDTO{{ProblemID: "known-free"}, {ProblemID: "unknown-item"}}, locks)
	if len(cards) != 1 || cards[0].ProblemID != "known-free" {
		t.Fatalf("guest memory card filter accepted unknown evidence: %+v", cards)
	}
}

// openProblemGate never locks. Unit tests that write evidence wire this via
// SetProblemGate so fail-closed nil-gate behavior does not block the core loop.
type openProblemGate struct{}

func (openProblemGate) ProblemLockedForProfile(
	context.Context, *identitykit.Profile, string,
) bool {
	return false
}

func (openProblemGate) ProblemsLockedForProfile(
	_ context.Context, _ *identitykit.Profile, problemIDs []string,
) map[string]bool {
	out := make(map[string]bool, len(problemIDs))
	for _, id := range problemIDs {
		out[id] = false
	}
	return out
}

// recordingGate answers from its lock map and remembers whether it was asked at
// all, which is the whole point of the anonymous-caller test: the old
// short-circuit returned "open" WITHOUT consulting the gate.
type recordingGate struct {
	locked   map[string]bool
	asked    int
	askedIDs []string
	sawNil   bool
}

func (g *recordingGate) ProblemLockedForProfile(
	_ context.Context, p *identitykit.Profile, problemID string,
) bool {
	g.asked++
	g.askedIDs = append(g.askedIDs, problemID)
	if p == nil {
		g.sawNil = true
	}
	return g.locked[problemID]
}

func (g *recordingGate) ProblemsLockedForProfile(
	_ context.Context, p *identitykit.Profile, problemIDs []string,
) map[string]bool {
	out := make(map[string]bool, len(problemIDs))
	for _, id := range problemIDs {
		g.asked++
		g.askedIDs = append(g.askedIDs, id)
		if p == nil {
			g.sawNil = true
		}
		if value, known := g.locked[id]; known {
			out[id] = value
		}
	}
	return out
}

// An anonymous caller must be evaluated by the paywall, not waved through.
// Guests are the callers the curated free set clamps hardest (one taste
// problem), so a nil profile skipping the gate would make that limit a
// client-side courtesy.
func TestProblemLockedEvaluatesAnonymousCallers(t *testing.T) {
	gate := &recordingGate{locked: map[string]bool{"premium-problem": true}}
	h := &Handler{}
	h.SetProblemGate(gate)

	if !h.problemLocked(context.Background(), nil, "premium-problem") {
		t.Fatal("anonymous caller was not locked out of a locked problem")
	}
	if !gate.sawNil {
		t.Fatal("the gate was never asked about the anonymous caller")
	}
	if h.problemLocked(context.Background(), nil, "free-problem") {
		t.Fatal("anonymous caller was locked out of an unlocked problem")
	}
	if gate.asked != 2 {
		t.Fatalf("gate consulted %d times, want 2", gate.asked)
	}
}

// Signed-in callers keep going through the same seam, unchanged.
func TestProblemLockedEvaluatesSignedInCallers(t *testing.T) {
	gate := &recordingGate{locked: map[string]bool{"premium-problem": true}}
	h := &Handler{}
	h.SetProblemGate(gate)

	p := &identitykit.Profile{ID: "learner-1"}
	if !h.problemLocked(context.Background(), p, "premium-problem") {
		t.Fatal("signed-in caller was not locked out of a locked problem")
	}
	if h.problemLocked(context.Background(), p, "two-sum") {
		t.Fatal("signed-in caller was locked out of an unlocked problem")
	}
	if gate.sawNil {
		t.Fatal("the signed-in profile did not reach the gate")
	}
}

// The nil-gate default stays fail-CLOSED for anonymous callers too: a missed
// SetProblemGate must not become an open door just because no session was sent.
func TestProblemLockedFailsClosedWithoutAGateForAnonymousCallers(t *testing.T) {
	h := &Handler{}
	if !h.problemLocked(context.Background(), nil, "two-sum") {
		t.Fatal("an unwired gate accepted evidence from an anonymous caller")
	}
	if !h.problemLocked(context.Background(), &identitykit.Profile{ID: "learner-1"}, "two-sum") {
		t.Fatal("an unwired gate accepted evidence from a signed-in caller")
	}
}

func TestAccessibleReviewCardsMapMemoryHouseToItsCuratedProblem(t *testing.T) {
	gate := &recordingGate{locked: map[string]bool{memoryHouseTwoPointersAccessItem: false}}
	h := &Handler{}
	h.SetProblemGate(gate)
	cards, err := h.accessibleReviewCards(context.Background(), &identitykit.Profile{ID: "free"}, []ReviewCardDTO{{
		ProblemID: memoryHouseProblemPrefix + "two-pointers",
	}})
	if err != nil {
		t.Fatal(err)
	}
	if len(cards) != 1 || cards[0].ProblemID != "memory-house:two-pointers" {
		t.Fatalf("cards=%+v", cards)
	}
	if gate.asked != 1 || gate.askedIDs[0] != memoryHouseTwoPointersAccessItem {
		t.Fatalf("gate asked ids=%v", gate.askedIDs)
	}
}

func TestAccessibleProgressMapsMemoryHouseToItsCuratedProblem(t *testing.T) {
	gate := &recordingGate{locked: map[string]bool{memoryHouseTwoPointersAccessItem: false}}
	h := &Handler{}
	h.SetProblemGate(gate)
	rows, err := h.accessibleProgress(context.Background(), &identitykit.Profile{ID: "free"}, []ProblemProgressDTO{{
		ProblemID: memoryHouseProblemPrefix + "two-pointers",
	}})
	if err != nil {
		t.Fatal(err)
	}
	if len(rows) != 1 || rows[0].ProblemID != "memory-house:two-pointers" {
		t.Fatalf("rows=%+v", rows)
	}
	if gate.asked != 1 || gate.askedIDs[0] != memoryHouseTwoPointersAccessItem {
		t.Fatalf("gate asked ids=%v", gate.askedIDs)
	}
}
