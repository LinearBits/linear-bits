package techskills

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// newTestServer builds a handler with no repo, so every read falls back to the
// embedded tech_skills.json bootstrap catalog.
func newTestServer(t *testing.T) *httptest.Server {
	t.Helper()
	h := NewHandler(nil, nil)
	h.SetFeatureGate(featureflags.StaticGate{featureflags.Tech: true})
	mux := http.NewServeMux()
	h.Register(mux)
	return httptest.NewServer(mux)
}

func TestCatalogServesEmbeddedFallback(t *testing.T) {
	srv := newTestServer(t)
	defer srv.Close()

	resp, err := httpGet(t, srv.URL+"/api/tech-skills")
	if err != nil {
		t.Fatalf("GET catalog: %v", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200", resp.StatusCode)
	}

	var catalog Catalog
	if err := json.NewDecoder(resp.Body).Decode(&catalog); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if len(catalog.Skills) == 0 {
		t.Fatal("expected embedded skills, got 0")
	}
	if len(catalog.Categories) == 0 {
		t.Fatal("expected embedded categories, got 0")
	}

	// Every skill has the invariant fields the frontend relies on.
	for _, s := range catalog.Skills {
		if s.ID == "" || s.Name == "" || s.Summary == "" {
			t.Fatalf("skill missing id/name/summary: %+v", s)
		}
		if s.CategoryIDs == nil || s.Aliases == nil || s.UsageExamples == nil ||
			s.ReviewPoints == nil || s.ProductionChecklist == nil || s.Related == nil ||
			s.WhenToUse == nil || s.WhenNot == nil || s.Pitfalls == nil ||
			s.InterviewAngles == nil || s.CheatSheet == nil {
			t.Fatalf("skill %q has a nil slice (normalize failed)", s.ID)
		}
		if len(s.ProductionChecklist) < 3 {
			t.Fatalf("skill %q productionChecklist = %d, want >= 3", s.ID, len(s.ProductionChecklist))
		}
	}
}

func TestTechFlagStopsPublicReads(t *testing.T) {
	h := NewHandler(nil, nil)
	h.SetFeatureGate(featureflags.StaticGate{featureflags.Tech: false})
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/tech-skills", nil))
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestLookupResolvesAliasesAndLexiconNames(t *testing.T) {
	srv := newTestServer(t)
	defer srv.Close()

	body := `{"names":["k8s","golang","postgres","Java","not-a-real-skill"]}`
	resp, err := httpPost(t, srv.URL+"/api/tech-skills/lookup", "application/json", strings.NewReader(body))
	if err != nil {
		t.Fatalf("POST lookup: %v", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200", resp.StatusCode)
	}

	var out LookupResult
	if err := json.NewDecoder(resp.Body).Decode(&out); err != nil {
		t.Fatalf("decode: %v", err)
	}

	cases := map[string]string{
		"k8s":      "kubernetes",
		"golang":   "go",
		"postgres": "postgresql",
		"Java":     "java",
	}
	for raw, wantID := range cases {
		got, ok := out.Results[raw]
		if !ok || got == nil {
			t.Fatalf("lookup %q: no match", raw)
		}
		if got.ID != wantID {
			t.Fatalf("lookup %q: got id %q, want %q", raw, got.ID, wantID)
		}
	}
	if got, ok := out.Results["not-a-real-skill"]; !ok || got != nil {
		t.Fatalf("unmatched name should map to null, got %+v", got)
	}
}

func TestLookupRejectsOversizedAndAmbiguousBodies(t *testing.T) {
	srv := newTestServer(t)
	defer srv.Close()

	names := make([]string, maxLookupNames+1)
	for i := range names {
		names[i] = "go"
	}
	body, err := json.Marshal(map[string]any{"names": names})
	if err != nil {
		t.Fatal(err)
	}
	for _, raw := range []string{
		string(body),
		`{"names":["go"],"unexpected":true}`,
		`{"names":["go"]} {"names":["java"]}`,
	} {
		resp, err := httpPost(t, srv.URL+"/api/tech-skills/lookup", "application/json", strings.NewReader(raw))
		if err != nil {
			t.Fatalf("POST lookup: %v", err)
		}
		resp.Body.Close()
		if resp.StatusCode != http.StatusBadRequest {
			t.Errorf("body %q: status %d, want 400", raw, resp.StatusCode)
		}
	}
}

func TestLookupSkillsReturnsDetachedEntries(t *testing.T) {
	h := NewHandler(nil, nil)
	first, err := h.LookupSkills(context.Background(), []string{"golang"})
	if err != nil {
		t.Fatal(err)
	}
	if first["golang"] == nil || len(first["golang"].CategoryIDs) == 0 {
		t.Fatal("expected embedded Go entry")
	}
	first["golang"].Name = "mutated"
	first["golang"].CategoryIDs[0] = "mutated"

	second, err := h.LookupSkills(context.Background(), []string{"golang"})
	if err != nil {
		t.Fatal(err)
	}
	if second["golang"].Name != "Go" || second["golang"].CategoryIDs[0] == "mutated" {
		t.Fatalf("lookup leaked mutable catalog state: %+v", second["golang"])
	}
}

func TestAdminWritesRequireAuth(t *testing.T) {
	srv := newTestServer(t) // nil auth
	defer srv.Close()

	for _, tc := range []struct{ method, path string }{
		{http.MethodPost, "/api/tech-skills"},
		{http.MethodPut, "/api/tech-skills/java"},
		{http.MethodDelete, "/api/tech-skills/java"},
		{http.MethodPost, "/api/tech-skills/categories"},
	} {
		req, _ := http.NewRequestWithContext(t.Context(), tc.method, srv.URL+tc.path, strings.NewReader("{}"))
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatalf("%s %s: %v", tc.method, tc.path, err)
		}
		resp.Body.Close()
		if resp.StatusCode != http.StatusUnauthorized {
			t.Errorf("%s %s: status %d, want 401", tc.method, tc.path, resp.StatusCode)
		}
	}
}

func TestGetSkillByID(t *testing.T) {
	srv := newTestServer(t)
	defer srv.Close()

	resp, err := httpGet(t, srv.URL+"/api/tech-skills/kubernetes")
	if err != nil {
		t.Fatalf("GET skill: %v", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200", resp.StatusCode)
	}
	var skill Skill
	if err := json.NewDecoder(resp.Body).Decode(&skill); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if skill.ID != "kubernetes" || skill.LexiconName != "Kubernetes" {
		t.Fatalf("unexpected skill: %+v", skill)
	}
	if len(skill.ReviewPoints) == 0 {
		t.Fatal("expected kubernetes review points")
	}

	missing, err := httpGet(t, srv.URL+"/api/tech-skills/nope")
	if err != nil {
		t.Fatalf("GET missing: %v", err)
	}
	defer missing.Body.Close()
	if missing.StatusCode != http.StatusNotFound {
		t.Fatalf("missing skill status = %d, want 404", missing.StatusCode)
	}
}

type roleAuth struct{ role string }

func (a roleAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return &identitykit.Profile{AdminRole: a.role}, 0, ""
}

type adminTestStore struct {
	seedCalls     int
	upsertedSkill SkillInput
	createdSkill  SkillInput
	createErr     error
	catalog       *Catalog
	// categories is the stored category ids; CreateCategory refuses a taken one.
	categories   map[string]bool
	createdCats  []CategoryInput
	upsertedCats []CategoryInput
	deleteCatErr error
}

func (s *adminTestStore) Catalog(context.Context) (*Catalog, error) { return s.catalog, nil }
func (s *adminTestStore) SkillExists(context.Context, string) (bool, error) {
	return false, nil
}
func (s *adminTestStore) SeedCatalogIfEmpty(context.Context, *Catalog) error {
	s.seedCalls++
	return nil
}
func (s *adminTestStore) CreateSkill(_ context.Context, in SkillInput) (*Skill, error) {
	s.createdSkill = in
	if s.createErr != nil {
		return nil, s.createErr
	}
	return &Skill{ID: in.ID, Name: in.Name, Summary: in.Summary}, nil
}
func (s *adminTestStore) UpsertSkill(_ context.Context, in SkillInput) (*Skill, error) {
	s.upsertedSkill = in
	return &Skill{ID: in.ID, Name: in.Name, Summary: in.Summary}, nil
}
func (s *adminTestStore) UpdateSkill(_ context.Context, in SkillInput) (*Skill, error) {
	s.upsertedSkill = in
	return &Skill{ID: in.ID, Name: in.Name, Summary: in.Summary}, nil
}
func (s *adminTestStore) DeleteSkill(context.Context, string) (bool, error) {
	return true, nil
}
func (s *adminTestStore) CreateCategory(_ context.Context, in CategoryInput) (*Category, error) {
	if s.categories[in.ID] {
		return nil, ErrCategoryAlreadyExists
	}
	s.createdCats = append(s.createdCats, in)
	return &Category{ID: in.ID, Title: in.Title}, nil
}
func (s *adminTestStore) CategoryExists(_ context.Context, id string) (bool, error) {
	return s.categories[id], nil
}
func (s *adminTestStore) UpsertCategory(_ context.Context, in CategoryInput) (*Category, error) {
	s.upsertedCats = append(s.upsertedCats, in)
	return &Category{ID: in.ID, Title: in.Title}, nil
}
func (s *adminTestStore) DeleteCategory(context.Context, string) (bool, error) {
	if s.deleteCatErr != nil {
		return false, s.deleteCatErr
	}
	return true, nil
}

func newAdminTestServer(t *testing.T, store *adminTestStore) *httptest.Server {
	t.Helper()
	return newRoleTestServer(t, store, identitykit.RoleEditor)
}

func newRoleTestServer(t *testing.T, store *adminTestStore, role string) *httptest.Server {
	t.Helper()
	h := NewHandler(store, roleAuth{role: role})
	mux := http.NewServeMux()
	h.Register(mux)
	return httptest.NewServer(mux)
}

func TestAdminCatalogWorksWhilePublicFlagIsOff(t *testing.T) {
	store := &adminTestStore{catalog: &Catalog{Categories: []Category{}, Skills: []Skill{}}}
	h := NewHandler(store, roleAuth{role: identitykit.RoleEditor})
	h.SetFeatureGate(featureflags.StaticGate{featureflags.Tech: false})
	mux := http.NewServeMux()
	h.Register(mux)

	public := httptest.NewRecorder()
	mux.ServeHTTP(public, httptest.NewRequest(http.MethodGet, "/api/tech-skills", nil))
	if public.Code != http.StatusServiceUnavailable {
		t.Fatalf("public status = %d, want 503", public.Code)
	}

	admin := httptest.NewRecorder()
	mux.ServeHTTP(admin, httptest.NewRequest(http.MethodGet, "/api/admin/tech-skills", nil))
	if admin.Code != http.StatusOK || !strings.Contains(admin.Body.String(), `"skills":[]`) {
		t.Fatalf("admin status = %d body = %s", admin.Code, admin.Body.String())
	}
	if strings.Contains(admin.Body.String(), `"id":"go"`) {
		t.Fatal("the embedded catalog replaced an intentionally empty database catalog")
	}
	if admin.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("cache control = %q", admin.Header().Get("Cache-Control"))
	}
}

func TestAdminCatalogRequiresAuthentication(t *testing.T) {
	h := NewHandler(nil, nil)
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/admin/tech-skills", nil))
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", rec.Code)
	}
}

func TestUpdateSkillUsesPathIDWithoutBodyID(t *testing.T) {
	store := &adminTestStore{}
	srv := newAdminTestServer(t, store)
	defer srv.Close()

	req, err := http.NewRequestWithContext(t.Context(), http.MethodPut, srv.URL+"/api/tech-skills/go",
		strings.NewReader(`{"name":"Go","summary":"Updated"}`))
	if err != nil {
		t.Fatal(err)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200", resp.StatusCode)
	}
	if store.upsertedSkill.ID != "go" {
		t.Fatalf("stored id = %q, want path id go", store.upsertedSkill.ID)
	}
}

func TestDeleteCategorySeedsEmbeddedCatalogFirst(t *testing.T) {
	store := &adminTestStore{}
	srv := newRoleTestServer(t, store, identitykit.RoleOwner)
	defer srv.Close()

	req, err := http.NewRequestWithContext(t.Context(), http.MethodDelete, srv.URL+"/api/tech-skills/categories/backend", nil)
	if err != nil {
		t.Fatal(err)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200", resp.StatusCode)
	}
	if store.seedCalls != 1 {
		t.Fatalf("seed calls = %d, want 1", store.seedCalls)
	}
}

func TestCreateSkillMapsAtomicDuplicateToConflict(t *testing.T) {
	store := &adminTestStore{createErr: ErrSkillAlreadyExists}
	srv := newAdminTestServer(t, store)
	defer srv.Close()

	resp, err := httpPost(t, srv.URL+"/api/tech-skills", "application/json",
		strings.NewReader(`{"id":"go","name":"Go","summary":"Duplicate"}`))
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusConflict {
		t.Fatalf("status = %d, want 409", resp.StatusCode)
	}
}

// An editor may author the knowledge base but not destroy it: CanDeleteContent
// excludes the role, every other Content Studio delete already uses it, and the
// console hides delete behind `content:delete`, which is false for an editor.
func TestDeletesRequireContentDeleteRights(t *testing.T) {
	store := &adminTestStore{}
	editor := newRoleTestServer(t, store, identitykit.RoleEditor)
	defer editor.Close()

	put, err := http.NewRequestWithContext(t.Context(), http.MethodPut, editor.URL+"/api/tech-skills/go",
		strings.NewReader(`{"name":"Go","summary":"Editors still author"}`))
	if err != nil {
		t.Fatal(err)
	}
	putResp, err := http.DefaultClient.Do(put)
	if err != nil {
		t.Fatal(err)
	}
	putResp.Body.Close()
	if putResp.StatusCode != http.StatusOK {
		t.Fatalf("editor PUT status = %d, want 200", putResp.StatusCode)
	}

	for _, path := range []string{"/api/tech-skills/go", "/api/tech-skills/categories/backend"} {
		req, err := http.NewRequestWithContext(t.Context(), http.MethodDelete, editor.URL+path, nil)
		if err != nil {
			t.Fatal(err)
		}
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		resp.Body.Close()
		if resp.StatusCode != http.StatusForbidden {
			t.Errorf("editor DELETE %s: status %d, want 403", path, resp.StatusCode)
		}
	}

	owner := newRoleTestServer(t, store, identitykit.RoleOwner)
	defer owner.Close()
	for _, path := range []string{"/api/tech-skills/go", "/api/tech-skills/categories/backend"} {
		req, err := http.NewRequestWithContext(t.Context(), http.MethodDelete, owner.URL+path, nil)
		if err != nil {
			t.Fatal(err)
		}
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		resp.Body.Close()
		if resp.StatusCode != http.StatusOK {
			t.Errorf("owner DELETE %s: status %d, want 200", path, resp.StatusCode)
		}
	}
}

// The four public reads are wrapped in publicFeature and the six admin writes
// are deliberately not: an operator authors the knowledge base while the preview
// flag is still dark. Wrapping the writes would lock content editors out of
// every deployment that has not turned `tech` on, which is all of them by
// default, and nothing else in the package would notice.
func TestAdminWritesStayReachableWithTheTechFlagOff(t *testing.T) {
	store := &adminTestStore{}
	h := NewHandler(store, roleAuth{role: identitykit.RoleOwner})
	h.SetFeatureGate(featureflags.StaticGate{featureflags.Tech: false})
	mux := http.NewServeMux()
	h.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/tech-skills", nil))
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("read status = %d, want 503", rec.Code)
	}

	writeRec := httptest.NewRecorder()
	mux.ServeHTTP(writeRec, httptest.NewRequest(http.MethodPut, "/api/tech-skills/go",
		strings.NewReader(`{"name":"Go","summary":"Authored while dark"}`)))
	if writeRec.Code != http.StatusOK {
		t.Fatalf("write status = %d, want 200 body=%s", writeRec.Code, writeRec.Body.String())
	}
}

// POST /api/tech-skills/categories used to share PUT's upsert, so creating a
// category under a taken id silently replaced the stored one. Create now
// answers 409 and leaves the row alone; the PUT edit path still saves.
func TestCreateCategoryRefusesAnExistingID(t *testing.T) {
	store := &adminTestStore{categories: map[string]bool{"backend": true}}
	h := NewHandler(store, roleAuth{role: identitykit.RoleEditor})
	mux := http.NewServeMux()
	h.Register(mux)

	dup := httptest.NewRecorder()
	mux.ServeHTTP(dup, httptest.NewRequest(http.MethodPost, "/api/tech-skills/categories",
		strings.NewReader(`{"id":"backend","title":"Overwritten"}`)))
	if dup.Code != http.StatusConflict {
		t.Fatalf("duplicate create status=%d want 409 body=%s", dup.Code, dup.Body.String())
	}
	if len(store.upsertedCats) != 0 || len(store.createdCats) != 0 {
		t.Fatalf("duplicate create wrote: created=%v upserted=%v", store.createdCats, store.upsertedCats)
	}

	fresh := httptest.NewRecorder()
	mux.ServeHTTP(fresh, httptest.NewRequest(http.MethodPost, "/api/tech-skills/categories",
		strings.NewReader(`{"id":"frontend","title":"Frontend"}`)))
	if fresh.Code != http.StatusOK || len(store.createdCats) != 1 || store.createdCats[0].ID != "frontend" {
		t.Fatalf("new create status=%d created=%v body=%s", fresh.Code, store.createdCats, fresh.Body.String())
	}

	edit := httptest.NewRecorder()
	mux.ServeHTTP(edit, httptest.NewRequest(http.MethodPut, "/api/tech-skills/categories/backend",
		strings.NewReader(`{"id":"ignored","title":"Back end"}`)))
	if edit.Code != http.StatusOK {
		t.Fatalf("edit status=%d want 200 body=%s", edit.Code, edit.Body.String())
	}
	if len(store.upsertedCats) != 1 || store.upsertedCats[0].ID != "backend" ||
		store.upsertedCats[0].Title != "Back end" {
		t.Fatalf("edit wrote %v, want the path id backend", store.upsertedCats)
	}
}

// PUT upserts, so it skipped the id rule POST applies and could mint a
// category id with spaces or '/' in it. A stored legacy id stays editable.
func TestUpdateCategoryValidatesANewID(t *testing.T) {
	store := &adminTestStore{categories: map[string]bool{"Legacy Ops": true}}
	h := NewHandler(store, roleAuth{role: identitykit.RoleEditor})
	mux := http.NewServeMux()
	h.Register(mux)
	put := func(id string) int {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPut, "/api/tech-skills/categories/"+id,
			strings.NewReader(`{"title":"Ops"}`)))
		return rec.Code
	}
	if code := put("back%20end"); code != http.StatusBadRequest {
		t.Fatalf("PUT of a new invalid id status=%d, want 400", code)
	}
	if code := put("Legacy%20Ops"); code != http.StatusOK {
		t.Fatalf("PUT of a stored legacy id status=%d, want 200", code)
	}
	if code := put("backend"); code != http.StatusOK {
		t.Fatalf("PUT of a valid id status=%d, want 200", code)
	}
	if len(store.upsertedCats) != 2 || store.upsertedCats[0].ID != "Legacy Ops" {
		t.Fatalf("upserted %v, want only the legacy and valid ids", store.upsertedCats)
	}
}

// A Content Studio view grant inspects the knowledge base (the console shows it
// with write controls hidden); the admin read used to require manage and 403'd.
func TestAdminCatalogAllowsContentViewGrantButWritesRefuseIt(t *testing.T) {
	store := &adminTestStore{catalog: &Catalog{Categories: []Category{}, Skills: []Skill{}}}
	viewer := &identitykit.Profile{
		AdminRole:    identitykit.RoleAdmin,
		AdminModules: map[string]string{identitykit.ModuleContent: identitykit.GrantView},
	}
	h := NewHandler(store, profileAuth{viewer})
	mux := http.NewServeMux()
	h.Register(mux)

	read := httptest.NewRecorder()
	mux.ServeHTTP(read, httptest.NewRequest(http.MethodGet, "/api/admin/tech-skills", nil))
	if read.Code != http.StatusOK {
		t.Fatalf("view-grant read status=%d want 200 body=%s", read.Code, read.Body.String())
	}
	for _, req := range []*http.Request{
		httptest.NewRequest(http.MethodPost, "/api/tech-skills", strings.NewReader(`{"id":"go","name":"Go","summary":"x"}`)),
		httptest.NewRequest(http.MethodPut, "/api/tech-skills/go", strings.NewReader(`{"name":"Go","summary":"x"}`)),
		httptest.NewRequest(http.MethodPost, "/api/tech-skills/categories", strings.NewReader(`{"id":"a","title":"A"}`)),
		httptest.NewRequest(http.MethodPut, "/api/tech-skills/categories/a", strings.NewReader(`{"title":"A"}`)),
	} {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		if rec.Code != http.StatusForbidden {
			t.Errorf("view-grant %s %s status=%d want 403", req.Method, req.URL.Path, rec.Code)
		}
	}

	none := NewHandler(store, profileAuth{&identitykit.Profile{
		AdminRole: identitykit.RoleAdmin, AdminModules: map[string]string{identitykit.ModulePages: identitykit.GrantManage},
	}})
	noneMux := http.NewServeMux()
	none.Register(noneMux)
	denied := httptest.NewRecorder()
	noneMux.ServeHTTP(denied, httptest.NewRequest(http.MethodGet, "/api/admin/tech-skills", nil))
	if denied.Code != http.StatusForbidden {
		t.Fatalf("no content grant read status=%d want 403", denied.Code)
	}
}

type profileAuth struct{ p *identitykit.Profile }

func (a profileAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return a.p, 0, ""
}

func TestDeleteCategoryInUseIsAConflict(t *testing.T) {
	store := &adminTestStore{deleteCatErr: ErrCategoryInUse}
	srv := newRoleTestServer(t, store, identitykit.RoleOwner)
	defer srv.Close()

	req, err := http.NewRequestWithContext(t.Context(), http.MethodDelete, srv.URL+"/api/tech-skills/categories/backend", nil)
	if err != nil {
		t.Fatal(err)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusConflict {
		t.Fatalf("status = %d, want 409", resp.StatusCode)
	}
}

func TestSkillWritesBoundIDsAndFieldSizes(t *testing.T) {
	store := &adminTestStore{}
	srv := newAdminTestServer(t, store)
	defer srv.Close()

	long := strings.Repeat("x", maxSkillSummaryRunes+1)
	aliases := make([]string, maxSkillAliases+1)
	for i := range aliases {
		aliases[i] = fmt.Sprintf(`"alias-%d"`, i)
	}
	manyAliases := "[" + strings.Join(aliases, ",") + "]"
	for name, body := range map[string]string{
		"slash id":     `{"id":"a/b","name":"A","summary":"S"}`,
		"spaced id":    `{"id":"a b","name":"A","summary":"S"}`,
		"upper id":     `{"id":"Go","name":"Go","summary":"S"}`,
		"long summary": `{"id":"go","name":"Go","summary":"` + long + `"}`,
		"many aliases": `{"id":"go","name":"Go","summary":"S","aliases":` + manyAliases + `}`,
	} {
		resp, err := httpPost(t, srv.URL+"/api/tech-skills", "application/json", strings.NewReader(body))
		if err != nil {
			t.Fatal(err)
		}
		resp.Body.Close()
		if resp.StatusCode != http.StatusBadRequest {
			t.Fatalf("%s: status = %d, want 400", name, resp.StatusCode)
		}
	}
	if store.createdSkill.ID != "" {
		t.Fatalf("an invalid skill reached the store: %+v", store.createdSkill)
	}
	resp, err := httpPost(t, srv.URL+"/api/tech-skills/categories", "application/json",
		strings.NewReader(`{"id":"Data Stores","title":"Data"}`))
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusBadRequest || len(store.createdCats) != 0 {
		t.Fatalf("category id with spaces: status = %d, created = %+v", resp.StatusCode, store.createdCats)
	}
	resp, err = httpPost(t, srv.URL+"/api/tech-skills", "application/json",
		strings.NewReader(`{"id":"node.js","name":"Node.js","summary":"S","aliases":["node"]}`))
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("valid skill: status = %d, want 200", resp.StatusCode)
	}
}

func httpGet(t *testing.T, url string) (*http.Response, error) {
	t.Helper()
	req, err := http.NewRequestWithContext(t.Context(), http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	return http.DefaultClient.Do(req)
}

func httpPost(t *testing.T, url, contentType string, body io.Reader) (*http.Response, error) {
	t.Helper()
	req, err := http.NewRequestWithContext(t.Context(), http.MethodPost, url, body)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", contentType)
	return http.DefaultClient.Do(req)
}
