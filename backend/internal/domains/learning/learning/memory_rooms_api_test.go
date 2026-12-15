package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type memoryRoomTestStore struct {
	coachingTestStore
	owner   string
	choices map[string]MemoryRoomChoiceDTO
}

func (s *memoryRoomTestStore) ListMemoryRoomChoices(
	_ context.Context,
	ownerID string,
	_ int,
) ([]MemoryRoomChoiceDTO, error) {
	s.owner = ownerID
	out := make([]MemoryRoomChoiceDTO, 0, len(s.choices))
	for _, choice := range s.choices {
		out = append(out, choice)
	}
	return out, nil
}

func (s *memoryRoomTestStore) UpsertMemoryRoomChoices(
	_ context.Context,
	ownerID string,
	choices []MemoryRoomChoiceDTO,
) ([]MemoryRoomChoiceDTO, error) {
	s.owner = ownerID
	if s.choices == nil {
		s.choices = make(map[string]MemoryRoomChoiceDTO)
	}
	out := make([]MemoryRoomChoiceDTO, 0, len(choices))
	for _, incoming := range choices {
		current, exists := s.choices[incoming.ItemID]
		// Mirrors the ON CONFLICT merge: last pick wins, ties go to the incoming row.
		if !exists || !incoming.ChosenAt.Before(current.ChosenAt) {
			current = incoming
		}
		current.UpdatedAt = time.Now().UTC()
		s.choices[incoming.ItemID] = current
		out = append(out, current)
	}
	return out, nil
}

func serveMemoryRooms(
	t *testing.T,
	handler http.Handler,
	method string,
	body string,
) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(method, "/api/memory-room-choices", strings.NewReader(body))
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	return rec
}

func newMemoryRoomHandler(store *memoryRoomTestStore, anonymous bool) http.Handler {
	handler := NewHandler(store, coachingTestAuth{profile: &identitykit.Profile{
		ID: "learner-authenticated", IsAnonymous: anonymous,
	}})
	mux := http.NewServeMux()
	handler.Register(mux)
	return mux
}

func TestMemoryRoomChoicesSyncIsOwnerScopedAndLastWriteWins(t *testing.T) {
	store := &memoryRoomTestStore{}
	mux := newMemoryRoomHandler(store, false)
	now := time.Now().UTC()

	first := serveMemoryRooms(t, mux, http.MethodPut, `{"choices":[
		{"itemId":"two-sum-sorted","roomId":"problem-lighthouse","chosenAt":"`+
		now.Add(-time.Hour).Format(time.RFC3339)+`"},
		{"itemId":"prep-design-tiny-url","roomId":"hash-table","chosenAt":"`+
		now.Add(-time.Hour).Format(time.RFC3339)+`"}
	]}`)
	if first.Code != http.StatusOK {
		t.Fatalf("first push status = %d, body %s", first.Code, first.Body.String())
	}
	if store.owner != "learner-authenticated" {
		t.Fatalf("owner = %q, want the authenticated profile", store.owner)
	}

	// A newer pick replaces the older one…
	if rec := serveMemoryRooms(t, mux, http.MethodPut, `{"choices":[
		{"itemId":"two-sum-sorted","roomId":"problem","chosenAt":"`+
		now.Format(time.RFC3339)+`"}
	]}`); rec.Code != http.StatusOK {
		t.Fatalf("newer push status = %d, body %s", rec.Code, rec.Body.String())
	}
	// …and a stale device replaying an older pick does not.
	if rec := serveMemoryRooms(t, mux, http.MethodPut, `{"choices":[
		{"itemId":"two-sum-sorted","roomId":"problem-lighthouse","chosenAt":"`+
		now.Add(-2*time.Hour).Format(time.RFC3339)+`"}
	]}`); rec.Code != http.StatusOK {
		t.Fatalf("stale push status = %d, body %s", rec.Code, rec.Body.String())
	}

	get := serveMemoryRooms(t, mux, http.MethodGet, "")
	if get.Code != http.StatusOK {
		t.Fatalf("get status = %d, body %s", get.Code, get.Body.String())
	}
	var body struct {
		Choices []MemoryRoomChoiceDTO `json:"choices"`
	}
	if err := json.Unmarshal(get.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode get: %v", err)
	}
	if len(body.Choices) != 2 {
		t.Fatalf("choices = %d, want 2", len(body.Choices))
	}
	for _, choice := range body.Choices {
		if choice.ItemID == "two-sum-sorted" && choice.RoomID != "problem" {
			t.Fatalf("two-sum-sorted room = %q, want the newest pick 'problem'", choice.RoomID)
		}
	}
}

func TestMemoryRoomChoicesRejectsBadRowsWithoutBlockingGoodOnes(t *testing.T) {
	store := &memoryRoomTestStore{}
	mux := newMemoryRoomHandler(store, false)
	now := time.Now().UTC().Format(time.RFC3339)

	rec := serveMemoryRooms(t, mux, http.MethodPut, `{"choices":[
		{"itemId":"two-sum-sorted","roomId":"problem","chosenAt":"`+now+`"},
		{"itemId":"bad-room","roomId":"Not A Slug","chosenAt":"`+now+`"},
		{"itemId":"","roomId":"problem","chosenAt":"`+now+`"},
		{"itemId":"no-time","roomId":"problem","chosenAt":"0001-01-01T00:00:00Z"},
		{"itemId":"two-sum-sorted","roomId":"array","chosenAt":"`+now+`"}
	]}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, body %s", rec.Code, rec.Body.String())
	}
	var body struct {
		Choices  []MemoryRoomChoiceDTO `json:"choices"`
		Rejected []map[string]string   `json:"rejected"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if len(body.Choices) != 1 || body.Choices[0].ItemID != "two-sum-sorted" {
		t.Fatalf("accepted = %+v, want only the valid row", body.Choices)
	}
	if len(body.Rejected) != 4 {
		t.Fatalf("rejected = %d (%+v), want 4", len(body.Rejected), body.Rejected)
	}
}

func TestMemoryRoomChoicesEmptyPushIsANoOp(t *testing.T) {
	store := &memoryRoomTestStore{}
	mux := newMemoryRoomHandler(store, false)

	rec := serveMemoryRooms(t, mux, http.MethodPut, `{"choices":[]}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, body %s", rec.Code, rec.Body.String())
	}
	if len(store.choices) != 0 {
		t.Fatalf("store wrote %d rows for an empty push", len(store.choices))
	}
}

func TestMemoryRoomChoicesRejectUnknownFieldsAndGuests(t *testing.T) {
	store := &memoryRoomTestStore{}
	mux := newMemoryRoomHandler(store, false)
	now := time.Now().UTC().Format(time.RFC3339)

	if rec := serveMemoryRooms(t, mux, http.MethodPut, `{"choices":[
		{"itemId":"two-sum-sorted","roomId":"problem","chosenAt":"`+now+`","hax":1}
	]}`); rec.Code != http.StatusBadRequest {
		t.Fatalf("unknown field status = %d, want 400", rec.Code)
	}

	guest := newMemoryRoomHandler(&memoryRoomTestStore{}, true)
	if rec := serveMemoryRooms(t, guest, http.MethodGet, ""); rec.Code != http.StatusUnauthorized {
		t.Fatalf("guest get status = %d, want 401", rec.Code)
	}
	if rec := serveMemoryRooms(t, guest, http.MethodPut, `{"choices":[
		{"itemId":"two-sum-sorted","roomId":"problem","chosenAt":"`+now+`"}
	]}`); rec.Code != http.StatusUnauthorized {
		t.Fatalf("guest put status = %d, want 401", rec.Code)
	}
}

type memoryRoomGateStub struct {
	verdicts map[string]bool
}

func (g memoryRoomGateStub) ItemsLockedForProfileIDs(_ context.Context, _ *identitykit.Profile, ids []string) map[string]bool {
	out := make(map[string]bool, len(ids))
	for _, id := range ids {
		if locked, ok := g.verdicts[id]; ok {
			out[id] = locked
		}
	}
	return out
}

func TestMemoryRoomChoicesRejectsLockedAndUnknownItemsWhenGateConfigured(t *testing.T) {
	store := &memoryRoomTestStore{}
	handler := NewHandler(store, coachingTestAuth{profile: &identitykit.Profile{ID: "learner-authenticated"}})
	handler.SetMemoryRoomItemGate(memoryRoomGateStub{verdicts: map[string]bool{
		"open-item":   false,
		"locked-item": true,
	}})
	mux := http.NewServeMux()
	handler.Register(mux)
	now := time.Now().UTC().Format(time.RFC3339)

	rec := serveMemoryRooms(t, mux, http.MethodPut, `{"choices":[
		{"itemId":"open-item","roomId":"problem","chosenAt":"`+now+`"},
		{"itemId":"locked-item","roomId":"problem","chosenAt":"`+now+`"},
		{"itemId":"unknown-ghost-item","roomId":"problem","chosenAt":"`+now+`"}
	]}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, body %s", rec.Code, rec.Body.String())
	}
	var body struct {
		Choices  []MemoryRoomChoiceDTO `json:"choices"`
		Rejected []map[string]string   `json:"rejected"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if len(body.Choices) != 1 || body.Choices[0].ItemID != "open-item" {
		t.Fatalf("choices = %+v, want only open-item", body.Choices)
	}
	if len(body.Rejected) != 2 {
		t.Fatalf("rejected = %+v, want 2 locked/unknown items", body.Rejected)
	}
}
