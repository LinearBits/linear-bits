package content

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgconn"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// guardedStore answers the writes under test with the store's own refusals.
type guardedStore struct {
	*stubStore
	err           error
	lastProblem   ProblemInput
	lastCourse    CourseInput
	deleteRefused bool
	deleteErr     error
}

func (s *guardedStore) UpdateItem(ctx context.Context, id string, in ItemInput) (*ContentItem, error) {
	if s.err != nil {
		return nil, s.err
	}
	return s.stubStore.UpdateItem(ctx, id, in)
}
func (s *guardedStore) UpdateProblem(ctx context.Context, id string, in ProblemInput) (*ContentProblem, error) {
	s.lastProblem = in
	if s.err != nil {
		return nil, s.err
	}
	return s.stubStore.UpdateProblem(ctx, id, in)
}
func (s *guardedStore) UpdateCourse(ctx context.Context, id string, in CourseInput) (*ContentCourse, error) {
	s.lastCourse = in
	if s.err != nil {
		return nil, s.err
	}
	return s.stubStore.UpdateCourse(ctx, id, in)
}
func (s *guardedStore) UpsertCourse(ctx context.Context, in CourseInput) (*ContentCourse, error) {
	if s.err != nil {
		return nil, s.err
	}
	return s.stubStore.UpsertCourse(ctx, in)
}
func (s *guardedStore) UpsertTopic(ctx context.Context, in TopicInput) (*ContentTopic, error) {
	if s.err != nil {
		return nil, s.err
	}
	return s.stubStore.UpsertTopic(ctx, in)
}
func (s *guardedStore) UpsertItem(ctx context.Context, in ItemInput) (*ContentItem, error) {
	if s.err != nil {
		return nil, s.err
	}
	return s.stubStore.UpsertItem(ctx, in)
}
func (s *guardedStore) UpsertProblem(ctx context.Context, in ProblemInput) (*ContentProblem, error) {
	if s.err != nil {
		return nil, s.err
	}
	return s.stubStore.UpsertProblem(ctx, in)
}
func (s *guardedStore) UpsertQuestion(ctx context.Context, in QuestionInput) (*ContentQuestion, error) {
	if s.err != nil {
		return nil, s.err
	}
	return s.stubStore.UpsertQuestion(ctx, in)
}
func (s *guardedStore) DeleteContentWithAudit(context.Context, *identitykit.Profile, *http.Request, string, string, string) (bool, error) {
	if s.deleteErr != nil {
		return false, s.deleteErr
	}
	if s.deleteRefused {
		return false, errContentHasLiveChildren
	}
	return true, nil
}

func serveGuarded(t *testing.T, store Store, method, path, body string) *httptest.ResponseRecorder {
	t.Helper()
	h := NewHandler(store, stubAuth{profile: &identitykit.Profile{ID: "owner-1", IsAdmin: true, AdminRole: identitykit.RoleOwner}})
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(method, path, strings.NewReader(body)))
	return rec
}

func TestStaleContentUpdatesAnswer409WithTheStoredCopy(t *testing.T) {
	const at = "2026-11-03T10:00:00.123456Z"
	cases := []struct {
		name, path, body, currentID string
	}{
		{"item", "/api/content/items/i1", `{"title":"Mine","expectedUpdatedAt":"` + at + `"}`, "i1"},
		{"problem", "/api/content/problems/p1", `{"title":"Mine","expectedUpdatedAt":"` + at + `"}`, "p1"},
		{"course", "/api/content/courses/c1", `{"title":"Mine","expectedUpdatedAt":"` + at + `"}`, ""},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			store := &guardedStore{stubStore: &stubStore{
				item:    &ContentItem{ID: "i1", Kind: "problem", Title: "Theirs"},
				problem: &ContentProblem{ID: "p1", Title: "Theirs"},
			}, err: errContentStale}
			rec := serveGuarded(t, store, http.MethodPut, tc.path, tc.body)
			if rec.Code != http.StatusConflict {
				t.Fatalf("status = %d, want 409; body=%s", rec.Code, rec.Body.String())
			}
			var body struct {
				Error   string `json:"error"`
				Current *struct {
					ID string `json:"id"`
				} `json:"current"`
			}
			if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
				t.Fatal(err)
			}
			if !strings.Contains(body.Error, "changed after it was loaded") {
				t.Fatalf("error = %q", body.Error)
			}
			if tc.currentID != "" && (body.Current == nil || body.Current.ID != tc.currentID) {
				t.Fatalf("current = %+v, want the stored %s", body.Current, tc.currentID)
			}
		})
	}
}

func TestContentUpdatesForwardExpectedUpdatedAtAndAcceptLegacyClients(t *testing.T) {
	want := time.Date(2026, time.November, 3, 10, 0, 0, 123456000, time.UTC)
	store := &guardedStore{stubStore: &stubStore{}}
	rec := serveGuarded(t, store, http.MethodPut, "/api/content/items/i1",
		`{"title":"Mine","expectedUpdatedAt":"2026-11-03T10:00:00.123456Z"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d; body=%s", rec.Code, rec.Body.String())
	}
	if got := store.lastItemInput.ExpectedUpdatedAt; got == nil || !got.Equal(want) {
		t.Fatalf("item expectedUpdatedAt = %v, want %v", got, want)
	}
	rec = serveGuarded(t, store, http.MethodPut, "/api/content/problems/p1",
		`{"title":"Mine","expectedUpdatedAt":"2026-11-03T10:00:00.123456Z"}`)
	if rec.Code != http.StatusOK || store.lastProblem.ExpectedUpdatedAt == nil {
		t.Fatalf("problem status = %d expected=%v", rec.Code, store.lastProblem.ExpectedUpdatedAt)
	}
	rec = serveGuarded(t, store, http.MethodPut, "/api/content/courses/c1",
		`{"title":"Mine","expectedUpdatedAt":"2026-11-03T10:00:00.123456Z"}`)
	if rec.Code != http.StatusOK || store.lastCourse.ExpectedUpdatedAt == nil {
		t.Fatalf("course status = %d expected=%v", rec.Code, store.lastCourse.ExpectedUpdatedAt)
	}

	// An older console sends no token: still saved, never refused.
	rec = serveGuarded(t, store, http.MethodPut, "/api/content/items/i1", `{"title":"Mine"}`)
	if rec.Code != http.StatusOK || store.lastItemInput.ExpectedUpdatedAt != nil {
		t.Fatalf("legacy status = %d expected=%v", rec.Code, store.lastItemInput.ExpectedUpdatedAt)
	}
}

func TestSameContentRevisionComparesAtMilliseconds(t *testing.T) {
	stored := time.Date(2026, time.November, 3, 10, 0, 0, 123456000, time.UTC)
	if !sameContentRevision(stored.Truncate(time.Millisecond).In(time.FixedZone("x", 3600)), stored) {
		t.Fatal("a millisecond round trip must still match")
	}
	if sameContentRevision(stored.Add(time.Millisecond), stored) {
		t.Fatal("a later save must not match")
	}
}

func TestCreateRefusalsFromTheStoreAnswer409(t *testing.T) {
	cases := []struct{ name, path, body string }{
		{"course", "/api/content/courses", `{"id":"c1","title":"C"}`},
		{"topic", "/api/content/topics", `{"id":"t1","courseId":"c1","title":"T"}`},
		{"item", "/api/content/items", `{"id":"i1","courseId":"c1","topicId":"t1","kind":"reading","title":"I"}`},
		{"problem", "/api/content/problems", `{"id":"p1","title":"P"}`},
		{"question", "/api/content/questions", `{"id":"q1","problemId":"p1","prompt":"Q","choices":[{"label":"A","isCorrect":true},{"label":"B"}]}`},
	}
	errs := map[string]error{
		"id taken":         errContentIDTaken,
		"concurrent write": &pgconn.PgError{Code: "40001"},
	}
	for _, tc := range cases {
		for label, storeErr := range errs {
			t.Run(tc.name+"/"+label, func(t *testing.T) {
				// RowExists says free: the race the early check cannot see.
				store := &guardedStore{stubStore: &stubStore{}, err: storeErr}
				rec := serveGuarded(t, store, http.MethodPost, tc.path, tc.body)
				if rec.Code != http.StatusConflict {
					t.Fatalf("status = %d, want 409; body=%s", rec.Code, rec.Body.String())
				}
			})
		}
	}
}

func TestHardDeleteRefusesCoursesAndTopicsWithLiveChildren(t *testing.T) {
	for _, path := range []string{"/api/content/courses/c1", "/api/content/topics/t1"} {
		store := &guardedStore{stubStore: &stubStore{}, deleteRefused: true}
		rec := serveGuarded(t, store, http.MethodDelete, path, "")
		if rec.Code != http.StatusConflict || !strings.Contains(rec.Body.String(), "archive this") {
			t.Fatalf("%s status = %d body=%s, want 409 asking to archive first", path, rec.Code, rec.Body.String())
		}
	}
}

func TestHardDeleteRefusesItemsWithLearnerProgress(t *testing.T) {
	store := &guardedStore{stubStore: &stubStore{}, deleteErr: errItemHasLearnerRows}
	rec := serveGuarded(t, store, http.MethodDelete, "/api/content/items/i1", "")
	if rec.Code != http.StatusConflict || !strings.Contains(rec.Body.String(), "archive this item instead") {
		t.Fatalf("status = %d body=%s, want 409 asking to archive the item", rec.Code, rec.Body.String())
	}
}

func TestRefuseLiveChildrenGuardsItems(t *testing.T) {
	if !strings.Contains(funcBodiesFromFile(t, "write_guards_repository.go")["refuseLiveChildren"], "refuseItemWithLearnerRows(ctx, tx, checker, id)") {
		t.Error("refuseLiveChildren must refuse an item that still has learner rows")
	}
}

// The repository guards need a database to run; these pin that each write
// path still calls them, the way TestProblemWritesAreTransactional does.
func TestContentWriteGuardsStayWired(t *testing.T) {
	repo := funcBodies(t)
	for _, name := range []string{"UpsertCourse", "UpsertTopic", "UpsertItem", "CreateItemWithProblem", "UpsertProblem", "UpsertQuestion"} {
		body := repo[name]
		if !strings.Contains(body, "r.beginCreateTx(ctx)") || !strings.Contains(body, "ensureContentIDFree(ctx, tx,") {
			t.Errorf("%s must create inside beginCreateTx and refuse a taken id", name)
		}
	}
	for _, name := range []string{"UpdateCourse", "UpdateItem", "UpdateProblem"} {
		if !strings.Contains(repo[name], "checkContentRevision(ctx, tx,") {
			t.Errorf("%s must check expectedUpdatedAt inside its transaction", name)
		}
	}
	for _, name := range []string{"buildCatalog", "AdminContentItemByID", "loadProblemRow"} {
		if !strings.Contains(repo[name], "contentUpdatedAt") {
			t.Errorf("%s must hand admin editors a revision token", name)
		}
	}
	if !strings.Contains(funcBodiesFromFile(t, "audit.go")["DeleteContentWithAudit"], "refuseLiveChildren(ctx, tx,") {
		t.Error("DeleteContentWithAudit must refuse a course/topic with live children")
	}
}
