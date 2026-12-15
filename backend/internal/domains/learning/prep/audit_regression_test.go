package prep

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type prepBoundaryStore struct {
	calls           int
	updateItemIDs   []string
	updateCompleted map[string]bool
}

func (s *prepBoundaryStore) ListPrepPlans(context.Context, string) ([]PrepPlanSummary, error) {
	s.calls++
	return []PrepPlanSummary{}, nil
}

func (s *prepBoundaryStore) ListFullPrepPlans(context.Context, string) ([]PrepPlan, error) {
	s.calls++
	return []PrepPlan{}, nil
}

func (s *prepBoundaryStore) CreatePrepPlan(
	_ context.Context,
	ownerID, title, origin string,
	sourceTemplateID *string,
	generationParams json.RawMessage,
	itemIDs []string,
) (*PrepPlan, error) {
	s.calls++
	return &PrepPlan{ID: "plan-1", OwnerProfileID: ownerID, Title: title, Origin: origin, Items: []PrepPlanItem{}}, nil
}

func (s *prepBoundaryStore) GetPrepPlan(context.Context, string, string) (*PrepPlan, error) {
	s.calls++
	return &PrepPlan{ID: "plan-1", Items: []PrepPlanItem{{ItemID: "one"}}}, nil
}

func (s *prepBoundaryStore) UpdatePrepPlan(
	_ context.Context,
	_, _ string,
	_, _ *string,
	itemIDs []string,
	completed map[string]bool,
) (*PrepPlan, bool, error) {
	s.calls++
	s.updateItemIDs = itemIDs
	s.updateCompleted = completed
	return &PrepPlan{ID: "plan-1", Items: []PrepPlanItem{}}, true, nil
}

func (s *prepBoundaryStore) AppendPrepPlanItems(
	context.Context, string, string, []string,
) (*PrepPlan, bool, error) {
	s.calls++
	return &PrepPlan{ID: "plan-1"}, true, nil
}

func (s *prepBoundaryStore) ApplyPrepPlanCompletion(
	context.Context, string, string, []string, []string,
) (*PrepPlan, bool, error) {
	s.calls++
	return &PrepPlan{ID: "plan-1", Items: []PrepPlanItem{}}, true, nil
}

func (s *prepBoundaryStore) DeletePrepPlan(context.Context, string, string) (bool, error) {
	s.calls++
	return true, nil
}

func (s *prepBoundaryStore) SetPrepPlanArchived(context.Context, string, string, bool) (*time.Time, bool, error) {
	s.calls++
	return nil, true, nil
}

func prepBoundaryMux(store Store, auth identitykit.Authenticator) *http.ServeMux {
	h := NewHandler(store, auth)
	h.SetItemAccessGate(prepOpenItemGate{})
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

func TestOwnerScopedPrepReadsRejectMissingAndAnonymousAuth(t *testing.T) {
	for name, auth := range map[string]identitykit.Authenticator{
		"missing authenticator": nil,
		"nil profile":           prepTestAuth{},
		"anonymous profile": prepTestAuth{profile: &identitykit.Profile{
			ID: "guest", IsAnonymous: true,
		}},
		"empty owner id": prepTestAuth{profile: &identitykit.Profile{}},
	} {
		t.Run(name, func(t *testing.T) {
			store := &prepBoundaryStore{}
			mux := prepBoundaryMux(store, auth)
			for _, path := range []string{"/api/prep-plans", "/api/prep-plans?view=full", "/api/prep-plans/plan-1"} {
				rec := httptest.NewRecorder()
				mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
				if rec.Code != http.StatusUnauthorized {
					t.Fatalf("%s: status=%d body=%s", path, rec.Code, rec.Body.String())
				}
			}
			if store.calls != 0 {
				t.Fatalf("unauthenticated reads reached persistence %d times", store.calls)
			}
		})
	}
}

func TestPrepHandlersFailClosedWhenStoreIsMissing(t *testing.T) {
	mux := prepBoundaryMux(nil, prepTestAuth{profile: &identitykit.Profile{ID: "owner", IsAdmin: true}})
	for _, tc := range []struct {
		method string
		path   string
		body   string
	}{
		{http.MethodGet, "/api/prep-plans", ""},
		{http.MethodGet, "/api/prep-plans?view=full", ""},
		{http.MethodPost, "/api/prep-plans", `{}`},
		{http.MethodGet, "/api/prep-plans/plan-1", ""},
		{http.MethodPut, "/api/prep-plans/plan-1", `{"title":"x"}`},
		{http.MethodDelete, "/api/prep-plans/plan-1", ""},
		{http.MethodPost, "/api/prep-plans/plan-1/archive", ""},
		{http.MethodPost, "/api/prep-plans/plan-1/restore", ""},
	} {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(tc.method, tc.path, strings.NewReader(tc.body)))
		if rec.Code != http.StatusServiceUnavailable {
			t.Fatalf("%s %s: status=%d body=%s", tc.method, tc.path, rec.Code, rec.Body.String())
		}
	}
}

func TestCreateGeneratedPlanPersistsItemIds(t *testing.T) {
	store := &prepTestStore{}
	mux := newPrepTestMux(store)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/prep-plans", strings.NewReader(
		`{"title":"Session","origin":"generated","itemIds":["one","two"],"generationParams":{"seed":"s"}}`,
	)))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if store.createOwner == "" || store.createOrigin != "generated" {
		t.Fatalf("generated plan not persisted: %+v", store)
	}
	if strings.Join(store.createItems, ",") != "one,two" {
		t.Fatalf("items=%v", store.createItems)
	}
}

func TestCreateGeneratedRejectsSourceTemplate(t *testing.T) {
	store := &prepTestStore{}
	rec := httptest.NewRecorder()
	newPrepTestMux(store).ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/prep-plans", strings.NewReader(
		`{"title":"x","origin":"generated","sourceTemplateId":"graphs-deep-dive","itemIds":["one"]}`,
	)))
	if rec.Code != http.StatusBadRequest || store.createOwner != "" {
		t.Fatalf("status=%d body=%s store=%+v", rec.Code, rec.Body.String(), store)
	}
}

func TestCreateRejectsManualEvenWithSourceTemplate(t *testing.T) {
	store := &prepTestStore{}
	rec := httptest.NewRecorder()
	newPrepTestMux(store).ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/prep-plans", strings.NewReader(
		`{"title":"x","origin":"manual","sourceTemplateId":"graphs-deep-dive"}`,
	)))
	if rec.Code != http.StatusBadRequest || store.createOwner != "" {
		t.Fatalf("status=%d body=%s store=%+v", rec.Code, rec.Body.String(), store)
	}
}

func TestPrepJSONBoundariesRejectTrailingAndOversizeBodies(t *testing.T) {
	store := &prepTestStore{}
	mux := newPrepTestMux(store)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/prep-plans", strings.NewReader(`{} {}`)))
	if rec.Code != http.StatusBadRequest || store.createOwner != "" {
		t.Fatalf("trailing status=%d body=%s", rec.Code, rec.Body.String())
	}

	rec = httptest.NewRecorder()
	body := `{"title":"` + strings.Repeat("x", maxPrepRequestBytes) + `"}`
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/prep-plans", strings.NewReader(body)))
	if rec.Code != http.StatusRequestEntityTooLarge || store.createOwner != "" {
		t.Fatalf("oversize status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestUpdatePatchPresenceAndCompletionValidation(t *testing.T) {
	store := &prepBoundaryStore{}
	mux := prepBoundaryMux(store, prepTestAuth{profile: &identitykit.Profile{ID: "owner", IsAdmin: true}})

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPut, "/api/prep-plans/plan-1", strings.NewReader(`{}`)))
	if rec.Code != http.StatusBadRequest || store.calls != 0 {
		t.Fatalf("empty patch status=%d calls=%d", rec.Code, store.calls)
	}

	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPut, "/api/prep-plans/plan-1", strings.NewReader(
		`{"itemIds":["one"],"completedItems":["other"]}`,
	)))
	if rec.Code != http.StatusForbidden || store.calls != 0 {
		t.Fatalf("content+completion status=%d calls=%d (want 403)", rec.Code, store.calls)
	}

	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPut, "/api/prep-plans/plan-1", strings.NewReader(
		`{"itemIds":["one"]}`,
	)))
	if rec.Code != http.StatusForbidden || store.calls != 0 {
		t.Fatalf("item-only status=%d calls=%d (want 403)", rec.Code, store.calls)
	}

	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPut, "/api/prep-plans/plan-1", strings.NewReader(
		`{"completedItems":["one"]}`,
	)))
	if rec.Code != http.StatusOK || store.updateItemIDs != nil || !store.updateCompleted["one"] {
		t.Fatalf("completion-only status=%d itemIDs=%v completed=%v", rec.Code, store.updateItemIDs, store.updateCompleted)
	}
}

func TestPrepItemIDsRejectInvalidAndDuplicateValuesFromTemplate(t *testing.T) {
	for name, ids := range map[string][]string{
		"blank":     {""},
		"duplicate": {"same", "same"},
		"oversize":  {strings.Repeat("x", maxPrepPlanItemID+1)},
	} {
		t.Run(name, func(t *testing.T) {
			store := &prepTestStore{templates: []PlanTemplate{{
				ID: "bad-items", Title: "Bad", ItemIDs: ids,
			}}}
			rec := httptest.NewRecorder()
			newPrepTestMux(store).ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/prep-plans",
				strings.NewReader(`{"origin":"template","sourceTemplateId":"bad-items"}`)))
			if rec.Code != http.StatusBadRequest || store.createOwner != "" {
				t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
			}
		})
	}
}

func TestPrepTitleTruncationPreservesUTF8(t *testing.T) {
	title := sanitizePrepPlanTitle(strings.Repeat("🙂", maxPrepPlanTitle+1))
	if !utf8.ValidString(title) || len([]rune(title)) != maxPrepPlanTitle {
		t.Fatalf("runes=%d valid=%v", len([]rune(title)), utf8.ValidString(title))
	}
}

func TestNilRepositoryReturnsAvailabilityError(t *testing.T) {
	repo := NewRepository(nil)
	owner := "00000000-0000-0000-0000-000000000001"
	if _, err := repo.ListPrepPlans(context.Background(), owner); !errors.Is(err, errPrepRepositoryUnavailable) {
		t.Fatalf("list summaries err=%v", err)
	}
	if _, err := repo.ListFullPrepPlans(context.Background(), owner); !errors.Is(err, errPrepRepositoryUnavailable) {
		t.Fatalf("list full err=%v", err)
	}
}
