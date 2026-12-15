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

type memoryCardTestStore struct {
	coachingTestStore
	owner     string
	cards     map[string]ProblemMemoryCardDTO
	list      []ProblemMemoryCardDTO
	seenLimit int
}

func (s *memoryCardTestStore) ListProblemMemoryCards(
	_ context.Context,
	ownerID string,
	limit int,
) ([]ProblemMemoryCardDTO, error) {
	s.owner = ownerID
	s.seenLimit = limit
	if s.list != nil {
		out := s.list
		if limit > 0 && len(out) > limit {
			out = out[:limit]
		}
		return append([]ProblemMemoryCardDTO(nil), out...), nil
	}
	out := make([]ProblemMemoryCardDTO, 0, len(s.cards))
	for _, card := range s.cards {
		out = append(out, card)
	}
	return out, nil
}

func (s *memoryCardTestStore) UpsertProblemMemoryCards(
	_ context.Context,
	ownerID string,
	cards []ProblemMemoryCardDTO,
) ([]ProblemMemoryCardDTO, error) {
	s.owner = ownerID
	if s.cards == nil {
		s.cards = make(map[string]ProblemMemoryCardDTO)
	}
	out := make([]ProblemMemoryCardDTO, 0, len(cards))
	for _, incoming := range cards {
		current := s.cards[incoming.ProblemID]
		current.ProblemID = incoming.ProblemID
		if incoming.Personal != nil &&
			(current.Personal == nil ||
				!incoming.Personal.UpdatedAt.Before(current.Personal.UpdatedAt)) {
			personal := *incoming.Personal
			current.Personal = &personal
		}
		if incoming.Scene != nil &&
			(current.Scene == nil || !incoming.Scene.UpdatedAt.Before(current.Scene.UpdatedAt)) {
			scene := *incoming.Scene
			scene.Shapes = append([]ProblemMemorySceneShapeDTO(nil), incoming.Scene.Shapes...)
			current.Scene = &scene
		}
		current.UpdatedAt = time.Now().UTC()
		s.cards[current.ProblemID] = current
		out = append(out, current)
	}
	return out, nil
}

func memoryCardsMux(store Store, p *identitykit.Profile) *http.ServeMux {
	handler := NewHandler(store, coachingTestAuth{profile: p})
	handler.SetProblemGate(openProblemGate{})
	mux := http.NewServeMux()
	handler.Register(mux)
	return mux
}

func TestProblemMemoryCardsBulkSyncUsesOwnerAndSectionLWW(t *testing.T) {
	store := &memoryCardTestStore{}
	mux := memoryCardsMux(store, &identitykit.Profile{
		ID: "learner-authenticated", IsAnonymous: false,
	})

	first := serveMemoryCards(
		t,
		mux,
		http.MethodPut,
		`{"cards":[{
			"problemId":"prep-arrays-merge-two-sorted-arrays",
			"personal":{
				"title":"Back shelf rule",
				"body":"Compare both tails and write the larger value.",
				"updatedAt":"2025-02-01T00:00:00Z"
			},
			"scene":{
				"version":1,
				"title":"Hungry tail checker",
				"note":"The dog takes the larger burger.",
				"background":"dots",
				"templateId":"hungry-dog",
				"shapes":[
					{"id":"dog","kind":"dog","x":220,"y":190,"scale":1.85,"rotation":0,"color":"amber"},
					{"id":"burger","kind":"burger","x":430,"y":190,"scale":1.35,"rotation":0,"color":"rose"}
				],
				"updatedAt":"2025-02-01T00:00:00Z"
			}
		}]}`,
	)
	if first.Code != http.StatusOK {
		t.Fatalf("first put status=%d body=%s", first.Code, first.Body.String())
	}

	second := serveMemoryCards(
		t,
		mux,
		http.MethodPut,
		`{"cards":[{
			"problemId":"prep-arrays-merge-two-sorted-arrays",
			"personal":{
				"title":"Stale title",
				"body":"This older edit must not win.",
				"updatedAt":"2025-01-01T00:00:00Z"
			},
			"scene":{
				"version":1,
				"title":"Hungry tail checker",
				"note":"The dog takes the larger burger, then moves left.",
				"background":"dots",
				"templateId":"custom",
				"shapes":[
					{"id":"dog","kind":"dog","x":224,"y":190,"scale":1.85,"rotation":15,"color":"amber"},
					{"id":"burger","kind":"burger","x":430,"y":190,"scale":1.35,"rotation":0,"color":"rose"}
				],
				"updatedAt":"2025-03-01T00:00:00Z"
			}
		}]}`,
	)
	if second.Code != http.StatusOK {
		t.Fatalf("second put status=%d body=%s", second.Code, second.Body.String())
	}

	var payload struct {
		Cards []ProblemMemoryCardDTO `json:"cards"`
	}
	if err := json.NewDecoder(second.Body).Decode(&payload); err != nil {
		t.Fatalf("decode put response: %v", err)
	}
	if len(payload.Cards) != 1 {
		t.Fatalf("put cards=%d, want 1", len(payload.Cards))
	}
	card := payload.Cards[0]
	if card.Personal == nil || card.Personal.Title != "Back shelf rule" {
		t.Fatalf("stale personal edit replaced the winner: %+v", card.Personal)
	}
	if card.Scene == nil || card.Scene.Note != "The dog takes the larger burger, then moves left." {
		t.Fatalf("newer scene did not win: %+v", card.Scene)
	}

	get := serveMemoryCards(t, mux, http.MethodGet, "/api/problem-memory-cards", "")
	if get.Code != http.StatusOK {
		t.Fatalf("get status=%d body=%s", get.Code, get.Body.String())
	}
	if store.owner != "learner-authenticated" {
		t.Fatalf("store owner=%q, want session profile", store.owner)
	}
	var listed struct {
		Cards []ProblemMemoryCardDTO `json:"cards"`
	}
	if err := json.NewDecoder(get.Body).Decode(&listed); err != nil {
		t.Fatalf("decode get response: %v", err)
	}
	if len(listed.Cards) != 1 || listed.Cards[0].ProblemID != card.ProblemID {
		t.Fatalf("listed cards=%+v", listed.Cards)
	}
}

func TestProblemMemoryCardsRejectGuestAndOversizedScene(t *testing.T) {
	guestStore := &memoryCardTestStore{}
	guestHandler := NewHandler(guestStore, coachingTestAuth{profile: &identitykit.Profile{
		ID: "guest", IsAnonymous: true,
	}})
	guestMux := http.NewServeMux()
	guestHandler.Register(guestMux)
	guest := serveMemoryCards(t, guestMux, http.MethodGet, "/api/problem-memory-cards", "")
	if guest.Code != http.StatusUnauthorized {
		t.Fatalf("guest status=%d body=%s", guest.Code, guest.Body.String())
	}

	shapes := make([]ProblemMemorySceneShapeDTO, 25)
	for i := range shapes {
		shapes[i] = ProblemMemorySceneShapeDTO{
			ID:   "shape-" + string(rune('a'+i)),
			Kind: "dog", X: 220, Y: 190, Scale: 1, Rotation: 0, Color: "amber",
		}
	}
	body, err := json.Marshal(map[string]any{
		"cards": []ProblemMemoryCardDTO{{
			ProblemID: "prep-arrays-merge-two-sorted-arrays",
			Scene: &ProblemMemorySceneDTO{
				Version: 1, Background: "dots", TemplateID: "custom",
				Shapes: shapes, UpdatedAt: time.Date(2025, 3, 1, 0, 0, 0, 0, time.UTC),
			},
		}},
	})
	if err != nil {
		t.Fatalf("marshal request: %v", err)
	}
	store := &memoryCardTestStore{}
	mux := memoryCardsMux(store, &identitykit.Profile{
		ID: "learner-authenticated", IsAnonymous: false,
	})
	oversized := serveMemoryCards(
		t,
		mux,
		http.MethodPut,
		"/api/problem-memory-cards",
		string(body),
	)
	if oversized.Code != http.StatusBadRequest {
		t.Fatalf("oversized status=%d body=%s", oversized.Code, oversized.Body.String())
	}
	if len(store.cards) != 0 {
		t.Fatalf("invalid scene reached store: %+v", store.cards)
	}
}

func serveMemoryCards(
	t *testing.T,
	handler http.Handler,
	method string,
	args ...string,
) *httptest.ResponseRecorder {
	t.Helper()
	path := "/api/problem-memory-cards"
	body := ""
	if len(args) == 1 {
		body = args[0]
	}
	if len(args) == 2 {
		path = args[0]
		body = args[1]
	}
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	return rec
}

// An empty push is how a signed-in learner with no memory cards converge-pushes on
// every page load. Rejecting it produced a non-retryable 400 that left the client's
// store permanently dirty, so it must succeed as a no-op.
func TestProblemMemoryCardsAcceptEmptyPushAsNoOp(t *testing.T) {
	store := &memoryCardTestStore{}
	mux := memoryCardsMux(store, &identitykit.Profile{
		ID: "learner-authenticated", IsAnonymous: false,
	})

	res := serveMemoryCards(t, mux, http.MethodPut, `{"cards":[]}`)
	if res.Code != http.StatusOK {
		t.Fatalf("empty push status=%d body=%s", res.Code, res.Body.String())
	}
	if len(store.cards) != 0 {
		t.Fatalf("empty push wrote cards: %+v", store.cards)
	}
}

// The client pushes its entire card set at once, so rejecting the whole batch on the
// first bad card blocked sync for every other card indefinitely. Valid cards must
// persist and the invalid ones be reported back.
func TestProblemMemoryCardsPersistValidCardsAndReportRejected(t *testing.T) {
	body, err := json.Marshal(map[string]any{
		"cards": []ProblemMemoryCardDTO{
			{
				ProblemID: "good-card",
				Personal: &ProblemMemoryPersonalDTO{
					Title: "Tail-first rule", Body: "Compare the two tails.",
					UpdatedAt: time.Date(2025, 3, 1, 0, 0, 0, 0, time.UTC),
				},
			},
			{
				// Empty title violates the 1..72 rune rule.
				ProblemID: "bad-card",
				Personal: &ProblemMemoryPersonalDTO{
					Title: "", Body: "orphaned",
					UpdatedAt: time.Date(2025, 3, 1, 0, 0, 0, 0, time.UTC),
				},
			},
		},
	})
	if err != nil {
		t.Fatalf("marshal request: %v", err)
	}

	store := &memoryCardTestStore{}
	mux := memoryCardsMux(store, &identitykit.Profile{
		ID: "learner-authenticated", IsAnonymous: false,
	})

	res := serveMemoryCards(t, mux, http.MethodPut, string(body))
	if res.Code != http.StatusOK {
		t.Fatalf("partial push status=%d body=%s", res.Code, res.Body.String())
	}
	if _, ok := store.cards["good-card"]; !ok || len(store.cards) != 1 {
		t.Fatalf("valid card was not persisted: %+v", store.cards)
	}
	if !strings.Contains(res.Body.String(), "bad-card") {
		t.Fatalf("rejected card not reported: %s", res.Body.String())
	}
}

func TestProblemMemoryCardsRejectNULPerCardWithoutBlockingValidCards(t *testing.T) {
	body, err := json.Marshal(map[string]any{
		"cards": []ProblemMemoryCardDTO{
			{
				ProblemID: "good-card",
				Personal: &ProblemMemoryPersonalDTO{
					Title: "Tail-first rule", Body: "Compare the two tails.",
					UpdatedAt: time.Date(2025, 3, 1, 0, 0, 0, 0, time.UTC),
				},
			},
			{
				ProblemID: "nul-card",
				Personal: &ProblemMemoryPersonalDTO{
					Title: "Rejected\x00title", Body: "This must not reach Postgres.",
					UpdatedAt: time.Date(2025, 3, 1, 0, 0, 0, 0, time.UTC),
				},
			},
		},
	})
	if err != nil {
		t.Fatalf("marshal request: %v", err)
	}

	store := &memoryCardTestStore{}
	mux := memoryCardsMux(store, &identitykit.Profile{
		ID: "learner-authenticated", IsAnonymous: false,
	})

	res := serveMemoryCards(t, mux, http.MethodPut, string(body))
	if res.Code != http.StatusOK {
		t.Fatalf("partial push status=%d body=%s", res.Code, res.Body.String())
	}
	if _, ok := store.cards["good-card"]; !ok || len(store.cards) != 1 {
		t.Fatalf("valid card was not persisted: %+v", store.cards)
	}
	if !strings.Contains(res.Body.String(), "nul-card") ||
		!strings.Contains(res.Body.String(), "must not contain NUL") {
		t.Fatalf("NUL card was not reported as rejected: %s", res.Body.String())
	}
}

// A batch with nothing usable is still a client error.
func TestProblemMemoryCardsRejectWhollyInvalidBatch(t *testing.T) {
	body, err := json.Marshal(map[string]any{
		"cards": []ProblemMemoryCardDTO{{
			ProblemID: "bad-card",
			Personal: &ProblemMemoryPersonalDTO{
				Title: "", Body: "orphaned",
				UpdatedAt: time.Date(2025, 3, 1, 0, 0, 0, 0, time.UTC),
			},
		}},
	})
	if err != nil {
		t.Fatalf("marshal request: %v", err)
	}

	store := &memoryCardTestStore{}
	mux := memoryCardsMux(store, &identitykit.Profile{
		ID: "learner-authenticated", IsAnonymous: false,
	})

	res := serveMemoryCards(t, mux, http.MethodPut, string(body))
	if res.Code != http.StatusBadRequest {
		t.Fatalf("invalid batch status=%d body=%s", res.Code, res.Body.String())
	}
	if len(store.cards) != 0 {
		t.Fatalf("invalid batch reached store: %+v", store.cards)
	}
}

func TestProblemMemoryCardsRejectLockedProblems(t *testing.T) {
	store := &memoryCardTestStore{}
	handler := NewHandler(store, coachingTestAuth{profile: &identitykit.Profile{
		ID: "learner-authenticated", IsAnonymous: false,
	}})
	handler.SetProblemGate(lockedProblemsGate{"premium-problem": true})
	mux := http.NewServeMux()
	handler.Register(mux)

	res := serveMemoryCards(t, mux, http.MethodPut, `{
		"cards":[{
			"problemId":"premium-problem",
			"personal":{
				"title":"Should not persist",
				"body":"This card is behind the paywall.",
				"updatedAt":"2025-03-01T00:00:00Z"
			}
		}]
	}`)
	// 200, not 400: an all-locked chunk must not stop the client's later chunks.
	if res.Code != http.StatusOK {
		t.Fatalf("locked put status=%d body=%s", res.Code, res.Body.String())
	}
	if len(store.cards) != 0 {
		t.Fatalf("locked card reached store: %+v", store.cards)
	}
	if !strings.Contains(res.Body.String(), "this problem is locked") {
		t.Fatalf("locked refusal missing: %s", res.Body.String())
	}
}

func TestProblemMemoryCardsFillRequestedPageAfterAccessFiltering(t *testing.T) {
	store := &memoryCardTestStore{list: []ProblemMemoryCardDTO{
		{ProblemID: "premium-problem"},
		{ProblemID: "free-problem"},
	}}
	handler := NewHandler(store, coachingTestAuth{profile: &identitykit.Profile{
		ID: "learner-authenticated", IsAnonymous: false,
	}})
	handler.SetProblemGate(lockedProblemsGate{"premium-problem": true})
	mux := http.NewServeMux()
	handler.Register(mux)

	res := serveMemoryCards(t, mux, http.MethodGet, "/api/problem-memory-cards?limit=1", "")
	if res.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", res.Code, res.Body.String())
	}
	if store.seenLimit != maxProblemMemoryCardsPush {
		t.Fatalf("store limit=%d want %d", store.seenLimit, maxProblemMemoryCardsPush)
	}
	var body struct {
		Cards []ProblemMemoryCardDTO `json:"cards"`
	}
	if err := json.Unmarshal(res.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if len(body.Cards) != 1 || body.Cards[0].ProblemID != "free-problem" {
		t.Fatalf("cards=%+v", body.Cards)
	}
}
