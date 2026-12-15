package learning

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

const (
	memoryRoomStudyAlice = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
	memoryRoomStudyBob   = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
)

// memoryRoomStudyFakeStore keeps each owner's pushes apart, so a handler that
// passed the wrong owner — or none — would show up as rows in the wrong bucket.
type memoryRoomStudyFakeStore struct {
	coachingTestStore
	byOwner map[string]MemoryRoomStudyDTO
	upserts int
}

func (s *memoryRoomStudyFakeStore) ListMemoryRoomStudy(
	_ context.Context, ownerID string,
) (MemoryRoomStudyDTO, error) {
	return s.byOwner[ownerID], nil
}

func (s *memoryRoomStudyFakeStore) UpsertMemoryRoomStudy(
	_ context.Context, ownerID string, study MemoryRoomStudyDTO,
) error {
	s.upserts++
	if s.byOwner == nil {
		s.byOwner = map[string]MemoryRoomStudyDTO{}
	}
	held := s.byOwner[ownerID]
	held.Notes = append(held.Notes, study.Notes...)
	held.Recall = append(held.Recall, study.Recall...)
	held.Drills = append(held.Drills, study.Drills...)
	s.byOwner[ownerID] = held
	return nil
}

func memoryRoomStudyRequest(
	store Store, caller *identitykit.Profile, method, body string,
) *httptest.ResponseRecorder {
	h := NewHandler(store, coachingTestAuth{profile: caller})
	mux := http.NewServeMux()
	h.Register(mux)
	req := httptest.NewRequest(method, "/api/learning/memory-room-study", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec
}

func memoryRoomStudyPast() string {
	return time.Now().UTC().Add(-time.Hour).Format(time.RFC3339)
}

func TestMemoryRoomStudyIsScopedToTheCaller(t *testing.T) {
	store := &memoryRoomStudyFakeStore{}
	alice := &identitykit.Profile{ID: memoryRoomStudyAlice}
	bob := &identitykit.Profile{ID: memoryRoomStudyBob}

	body := `{"notes":[{"itemId":"two-sum","body":"Ledger remembers the gap.","updatedAt":"` +
		memoryRoomStudyPast() + `"}],"recall":[],"drills":[]}`
	if rec := memoryRoomStudyRequest(store, alice, http.MethodPut, body); rec.Code != http.StatusOK {
		t.Fatalf("alice PUT status = %d, body = %s", rec.Code, rec.Body.String())
	}
	if len(store.byOwner[memoryRoomStudyAlice].Notes) != 1 || len(store.byOwner) != 1 {
		t.Fatalf("the push was not filed under the caller alone: %+v", store.byOwner)
	}

	rec := memoryRoomStudyRequest(store, bob, http.MethodGet, "")
	if rec.Code != http.StatusOK {
		t.Fatalf("bob GET status = %d, body = %s", rec.Code, rec.Body.String())
	}
	if strings.Contains(rec.Body.String(), "Ledger") {
		t.Fatalf("bob read alice's note: %s", rec.Body.String())
	}
	var got MemoryRoomStudyDTO
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	// Empty sections are arrays, never null: the client reads a missing section
	// as a dropped response and keeps retrying.
	if got.Notes == nil || got.Recall == nil || got.Drills == nil {
		t.Fatalf("empty sections must be arrays: %s", rec.Body.String())
	}

	rec = memoryRoomStudyRequest(store, alice, http.MethodGet, "")
	if !strings.Contains(rec.Body.String(), "Ledger remembers the gap.") {
		t.Fatalf("alice did not read her own note back: %s", rec.Body.String())
	}
}

func TestMemoryRoomStudyRefusesGuestsAndAnonymousSessions(t *testing.T) {
	for name, caller := range map[string]*identitykit.Profile{
		"anonymous": {ID: memoryRoomStudyAlice, IsAnonymous: true},
		"no id":     {},
	} {
		for _, method := range []string{http.MethodGet, http.MethodPut} {
			t.Run(name+" "+method, func(t *testing.T) {
				store := &memoryRoomStudyFakeStore{}
				rec := memoryRoomStudyRequest(store, caller, method, `{"notes":[],"recall":[],"drills":[]}`)
				if rec.Code != http.StatusUnauthorized {
					t.Fatalf("status = %d, want 401; body = %s", rec.Code, rec.Body.String())
				}
				if store.upserts != 0 {
					t.Fatal("an unauthenticated push reached the store")
				}
			})
		}
	}
}

func TestMemoryRoomStudyPutRejectsMalformedAndOversizedBodies(t *testing.T) {
	tooMany := make([]string, 0, maxMemoryRoomStudyPush+1)
	for i := 0; i <= maxMemoryRoomStudyPush; i++ {
		tooMany = append(tooMany, fmt.Sprintf(`{"itemId":"room-%d","at":%d,"kind":"pairs","score":1,"rounds":1}`, i, 1_700_000_000_000+i))
	}
	cases := map[string]struct {
		body string
		want int
	}{
		"not json":          {`{{{`, http.StatusBadRequest},
		"unknown top field": {`{"notes":[],"recall":[],"drills":[],"profileId":"x"}`, http.StatusBadRequest},
		"unknown row field": {`{"notes":[{"itemId":"a","body":"b","updatedAt":"` + memoryRoomStudyPast() + `","profileId":"x"}]}`, http.StatusBadRequest},
		"trailing document": {`{"notes":[]}{"notes":[]}`, http.StatusBadRequest},
		"fractional at":     {`{"drills":[{"itemId":"a","at":1.5,"kind":"pairs","score":1,"rounds":1}]}`, http.StatusBadRequest},
		"too many rows":     {`{"drills":[` + strings.Join(tooMany, ",") + `]}`, http.StatusBadRequest},
		"over the body cap": {`{"notes":[{"itemId":"a","body":"` + strings.Repeat("x", maxMemoryRoomStudyReqBytes) + `"}]}`, http.StatusRequestEntityTooLarge},
		"nothing valid":     {`{"notes":[{"itemId":"","body":"b","updatedAt":"` + memoryRoomStudyPast() + `"}]}`, http.StatusBadRequest},
	}
	for name, tc := range cases {
		t.Run(name, func(t *testing.T) {
			store := &memoryRoomStudyFakeStore{}
			rec := memoryRoomStudyRequest(store, &identitykit.Profile{ID: memoryRoomStudyAlice}, http.MethodPut, tc.body)
			if rec.Code != tc.want {
				t.Fatalf("status = %d, want %d; body = %.200s", rec.Code, tc.want, rec.Body.String())
			}
			if store.upserts != 0 {
				t.Fatal("a rejected push reached the store")
			}
		})
	}
}

func TestMemoryRoomStudyEmptyPushIsANoOp(t *testing.T) {
	store := &memoryRoomStudyFakeStore{}
	rec := memoryRoomStudyRequest(store, &identitykit.Profile{ID: memoryRoomStudyAlice}, http.MethodPut, `{}`)
	if rec.Code != http.StatusOK || store.upserts != 0 {
		t.Fatalf("status = %d upserts = %d, want 200 and no write", rec.Code, store.upserts)
	}
}

func TestMemoryRoomStudyPutKeepsValidRowsWhenOthersAreRejected(t *testing.T) {
	store := &memoryRoomStudyFakeStore{}
	past := memoryRoomStudyPast()
	future := time.Now().UTC().Add(48 * time.Hour)
	body := `{"notes":[
  {"itemId":"keep","body":"kept","updatedAt":"` + past + `"},
  {"itemId":"long","body":"` + strings.Repeat("é", maxMemoryRoomStudyNoteRunes+1) + `","updatedAt":"` + past + `"},
  {"itemId":"future","body":"x","updatedAt":"` + future.Format(time.RFC3339) + `"},
  {"itemId":"nul","body":"a\u0000b","updatedAt":"` + past + `"},
  {"itemId":"blank","body":"   ","updatedAt":"` + past + `"},
  {"itemId":"unstamped","body":"x"}
],"recall":[
  {"itemId":"keep","at":1700000000000,"grades":["got",null,"missed","got"],"updatedAt":"` + past + `"},
  {"itemId":"bad-grade","at":1700000000000,"grades":["maybe"],"updatedAt":"` + past + `"},
  {"itemId":"future-at","at":` + fmt.Sprint(future.UnixMilli()) + `,"grades":[],"updatedAt":"` + past + `"},
  {"itemId":"zero-at","at":0,"grades":[],"updatedAt":"` + past + `"}
],"drills":[
  {"itemId":"__house__","at":1700000000000,"kind":"blitz","score":0.75,"rounds":12,"ms":4200.5},
  {"itemId":"bad-kind","at":1700000000000,"kind":"flash","score":1,"rounds":1},
  {"itemId":"bad-score","at":1700000000000,"kind":"dots","score":1.5,"rounds":1},
  {"itemId":"bad-rounds","at":1700000000000,"kind":"dots","score":1,"rounds":-1},
  {"itemId":"bad-ms","at":1700000000000,"kind":"dots","score":1,"rounds":1,"ms":-5}
]}`
	rec := memoryRoomStudyRequest(store, &identitykit.Profile{ID: memoryRoomStudyAlice}, http.MethodPut, body)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, body = %s", rec.Code, rec.Body.String())
	}
	got := store.byOwner[memoryRoomStudyAlice]
	if len(got.Notes) != 1 || got.Notes[0].ItemID != "keep" {
		t.Fatalf("notes = %+v, want only the valid row", got.Notes)
	}
	if len(got.Recall) != 1 || got.Recall[0].ItemID != "keep" || len(got.Recall[0].Grades) != 4 ||
		got.Recall[0].Grades[1] != nil {
		t.Fatalf("recall = %+v, want only the valid row with its null grade intact", got.Recall)
	}
	if len(got.Drills) != 1 || got.Drills[0].ItemID != "__house__" || got.Drills[0].Ms == nil ||
		*got.Drills[0].Ms != 4200.5 {
		t.Fatalf("drills = %+v, want only the valid row", got.Drills)
	}
	var response struct {
		Applied  map[string]int             `json:"applied"`
		Rejected []memoryRoomStudyRejection `json:"rejected"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &response); err != nil {
		t.Fatal(err)
	}
	if response.Applied["notes"] != 1 || response.Applied["recall"] != 1 || response.Applied["drills"] != 1 {
		t.Fatalf("applied = %+v", response.Applied)
	}
	if len(response.Rejected) != 12 {
		t.Fatalf("rejected %d rows, want 12: %+v", len(response.Rejected), response.Rejected)
	}
}

func TestNormalizeMemoryRoomStudyCollapsesDuplicateKeysToTheNewestWrite(t *testing.T) {
	now := time.Now().UTC()
	early, late := now.Add(-2*time.Hour), now.Add(-time.Hour)
	got := "got"
	accepted, rejected := normalizeMemoryRoomStudy(MemoryRoomStudyDTO{
		Notes: []MemoryRoomStudyNoteDTO{
			{ItemID: "two-sum", Body: "new", UpdatedAt: late},
			{ItemID: " two-sum ", Body: "old", UpdatedAt: early},
			// A clear made after the edit wins, and carries no words up with it.
			{ItemID: "valid-anagram", Body: "words", UpdatedAt: early},
			{ItemID: "valid-anagram", Body: "ignored", UpdatedAt: late, Deleted: true},
		},
		Recall: []MemoryRoomRecallAttemptDTO{
			{ItemID: "two-sum", At: 1_700_000_000_000, Grades: []*string{&got}, UpdatedAt: early},
			{ItemID: "two-sum", At: 1_700_000_000_000, Grades: []*string{&got, &got}, UpdatedAt: late},
			{ItemID: "two-sum", At: 1_700_000_000_001, UpdatedAt: late, Deleted: true, Grades: []*string{&got}},
		},
		Drills: []MemoryRoomDrillScoreDTO{
			{ItemID: "two-sum", At: 1_700_000_000_000, Kind: "pairs", Score: 1, Rounds: 1},
			{ItemID: "two-sum", At: 1_700_000_000_000, Kind: "pairs", Score: 0, Rounds: 1},
			{ItemID: "two-sum", At: 1_700_000_000_000, Kind: "dots", Score: 0.5, Rounds: 4},
		},
	}, now)
	if len(rejected) != 0 {
		t.Fatalf("rejected = %+v", rejected)
	}
	if len(accepted.Notes) != 2 || accepted.Notes[0].Body != "new" ||
		!accepted.Notes[1].Deleted || accepted.Notes[1].Body != "" {
		t.Fatalf("notes = %+v", accepted.Notes)
	}
	if len(accepted.Recall) != 2 || len(accepted.Recall[0].Grades) != 2 ||
		!accepted.Recall[1].Deleted || len(accepted.Recall[1].Grades) != 0 {
		t.Fatalf("recall = %+v", accepted.Recall)
	}
	if len(accepted.Drills) != 2 || accepted.Drills[0].Score != 1 {
		t.Fatalf("drills = %+v", accepted.Drills)
	}
}
