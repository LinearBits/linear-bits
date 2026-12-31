package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
)

// incrementProgressStore keeps problem_progress and the increment ledger in
// memory with the repository's rules: a greatest() merge, and increments
// added under the latch once per id.
type incrementProgressStore struct {
	Store
	mu       sync.Mutex
	rows     map[string]ProblemProgressDTO
	ledger   map[string][2]int
	absolute int
}

func newIncrementProgressStore() *incrementProgressStore {
	return &incrementProgressStore{rows: map[string]ProblemProgressDTO{}, ledger: map[string][2]int{}}
}

func (s *incrementProgressStore) ListProgressByIDs(_ context.Context, _ string, ids []string) ([]ProblemProgressDTO, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	var out []ProblemProgressDTO
	for _, id := range ids {
		if row, ok := s.rows[id]; ok {
			out = append(out, row)
		}
	}
	return out, nil
}

func (s *incrementProgressStore) merge(items []ProblemProgressDTO) []ProblemProgressDTO {
	out := make([]ProblemProgressDTO, 0, len(items))
	for _, it := range items {
		prev := s.rows[it.ProblemID]
		prev.ProblemID = it.ProblemID
		prev.Attempts = max(prev.Attempts, it.Attempts)
		prev.Correct = min(max(prev.Correct, it.Correct), prev.Attempts)
		prev.Streak, prev.BestStreak = it.Streak, max(prev.BestStreak, it.BestStreak)
		s.rows[it.ProblemID] = prev
		out = append(out, prev)
	}
	return out
}

func (s *incrementProgressStore) UpsertProgress(_ context.Context, _ string, items []ProblemProgressDTO) ([]ProblemProgressDTO, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.absolute++
	return s.merge(items), nil
}

func (s *incrementProgressStore) UpsertProgressWithIncrements(
	_ context.Context, _ string, rows []ProblemProgressDTO, increments map[string]progressIncrement,
) ([]ProblemProgressDTO, []AppliedProgressIncrement, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	floors := map[string][2]int{}
	var applied []AppliedProgressIncrement
	for problemID, inc := range increments {
		if prior, ok := s.ledger[inc.ID]; ok {
			applied = append(applied, AppliedProgressIncrement{ProblemID: problemID, IncrementID: inc.ID, Attempts: prior[0], Correct: prior[1]})
			continue
		}
		base := s.rows[problemID]
		a, c := latchProgressIncrement(problemID, inc, base.Attempts, base.Correct)
		floors[problemID] = [2]int{base.Attempts + a, base.Correct + c}
		s.ledger[inc.ID] = [2]int{a, c}
		applied = append(applied, AppliedProgressIncrement{ProblemID: problemID, IncrementID: inc.ID, Attempts: a, Correct: c})
	}
	return s.merge(applyIncrementFloors(rows, floors)), applied, nil
}

type progressPushAck struct {
	Problems []ProblemProgressDTO       `json:"problems"`
	Applied  []AppliedProgressIncrement `json:"applied"`
}

func pushProgressBody(t *testing.T, h *Handler, body string) progressPushAck {
	t.Helper()
	rec := httptest.NewRecorder()
	h.handlePutProgress(rec, httptest.NewRequest(http.MethodPut, "/api/progress", strings.NewReader(body)))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var ack progressPushAck
	if err := json.Unmarshal(rec.Body.Bytes(), &ack); err != nil {
		t.Fatal(err)
	}
	return ack
}

const (
	incA1 = "0f8b6c1e-1111-4111-8111-000000000001"
	incB1 = "0f8b6c1e-2222-4222-8222-000000000001"
)

// C10: device A and device B each answer two-sum once from the same stored
// count. Under greatest() the second push was lost (both said 3); as
// increments they add up to 4, and a retry of A's push (its ack lost) adds
// nothing.
func TestPutProgressAddsIncrementsFromTwoDevices(t *testing.T) {
	store := newIncrementProgressStore()
	store.rows["two-sum"] = ProblemProgressDTO{ProblemID: "two-sum", Attempts: 2, Correct: 1}
	days := newMemoryActivityDays()
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("11111111-1111-4111-8111-111111111111")}))
	h.activityDays = days

	deviceA := `{"problems":[{"problemId":"two-sum","attempts":3,"correct":2,"attemptsDelta":1,"correctDelta":1,"incrementId":"` + incA1 + `"}]}`
	deviceB := `{"problems":[{"problemId":"two-sum","attempts":3,"correct":1,"attemptsDelta":1,"correctDelta":0,"incrementId":"` + incB1 + `"}]}`
	ackA := pushProgressBody(t, h, deviceA)
	if len(ackA.Applied) != 1 || ackA.Applied[0].IncrementID != incA1 || ackA.Applied[0].Attempts != 1 || ackA.Applied[0].Correct != 1 {
		t.Fatalf("A applied = %+v", ackA.Applied)
	}
	ackB := pushProgressBody(t, h, deviceB)
	if got := store.rows["two-sum"]; got.Attempts != 4 || got.Correct != 2 {
		t.Fatalf("after both devices = %+v, want 4 attempts and 2 correct", got)
	}
	if len(ackB.Applied) != 1 || ackB.Applied[0].Attempts != 1 || ackB.Applied[0].Correct != 0 {
		t.Fatalf("B applied = %+v", ackB.Applied)
	}
	replay := pushProgressBody(t, h, deviceA)
	if got := store.rows["two-sum"]; got.Attempts != 4 {
		t.Fatalf("a retried increment was added twice: %+v", got)
	}
	if len(replay.Applied) != 1 || replay.Applied[0].Attempts != 1 {
		t.Fatalf("a retry must report what its id added: %+v", replay.Applied)
	}
	if len(days.rows) != 1 {
		t.Fatalf("activity = %v, want the attempt day", days.rows)
	}
}

// An offline session of three attempts drains one per push (the latch) and
// never lowers what the absolute floor says.
func TestPutProgressLatchesAnIncrementAndKeepsTheAbsoluteFloor(t *testing.T) {
	store := newIncrementProgressStore()
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("11111111-1111-4111-8111-111111111111")}))
	ack := pushProgressBody(t, h, `{"problems":[{"problemId":"two-sum","attempts":3,"correct":3,"attemptsDelta":3,"correctDelta":3,"incrementId":"`+incA1+`"}]}`)
	if got := store.rows["two-sum"]; got.Attempts != 1 || got.Correct != 1 {
		t.Fatalf("first push stored %+v, want the latch of one", got)
	}
	if ack.Applied[0].Attempts != 1 || ack.Applied[0].Correct != 1 {
		t.Fatalf("applied = %+v", ack.Applied)
	}
}

// An old client sends absolutes only: greatest() as before, and the ack still
// says nothing was applied.
func TestPutProgressKeepsTheAbsoluteMergeForOldClients(t *testing.T) {
	store := newIncrementProgressStore()
	store.rows["two-sum"] = ProblemProgressDTO{ProblemID: "two-sum", Attempts: 5, Correct: 3}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("11111111-1111-4111-8111-111111111111")}))
	ack := pushProgressBody(t, h, `{"problems":[{"problemId":"two-sum","attempts":4,"correct":2}]}`)
	if store.absolute != 1 || store.rows["two-sum"].Attempts != 5 {
		t.Fatalf("legacy push: absolute=%d row=%+v", store.absolute, store.rows["two-sum"])
	}
	if ack.Applied == nil || len(ack.Applied) != 0 {
		t.Fatalf("applied = %#v, want an empty list", ack.Applied)
	}
}

func TestProgressPushSplitIgnoresMalformedIncrements(t *testing.T) {
	push := progressPushRequest{Problems: []progressPushRow{
		{ProblemProgressDTO: ProblemProgressDTO{ProblemID: "a"}, AttemptsDelta: 1, IncrementID: "not-a-uuid"},
		{ProblemProgressDTO: ProblemProgressDTO{ProblemID: "b"}, AttemptsDelta: -1, IncrementID: incA1},
		{ProblemProgressDTO: ProblemProgressDTO{ProblemID: "c"}, IncrementID: incA1},
		{ProblemProgressDTO: ProblemProgressDTO{ProblemID: "d"}, AttemptsDelta: 2, CorrectDelta: 1, IncrementID: strings.ToUpper(incB1)},
	}}
	rows, increments := push.split()
	if len(rows) != 4 {
		t.Fatalf("rows = %d, every row still merges", len(rows))
	}
	if len(increments) != 1 || increments["d"] != (progressIncrement{ID: incB1, Attempts: 2, Correct: 1}) {
		t.Fatalf("increments = %+v", increments)
	}
	dup := progressPushRequest{Problems: []progressPushRow{
		{ProblemProgressDTO: ProblemProgressDTO{ProblemID: "p1"}, AttemptsDelta: 1, IncrementID: incA1},
		{ProblemProgressDTO: ProblemProgressDTO{ProblemID: "p2"}, AttemptsDelta: 1, IncrementID: strings.ToUpper(incA1)},
	}}
	_, dupInc := dup.split()
	if len(dupInc) != 1 || dupInc["p1"].ID != incA1 {
		t.Fatalf("duplicate incrementId across problems must keep first only: %+v", dupInc)
	}
}

func TestLatchProgressIncrement(t *testing.T) {
	cases := []struct {
		name             string
		problemID        string
		inc              progressIncrement
		storedA, storedC int
		wantA, wantC     int
	}{
		{"one per push", "two-sum", progressIncrement{Attempts: 5, Correct: 5}, 0, 0, 1, 1},
		{"correct held to attempts", "two-sum", progressIncrement{Correct: 1}, 3, 3, 0, 0},
		{"dojo stars", "dojo:grid", progressIncrement{Attempts: 1, Correct: 9}, 0, 0, 1, 3},
		{"counter ceiling", "two-sum", progressIncrement{Attempts: 1, Correct: 1}, maxProgressCounter, maxProgressCounter, 0, 0},
	}
	for _, tc := range cases {
		a, c := latchProgressIncrement(tc.problemID, tc.inc, tc.storedA, tc.storedC)
		if a != tc.wantA || c != tc.wantC {
			t.Errorf("%s: got %d/%d, want %d/%d", tc.name, a, c, tc.wantA, tc.wantC)
		}
	}
}
