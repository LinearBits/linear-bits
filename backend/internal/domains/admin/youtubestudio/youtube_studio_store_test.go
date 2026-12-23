package youtubestudio

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/aispend"
	resumeopenai "github.com/LinearBits/linear-bits/shared/llm"
	"github.com/jackc/pgx/v5/pgxpool"
)

// resetStudioMemStore gives a test an empty in-memory studio and restores the
// previous one afterwards.
func resetStudioMemStore(t *testing.T) {
	t.Helper()
	globalYouTubeMemStore.mu.Lock()
	saved := struct {
		seeded           bool
		scripts          map[string]*YouTubeScriptRecord
		articles         map[string]*StudioArticleRecord
		tombstones       map[string]time.Time
		scriptTombstones map[string]time.Time
	}{globalYouTubeMemStore.seeded, globalYouTubeMemStore.scripts, globalYouTubeMemStore.articles,
		globalYouTubeMemStore.articleTombstones, globalYouTubeMemStore.scriptTombstones}
	globalYouTubeMemStore.seeded = false
	globalYouTubeMemStore.scripts = make(map[string]*YouTubeScriptRecord)
	globalYouTubeMemStore.articles = make(map[string]*StudioArticleRecord)
	globalYouTubeMemStore.articleTombstones = make(map[string]time.Time)
	globalYouTubeMemStore.scriptTombstones = make(map[string]time.Time)
	globalYouTubeMemStore.mu.Unlock()
	t.Cleanup(func() {
		globalYouTubeMemStore.mu.Lock()
		globalYouTubeMemStore.seeded = saved.seeded
		globalYouTubeMemStore.scripts = saved.scripts
		globalYouTubeMemStore.articles = saved.articles
		globalYouTubeMemStore.articleTombstones = saved.tombstones
		globalYouTubeMemStore.scriptTombstones = saved.scriptTombstones
		globalYouTubeMemStore.mu.Unlock()
	})
}

func studioSeedFixture(t *testing.T) string {
	t.Helper()
	root := youtubeStudioFixture(t)
	dir := filepath.Join(root, "js", "views")
	if err := os.MkdirAll(dir, 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "tools-views.js"), nil, 0o600); err != nil {
		t.Fatal(err)
	}
	return root
}

func studioDo(t *testing.T, mux *http.ServeMux, method, path, body string) *httptest.ResponseRecorder {
	t.Helper()
	rec := httptest.NewRecorder()
	var reader *bytes.Buffer
	if body != "" {
		reader = bytes.NewBufferString(body)
	} else {
		reader = &bytes.Buffer{}
	}
	mux.ServeHTTP(rec, httptest.NewRequest(method, path, reader))
	return rec
}

// A status change on a slug the studio has never heard of used to create an
// empty published "article" (title = slug, body {}). It is now a 404, except
// for an article the Learn app bundles, whose studio row is its status overlay.
func TestStudioPatchStatusOnAnUnknownSlugIsNotFound(t *testing.T) {
	t.Setenv("YOUTUBE_STUDIO_ROOT", youtubeStudioFixture(t))
	resetStudioMemStore(t)
	mux := bookMux(t, bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}})

	rec := studioDo(t, mux, http.MethodPatch, "/api/admin/youtube/articles/no-such-article/status", `{"status":"published"}`)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("unknown slug status=%d body=%s, want 404", rec.Code, rec.Body.String())
	}
	globalYouTubeMemStore.mu.RLock()
	_, created := globalYouTubeMemStore.articles["no-such-article"]
	globalYouTubeMemStore.mu.RUnlock()
	if created {
		t.Fatal("a status change on an unknown slug still created an article")
	}
	public := studioDo(t, mux, http.MethodGet, "/api/articles/published", "")
	if strings.Contains(public.Body.String(), "no-such-article") {
		t.Fatalf("the unknown slug reached the public list: %s", public.Body.String())
	}

	// A bundled article with no studio row yet: unpublishing it must still
	// persist, or anonymous readers could never be told to hide it.
	rec = studioDo(t, mux, http.MethodPatch, "/api/admin/youtube/articles/how-a-memory-is-made/status", `{"status":"unpublished"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("bundled slug status=%d body=%s, want 200", rec.Code, rec.Body.String())
	}
	public = studioDo(t, mux, http.MethodGet, "/api/articles/published", "")
	var out struct {
		StatusBySlug map[string]string `json:"statusBySlug"`
	}
	if err := json.Unmarshal(public.Body.Bytes(), &out); err != nil {
		t.Fatal(err)
	}
	if out.StatusBySlug["how-a-memory-is-made"] != "unpublished" {
		t.Fatalf("bundled overlay status = %q, want unpublished", out.StatusBySlug["how-a-memory-is-made"])
	}
}

// The admin preview status list carries only published articles, bundled
// articles, and articles that were once published, without leaking draft slugs.
func TestStudioArticlesPreviewListOnlyReaderStatuses(t *testing.T) {
	t.Setenv("YOUTUBE_STUDIO_ROOT", youtubeStudioFixture(t))
	resetStudioMemStore(t)
	ensureMemStoreSeeded()
	once := time.Date(2026, 10, 1, 0, 0, 0, 0, time.UTC)
	globalYouTubeMemStore.mu.Lock()
	for _, rec := range []*StudioArticleRecord{
		{Slug: "secret-launch-draft", Title: "Draft", Status: "review"},
		{Slug: "unreleased-idea", Title: "Idea", Status: "unpublished"},
		{Slug: "pulled-after-launch", Title: "Pulled", Status: "review", PublishedAt: &once},
		{Slug: "live-custom-article", Title: "Live", Status: "published", PublishedAt: &once},
		{Slug: "your-mind-is-a-map", Title: "Bundled", Status: "unpublished"},
	} {
		globalYouTubeMemStore.articles[rec.Slug] = rec
	}
	globalYouTubeMemStore.mu.Unlock()
	mux := bookMux(t, bookAuth{profile: &identitykit.Profile{AdminRole: identitykit.RoleOwner}})

	rec := studioDo(t, mux, http.MethodGet, "/api/articles/published", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if strings.Contains(rec.Body.String(), "secret-launch-draft") || strings.Contains(rec.Body.String(), "unreleased-idea") {
		t.Fatalf("an unreleased draft's slug reached the preview status list: %s", rec.Body.String())
	}
	var out struct {
		Articles     []publicStudioArticle `json:"articles"`
		StatusBySlug map[string]string     `json:"statusBySlug"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatal(err)
	}
	want := map[string]string{
		"pulled-after-launch": "review",
		"live-custom-article": "published",
		"your-mind-is-a-map":  "unpublished",
	}
	for slug, status := range want {
		if out.StatusBySlug[slug] != status {
			t.Fatalf("statusBySlug[%q] = %q, want %q (map %v)", slug, out.StatusBySlug[slug], status, out.StatusBySlug)
		}
	}
	if len(out.Articles) != 1 || out.Articles[0].Slug != "live-custom-article" {
		t.Fatalf("public articles = %+v, want only the live one", out.Articles)
	}
}

// A database read that fails must not look like "no record". The library used
// to answer with the disk seed (the client then pruned local work it did not
// list), a script update rebuilt the script from an empty record and saved it,
// and a bookmark on an existing script answered 404.
func TestStudioReadFailuresAreNotAbsence(t *testing.T) {
	t.Setenv("YOUTUBE_STUDIO_ROOT", youtubeStudioFixture(t))
	resetStudioMemStore(t)
	pool, err := pgxpool.New(context.Background(), "postgres://studio@127.0.0.1:1/none?sslmode=disable&connect_timeout=1")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	h := &Handler{db: database.NewDB(pool), auth: bookAuth{profile: &identitykit.Profile{ID: "studio-read-failure", AdminRole: "owner"}}}
	mux := http.NewServeMux()
	h.registerYouTubeStudioDBRoutes(mux)

	for _, tc := range []struct {
		method, path, body string
		want               int
	}{
		{http.MethodGet, "/api/admin/youtube/library", "", http.StatusServiceUnavailable},
		{http.MethodGet, "/api/admin/youtube/articles", "", http.StatusServiceUnavailable},
		{http.MethodPut, "/api/admin/youtube/scripts/pe-two-sum-hash-map", `{"keyConcept":"overwrite"}`, http.StatusServiceUnavailable},
		{http.MethodPost, "/api/admin/youtube/scripts/pe-two-sum-hash-map/bookmarks", `{"lineIndex":2}`, http.StatusServiceUnavailable},
		{http.MethodPost, "/api/admin/youtube/scripts/pe-two-sum-hash-map/versions", `{"transcript":"x"}`, http.StatusServiceUnavailable},
		{http.MethodPut, "/api/admin/youtube/articles/why-you-remember-the-road", `{"title":"t"}`, http.StatusServiceUnavailable},
		{http.MethodPatch, "/api/admin/youtube/articles/why-you-remember-the-road/status", `{"featured":true}`, http.StatusServiceUnavailable},
		{http.MethodGet, "/api/articles/published", "", http.StatusServiceUnavailable},
		{http.MethodGet, "/api/admin/youtube/preferences", "", http.StatusInternalServerError},
		// A create or delete that did not land is never reported as done.
		{http.MethodPost, "/api/admin/youtube/scripts", `{"id":"custom-db-down","title":"t"}`, http.StatusServiceUnavailable},
		{http.MethodDelete, "/api/admin/youtube/scripts/pe-two-sum-hash-map", "", http.StatusServiceUnavailable},
		{http.MethodDelete, "/api/admin/youtube/articles/why-you-remember-the-road", "", http.StatusServiceUnavailable},
	} {
		rec := studioDo(t, mux, tc.method, tc.path, tc.body)
		if rec.Code != tc.want {
			t.Fatalf("%s %s status=%d body=%s, want %d", tc.method, tc.path, rec.Code, rec.Body.String(), tc.want)
		}
	}
	public := studioDo(t, mux, http.MethodGet, "/api/articles/published", "")
	if cc := public.Header().Get("Cache-Control"); !strings.Contains(cc, "no-store") {
		t.Fatalf("a failed public read is cacheable: Cache-Control=%q", cc)
	}
	globalYouTubeMemStore.mu.RLock()
	defer globalYouTubeMemStore.mu.RUnlock()
	if len(globalYouTubeMemStore.scripts) != 0 || len(globalYouTubeMemStore.articles) != 0 {
		t.Fatalf("a failed read fell back to the in-memory store: %d scripts, %d articles",
			len(globalYouTubeMemStore.scripts), len(globalYouTubeMemStore.articles))
	}
}

// Without a database, a deleted seed article stays deleted, a stale tab's save
// cannot bring it back, and an explicit create does.
func TestStudioDeletedArticleStaysDeletedInMemory(t *testing.T) {
	t.Setenv("YOUTUBE_STUDIO_ROOT", studioSeedFixture(t))
	resetStudioMemStore(t)
	mux := bookMux(t, bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}})
	// A seed article the Learn app does not bundle: deleting it removes it.
	const slug = "what-stress-does-to-recall"

	if rec := studioDo(t, mux, http.MethodDelete, "/api/admin/youtube/articles/"+slug, ""); rec.Code != http.StatusOK {
		t.Fatalf("delete status=%d body=%s", rec.Code, rec.Body.String())
	}
	// Re-running the seed (what a fresh process does) skips the tombstone.
	globalYouTubeMemStore.mu.Lock()
	globalYouTubeMemStore.articles = make(map[string]*StudioArticleRecord)
	globalYouTubeMemStore.mu.Unlock()
	ensureMemStoreSeededForArticles(t)
	if studioListHas(t, mux, slug) {
		t.Fatal("the seed restored a deleted article")
	}
	if rec := studioDo(t, mux, http.MethodPut, "/api/admin/youtube/articles/"+slug, `{"title":"Stale tab"}`); rec.Code != http.StatusConflict {
		t.Fatalf("stale save status=%d body=%s, want 409", rec.Code, rec.Body.String())
	}
	if studioListHas(t, mux, slug) {
		t.Fatal("a stale save brought a deleted article back")
	}
	if rec := studioDo(t, mux, http.MethodPut, "/api/admin/youtube/articles/"+slug, `{"title":"Back on purpose","create":true}`); rec.Code != http.StatusOK {
		t.Fatalf("re-create status=%d body=%s", rec.Code, rec.Body.String())
	}
	if !studioListHas(t, mux, slug) {
		t.Fatal("an explicit save did not bring the article back")
	}
	globalYouTubeMemStore.mu.RLock()
	_, stillTombstoned := globalYouTubeMemStore.articleTombstones[slug]
	globalYouTubeMemStore.mu.RUnlock()
	if stillTombstoned {
		t.Fatal("an explicit save left the tombstone in place")
	}
}

// ensureMemStoreSeededForArticles reruns the in-memory article seed even when
// scripts are already loaded (the real seed only runs on an empty store).
func ensureMemStoreSeededForArticles(t *testing.T) {
	t.Helper()
	globalYouTubeMemStore.mu.Lock()
	globalYouTubeMemStore.seeded = false
	globalYouTubeMemStore.scripts = make(map[string]*YouTubeScriptRecord)
	globalYouTubeMemStore.mu.Unlock()
	ensureMemStoreSeeded()
}

func studioListHas(t *testing.T, mux *http.ServeMux, slug string) bool {
	t.Helper()
	rec := studioDo(t, mux, http.MethodGet, "/api/admin/youtube/articles", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("list status=%d body=%s", rec.Code, rec.Body.String())
	}
	var out struct {
		Articles []StudioArticleRecord `json:"articles"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatal(err)
	}
	for _, a := range out.Articles {
		if a.Slug == slug {
			return true
		}
	}
	return false
}

type stubStudioSpendGuard struct {
	mu    sync.Mutex
	err   error
	calls int
}

func (g *stubStudioSpendGuard) Allow(context.Context) error {
	g.mu.Lock()
	defer g.mu.Unlock()
	g.calls++
	return g.err
}

type stubStudioMeter struct {
	mu     sync.Mutex
	usages []resumeopenai.Usage
}

func (m *stubStudioMeter) RecordUsage(_ context.Context, u resumeopenai.Usage) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.usages = append(m.usages, u)
}

// Studio AI on the platform's own key went straight to the provider with no
// meter and no ceiling, so a runaway client could spend without bound. It now
// rides the aispend guard like every other server-paid AI route; an admin's
// own key stays unmetered.
func TestStudioAIOnTheServerKeyIsMeteredAndCapped(t *testing.T) {
	var upstream atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		upstream.Add(1)
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"[00:00] Hook\nCheck before insert."}}],
			"usage":{"prompt_tokens":120,"completion_tokens":45,"total_tokens":165}}`))
	}))
	t.Cleanup(server.Close)
	t.Setenv("OPENAI_BASE_URL", server.URL)
	t.Setenv("OPENAI_API_KEY", "sk-platform-server-key-0001")
	t.Setenv("OPENAI_MODEL", "")
	resetStudioMemStore(t)

	guard := &stubStudioSpendGuard{err: aispend.ErrSpendCeiling}
	meter := &stubStudioMeter{}
	h := NewHandler(nil, nil, bookAuth{profile: &identitykit.Profile{ID: "studio-spend-guard-admin", AdminRole: "owner"}}, WithInMemoryStore(), WithStudioAISpend(guard, meter))
	mux := http.NewServeMux()
	h.Register(mux)
	const body = `{"action":"script_polish","title":"Two Sum","transcript":"[00:00] Hook"}`

	rec := studioDo(t, mux, http.MethodPost, "/api/admin/youtube/ai/generate", body)
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("over the ceiling status=%d body=%s, want 503", rec.Code, rec.Body.String())
	}
	if upstream.Load() != 0 {
		t.Fatalf("the provider was called %d times past the ceiling", upstream.Load())
	}

	guard.mu.Lock()
	guard.err = nil
	guard.mu.Unlock()
	rec = studioDo(t, mux, http.MethodPost, "/api/admin/youtube/ai/generate", body)
	if rec.Code != http.StatusOK {
		t.Fatalf("under the ceiling status=%d body=%s", rec.Code, rec.Body.String())
	}
	var out YouTubeStudioAIGenerateResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatal(err)
	}
	if out.Source != "openai" || upstream.Load() != 1 {
		t.Fatalf("source=%q upstream=%d, want one live call", out.Source, upstream.Load())
	}
	meter.mu.Lock()
	metered := append([]resumeopenai.Usage(nil), meter.usages...)
	meter.mu.Unlock()
	if len(metered) != 1 || metered[0].PromptTokens != 120 || metered[0].CompletionTokens != 45 {
		t.Fatalf("server-paid usage was not metered: %+v", metered)
	}

	// The admin's own key is their spend, not the platform's.
	guard.mu.Lock()
	guard.err = aispend.ErrSpendCeiling
	callsBefore := guard.calls
	guard.mu.Unlock()
	rec = studioDo(t, mux, http.MethodPost, "/api/admin/youtube/ai/generate",
		`{"action":"script_polish","title":"Two Sum","transcript":"[00:00] Hook","apiKey":"sk-admin-own-key-0002"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("own-key status=%d body=%s", rec.Code, rec.Body.String())
	}
	guard.mu.Lock()
	callsAfter := guard.calls
	guard.mu.Unlock()
	meter.mu.Lock()
	meteredAfter := len(meter.usages)
	meter.mu.Unlock()
	if callsAfter != callsBefore || meteredAfter != 1 {
		t.Fatalf("an own-key call hit the platform guard (%d→%d) or meter (%d)", callsBefore, callsAfter, meteredAfter)
	}
}

// studioBundledArticleSlugs must name exactly the articles the Learn app
// bundles: a missing slug cannot get a status overlay (its unpublish would
// never reach anonymous readers), and an extra one lets any slug be created.
func TestStudioBundledArticleSlugsMatchTheLearnCatalog(t *testing.T) {
	learn := filepath.Join("..", "..", "..", "..", "..", "web", "src", "surfaces", "learning", "article-studio")
	generated, err := os.ReadFile(filepath.Join(learn, "generated", "index.ts"))
	if os.IsNotExist(err) {
		t.Skip("linear-learn is not checked out next to the backend")
	}
	if err != nil {
		t.Fatal(err)
	}
	companionFiles, err := filepath.Glob(filepath.Join(learn, "companion*Articles.ts"))
	if err != nil || len(companionFiles) == 0 {
		t.Fatalf("found no companion article files (err %v)", err)
	}
	var companion []byte
	for _, file := range companionFiles {
		body, err := os.ReadFile(file)
		if err != nil {
			t.Fatal(err)
		}
		companion = append(companion, body...)
	}
	want := map[string]bool{}
	for _, m := range regexp.MustCompile(`"slug":\s*"([^"]+)"`).FindAllStringSubmatch(string(generated), -1) {
		want[m[1]] = true
	}
	for _, m := range regexp.MustCompile(`\bslug:\s*'([^']+)'`).FindAllStringSubmatch(string(companion), -1) {
		want[m[1]] = true
	}
	if len(want) == 0 {
		t.Fatal("found no article slugs in the Learn catalog; the scan is broken")
	}
	var missing, extra []string
	for slug := range want {
		if !studioBundledArticleSlugs[slug] {
			missing = append(missing, slug)
		}
	}
	for slug := range studioBundledArticleSlugs {
		if !want[slug] {
			extra = append(extra, slug)
		}
	}
	sort.Strings(missing)
	sort.Strings(extra)
	if len(missing) > 0 || len(extra) > 0 {
		t.Fatalf("studioBundledArticleSlugs drifted from the Learn catalog\n  add: %v\n  remove: %v", missing, extra)
	}
}

// --- Postgres (TEST_DATABASE_URL only; never the shared default) ---

func studioTestDB(t *testing.T) *pgxpool.Pool {
	t.Helper()
	dbURL := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if dbURL == "" {
		t.Skip("TEST_DATABASE_URL is not configured")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()
	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		t.Skipf("postgres unavailable: %v", err)
	}
	t.Cleanup(pool.Close)
	if err := pool.Ping(ctx); err != nil {
		t.Skipf("postgres unavailable: %v", err)
	}
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	return pool
}

func studioPostgresHandler(t *testing.T, pool *pgxpool.Pool) (*Handler, *http.ServeMux) {
	t.Helper()
	h := &Handler{db: database.NewDB(pool), auth: bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}}}
	mux := http.NewServeMux()
	h.registerYouTubeStudioDBRoutes(mux)
	return h, mux
}

// Deleting a seed article and restarting the process used to bring it back:
// the seed re-inserted every missing seed slug. The delete now leaves a
// tombstone the seed honours, and an explicit save clears it.
func TestStudioDeletedArticleSurvivesARestartPostgres(t *testing.T) {
	pool := studioTestDB(t)
	ctx := context.Background()
	t.Setenv("YOUTUBE_STUDIO_ROOT", studioSeedFixture(t))
	seedSlugs := []string{}
	for _, a := range buildSeedArticlesFromDisk() {
		seedSlugs = append(seedSlugs, a.Slug)
	}
	cleanup := func() {
		_, _ = pool.Exec(ctx, `DELETE FROM crm_ops.documents WHERE doc_kind = 'studio_article' AND slug = ANY($1)`, seedSlugs)
		_, _ = pool.Exec(ctx, `DELETE FROM crm_ops.document_tombstones WHERE slug = ANY($1)`, seedSlugs)
	}
	cleanup()
	t.Cleanup(cleanup)
	// A seed article the Learn app does not bundle: deleting it removes it.
	const slug = "what-stress-does-to-recall"

	_, first := studioPostgresHandler(t, pool)
	if !studioListHas(t, first, slug) {
		t.Fatal("the seed did not create the article")
	}
	if rec := studioDo(t, first, http.MethodDelete, "/api/admin/youtube/articles/"+slug, ""); rec.Code != http.StatusOK {
		t.Fatalf("delete status=%d body=%s", rec.Code, rec.Body.String())
	}
	var tombstones int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM crm_ops.document_tombstones WHERE slug = $1`, slug).Scan(&tombstones); err != nil {
		t.Fatal(err)
	}
	if tombstones != 1 {
		t.Fatalf("delete left %d tombstones, want 1", tombstones)
	}

	// A new handler is a restart: its seed runs again.
	_, restarted := studioPostgresHandler(t, pool)
	if studioListHas(t, restarted, slug) {
		t.Fatal("a restart resurrected the deleted article")
	}
	// A stale browser's save must not bring it back either.
	pushed := studioDo(t, restarted, http.MethodPut, "/api/admin/youtube/articles/"+slug,
		`{"title":"stale copy","status":"published"}`)
	if pushed.Code != http.StatusConflict {
		t.Fatalf("stale save status=%d body=%s, want 409", pushed.Code, pushed.Body.String())
	}
	if studioListHas(t, restarted, slug) {
		t.Fatal("a stale save resurrected the deleted article")
	}

	// An explicit create brings it back.
	if rec := studioDo(t, restarted, http.MethodPut, "/api/admin/youtube/articles/"+slug, `{"title":"Back","status":"review","create":true}`); rec.Code != http.StatusOK {
		t.Fatalf("re-create status=%d body=%s", rec.Code, rec.Body.String())
	}
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM crm_ops.document_tombstones WHERE slug = $1`, slug).Scan(&tombstones); err != nil {
		t.Fatal(err)
	}
	if tombstones != 0 {
		t.Fatal("an explicit save left the tombstone in place")
	}
	_, again := studioPostgresHandler(t, pool)
	if !studioListHas(t, again, slug) {
		t.Fatal("the re-created article is missing")
	}
}

// Two saves of one script or article used to each read the whole record, change
// their field and write the whole record back, so the later write put back the
// earlier one's old values. Saves of the same record now run one at a time:
// status patches all land, and of the script saves made from one copy exactly
// one lands and the rest are refused rather than silently merged.
func TestStudioConcurrentSavesKeepEveryFieldPostgres(t *testing.T) {
	pool := studioTestDB(t)
	ctx := context.Background()
	t.Setenv("YOUTUBE_STUDIO_ROOT", youtubeStudioFixture(t))
	const scriptID = "r2-studio-race-script"
	const slug = "r2-studio-race-article"
	cleanup := func() {
		_, _ = pool.Exec(ctx, `DELETE FROM public.youtube_scripts WHERE id = $1`, scriptID)
		_, _ = pool.Exec(ctx, `DELETE FROM crm_ops.documents WHERE doc_kind = 'studio_article' AND slug = $1`, slug)
	}
	cleanup()
	t.Cleanup(cleanup)
	_, mux := studioPostgresHandler(t, pool)
	created := studioDo(t, mux, http.MethodPost, "/api/admin/youtube/scripts", `{"id":"`+scriptID+`","title":"Race"}`)
	if created.Code != http.StatusCreated {
		t.Fatalf("create script status=%d body=%s", created.Code, created.Body.String())
	}
	base := studioUpdatedAt(t, created)
	time.Sleep(3 * time.Millisecond) // updatedAt compares at ms precision
	if rec := studioDo(t, mux, http.MethodPut, "/api/admin/youtube/articles/"+slug, `{"title":"Race","status":"review"}`); rec.Code != http.StatusOK {
		t.Fatalf("create article status=%d body=%s", rec.Code, rec.Body.String())
	}

	scriptEdits := []string{
		`{"series":"race-series"}`, `{"pattern":"Race Pattern"}`, `{"difficulty":"Hard"}`,
		`{"keyConcept":"race-concept"}`, `{"thumbnailIdea":"race-thumb"}`, `{"youtubeDesc":"race-desc"}`,
		`{"isPinned":true}`, `{"isFeatured":true}`, `{"isBookmarked":true}`, `{"leetcodeNumber":42}`,
		`{"productionStatus":"recorded"}`, `{"categoryId":"race-category"}`,
	}
	articleEdits := []string{
		`{"featured":true}`, `{"isBookmarked":true}`, `{"reviewNotes":"race-notes"}`,
		`{"isStaged":true}`, `{"stagedNote":"race-staged"}`,
	}
	var wg sync.WaitGroup
	var scriptWins atomic.Int32
	failures := make(chan string, len(scriptEdits)+len(articleEdits))
	for _, edit := range scriptEdits {
		wg.Add(1)
		go func(edit string) {
			defer wg.Done()
			body := strings.TrimSuffix(edit, "}") + `,"expectedUpdatedAt":"` + base + `"}`
			switch rec := studioDo(t, mux, http.MethodPut, "/api/admin/youtube/scripts/"+scriptID, body); rec.Code {
			case http.StatusOK:
				scriptWins.Add(1)
			case http.StatusConflict:
			default:
				failures <- fmt.Sprintf("script %s: %d %s", edit, rec.Code, rec.Body.String())
			}
		}(edit)
	}
	for _, edit := range articleEdits {
		wg.Add(1)
		go func(edit string) {
			defer wg.Done()
			if rec := studioDo(t, mux, http.MethodPatch, "/api/admin/youtube/articles/"+slug+"/status", edit); rec.Code != http.StatusOK {
				failures <- fmt.Sprintf("article %s: %d %s", edit, rec.Code, rec.Body.String())
			}
		}(edit)
	}
	wg.Wait()
	close(failures)
	for f := range failures {
		t.Fatal(f)
	}

	if scriptWins.Load() != 1 {
		t.Fatalf("%d concurrent script saves made from one copy landed, want exactly 1", scriptWins.Load())
	}
	article, err := loadArticleBySlug(ctx, pool, slug)
	if err != nil {
		t.Fatal(err)
	}
	if !article.Featured || !article.IsBookmarked || article.ReviewNotes != "race-notes" ||
		!article.IsStaged || article.StagedNote != "race-staged" {
		t.Fatalf("a concurrent article save lost a field: featured=%v bookmarked=%v notes=%q staged=%v note=%q",
			article.Featured, article.IsBookmarked, article.ReviewNotes, article.IsStaged, article.StagedNote)
	}
}

// A partial preferences save (the teleprompter sends only its settings) keeps
// the rest of the stored row; the read and the write now share one lock.
func TestStudioPreferencesSaveKeepsTheStoredRowPostgres(t *testing.T) {
	pool := studioTestDB(t)
	ctx := context.Background()
	const profileID = "r2-studio-prefs-profile"
	cleanup := func() {
		_, _ = pool.Exec(ctx, `DELETE FROM public.youtube_studio_preferences WHERE profile_id = $1`, profileID)
	}
	cleanup()
	t.Cleanup(cleanup)
	h := &Handler{db: database.NewDB(pool), auth: bookAuth{profile: &identitykit.Profile{ID: profileID, AdminRole: "owner"}}}
	mux := http.NewServeMux()
	h.registerYouTubeStudioDBRoutes(mux)

	if rec := studioDo(t, mux, http.MethodPut, "/api/admin/youtube/preferences", `{"aiModel":"o3-mini","teleprompterSettings":{"wpm":150}}`); rec.Code != http.StatusOK {
		t.Fatalf("first save status=%d body=%s", rec.Code, rec.Body.String())
	}
	if rec := studioDo(t, mux, http.MethodPut, "/api/admin/youtube/preferences", `{"teleprompterSettings":{"wpm":170}}`); rec.Code != http.StatusOK {
		t.Fatalf("second save status=%d body=%s", rec.Code, rec.Body.String())
	}
	var model string
	var settings []byte
	if err := pool.QueryRow(ctx, `SELECT ai_model, teleprompter_settings_json FROM public.youtube_studio_preferences WHERE profile_id = $1`, profileID).Scan(&model, &settings); err != nil {
		t.Fatal(err)
	}
	if model != "o3-mini" || !strings.Contains(string(settings), "170") {
		t.Fatalf("stored preferences model=%q settings=%s", model, settings)
	}
}
