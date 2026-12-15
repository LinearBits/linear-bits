package content

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"testing"
)

// aliasProblemStore serves problems by their problems.id and resolves catalog
// item ids the way Repository.ResolveProblemContentID does, recording every id
// it is asked for.
type aliasProblemStore struct {
	*stubStore
	problems    map[string]*ContentProblem
	itemProblem map[string]string
	asked       []string
}

func (s *aliasProblemStore) ResolveProblemContentID(_ context.Context, id string) (string, error) {
	s.asked = append(s.asked, id)
	if problemID, ok := s.itemProblem[id]; ok {
		return problemID, nil
	}
	return id, nil
}

func (s *aliasProblemStore) ContentProblemByCanonicalIDWithSecrets(_ context.Context, id string, _ bool) (*ContentProblem, error) {
	s.asked = append(s.asked, id)
	return s.problems[id], nil
}

func (s *aliasProblemStore) ContentProblemByIDWithSecrets(_ context.Context, id string, _ bool) (*ContentProblem, error) {
	s.asked = append(s.asked, id)
	return s.problems[id], nil
}

func (s *aliasProblemStore) ContentProblemBriefByCanonicalID(_ context.Context, id string) (*ContentProblem, error) {
	s.asked = append(s.asked, id)
	return s.problems[id], nil
}

func (s *aliasProblemStore) PublicContentItemByID(_ context.Context, id string) (*ContentItem, error) {
	s.asked = append(s.asked, id)
	if id != "trie-methods-core" {
		return nil, nil
	}
	return publishedContentItemForTest(&ContentItem{
		ID: "trie-methods-core", Kind: "reading", Title: "Implement Trie (Prefix Tree)",
	}), nil
}

func newAliasProblemStore() *aliasProblemStore {
	return &aliasProblemStore{
		stubStore: &stubStore{itemIDsByProb: map[string][]string{
			"prep-tries-implement-trie-methods": {"trie-methods-core"},
			"trie":                              {"trie"},
		}},
		problems: map[string]*ContentProblem{
			"prep-tries-implement-trie-methods": {ID: "prep-tries-implement-trie-methods", Title: "Implement Trie (Prefix Tree)", Difficulty: "Medium"},
			"trie":                              {ID: "trie", Title: "Implement Trie (Prefix Tree)", Difficulty: "Medium"},
		},
		itemProblem: map[string]string{"trie-methods-core": "prep-tries-implement-trie-methods"},
	}
}

// A retired twin's problem page answers with the problem that replaced it —
// resolved through the canonical catalog item, whose content lives under a
// different problems.id — and the retired id is never looked up.
func TestContentProblemForRetiredTwinServesCanonicalProblem(t *testing.T) {
	for _, path := range []string{
		"/api/content/problems/trie",
		"/api/content/problems/trie?view=brief",
		"/api/content/problems/trie?itemId=trie",
	} {
		store := newAliasProblemStore()
		h := NewHandler(store, freeSetFree)
		mux := http.NewServeMux()
		h.Register(mux)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		if rec.Code != http.StatusOK {
			t.Fatalf("%s: status=%d body=%s", path, rec.Code, rec.Body.String())
		}
		var got ContentProblem
		if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
			t.Fatal(err)
		}
		if got.ID != "prep-tries-implement-trie-methods" {
			t.Errorf("%s: served problem %q, want the canonical problem", path, got.ID)
		}
		if slices.Contains(store.asked, "trie") {
			t.Errorf("%s: the retired id reached the store: %v", path, store.asked)
		}
	}
}

func TestContentItemForRetiredTwinServesCanonicalItem(t *testing.T) {
	store := newAliasProblemStore()
	h := NewHandler(store, freeSetFree)
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/content/items/trie", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var got ContentItem
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got.ID != "trie-methods-core" {
		t.Fatalf("served item %q, want trie-methods-core", got.ID)
	}
}

// The paywall batch keeps the caller's keys but decides a retired twin as the
// canonical problem.
func TestCanonicalProblemRefsResolveRetiredTwinsThroughCanonicalItem(t *testing.T) {
	store := newAliasProblemStore()
	h := NewHandler(store, freeSetFree)
	got := h.canonicalProblemRefs(context.Background(), []string{"trie", "two-sum"})
	if got["trie"] != "prep-tries-implement-trie-methods" || got["two-sum"] != "two-sum" {
		t.Fatalf("canonicalProblemRefs = %v", got)
	}
	if id, hint := h.canonicalProblemRef(context.Background(), " trie "); id != "prep-tries-implement-trie-methods" || hint != "trie-methods-core" {
		t.Fatalf("canonicalProblemRef(trie) = %q, %q", id, hint)
	}
}
