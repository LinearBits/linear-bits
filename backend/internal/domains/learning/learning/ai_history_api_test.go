package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/google/uuid"
)

type aiHistoryStoreStub struct {
	*coachingTestStore
	entries        []learningAIStoredReply
	listCalls      int
	listOwner      string
	listHash       [32]byte
	listPolicyHash [32]byte
	deleteOwner    string
	deleteID       string
	clearOwner     string
}

func (s *aiHistoryStoreStub) ListLearningAIHistory(
	_ context.Context, owner, _ string, hash [32]byte, _ string, policyHash [32]byte, _ int,
) ([]learningAIStoredReply, error) {
	s.listCalls++
	s.listOwner, s.listHash = owner, hash
	s.listPolicyHash = policyHash
	return s.entries, nil
}

func (s *aiHistoryStoreStub) DeleteLearningAIHistory(_ context.Context, owner, id string) error {
	s.deleteOwner, s.deleteID = owner, id
	return nil
}

func (s *aiHistoryStoreStub) ClearLearningAIHistory(_ context.Context, owner string) error {
	s.clearOwner = owner
	return nil
}

func TestLearningAIHistoryRequiresCurrentAccessAndAccount(t *testing.T) {
	item := publishedAIGroundingItem(&content.ContentItem{
		ID: "two-sum", Title: "Two Sum", Summary: "Find a target pair.",
		Kind: "problem", LearningObjectives: []string{"Explain the invariant."},
	})
	id := uuid.NewString()
	store := &aiHistoryStoreStub{
		coachingTestStore: &coachingTestStore{},
		entries: []learningAIStoredReply{
			{ID: id, ItemID: item.ID, Mode: "socratic_hint", HintLevel: 1, Text: "Explain the invariant using a small example.",
				PolicyVersion: LearningAIPolicyVersion, Provider: "openai", UpdatedAt: time.Now().UTC()},
		},
	}
	h := newAIEnabledHandler(store, coachingTestAuth{profile: &identitykit.Profile{
		ID: "signed-in-owner", IsAnonymous: false,
	}})
	h.aiGrounding = &learningAIGroundingStub{item: item}
	h.SetAIItemGate(stubAIItemGate{locked: false})
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/learning/ai/history?itemId=two-sum", nil))
	if rec.Code != http.StatusOK || store.listOwner != "signed-in-owner" || store.listPolicyHash != learningAIPolicyHash() ||
		store.listHash != learningAIContentHash(sanitizeCitations([]LearningAICitation{learningAIGrounding(item)})) {
		t.Fatalf("status=%d owner=%q hash=%x body=%s", rec.Code, store.listOwner, store.listHash, rec.Body.String())
	}
	var result struct {
		Entries []learningAIHistoryEntry `json:"entries"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &result); err != nil {
		t.Fatal(err)
	}
	if len(result.Entries) != 1 || result.Entries[0].ID != id || result.Entries[0].HintLevel != 1 || result.Entries[0].Text != store.entries[0].Text ||
		result.Entries[0].Citations[0].ID != item.ID || rec.Header().Get("Cache-Control") != "private, no-store" {
		t.Fatalf("history=%+v headers=%v", result.Entries, rec.Header())
	}

	h.SetAIItemGate(stubAIItemGate{locked: true})
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/learning/ai/history?itemId=two-sum", nil))
	if rec.Code != http.StatusPaymentRequired || store.listCalls != 1 {
		t.Fatalf("locked status=%d listCalls=%d", rec.Code, store.listCalls)
	}

	h.auth = coachingTestAuth{profile: nil}
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/learning/ai/history?itemId=two-sum", nil))
	if rec.Code != http.StatusUnauthorized || store.listCalls != 1 {
		t.Fatalf("anonymous status=%d listCalls=%d", rec.Code, store.listCalls)
	}
}

func TestLearningAIHistoryDeletionUsesAuthenticatedOwnerEvenWhenCoachOff(t *testing.T) {
	store := &aiHistoryStoreStub{coachingTestStore: &coachingTestStore{}}
	h := NewHandler(store, coachingTestAuth{profile: &identitykit.Profile{
		ID: "signed-in-owner", IsAnonymous: false,
	}})
	mux := http.NewServeMux()
	h.Register(mux)
	id := uuid.NewString()
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodDelete, "/api/learning/ai/history/"+id+"?ownerId=attacker", nil,
	))
	if rec.Code != http.StatusNoContent || store.deleteOwner != "signed-in-owner" || store.deleteID != id {
		t.Fatalf("single delete status=%d owner=%q id=%q", rec.Code, store.deleteOwner, store.deleteID)
	}
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodDelete, "/api/learning/ai/history", nil))
	if rec.Code != http.StatusNoContent || store.clearOwner != "signed-in-owner" {
		t.Fatalf("clear status=%d owner=%q", rec.Code, store.clearOwner)
	}
}

func TestLearningAIHistoryDeletionHandsTheStoreACanonicalID(t *testing.T) {
	store := &aiHistoryStoreStub{coachingTestStore: &coachingTestStore{}}
	h := NewHandler(store, coachingTestAuth{profile: &identitykit.Profile{
		ID: "signed-in-owner", IsAnonymous: false,
	}})
	mux := http.NewServeMux()
	h.Register(mux)
	id := uuid.NewString()
	// uuid.Parse accepts these spellings; Postgres's uuid input rejects the
	// URN one, so passing it through answered 500.
	for _, spelled := range []string{"urn:uuid:" + id, "%7B" + id + "%7D"} {
		store.deleteID = ""
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodDelete, "/api/learning/ai/history/"+spelled, nil))
		if rec.Code != http.StatusNoContent || store.deleteID != id {
			t.Fatalf("%s: status=%d stored id=%q want %q", spelled, rec.Code, store.deleteID, id)
		}
	}
}
