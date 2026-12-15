package content

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type contentAuditCall struct {
	actorID  string
	action   string
	resource string
	recordID string
	summary  string
}

type auditedStore struct {
	*stubStore
	audits      []contentAuditCall
	deleteCalls int
}

func newAuditedStore() *auditedStore {
	return &auditedStore{stubStore: &stubStore{}}
}

func (s *auditedStore) RecordAdminAudit(
	_ context.Context,
	actor *identitykit.Profile,
	_ *http.Request,
	action, resource, recordID, summary string,
) {
	actorID := ""
	if actor != nil {
		actorID = actor.ID
	}
	s.audits = append(s.audits, contentAuditCall{
		actorID:  actorID,
		action:   action,
		resource: resource,
		recordID: recordID,
		summary:  summary,
	})
}

func (s *auditedStore) DeleteCourse(context.Context, string) (bool, error) {
	s.deleteCalls++
	return true, nil
}

func (s *auditedStore) DeleteTopic(context.Context, string) (bool, error) {
	s.deleteCalls++
	return true, nil
}

func (s *auditedStore) DeleteItem(context.Context, string) (bool, error) {
	s.deleteCalls++
	return true, nil
}

func (s *auditedStore) DeleteProblem(context.Context, string) (bool, error) {
	s.deleteCalls++
	return true, nil
}

func (s *auditedStore) DeleteQuestion(context.Context, string) (bool, error) {
	s.deleteCalls++
	return true, nil
}

func (s *auditedStore) DeleteBrowseTrack(context.Context, string) (bool, error) {
	s.deleteCalls++
	return true, nil
}

func (s *auditedStore) DeleteBrowseCategory(context.Context, string) (bool, error) {
	s.deleteCalls++
	return true, nil
}

func (s *auditedStore) DeletePatternCard(context.Context, string) (bool, error) {
	s.deleteCalls++
	return true, nil
}

type contentMutationCase struct {
	name     string
	method   string
	path     string
	body     string
	action   string
	resource string
	recordID string
}

func contentMutationCases() []contentMutationCase {
	return []contentMutationCase{
		{"create course", http.MethodPost, "/api/content/courses", `{"id":"c1","title":"Course"}`, "create", "courses", "c1"},
		{"update course", http.MethodPut, "/api/content/courses/c1", `{"title":"Course"}`, "update", "courses", "c1"},
		{"delete course", http.MethodDelete, "/api/content/courses/c1", "", "delete", "courses", "c1"},
		{"archive course", http.MethodPost, "/api/content/courses/c1/archive", "", "archive", "courses", "c1"},
		{"unarchive course", http.MethodPost, "/api/content/courses/c1/unarchive", "", "unarchive", "courses", "c1"},

		{"create topic", http.MethodPost, "/api/content/topics", `{"id":"t1","courseId":"c1","title":"Topic"}`, "create", "topics", "t1"},
		{"update topic", http.MethodPut, "/api/content/topics/t1", `{"courseId":"c1","title":"Topic"}`, "update", "topics", "t1"},
		{"delete topic", http.MethodDelete, "/api/content/topics/t1", "", "delete", "topics", "t1"},
		{"archive topic", http.MethodPost, "/api/content/topics/t1/archive", "", "archive", "topics", "t1"},
		{"unarchive topic", http.MethodPost, "/api/content/topics/t1/unarchive", "", "unarchive", "topics", "t1"},

		{"create item", http.MethodPost, "/api/content/items", `{"id":"i1","courseId":"c1","topicId":"t1","title":"Item"}`, "create", "items", "i1"},
		{"update item", http.MethodPut, "/api/content/items/i1", `{"title":"Item"}`, "update", "items", "i1"},
		{"delete item", http.MethodDelete, "/api/content/items/i1", "", "delete", "items", "i1"},
		{"archive item", http.MethodPost, "/api/content/items/i1/archive", "", "archive", "items", "i1"},
		{"unarchive item", http.MethodPost, "/api/content/items/i1/unarchive", "", "unarchive", "items", "i1"},
		{"reorder item", http.MethodPost, "/api/content/items/i1/reorder", `{"delta":1}`, "reorder", "items", "i1"},
		{"publish item", http.MethodPost, "/api/content/items/i1/publish", "", "publish", "items", "i1"},
		{"unpublish item", http.MethodPost, "/api/content/items/i1/unpublish", "", "unpublish", "items", "i1"},

		{"create problem", http.MethodPost, "/api/content/problems", `{"id":"p1","title":"Problem"}`, "create", "problems", "p1"},
		{"update problem", http.MethodPut, "/api/content/problems/p1", `{"title":"Problem"}`, "update", "problems", "p1"},
		{"delete problem", http.MethodDelete, "/api/content/problems/p1", "", "delete", "problems", "p1"},
		{"archive problem", http.MethodPost, "/api/content/problems/p1/archive", "", "archive", "problems", "p1"},
		{"unarchive problem", http.MethodPost, "/api/content/problems/p1/unarchive", "", "unarchive", "problems", "p1"},

		{"create question", http.MethodPost, "/api/content/questions", `{"id":"q1","problemId":"p1","prompt":"Prompt","choices":[{"label":"A","isCorrect":true},{"label":"B"}]}`, "create", "quiz_questions", "q1"},
		{"update question", http.MethodPut, "/api/content/questions/q1", `{"prompt":"Prompt"}`, "update", "quiz_questions", "q1"},
		{"delete question", http.MethodDelete, "/api/content/questions/q1", "", "delete", "quiz_questions", "q1"},
		{"archive question", http.MethodPost, "/api/content/questions/q1/archive", "", "archive", "quiz_questions", "q1"},
		{"unarchive question", http.MethodPost, "/api/content/questions/q1/unarchive", "", "unarchive", "quiz_questions", "q1"},

		{"create browse track", http.MethodPost, "/api/content/browse/tracks", `{"id":"track1","title":"Track"}`, "create", "browse_tracks", "track1"},
		{"update browse track", http.MethodPut, "/api/content/browse/tracks/track1", `{"title":"Track"}`, "update", "browse_tracks", "track1"},
		{"delete browse track", http.MethodDelete, "/api/content/browse/tracks/track1", "", "delete", "browse_tracks", "track1"},

		{"create browse category", http.MethodPost, "/api/content/browse/categories", `{"id":"category1","title":"Category"}`, "create", "browse_categories", "category1"},
		{"update browse category", http.MethodPut, "/api/content/browse/categories/category1", `{"title":"Category"}`, "update", "browse_categories", "category1"},
		{"delete browse category", http.MethodDelete, "/api/content/browse/categories/category1", "", "delete", "browse_categories", "category1"},
		{"archive browse category", http.MethodPost, "/api/content/browse/categories/category1/archive", "", "archive", "browse_categories", "category1"},
		{"unarchive browse category", http.MethodPost, "/api/content/browse/categories/category1/unarchive", "", "unarchive", "browse_categories", "category1"},

		{"create pattern", http.MethodPost, "/api/content/patterns", `{"id":"pattern1","title":"Pattern","idea":"Idea"}`, "create", "pattern_cards", "pattern1"},
		{"update pattern", http.MethodPut, "/api/content/patterns/pattern1", `{"title":"Pattern","idea":"Idea"}`, "update", "pattern_cards", "pattern1"},
		{"delete pattern", http.MethodDelete, "/api/content/patterns/pattern1", "", "delete", "pattern_cards", "pattern1"},
		{"archive pattern", http.MethodPost, "/api/content/patterns/pattern1/archive", "", "archive", "pattern_cards", "pattern1"},
		{"unarchive pattern", http.MethodPost, "/api/content/patterns/pattern1/unarchive", "", "unarchive", "pattern_cards", "pattern1"},
	}
}

func serveContentMutation(t *testing.T, role string, store Store, tc contentMutationCase) *httptest.ResponseRecorder {
	t.Helper()
	h := NewHandler(store, stubAuth{profile: &identitykit.Profile{ID: role + "-1", AdminRole: role}})
	mux := http.NewServeMux()
	h.Register(mux)
	req := httptest.NewRequest(tc.method, tc.path, strings.NewReader(tc.body))
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec
}

func TestContentMutationAuthorization(t *testing.T) {
	for _, tc := range contentMutationCases() {
		t.Run(tc.name, func(t *testing.T) {
			store := newAuditedStore()
			rec := serveContentMutation(t, "editor", store, tc)
			if tc.method == http.MethodDelete {
				if rec.Code != http.StatusForbidden {
					t.Fatalf("status = %d, want 403; body=%s", rec.Code, rec.Body.String())
				}
				if store.deleteCalls != 0 || len(store.audits) != 0 {
					t.Fatalf("forbidden delete reached store: deletes=%d audits=%d", store.deleteCalls, len(store.audits))
				}
				return
			}
			if rec.Code != http.StatusOK {
				t.Fatalf("status = %d, want 200; body=%s", rec.Code, rec.Body.String())
			}
		})
	}
}

func TestSuccessfulContentMutationsAreAudited(t *testing.T) {
	for _, tc := range contentMutationCases() {
		t.Run(tc.name, func(t *testing.T) {
			store := newAuditedStore()
			rec := serveContentMutation(t, "owner", store, tc)
			if rec.Code != http.StatusOK {
				t.Fatalf("status = %d, want 200; body=%s", rec.Code, rec.Body.String())
			}
			if len(store.audits) != 1 {
				t.Fatalf("audit calls = %d, want 1", len(store.audits))
			}
			got := store.audits[0]
			if got.actorID != "owner-1" || got.action != tc.action || got.resource != tc.resource || got.recordID != tc.recordID {
				t.Fatalf("audit = %+v, want actor=owner-1 action=%s resource=%s record=%s", got, tc.action, tc.resource, tc.recordID)
			}
			if strings.TrimSpace(got.summary) == "" || !strings.Contains(got.summary, tc.recordID) {
				t.Fatalf("audit summary = %q, want record id", got.summary)
			}
		})
	}
}

var _ Store = (*auditedStore)(nil)
var _ auditRecorder = (*auditedStore)(nil)
