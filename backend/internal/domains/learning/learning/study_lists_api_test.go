package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type fakeStudyListStore struct {
	Store
	lists map[string][]StudyListDTO
	seq   int
}

func newFakeStudyListStore() *fakeStudyListStore {
	return &fakeStudyListStore{lists: map[string][]StudyListDTO{}}
}

func (s *fakeStudyListStore) ListStudyLists(_ context.Context, ownerID string) ([]StudyListDTO, error) {
	src := s.lists[ownerID]
	out := make([]StudyListDTO, len(src))
	copy(out, src)
	return out, nil
}

func (s *fakeStudyListStore) CreateStudyList(_ context.Context, ownerID, title, description, color string, itemIDs []string) (StudyListDTO, error) {
	if len(s.lists[ownerID]) >= maxStudyListsPerOwner {
		return StudyListDTO{}, errStudyListLimitReached
	}
	s.seq++
	now := time.Now().UTC()
	cp := append([]string{}, itemIDs...)
	dto := StudyListDTO{
		ID:          "list-" + string(rune('0'+s.seq)),
		Title:       title,
		Description: description,
		Color:       color,
		ItemIDs:     cp,
		CreatedAt:   now,
		UpdatedAt:   now,
	}
	s.lists[ownerID] = append([]StudyListDTO{dto}, s.lists[ownerID]...)
	return dto, nil
}

func (s *fakeStudyListStore) UpdateStudyList(_ context.Context, ownerID, listID string, title, description, color *string, itemIDs []string, replaceItems bool) (StudyListDTO, error) {
	for i := range s.lists[ownerID] {
		if s.lists[ownerID][i].ID != listID {
			continue
		}
		if title != nil {
			s.lists[ownerID][i].Title = *title
		}
		if description != nil {
			s.lists[ownerID][i].Description = *description
		}
		if color != nil {
			s.lists[ownerID][i].Color = *color
		}
		if replaceItems {
			s.lists[ownerID][i].ItemIDs = append([]string{}, itemIDs...)
		}
		s.lists[ownerID][i].UpdatedAt = time.Now().UTC()
		return s.lists[ownerID][i], nil
	}
	return StudyListDTO{}, errStudyListNotFound
}

func (s *fakeStudyListStore) DeleteStudyList(_ context.Context, ownerID, listID string) (bool, error) {
	src := s.lists[ownerID]
	for i := range src {
		if src[i].ID == listID {
			s.lists[ownerID] = append(src[:i], src[i+1:]...)
			return true, nil
		}
	}
	return false, nil
}

func (s *fakeStudyListStore) MutateStudyListItem(_ context.Context, ownerID, listID, itemID, action string) (StudyListDTO, error) {
	for i := range s.lists[ownerID] {
		if s.lists[ownerID][i].ID != listID {
			continue
		}
		items := s.lists[ownerID][i].ItemIDs
		idx := -1
		for j, id := range items {
			if id == itemID {
				idx = j
				break
			}
		}
		switch action {
		case "add":
			if idx < 0 {
				items = append(items, itemID)
			}
		case "remove":
			if idx >= 0 {
				items = append(items[:idx], items[idx+1:]...)
			}
		case "toggle":
			if idx >= 0 {
				items = append(items[:idx], items[idx+1:]...)
			} else {
				items = append(items, itemID)
			}
		}
		s.lists[ownerID][i].ItemIDs = items
		s.lists[ownerID][i].UpdatedAt = time.Now().UTC()
		return s.lists[ownerID][i], nil
	}
	return StudyListDTO{}, errStudyListNotFound
}

type studyListTestAuth struct {
	profile *identitykit.Profile
}

func (a studyListTestAuth) ProfileFromRequest(_ context.Context, _ *http.Request) (*identitykit.Profile, int, string) {
	if a.profile == nil {
		return nil, http.StatusUnauthorized, "sign in required"
	}
	return a.profile, 0, ""
}

func newStudyListTestMux(store StudyListStore, profile *identitykit.Profile, learnEnabled bool) *http.ServeMux {
	h := NewHandler(store.(Store), studyListTestAuth{profile: profile})
	if !learnEnabled {
		h.SetFeatureGate(featureflags.StaticGate{featureflags.Learn: false})
	}
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

func TestStudyListsCRUDAndItemToggle(t *testing.T) {
	store := newFakeStudyListStore()
	owner := &identitykit.Profile{ID: "0198d63e-3ff6-7d28-a21f-041f4263d721"}
	mux := newStudyListTestMux(store, owner, true)

	// Create
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/learning/lists", strings.NewReader(
		`{"title":"Google Final Loop","description":"High frequency graphs & DP","color":"violet","itemIds":["prep-arrays-two-sum","number-of-islands"]}`,
	)))
	if rec.Code != http.StatusCreated {
		t.Fatalf("create status=%d body=%s", rec.Code, rec.Body.String())
	}
	var createResp struct {
		List StudyListDTO `json:"list"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &createResp); err != nil {
		t.Fatalf("decode create: %v", err)
	}
	if createResp.List.Title != "Google Final Loop" || len(createResp.List.ItemIDs) != 2 {
		t.Fatalf("unexpected created list: %+v", createResp.List)
	}

	// Toggle add + remove
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/learning/lists/"+createResp.List.ID+"/items", strings.NewReader(
		`{"itemId":"lru-cache-core","action":"toggle"}`,
	)))
	if rec.Code != http.StatusOK {
		t.Fatalf("toggle add status=%d body=%s", rec.Code, rec.Body.String())
	}
	var toggleResp struct {
		List StudyListDTO `json:"list"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &toggleResp); err != nil {
		t.Fatalf("decode toggle: %v", err)
	}
	if len(toggleResp.List.ItemIDs) != 3 {
		t.Fatalf("expected 3 items after toggle add, got %v", toggleResp.List.ItemIDs)
	}

	// Patch rename
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPatch, "/api/learning/lists/"+createResp.List.ID, strings.NewReader(
		`{"title":"Google Onsite","color":"emerald"}`,
	)))
	if rec.Code != http.StatusOK {
		t.Fatalf("patch status=%d body=%s", rec.Code, rec.Body.String())
	}

	// List
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/learning/lists", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("list status=%d body=%s", rec.Code, rec.Body.String())
	}
	var listResp struct {
		Lists []StudyListDTO `json:"lists"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &listResp); err != nil {
		t.Fatalf("decode list: %v", err)
	}
	if len(listResp.Lists) != 1 || listResp.Lists[0].Title != "Google Onsite" || listResp.Lists[0].Color != "emerald" {
		t.Fatalf("unexpected list response: %+v", listResp.Lists)
	}

	// Delete
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodDelete, "/api/learning/lists/"+createResp.List.ID, nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("delete status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestStudyListsAuthAndKillSwitch(t *testing.T) {
	store := newFakeStudyListStore()
	// Anonymous rejected
	mux := newStudyListTestMux(store, &identitykit.Profile{ID: "anon", IsAnonymous: true}, true)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/learning/lists", nil))
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("anonymous status=%d want 401", rec.Code)
	}

	// Learn kill switch returns 503
	muxOff := newStudyListTestMux(store, &identitykit.Profile{ID: "user-1"}, false)
	rec = httptest.NewRecorder()
	muxOff.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/learning/lists", nil))
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("kill switch status=%d want 503", rec.Code)
	}
}
