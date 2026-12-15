package content

// Coverage for the admin-only catalog reads and the pattern-card pair, which
// had no unit test. Two contracts live here and nothing else asserted them:
// every /admin/ read must refuse a non-editor, and the public pattern list must
// ask the store for the UNARCHIVED set while the admin list asks for
// everything. A public reader served the admin set is a content leak, and it is
// a one-character change away at all times.

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// patternStore records the includeArchived flag each caller passes.
type patternStore struct {
	*stubStore

	public []PatternCard
	admin  []PatternCard
	calls  []bool
}

func (s *patternStore) ListPatternCards(_ context.Context, includeArchived bool) ([]PatternCard, error) {
	s.calls = append(s.calls, includeArchived)
	if includeArchived {
		return s.admin, nil
	}
	return s.public, nil
}

type adminProblemStore struct {
	*stubStore

	problem *ContentProblem
	seenID  string
}

func (s *adminProblemStore) AdminContentProblemByID(_ context.Context, id string) (*ContentProblem, error) {
	s.seenID = id
	return s.problem, nil
}

// adminItemStore records the id AdminContentItemByID sees so the lesson-body
// lazy-load route (Learn infra flaw audit item 198) can be asserted the same
// way as the sibling problem read.
type adminItemStore struct {
	*stubStore

	item   *ContentItem
	seenID string
}

func (s *adminItemStore) AdminContentItemByID(_ context.Context, id string) (*ContentItem, error) {
	s.seenID = id
	return s.item, nil
}

type nilCatalogStore struct{ *stubStore }

func (s *nilCatalogStore) AdminContentCatalog(context.Context) ([]ContentCourse, error) {
	return nil, nil
}

func (s *nilCatalogStore) AdminBrowseTaxonomy(context.Context) (*BrowseTaxonomy, error) {
	return nil, nil
}

func editorHandler(store Store) *http.ServeMux {
	h := NewHandler(store, stubAuth{profile: &identitykit.Profile{
		ID: "editor-1", AdminRole: "editor",
	}})
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

func getContent(t *testing.T, mux http.Handler, target string) *httptest.ResponseRecorder {
	t.Helper()
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, target, nil))
	return rec
}

func TestAdminContentReadsRefuseNonEditors(t *testing.T) {
	paths := []string{
		"/api/content/admin/catalog",
		"/api/content/admin/browse",
		"/api/content/admin/items/two-sum",
		"/api/content/admin/problems/two-sum",
		"/api/content/admin/patterns",
	}
	viewers := []struct {
		name    string
		auth    stubAuth
		want    int
		profile *identitykit.Profile
	}{
		{
			name: "signed out",
			auth: stubAuth{profile: &identitykit.Profile{ID: "anon", IsAnonymous: true}},
			want: http.StatusUnauthorized,
		},
		{
			name: "signed in without the editor role",
			auth: stubAuth{profile: &identitykit.Profile{ID: "learner-1"}},
			want: http.StatusForbidden,
		},
	}
	for _, viewer := range viewers {
		t.Run(viewer.name, func(t *testing.T) {
			h := NewHandler(&stubStore{}, viewer.auth)
			mux := http.NewServeMux()
			h.Register(mux)
			for _, path := range paths {
				if rec := getContent(t, mux, path); rec.Code != viewer.want {
					t.Errorf("%s status=%d want %d body=%s", path, rec.Code, viewer.want, rec.Body.String())
				}
			}
		})
	}
}

func TestAdminContentReadsRefuseWhenAuthIsUnwired(t *testing.T) {
	// A nil authenticator must not read as "no gate": these routes carry the
	// unpublished catalog.
	h := NewHandler(&stubStore{}, nil)
	mux := http.NewServeMux()
	h.Register(mux)
	for _, path := range []string{
		"/api/content/admin/catalog",
		"/api/content/admin/browse",
		"/api/content/admin/items/two-sum",
		"/api/content/admin/problems/two-sum",
		"/api/content/admin/patterns",
	} {
		if rec := getContent(t, mux, path); rec.Code != http.StatusUnauthorized {
			t.Errorf("%s status=%d want 401 body=%s", path, rec.Code, rec.Body.String())
		}
	}
}

func TestAdminCatalogAndBrowseAnswerEmptyArraysNotNull(t *testing.T) {
	mux := editorHandler(&nilCatalogStore{stubStore: &stubStore{}})

	rec := getContent(t, mux, "/api/content/admin/catalog")
	if rec.Code != http.StatusOK {
		t.Fatalf("catalog status=%d body=%s", rec.Code, rec.Body.String())
	}
	// `null` breaks clients that map over the response; the handler normalizes.
	if got := rec.Body.String(); got == "null\n" || got == "null" {
		t.Fatalf("empty catalog must serialize as [], got %q", got)
	}
	var courses []ContentCourse
	if err := json.Unmarshal(rec.Body.Bytes(), &courses); err != nil {
		t.Fatalf("decode catalog: %v (%s)", err, rec.Body.String())
	}

	rec = getContent(t, mux, "/api/content/admin/browse")
	if rec.Code != http.StatusOK {
		t.Fatalf("browse status=%d body=%s", rec.Code, rec.Body.String())
	}
	var taxonomy BrowseTaxonomy
	if err := json.Unmarshal(rec.Body.Bytes(), &taxonomy); err != nil {
		t.Fatalf("decode browse: %v (%s)", err, rec.Body.String())
	}
	if taxonomy.Tracks == nil || taxonomy.Categories == nil {
		t.Fatalf("empty taxonomy must carry empty arrays, got %+v", taxonomy)
	}
}

func TestAdminProblemValidatesIDAndReports404(t *testing.T) {
	store := &adminProblemStore{stubStore: &stubStore{}}
	mux := editorHandler(store)

	// Nothing stored: 404, not an empty 200 the console would render as a
	// blank-but-real problem.
	if rec := getContent(t, mux, "/api/content/admin/problems/missing"); rec.Code != http.StatusNotFound {
		t.Fatalf("missing status=%d want 404 body=%s", rec.Code, rec.Body.String())
	}
	if store.seenID != "missing" {
		t.Fatalf("id not forwarded, store saw %q", store.seenID)
	}

	store.problem = &ContentProblem{ID: "two-sum", Title: "Two Sum"}
	rec := getContent(t, mux, "/api/content/admin/problems/two-sum")
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var got ContentProblem
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if got.ID != "two-sum" {
		t.Fatalf("problem id=%q want two-sum", got.ID)
	}

	// An id that sanitizes to nothing is a bad request, not a store round-trip.
	store.seenID = ""
	if rec := getContent(t, mux, "/api/content/admin/problems/%20"); rec.Code != http.StatusBadRequest {
		t.Fatalf("blank id status=%d want 400 body=%s", rec.Code, rec.Body.String())
	}
	if store.seenID != "" {
		t.Fatalf("a rejected id must not reach the store, saw %q", store.seenID)
	}
}

func TestAdminItemValidatesIDAndReports404(t *testing.T) {
	store := &adminItemStore{stubStore: &stubStore{}}
	mux := editorHandler(store)

	// Nothing stored: 404, not an empty 200 the editor would seed a blank
	// lesson_body from and let an operator save over the real one.
	if rec := getContent(t, mux, "/api/content/admin/items/missing"); rec.Code != http.StatusNotFound {
		t.Fatalf("missing status=%d want 404 body=%s", rec.Code, rec.Body.String())
	}
	if store.seenID != "missing" {
		t.Fatalf("id not forwarded, store saw %q", store.seenID)
	}

	store.item = &ContentItem{ID: "lesson-1", Kind: "reading", LessonBody: json.RawMessage(`{"blocks":[]}`)}
	rec := getContent(t, mux, "/api/content/admin/items/lesson-1")
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var got ContentItem
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if got.ID != "lesson-1" || string(got.LessonBody) != `{"blocks":[]}` {
		t.Fatalf("item=%+v want lesson-1 with its lesson body", got)
	}

	// An id that sanitizes to nothing is a bad request, not a store round-trip.
	store.seenID = ""
	if rec := getContent(t, mux, "/api/content/admin/items/%20"); rec.Code != http.StatusBadRequest {
		t.Fatalf("blank id status=%d want 400 body=%s", rec.Code, rec.Body.String())
	}
	if store.seenID != "" {
		t.Fatalf("a rejected id must not reach the store, saw %q", store.seenID)
	}
}

func TestPatternListsSplitPublicAndArchivedSets(t *testing.T) {
	store := &patternStore{
		stubStore: &stubStore{},
		public:    []PatternCard{{ID: "two-pointers", Title: "Two Pointers", Idea: "walk from both ends"}},
		admin: []PatternCard{
			{ID: "two-pointers", Title: "Two Pointers", Idea: "walk from both ends"},
			{ID: "retired", Title: "Retired", Idea: "archived"},
		},
	}
	mux := editorHandler(store)

	rec := getContent(t, mux, "/api/content/patterns")
	if rec.Code != http.StatusOK {
		t.Fatalf("public status=%d body=%s", rec.Code, rec.Body.String())
	}
	var public []PatternCard
	if err := json.Unmarshal(rec.Body.Bytes(), &public); err != nil {
		t.Fatalf("decode public: %v (%s)", err, rec.Body.String())
	}
	if len(public) != 1 || public[0].ID != "two-pointers" {
		t.Fatalf("public list must exclude archived cards, got %+v", public)
	}
	if rec.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("public pattern list must not cache editable cards")
	}

	rec = getContent(t, mux, "/api/content/admin/patterns")
	if rec.Code != http.StatusOK {
		t.Fatalf("admin status=%d body=%s", rec.Code, rec.Body.String())
	}
	var admin []PatternCard
	if err := json.Unmarshal(rec.Body.Bytes(), &admin); err != nil {
		t.Fatalf("decode admin: %v (%s)", err, rec.Body.String())
	}
	if len(admin) != 2 {
		t.Fatalf("admin list must include archived cards, got %+v", admin)
	}
	if rec.Header().Get("Cache-Control") != "no-store" {
		t.Fatal("admin pattern list must not cache editable cards")
	}

	// The flags are the contract: false for the public route, true for admin.
	if len(store.calls) != 2 || store.calls[0] || !store.calls[1] {
		t.Fatalf("includeArchived flags=%v want [false true]", store.calls)
	}
}

func TestPublicPatternListRefetchesEdits(t *testing.T) {
	store := &patternStore{
		stubStore: &stubStore{},
		public:    []PatternCard{{ID: "sliding-window", Title: "Sliding Window", Idea: "grow and shrink"}},
	}
	mux := editorHandler(store)

	first := getContent(t, mux, "/api/content/patterns")
	if first.Code != http.StatusOK {
		t.Fatalf("first status=%d body=%s", first.Code, first.Body.String())
	}
	store.public = []PatternCard{{ID: "sliding-window", Title: "Edited card", Idea: "new explanation"}}
	second := getContent(t, mux, "/api/content/patterns")
	if second.Code != http.StatusOK || !strings.Contains(second.Body.String(), "Edited card") {
		t.Fatalf("edited card not returned: status=%d body=%s", second.Code, second.Body.String())
	}
	if len(store.calls) != 2 {
		t.Fatalf("public list must read the current store on each request, calls=%v", store.calls)
	}
}

func TestPublicPatternListStaysOpenToSignedOutReaders(t *testing.T) {
	// The pattern index is marketing-visible; unlike its /admin sibling it must
	// not need a session.
	h := NewHandler(&patternStore{
		stubStore: &stubStore{},
		public:    []PatternCard{{ID: "bfs", Title: "BFS", Idea: "explore level by level"}},
	}, stubAuth{profile: &identitykit.Profile{ID: "anon", IsAnonymous: true}})
	mux := http.NewServeMux()
	h.Register(mux)

	if rec := getContent(t, mux, "/api/content/patterns"); rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
}

// A delegated admin holding Content Studio `view` browses the catalog the
// console shows them; the reads used to require `manage`, so every one 403'd
// and the panel said "Could not load the catalog". Writes still refuse them.
func TestAdminContentReadsAllowViewGrantButWritesRefuseIt(t *testing.T) {
	viewer := &identitykit.Profile{
		ID: "viewer-1", AdminRole: "admin",
		AdminModules: map[string]string{identitykit.ModuleContent: identitykit.GrantView},
	}
	h := NewHandler(&stubStore{}, stubAuth{profile: viewer})
	mux := http.NewServeMux()
	h.Register(mux)
	for _, path := range []string{
		"/api/content/admin/catalog",
		"/api/content/admin/catalog-summary",
		"/api/content/admin/courses",
		"/api/content/admin/browse",
		"/api/content/admin/items/two-sum",
		"/api/content/admin/problems/two-sum",
		"/api/content/admin/items/two-sum/revisions",
		"/api/content/admin/patterns",
	} {
		rec := getContent(t, mux, path)
		if rec.Code == http.StatusUnauthorized || rec.Code == http.StatusForbidden {
			t.Errorf("%s status=%d for a view grant body=%s", path, rec.Code, rec.Body.String())
		}
	}
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/content/items/two-sum/publish", strings.NewReader("{}")))
	if rec.Code != http.StatusForbidden {
		t.Fatalf("publish with a view grant status=%d want 403", rec.Code)
	}
}

// Admin reads carry drafts and answer keys: no browser or proxy may keep them.
func TestAdminContentReadsAreNeverStored(t *testing.T) {
	mux := editorHandler(&adminProblemStore{
		stubStore: &stubStore{},
		problem:   &ContentProblem{ID: "two-sum"},
	})
	for _, path := range []string{
		"/api/content/admin/catalog",
		"/api/content/admin/catalog-summary",
		"/api/content/admin/courses",
		"/api/content/admin/problems/two-sum",
		"/api/content/admin/items/two-sum/revisions",
	} {
		rec := getContent(t, mux, path)
		if got := rec.Header().Get("Cache-Control"); !strings.Contains(got, "no-store") {
			t.Errorf("%s status=%d Cache-Control=%q, want no-store", path, rec.Code, got)
		}
	}
}
