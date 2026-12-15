package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// recordingProblemGate unlocks every id and records what the paywall was
// asked to decide.
type recordingProblemGate struct{ asked []string }

func (g *recordingProblemGate) ProblemLockedForProfile(_ context.Context, _ *identitykit.Profile, id string) bool {
	g.asked = append(g.asked, id)
	return false
}

func (g *recordingProblemGate) ProblemsLockedForProfile(
	_ context.Context, _ *identitykit.Profile, ids []string,
) map[string]bool {
	g.asked = append(g.asked, ids...)
	out := make(map[string]bool, len(ids))
	for _, id := range ids {
		out[id] = false
	}
	return out
}

// A device that still holds progress under a retired twin writes it onto the
// canonical item: the gate and the store only ever see the canonical id.
func TestPutProgressStoresRetiredTwinUnderCanonicalItem(t *testing.T) {
	store := &runEvidenceStore{}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))
	gate := &recordingProblemGate{}
	h.SetProblemGate(gate)

	req := httptest.NewRequest(http.MethodPut, "/api/progress", strings.NewReader(`{
		"problems": [
			{"problemId": "prep-arrays-trap-rain-water", "attempts": 3, "correct": 1},
			{"problemId": "prep-stacks-queues-trapping-rain-water", "attempts": 1, "correct": 1},
			{"problemId": " trie ", "attempts": 2, "correct": 2},
			{"problemId": "two-sum", "attempts": 1, "correct": 0}
		]
	}`))
	rec := httptest.NewRecorder()
	h.handlePutProgress(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("put progress returned %d: %s", rec.Code, rec.Body.String())
	}
	var ids []string
	for _, row := range store.got {
		ids = append(ids, row.ProblemID)
	}
	want := []string{
		"prep-stacks-queues-trapping-rain-water",
		"prep-stacks-queues-trapping-rain-water",
		"trie-methods-core",
		"two-sum",
	}
	if !reflect.DeepEqual(ids, want) {
		t.Fatalf("stored ids = %v, want %v", ids, want)
	}
	for _, id := range gate.asked {
		if id == "prep-arrays-trap-rain-water" || id == "trie" {
			t.Fatalf("the paywall was asked about retired id %q", id)
		}
	}
}

// A guest import that names both twins of a pair keeps one bookmark, and every
// collection lands on canonical ids.
func TestGuestImportCanonicalisesAndDedupesRetiredTwins(t *testing.T) {
	now := time.Now().UTC()
	body := guestImportBody{
		Progress:  []ProblemProgressDTO{{ProblemID: "prep-math-is-binary", Attempts: 1}},
		Reviews:   []ReviewCardDTO{{ProblemID: "prep-trees-print-side-view", Due: now}},
		Notes:     []NoteDTO{{ItemID: "trie", Kind: "note", Body: "x", UpdatedAt: now}},
		Bookmarks: []string{"trie", "two-sum", "trie-methods-core"},
		ProblemTags: []ProblemTagDTO{
			{ItemID: "trie", Tags: []string{"prefix"}},
			{ItemID: "trie-methods-core", Tags: []string{"prefix", "design"}},
		},
		Enrollments: []EnrollmentDTO{{CourseID: "tries", LastItemID: "trie"}},
		Reads:       []LessonReadDTO{{ItemID: "prep-math-is-binary", ReadAt: now}},
		TypeAlong:   []TypeAlongProgressDTO{{ItemID: "copy-trie", BestProgress: 0.5}},
	}
	if code, msg := body.validate(); code != 0 {
		t.Fatalf("validate = %d %s", code, msg)
	}
	if got := body.Bookmarks; !reflect.DeepEqual(got, []string{"trie-methods-core", "two-sum"}) {
		t.Errorf("bookmarks = %v", got)
	}
	if len(body.ProblemTags) != 1 || body.ProblemTags[0].ItemID != "trie-methods-core" ||
		!reflect.DeepEqual(body.ProblemTags[0].Tags, []string{"prefix", "design"}) {
		t.Errorf("problem tags = %+v", body.ProblemTags)
	}
	checks := map[string]string{
		"progress":   body.Progress[0].ProblemID,
		"review":     body.Reviews[0].ProblemID,
		"note":       body.Notes[0].ItemID,
		"enrollment": body.Enrollments[0].LastItemID,
		"read":       body.Reads[0].ItemID,
		"typealong":  body.TypeAlong[0].ItemID,
	}
	want := map[string]string{
		"progress":   "prep-math-power-two",
		"review":     "prep-trees-binary-tree-right-side-view",
		"note":       "trie-methods-core",
		"enrollment": "trie-methods-core",
		"read":       "prep-math-power-two",
		"typealong":  "trie-methods-core",
	}
	if !reflect.DeepEqual(checks, want) {
		t.Errorf("canonicalised ids = %v, want %v", checks, want)
	}
}

func TestProblemTagRowsMergeTwinsButStillRefuseRepeats(t *testing.T) {
	got, err := normalizeProblemTagRows([]ProblemTagDTO{
		{ItemID: "trie-methods-core", Tags: []string{"a"}},
		{ItemID: "trie", Tags: []string{"b", "a"}},
	})
	if err != nil {
		t.Fatal(err)
	}
	if want := []ProblemTagDTO{{ItemID: "trie-methods-core", Tags: []string{"a", "b"}}}; !reflect.DeepEqual(got, want) {
		t.Fatalf("rows = %+v, want %+v", got, want)
	}
	if _, err := normalizeProblemTagRows([]ProblemTagDTO{
		{ItemID: "trie", Tags: []string{"a"}},
		{ItemID: "trie", Tags: []string{"b"}},
	}); err == nil {
		t.Fatal("a repeated id was accepted")
	}
}

// A learning_event attempt names its item twice (row and detail); both move to
// the canonical id together, so the consistency check still holds.
func TestLearningEventAttemptForRetiredTwinIsStoredCanonical(t *testing.T) {
	const id = "0b6a9d4e-3c1f-4c58-9d7e-2f1a3b4c5d6e"
	correct := true
	detail, err := json.Marshal(learningEventDetail{LearningEvent: LearningEvent{
		ContractVersion: LearningContractVersion, EventID: id, SessionID: "s1",
		OccurredAt: time.Now().UTC(), ItemID: "prep-math-find-missing-number", Source: "practice",
		ContentVersion: "1", PolicyVersion: "p1", Correct: &correct,
	}})
	if err != nil {
		t.Fatal(err)
	}
	attempt := AttemptDTO{ID: id, ProblemID: "prep-math-find-missing-number", Kind: "learning_event", Detail: detail}
	if reason := normalizeAttempt(&attempt); reason != "" {
		t.Fatalf("normalizeAttempt: %s", reason)
	}
	if attempt.ProblemID != "imp-52-missing-number" {
		t.Fatalf("problemId = %q", attempt.ProblemID)
	}
	var stored learningEventDetail
	if err := json.Unmarshal(attempt.Detail, &stored); err != nil {
		t.Fatal(err)
	}
	if stored.LearningEvent.ItemID != "imp-52-missing-number" {
		t.Fatalf("detail itemId = %q", stored.LearningEvent.ItemID)
	}
}

func TestEdgeHelpersCanonicaliseRetiredTwins(t *testing.T) {
	if got, ok := cleanLearningItemID(" prep-math-is-binary "); !ok || got != "prep-math-power-two" {
		t.Errorf("cleanLearningItemID = %q, %v", got, ok)
	}
	if _, ok := cleanLearningItemID(""); ok {
		t.Error("cleanLearningItemID accepted an empty id")
	}
	rec := httptest.NewRecorder()
	if got, ok := requiredLearningItemID(rec, "trie", "itemId"); !ok || got != "trie-methods-core" {
		t.Errorf("requiredLearningItemID = %q, %v", got, ok)
	}
	for in, want := range map[string]string{
		"copy-trie":     "trie-methods-core",
		"lesson-trie-3": "trie-methods-core",
		"trie":          "trie-methods-core",
		"two-sum":       "two-sum",
	} {
		if got := canonicalizeTypeAlongItemID(in); got != want {
			t.Errorf("canonicalizeTypeAlongItemID(%q) = %q, want %q", in, got, want)
		}
	}
	id, err := normalizeMemoryRoomStudyItemID("prep-trees-print-vertical")
	if err != nil || id != "prep-trees-binary-tree-vertical-order-traversal" {
		t.Errorf("normalizeMemoryRoomStudyItemID = %q, %v", id, err)
	}
	// Dojo games and Memory House loci only embed an id; they stay as sent.
	if got := canonicalItemID("dojo:problem:trie"); got != "dojo:problem:trie" {
		t.Errorf("dojo id rewritten to %q", got)
	}
	if slices.Contains(canonicalItemIDs([]string{"trie", "trie-methods-core"}), "trie") {
		t.Error("canonicalItemIDs kept a retired id")
	}
}
