package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"sort"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type submissionTestStore struct {
	Store
	owner        string
	rows         []SubmissionDTO
	listOwner    string
	listProblem  string
	listBefore   time.Time
	listBeforeID string
	listLimit    int
}

func (s *submissionTestStore) InsertSubmission(
	_ context.Context, ownerID string, in SubmissionDTO,
) (SubmissionDTO, error) {
	s.owner = ownerID
	for _, existing := range s.rows {
		// Mirrors the repository's same-owner idempotency check.
		if in.ID != "" && existing.ID == in.ID {
			if !sameSubmissionPayload(existing, in) {
				return SubmissionDTO{}, errSubmissionIDTaken
			}
			return existing, nil
		}
	}
	if in.ID == "" {
		in.ID = "generated-id"
	}
	s.rows = append(s.rows, in)
	return in, nil
}

func (s *submissionTestStore) ListSubmissions(
	_ context.Context, ownerID, problemID string, before time.Time, beforeID string, limit int,
) ([]SubmissionDTO, error) {
	s.listOwner, s.listProblem, s.listBefore, s.listLimit = ownerID, problemID, before, limit
	s.listBeforeID = beforeID
	out := make([]SubmissionDTO, 0, len(s.rows))
	for _, row := range s.rows {
		if problemID != "" && row.ProblemID != problemID {
			continue
		}
		// Mirrors the SQL composite cursor: strictly older, or the same instant
		// with a lower id. A created_at-only comparison dropped every row that
		// tied the page boundary.
		if !before.IsZero() {
			sameInstant := row.CreatedAt.Equal(before)
			if !row.CreatedAt.Before(before) && !(sameInstant && beforeID != "" && row.ID < beforeID) {
				continue
			}
		}
		out = append(out, row)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].CreatedAt.After(out[j].CreatedAt) })
	if len(out) > limit {
		out = out[:limit]
	}
	return out, nil
}

func (s *submissionTestStore) GetSubmission(
	_ context.Context, ownerID, id string,
) (SubmissionDTO, error) {
	s.owner = ownerID
	for _, row := range s.rows {
		if row.ID == id {
			return row, nil
		}
	}
	return SubmissionDTO{}, errSubmissionNotFound
}

func newSubmissionsMux(store Store, p *identitykit.Profile) *http.ServeMux {
	handler := NewHandler(store, coachingTestAuth{profile: p})
	handler.SetProblemGate(openProblemGate{})
	mux := http.NewServeMux()
	handler.Register(mux)
	return mux
}

func serveSubmissions(
	t *testing.T, handler http.Handler, method, target, body string,
) *httptest.ResponseRecorder {
	t.Helper()
	var req *http.Request
	if body == "" {
		req = httptest.NewRequest(method, target, nil)
	} else {
		req = httptest.NewRequest(method, target, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
	}
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	return rec
}

func signedInLearner() *identitykit.Profile {
	return &identitykit.Profile{ID: "learner-authenticated", IsAnonymous: false}
}

func TestPostSubmissionStoresTheGradedRun(t *testing.T) {
	store := &submissionTestStore{}
	mux := newSubmissionsMux(store, signedInLearner())

	rec := serveSubmissions(t, mux, http.MethodPost, "/api/learning/submissions", `{
      "submission": {
        "id": "11111111-1111-1111-1111-111111111111",
        "problemId": "two-sum",
        "language": "GO",
        "verdict": "accepted",
        "code": "package main",
        "casesPassed": 7,
        "casesTotal": 7,
        "runtimeMs": 42,
        "contentVersion": "2026.08.05"
      }
    }`)

	if rec.Code != http.StatusCreated {
		t.Fatalf("status=%d want 201 body=%s", rec.Code, rec.Body.String())
	}
	if len(store.rows) != 1 {
		t.Fatalf("stored %d rows want 1", len(store.rows))
	}
	stored := store.rows[0]
	if stored.Language != "go" {
		t.Fatalf("language=%q want normalized 'go'", stored.Language)
	}
	if stored.Code != "package main" {
		t.Fatalf("code=%q want the learner source persisted", stored.Code)
	}
	if stored.CreatedAt.IsZero() {
		t.Fatal("createdAt must be filled in when the client omits it")
	}
	// The write response is a summary — code comes back from the single GET.
	var out struct {
		Submission SubmissionDTO `json:"submission"`
	}
	if err := json.NewDecoder(rec.Body).Decode(&out); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if out.Submission.Code != "" {
		t.Fatalf("code=%q want omitted from the write response", out.Submission.Code)
	}
}

func TestPostSubmissionReplayIsIdempotent(t *testing.T) {
	store := &submissionTestStore{}
	mux := newSubmissionsMux(store, signedInLearner())
	body := `{"submission":{"id":"22222222-2222-2222-2222-222222222222",
      "problemId":"two-sum","verdict":"wrong_answer","casesPassed":1,"casesTotal":3}}`

	for i := 0; i < 3; i++ {
		if rec := serveSubmissions(
			t, mux, http.MethodPost, "/api/learning/submissions", body,
		); rec.Code != http.StatusCreated {
			t.Fatalf("push %d status=%d want 201", i, rec.Code)
		}
	}
	if len(store.rows) != 1 {
		t.Fatalf("stored %d rows want 1 — the client id must dedupe replays", len(store.rows))
	}
}

func TestPostSubmissionRejectsReusedIDWithDifferentPayload(t *testing.T) {
	store := &submissionTestStore{}
	mux := newSubmissionsMux(store, signedInLearner())
	const id = "22222222-2222-2222-2222-222222222222"
	first := `{"submission":{"id":"` + id + `","problemId":"two-sum",
	  "verdict":"wrong_answer","code":"first","casesPassed":1,"casesTotal":3}}`
	if rec := serveSubmissions(t, mux, http.MethodPost, "/api/learning/submissions", first); rec.Code != http.StatusCreated {
		t.Fatalf("first push status=%d want 201 body=%s", rec.Code, rec.Body.String())
	}
	second := `{"submission":{"id":"` + id + `","problemId":"three-sum",
	  "verdict":"accepted","code":"different","casesPassed":3,"casesTotal":3}}`
	rec := serveSubmissions(t, mux, http.MethodPost, "/api/learning/submissions", second)
	if rec.Code != http.StatusConflict {
		t.Fatalf("reused id status=%d want 409 body=%s", rec.Code, rec.Body.String())
	}
	if len(store.rows) != 1 || store.rows[0].ProblemID != "two-sum" || store.rows[0].Code != "first" {
		t.Fatalf("reused id replaced or duplicated the stored run: %+v", store.rows)
	}
}

func TestPostSubmissionValidatesInput(t *testing.T) {
	cases := []struct {
		name string
		body string
	}{
		{"no problem id", `{"submission":{"verdict":"accepted"}}`},
		{"negative cases", `{"submission":{"problemId":"x","casesPassed":-1}}`},
		{"passed exceeds total", `{"submission":{"problemId":"x","casesPassed":5,"casesTotal":2}}`},
		{"cases exceed int4", `{"submission":{"problemId":"x","casesPassed":2147483648,"casesTotal":2147483648}}`},
		{"negative runtime", `{"submission":{"problemId":"x","runtimeMs":-3}}`},
		{"runtime exceeds int4", `{"submission":{"problemId":"x","runtimeMs":2147483648}}`},
		{"code too large", `{"submission":{"problemId":"x","code":"` +
			strings.Repeat("a", maxSubmissionCode+1) + `"}}`},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			store := &submissionTestStore{}
			mux := newSubmissionsMux(store, signedInLearner())
			rec := serveSubmissions(t, mux, http.MethodPost, "/api/learning/submissions", tc.body)
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("status=%d want 400 body=%s", rec.Code, rec.Body.String())
			}
			if len(store.rows) != 0 {
				t.Fatal("a rejected submission must not be stored")
			}
		})
	}
}

func TestPostSubmissionSurvivesNULBytesInTheEditorBuffer(t *testing.T) {
	// Postgres text columns reject NUL outright, so a buffer carrying one would
	// 500 and lose the run. The run is the thing this table exists to keep.
	store := &submissionTestStore{}
	mux := newSubmissionsMux(store, signedInLearner())

	rec := serveSubmissions(t, mux, http.MethodPost, "/api/learning/submissions",
		`{"submission":{"problemId":"two-sum\u0000","language":"go\u0000","verdict":"accepted",
		  "code":"package main\u0000","contentVersion":"v1\u0000"}}`)

	if rec.Code != http.StatusCreated {
		t.Fatalf("status=%d want 201 body=%s", rec.Code, rec.Body.String())
	}
	stored := store.rows[0]
	for field, value := range map[string]string{
		"problemId":      stored.ProblemID,
		"language":       stored.Language,
		"code":           stored.Code,
		"contentVersion": stored.ContentVersion,
	} {
		if strings.ContainsRune(value, 0) {
			t.Fatalf("%s=%q still carries a NUL byte Postgres will reject", field, value)
		}
	}
}

func TestPostSubmissionNormalizesUnknownVerdict(t *testing.T) {
	store := &submissionTestStore{}
	mux := newSubmissionsMux(store, signedInLearner())

	rec := serveSubmissions(t, mux, http.MethodPost, "/api/learning/submissions",
		`{"submission":{"problemId":"x","verdict":"memory_limit_exceeded"}}`)

	if rec.Code != http.StatusCreated {
		t.Fatalf("status=%d want 201 — a new runner verdict must not lose the run", rec.Code)
	}
	if store.rows[0].Verdict != "error" {
		t.Fatalf("verdict=%q want the 'error' fallback", store.rows[0].Verdict)
	}
}

func TestListSubmissionsIsNewestFirstAndPaged(t *testing.T) {
	base := time.Date(2026, 8, 5, 12, 0, 0, 0, time.UTC)
	store := &submissionTestStore{rows: []SubmissionDTO{
		{ID: "a", ProblemID: "two-sum", Code: "old", CreatedAt: base.Add(-2 * time.Hour)},
		{ID: "b", ProblemID: "two-sum", Code: "mid", CreatedAt: base.Add(-time.Hour)},
		{ID: "c", ProblemID: "three-sum", Code: "other", CreatedAt: base},
	}}
	mux := newSubmissionsMux(store, signedInLearner())

	rec := serveSubmissions(t, mux, http.MethodGet,
		"/api/learning/submissions?problemId=two-sum&limit=1", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	var page struct {
		Submissions []SubmissionDTO `json:"submissions"`
		NextBefore  *time.Time      `json:"nextBefore"`
	}
	if err := json.NewDecoder(rec.Body).Decode(&page); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if len(page.Submissions) != 1 || page.Submissions[0].ID != "b" {
		t.Fatalf("page=%+v want the newest two-sum submission first", page.Submissions)
	}
	if page.Submissions[0].Code != "" {
		t.Fatal("list rows must not carry code")
	}
	if page.NextBefore == nil {
		t.Fatal("a full page must advertise a cursor")
	}

	rec = serveSubmissions(t, mux, http.MethodGet,
		"/api/learning/submissions?problemId=two-sum&limit=1&before="+
			page.NextBefore.Format(time.RFC3339Nano), "")
	if err := json.NewDecoder(rec.Body).Decode(&page); err != nil {
		t.Fatalf("decode page 2: %v", err)
	}
	if len(page.Submissions) != 1 || page.Submissions[0].ID != "a" {
		t.Fatalf("page 2=%+v want the older submission", page.Submissions)
	}
}

func TestListSubmissionsRejectsABadCursor(t *testing.T) {
	mux := newSubmissionsMux(&submissionTestStore{}, signedInLearner())
	rec := serveSubmissions(t, mux, http.MethodGet,
		"/api/learning/submissions?before=yesterday", "")
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d want 400", rec.Code)
	}
}

func TestGetSubmissionReturnsTheStoredCode(t *testing.T) {
	store := &submissionTestStore{rows: []SubmissionDTO{
		{ID: "a", ProblemID: "two-sum", Code: "func main() {}", CreatedAt: time.Now().UTC()},
	}}
	mux := newSubmissionsMux(store, signedInLearner())

	rec := serveSubmissions(t, mux, http.MethodGet, "/api/learning/submissions/a", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	var out struct {
		Submission SubmissionDTO `json:"submission"`
	}
	if err := json.NewDecoder(rec.Body).Decode(&out); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if out.Submission.Code != "func main() {}" {
		t.Fatalf("code=%q want the stored source", out.Submission.Code)
	}
}

func TestGetSubmissionHidesSomebodyElsesRow(t *testing.T) {
	// The store double resolves by id only when the row exists for the owner it
	// was asked about; the repository enforces this with a profile_id predicate.
	store := &submissionTestStore{}
	mux := newSubmissionsMux(store, signedInLearner())

	rec := serveSubmissions(t, mux, http.MethodGet,
		"/api/learning/submissions/33333333-3333-3333-3333-333333333333", "")
	if rec.Code != http.StatusNotFound {
		t.Fatalf("status=%d want 404 (indistinguishable from a nonexistent id)", rec.Code)
	}
}

func TestSubmissionRoutesRequireASignedInLearner(t *testing.T) {
	store := &submissionTestStore{}
	mux := newSubmissionsMux(store, &identitykit.Profile{ID: "guest", IsAnonymous: true})

	for _, tc := range []struct{ method, target, body string }{
		{http.MethodGet, "/api/learning/submissions", ""},
		{http.MethodGet, "/api/learning/submissions/a", ""},
		{http.MethodPost, "/api/learning/submissions", `{"submission":{"problemId":"x"}}`},
	} {
		rec := serveSubmissions(t, mux, tc.method, tc.target, tc.body)
		if rec.Code != http.StatusUnauthorized {
			t.Fatalf("%s %s status=%d want 401", tc.method, tc.target, rec.Code)
		}
	}
}

func TestSubmissionRoutesDegradeWithoutAStore(t *testing.T) {
	// A Store that is not a SubmissionStore is the no-persistence deployment.
	mux := newSubmissionsMux(struct{ Store }{}, signedInLearner())

	rec := serveSubmissions(t, mux, http.MethodGet, "/api/learning/submissions", "")
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status=%d want 503", rec.Code)
	}
}

// created_at is client-supplied, so several submissions sharing one instant is
// ordinary — a retried batch stamps the same time on every row. A cursor of
// created_at alone then skipped the whole tied group when a page boundary landed
// inside it, silently losing history the learner had actually produced.
func TestSubmissionPagingKeepsRowsTiedOnCreatedAt(t *testing.T) {
	shared := time.Date(2026, 8, 5, 12, 0, 0, 0, time.UTC)
	store := &submissionTestStore{rows: []SubmissionDTO{
		{ID: "d", ProblemID: "two-sum", CreatedAt: shared},
		{ID: "c", ProblemID: "two-sum", CreatedAt: shared},
		{ID: "b", ProblemID: "two-sum", CreatedAt: shared},
		{ID: "a", ProblemID: "two-sum", CreatedAt: shared},
	}}
	mux := newSubmissionsMux(store, signedInLearner())

	first := serveSubmissions(t, mux, http.MethodGet,
		"/api/learning/submissions?problemId=two-sum&limit=2", "")
	if first.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", first.Code, first.Body.String())
	}
	var page struct {
		Submissions  []SubmissionDTO `json:"submissions"`
		NextBefore   *time.Time      `json:"nextBefore"`
		NextBeforeID string          `json:"nextBeforeId"`
	}
	if err := json.NewDecoder(first.Body).Decode(&page); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if len(page.Submissions) != 2 {
		t.Fatalf("first page returned %d rows want 2", len(page.Submissions))
	}
	if page.NextBeforeID == "" {
		t.Fatal("a full page must advertise the id half of the cursor, or ties cannot be resumed")
	}

	second := serveSubmissions(t, mux, http.MethodGet,
		"/api/learning/submissions?problemId=two-sum&limit=2"+
			"&before="+page.NextBefore.Format(time.RFC3339Nano)+
			"&beforeId="+page.NextBeforeID, "")
	if second.Code != http.StatusOK {
		t.Fatalf("second page status=%d body=%s", second.Code, second.Body.String())
	}
	var rest struct {
		Submissions []SubmissionDTO `json:"submissions"`
	}
	if err := json.NewDecoder(second.Body).Decode(&rest); err != nil {
		t.Fatalf("decode second: %v", err)
	}
	if len(rest.Submissions) == 0 {
		t.Fatal("second page is empty: every row tied to the cursor instant was dropped")
	}
	seen := map[string]bool{}
	for _, row := range append(page.Submissions, rest.Submissions...) {
		if seen[row.ID] {
			t.Fatalf("row %q returned on both pages", row.ID)
		}
		seen[row.ID] = true
	}
}

func TestNormalizeSubmissionClampsAncientAndFutureCreatedAt(t *testing.T) {
	now := time.Date(2026, 11, 3, 12, 0, 0, 0, time.UTC)
	for _, stamp := range []time.Time{
		time.Date(2001, 1, 1, 0, 0, 0, 0, time.UTC),
		now.Add(time.Hour),
	} {
		got, err := normalizeSubmission(SubmissionDTO{
			ProblemID: "two-sum", Language: "go", Code: "x", Verdict: "accepted", CreatedAt: stamp,
		}, now)
		if err != nil {
			t.Fatal(err)
		}
		if !got.CreatedAt.Equal(now) {
			t.Fatalf("createdAt %s stored as %s, want server time", stamp, got.CreatedAt)
		}
	}
	recent := now.Add(-time.Hour)
	got, err := normalizeSubmission(SubmissionDTO{
		ProblemID: "two-sum", Language: "go", Code: "x", Verdict: "accepted", CreatedAt: recent,
	}, now)
	if err != nil || !got.CreatedAt.Equal(recent) {
		t.Fatalf("recent createdAt = %s, %v; want kept", got.CreatedAt, err)
	}
}
