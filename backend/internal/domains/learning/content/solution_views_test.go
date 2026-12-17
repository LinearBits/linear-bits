package content

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type recordedSolutionView struct{ profileID, problemID, itemID string }

type fakeSolutionViews struct {
	views []recordedSolutionView
	err   error
}

func (f *fakeSolutionViews) RecordSolutionView(_ context.Context, profileID, problemID, itemID string) error {
	if f.err != nil {
		return f.err
	}
	f.views = append(f.views, recordedSolutionView{profileID, problemID, itemID})
	return nil
}

// storeWithSolutionViews is the content store composed with the solution-view
// ledger, as internal/app composes it.
type storeWithSolutionViews struct {
	*stubStore
	SolutionViewRecorder
}

func fetchProblemSolutions(t *testing.T, h *Handler, path string) ProblemSolutionsResponse {
	t.Helper()
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("%s: status=%d body=%s", path, rec.Code, rec.Body.String())
	}
	var out ProblemSolutionsResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatalf("%s: decode: %v", path, err)
	}
	return out
}

func solutionsHandler(t *testing.T, viewer *identitykit.Profile, views SolutionViewRecorder) *Handler {
	t.Helper()
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()
	stub := &stubStore{
		courses: positionalTestCourses(),
		problem: &ContentProblem{ID: "two-sum", Title: "Two Sum", Solutions: []ContentSolution{
			{Language: "java", File: "Solution.java", Code: "reference", IsPrimary: true},
		}},
		itemIDsByProb: map[string][]string{"two-sum": {"p1"}},
	}
	var store Store = stub
	if views != nil {
		store = storeWithSolutionViews{stubStore: stub, SolutionViewRecorder: views}
	}
	h := NewHandler(store, stubAuth{profile: viewer})
	h.SetEntitlementEngine(extraSolutionsEngine(false))
	h.SetFreeSolutionLanguages(func(context.Context) []string { return []string{"java"} })
	h.SetFreeSet(&stubFreeSet{active: true, ids: []string{"p1"}, tasteCount: 1})
	return h
}

func getSolutions(h *Handler) *httptest.ResponseRecorder {
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/content/problems/two-sum/solutions?itemId=p1", nil))
	return rec
}

// F3: serving a signed-in learner the reference solution stamps the view on
// their progress first, so a later verified pass is assisted.
func TestSolutionsEndpointRecordsTheViewBeforeServing(t *testing.T) {
	viewer := &identitykit.Profile{ID: "00000000-0000-0000-0000-000000000004", PlanID: "free", SubscriptionStatus: "none"}
	views := &fakeSolutionViews{}
	h := solutionsHandler(t, viewer, views)

	rec := getSolutions(h)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var got ProblemSolutionsResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if !got.Recorded || len(got.Solutions) != 1 || got.Solutions[0].Code != "reference" {
		t.Fatalf("response=%+v", got)
	}
	if len(views.views) != 1 || views.views[0] != (recordedSolutionView{viewer.ID, "two-sum", "p1"}) {
		t.Fatalf("views=%+v", views.views)
	}
}

// A view the server cannot record is not served: peek-then-submit would
// otherwise verify as an unassisted solve.
func TestSolutionsEndpointFailsClosedWhenTheViewCannotBeRecorded(t *testing.T) {
	viewer := &identitykit.Profile{ID: "00000000-0000-0000-0000-000000000004", PlanID: "free", SubscriptionStatus: "none"}
	for name, rec := range map[string]SolutionViewRecorder{
		"unwired":      nil,
		"store failed": &fakeSolutionViews{err: errors.New("db down")},
	} {
		t.Run(name, func(t *testing.T) {
			h := solutionsHandler(t, viewer, rec)
			res := getSolutions(h)
			if res.Code != http.StatusServiceUnavailable {
				t.Fatalf("status=%d body=%s, want 503", res.Code, res.Body.String())
			}
		})
	}
}

// Anonymous visitors hold no progress to mark; they are served as before.
func TestSolutionsEndpointServesGuestsWithoutRecording(t *testing.T) {
	views := &fakeSolutionViews{}
	h := solutionsHandler(t, nil, views)
	rec := getSolutions(h)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(views.views) != 0 {
		t.Fatalf("guest view recorded: %+v", views.views)
	}
}
