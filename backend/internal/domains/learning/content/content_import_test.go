package content

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgconn"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type stubContentImporter struct {
	*stubStore
	rows []contentImportRow
	err  error
}

func (s *stubContentImporter) ImportContent(_ context.Context, _ *identitykit.Profile, _ *http.Request, rows []contentImportRow) error {
	s.rows = rows
	return s.err
}

func contentImportMux(store Store, actor *identitykit.Profile) *http.ServeMux {
	mux := http.NewServeMux()
	NewHandler(store, stubAuth{profile: actor}).Register(mux)
	return mux
}

func postContentImport(mux *http.ServeMux, body string) *httptest.ResponseRecorder {
	recorder := httptest.NewRecorder()
	mux.ServeHTTP(recorder, httptest.NewRequest(http.MethodPost, "/api/content/admin/import", strings.NewReader(body)))
	return recorder
}

func TestContentImportUsesDomainDefaultsAndRejectsUnsafeRows(t *testing.T) {
	actor := &identitykit.Profile{ID: "a", IsAdmin: true, AdminRole: identitykit.RoleOwner}
	store := &stubContentImporter{stubStore: &stubStore{}}
	mux := contentImportMux(store, actor)
	rec := postContentImport(mux, `{"rows":[
		{"type":"problem","id":"new-problem","title":"New problem","courseId":"new-course","topicId":"new-topic"},
		{"type":"topic","id":"new-topic","title":"Topic","courseId":"new-course"},
		{"type":"course","id":"new-course","title":"Course"}
	]}`)
	if rec.Code != http.StatusCreated || len(store.rows) != 3 || store.rows[0].item.CreateProblem != true {
		t.Fatalf("status=%d rows=%d body=%s", rec.Code, len(store.rows), rec.Body.String())
	}
	problem := store.rows[0].item
	if problem.ProblemID == nil || *problem.ProblemID != "new-problem" || problem.Difficulty == nil || *problem.Difficulty != "Medium" ||
		problem.CurriculumRole == nil || *problem.CurriculumRole != "core" || problem.RequiredForCompletion == nil || !*problem.RequiredForCompletion {
		t.Fatalf("problem defaults: %+v", problem)
	}
	for _, body := range []string{
		`{"rows":[{"type":"problem","id":"p","title":"P","courseId":"c"}]}`,
		`{"rows":[{"type":"course","id":"c","title":"C"},{"type":"course","id":"c","title":"Duplicate"}]}`,
		`{"rows":[{"type":"problem","id":"p","title":"P","courseId":"c","topicId":"t","difficulty":"Impossible"}]}`,
		`{"rows":[{"type":"course","id":"c","title":"C","published":true}]}`,
		`{"rows":[{"type":"course","id":"c"}]}`,
	} {
		store.rows = nil
		response := postContentImport(mux, body)
		if response.Code != http.StatusBadRequest || store.rows != nil {
			t.Errorf("unsafe input status=%d rows=%v body=%s", response.Code, store.rows, response.Body.String())
		}
	}
}

func TestContentImportReportsRollbackConflictsAndRequiresEditor(t *testing.T) {
	actor := &identitykit.Profile{ID: "a", IsAdmin: true, AdminRole: identitykit.RoleOwner}
	store := &stubContentImporter{stubStore: &stubStore{}, err: &contentImportFailure{row: 2, err: &pgconn.PgError{Code: "23505"}}}
	body := `{"rows":[{"type":"course","id":"c","title":"Course"}]}`
	response := postContentImport(contentImportMux(store, actor), body)
	if response.Code != http.StatusConflict || !strings.Contains(response.Body.String(), "row 2") {
		t.Fatalf("conflict status=%d body=%s", response.Code, response.Body.String())
	}
	store.err = &contentImportFailure{row: 1, err: errItemPlacement}
	response = postContentImport(contentImportMux(store, actor), body)
	if response.Code != http.StatusBadRequest || !strings.Contains(response.Body.String(), "row 1") {
		t.Fatalf("placement status=%d body=%s", response.Code, response.Body.String())
	}
	store.err = errors.New("database unavailable")
	response = postContentImport(contentImportMux(store, actor), body)
	if response.Code != http.StatusInternalServerError {
		t.Fatalf("failure status=%d body=%s", response.Code, response.Body.String())
	}
	response = postContentImport(contentImportMux(store, &identitykit.Profile{ID: "viewer"}), body)
	if response.Code != http.StatusForbidden {
		t.Fatalf("view-only status=%d body=%s", response.Code, response.Body.String())
	}
}

func TestContentImportBoundsSummaries(t *testing.T) {
	limit := strings.Repeat("é", maxContentImportSummary)
	if _, err := normalizeContentImport([]contentImportRow{{Type: "course", ID: "c", Title: "C", Summary: limit}}); err != nil {
		t.Fatalf("summary at the limit rejected: %v", err)
	}
	_, err := normalizeContentImport([]contentImportRow{
		{Type: "course", ID: "c", Title: "C"},
		{Type: "topic", ID: "t", Title: "T", CourseID: "c", Summary: limit + "x"},
	})
	if err == nil || !strings.Contains(err.Error(), "row 2") {
		t.Fatalf("oversized topic summary err = %v, want a row 2 failure", err)
	}
}
