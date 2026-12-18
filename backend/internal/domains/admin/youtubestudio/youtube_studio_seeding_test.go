package youtubestudio

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestStudioDBSeedingDoesNotRescanEmptyDBAndSerializesColdRequests(t *testing.T) {
	t.Setenv("YOUTUBE_STUDIO_ROOT", t.TempDir())
	var scriptDiskScans, articleDiskScans atomic.Int32
	var scriptUpserts, articleUpserts atomic.Int32

	var scriptsMu sync.Mutex
	scriptsDB := map[string]*YouTubeScriptRecord{}
	scriptTombstones := map[string]bool{"tombstoned-script": true}

	var articlesMu sync.Mutex
	articlesDB := map[string]*StudioArticleRecord{}
	articleTombstones := map[string]bool{"tombstoned-article": true}

	h := &Handler{
		auth: bookAuth{profile: &identitykit.Profile{ID: "admin-1", AdminRole: "owner"}},
		dbHooks: &studioDBHooks{
			loadScripts: func(context.Context) ([]*YouTubeScriptRecord, error) {
				scriptsMu.Lock()
				defer scriptsMu.Unlock()
				out := make([]*YouTubeScriptRecord, 0, len(scriptsDB))
				for _, s := range scriptsDB {
					out = append(out, cloneScriptRecord(s))
				}
				return out, nil
			},
			loadScriptDeleted: func(context.Context) (map[string]bool, error) {
				return scriptTombstones, nil
			},
			upsertScript: func(_ context.Context, rec *YouTubeScriptRecord) error {
				scriptUpserts.Add(1)
				scriptsMu.Lock()
				scriptsDB[rec.ID] = cloneScriptRecord(rec)
				scriptsMu.Unlock()
				return nil
			},
			buildSeedScripts: func() []*YouTubeScriptRecord {
				scriptDiskScans.Add(1)
				return []*YouTubeScriptRecord{
					{ID: "tombstoned-script", Title: "Deleted"},
				}
			},
			loadEditorial: func() []youtubeEditorialScript { return nil },
			loadArticles: func(context.Context) ([]*StudioArticleRecord, error) {
				articlesMu.Lock()
				defer articlesMu.Unlock()
				out := make([]*StudioArticleRecord, 0, len(articlesDB))
				for _, a := range articlesDB {
					out = append(out, cloneArticleRecord(a))
				}
				return out, nil
			},
			loadArticleSlugs: func(context.Context) (map[string]bool, error) {
				articlesMu.Lock()
				defer articlesMu.Unlock()
				out := make(map[string]bool, len(articlesDB))
				for slug := range articlesDB {
					out[slug] = true
				}
				return out, nil
			},
			loadArticleDeleted: func(context.Context) (map[string]bool, error) {
				return articleTombstones, nil
			},
			upsertArticle: func(_ context.Context, rec *StudioArticleRecord) error {
				articleUpserts.Add(1)
				articlesMu.Lock()
				articlesDB[rec.Slug] = cloneArticleRecord(rec)
				articlesMu.Unlock()
				return nil
			},
			buildSeedArticles: func() []*StudioArticleRecord {
				articleDiskScans.Add(1)
				return []*StudioArticleRecord{
					{Slug: "tombstoned-article", Title: "Deleted", Status: "published"},
				}
			},
		},
	}

	// Launch 16 concurrent cold requests against an intentionally emptied/tombstoned DB.
	var wg sync.WaitGroup
	for i := 0; i < 16; i++ {
		wg.Add(2)
		go func() {
			defer wg.Done()
			list, err := h.getScriptsList(context.Background())
			if err != nil || len(list) != 0 {
				t.Errorf("getScriptsList = (%d, %v), want (0, nil)", len(list), err)
			}
		}()
		go func() {
			defer wg.Done()
			list, err := h.getArticlesList(context.Background())
			if err != nil || len(list) != 0 {
				t.Errorf("getArticlesList = (%d, %v), want (0, nil)", len(list), err)
			}
		}()
	}
	wg.Wait()

	// Follow-up requests on the empty DB must NOT re-scan disk.
	for i := 0; i < 3; i++ {
		if _, err := h.getScriptsList(context.Background()); err != nil {
			t.Fatalf("follow-up getScriptsList: %v", err)
		}
		if _, err := h.getArticlesList(context.Background()); err != nil {
			t.Fatalf("follow-up getArticlesList: %v", err)
		}
	}

	if got := scriptDiskScans.Load(); got != 1 {
		t.Fatalf("expected 1 serialized script disk scan across concurrent & empty-DB reads, got %d", got)
	}
	if got := articleDiskScans.Load(); got != 1 {
		t.Fatalf("expected 1 serialized article disk scan across concurrent & empty-DB reads, got %d", got)
	}
	if scriptUpserts.Load() != 0 || articleUpserts.Load() != 0 {
		t.Fatalf("expected 0 upserts for tombstoned items, got scripts=%d articles=%d", scriptUpserts.Load(), articleUpserts.Load())
	}
}

func TestStudioDBSeedingFailsClosedOnEmptyDBUpsertErrorAndRetriesUntilHealthy(t *testing.T) {
	t.Setenv("YOUTUBE_STUDIO_ROOT", t.TempDir())
	var failUpsert atomic.Bool
	failUpsert.Store(true)

	var mu sync.Mutex
	scriptsDB := map[string]*YouTubeScriptRecord{}
	articlesDB := map[string]*StudioArticleRecord{}

	h := &Handler{
		dbHooks: &studioDBHooks{
			loadScripts: func(context.Context) ([]*YouTubeScriptRecord, error) {
				mu.Lock()
				defer mu.Unlock()
				var out []*YouTubeScriptRecord
				for _, s := range scriptsDB {
					out = append(out, cloneScriptRecord(s))
				}
				return out, nil
			},
			loadScriptDeleted: func(context.Context) (map[string]bool, error) {
				return map[string]bool{}, nil
			},
			upsertScript: func(_ context.Context, rec *YouTubeScriptRecord) error {
				if failUpsert.Load() {
					return errors.New("simulated script upsert failure")
				}
				mu.Lock()
				scriptsDB[rec.ID] = cloneScriptRecord(rec)
				mu.Unlock()
				return nil
			},
			buildSeedScripts: func() []*YouTubeScriptRecord {
				return []*YouTubeScriptRecord{{ID: "seed-1", Title: "Seed One"}}
			},
			loadEditorial: func() []youtubeEditorialScript { return nil },
			loadArticles: func(context.Context) ([]*StudioArticleRecord, error) {
				mu.Lock()
				defer mu.Unlock()
				var out []*StudioArticleRecord
				for _, a := range articlesDB {
					out = append(out, cloneArticleRecord(a))
				}
				return out, nil
			},
			loadArticleSlugs: func(context.Context) (map[string]bool, error) {
				mu.Lock()
				defer mu.Unlock()
				out := make(map[string]bool, len(articlesDB))
				for k := range articlesDB {
					out[k] = true
				}
				return out, nil
			},
			loadArticleDeleted: func(context.Context) (map[string]bool, error) {
				return map[string]bool{}, nil
			},
			upsertArticle: func(_ context.Context, rec *StudioArticleRecord) error {
				if failUpsert.Load() {
					return errors.New("simulated article upsert failure")
				}
				mu.Lock()
				articlesDB[rec.Slug] = cloneArticleRecord(rec)
				mu.Unlock()
				return nil
			},
			buildSeedArticles: func() []*StudioArticleRecord {
				return []*StudioArticleRecord{{Slug: "seed-art-1", Title: "Seed Article", Status: "published"}}
			},
		},
	}

	// 1. Failing upsert on empty DB must return an error (never unpersisted seeded records) and must NOT latch seededRoot.
	if scripts, err := h.getScriptsList(context.Background()); err == nil || len(scripts) != 0 {
		t.Fatalf("expected error and no unpersisted scripts on failed empty-DB seed, got len=%d err=%v", len(scripts), err)
	}
	if articles, err := h.getArticlesList(context.Background()); err == nil || len(articles) != 0 {
		t.Fatalf("expected error on failed empty-DB article seed, got len=%d err=%v", len(articles), err)
	}
	if h.youtubeDBSeededRoot != "" || h.articlesDBSeededRoot != "" {
		t.Fatalf("seeded root latched despite upsert error: scripts=%q articles=%q", h.youtubeDBSeededRoot, h.articlesDBSeededRoot)
	}

	// 2. Once DB recovers, next request retries seeding, persists records, and latches seededRoot.
	failUpsert.Store(false)
	scripts, err := h.getScriptsList(context.Background())
	if err != nil || len(scripts) != 1 || scripts[0].ID != "seed-1" {
		t.Fatalf("expected persisted script after recovery, got %+v err=%v", scripts, err)
	}
	articles, err := h.getArticlesList(context.Background())
	if err != nil || len(articles) != 1 || articles[0].Slug != "seed-art-1" {
		t.Fatalf("expected persisted article after recovery, got %+v err=%v", articles, err)
	}
	if h.youtubeDBSeededRoot == "" || h.articlesDBSeededRoot == "" {
		t.Fatalf("expected seeded roots latched after clean seed: scripts=%q articles=%q", h.youtubeDBSeededRoot, h.articlesDBSeededRoot)
	}
}

func TestPublicStudioArticlesFocusedDBPathSkipsVersionsAndMatchesParity(t *testing.T) {
	if strings.Contains(strings.ToLower(publicArticlesSelectSQL), "document_versions") {
		t.Fatalf("publicArticlesSelectSQL must not scan crm_ops.document_versions:\n%s", publicArticlesSelectSQL)
	}
	if !strings.Contains(publicArticlesSelectSQL, "THEN article_json ELSE '{}'::jsonb") {
		t.Fatalf("publicArticlesSelectSQL must guard article_json on status='published':\n%s", publicArticlesSelectSQL)
	}

	t.Setenv("YOUTUBE_STUDIO_ROOT", t.TempDir())
	once := time.Date(2026, 10, 15, 12, 0, 0, 0, time.UTC)
	fixtures := []*StudioArticleRecord{
		{
			Slug:        "live-staged",
			Title:       "Live Staged",
			Status:      "published",
			Featured:    false,
			PublishedAt: &once,
			UpdatedAt:   once,
			TagsJSON:    json.RawMessage(`["go"]`),
			ArticleJSON: json.RawMessage(`{"body":"hello","isStaged":true,"stagedNote":"secret-note","isArchived":false}`),
		},
		{
			Slug:        "live-featured",
			Title:       "Live Featured",
			Status:      "published",
			Featured:    true,
			PublishedAt: &once,
			UpdatedAt:   once,
			TagsJSON:    json.RawMessage(`["algo"]`),
			ArticleJSON: json.RawMessage(`{"body":"world","stagedNote":"strip-me"}`),
		},
		{
			Slug:        "pulled-once-live",
			Title:       "Pulled",
			Status:      "review",
			PublishedAt: &once,
			ArticleJSON: json.RawMessage(`{"draftSecret":"never-load"}`),
		},
		{
			Slug:        "your-mind-is-a-map",
			Title:       "Bundled Unpublished",
			Status:      "unpublished",
			ArticleJSON: json.RawMessage(`{"draftSecret":"never-load"}`),
		},
		{
			Slug:        "private-unreleased-draft",
			Title:       "Private Draft",
			Status:      "review",
			ArticleJSON: json.RawMessage(`{"draftSecret":"never-load"}`),
		},
	}

	var fullListLoads, publicFocusedLoads atomic.Int32
	h := &Handler{
		auth: bookAuth{profile: &identitykit.Profile{ID: "admin-1", AdminRole: "owner"}},
		dbHooks: &studioDBHooks{
			loadArticles: func(context.Context) ([]*StudioArticleRecord, error) {
				fullListLoads.Add(1)
				return fixtures, nil
			},
			loadArticleSlugs: func(context.Context) (map[string]bool, error) {
				out := make(map[string]bool, len(fixtures))
				for _, f := range fixtures {
					out[f.Slug] = true
				}
				return out, nil
			},
			loadArticleDeleted: func(context.Context) (map[string]bool, error) {
				return map[string]bool{}, nil
			},
			buildSeedArticles: func() []*StudioArticleRecord { return nil },
			loadPublicArticles: func(context.Context) ([]publicStudioArticle, map[string]string, error) {
				publicFocusedLoads.Add(1)
				// Simulate what loadPublicArticlesFromDB scans from publicArticlesSelectSQL:
				// draft rows carry only '{}'::jsonb, never draft bodies.
				var publishedRecs []*StudioArticleRecord
				statusBySlug := make(map[string]string)
				for _, src := range fixtures {
					rec := &StudioArticleRecord{
						Slug:        src.Slug,
						Status:      src.Status,
						PublishedAt: src.PublishedAt,
						UpdatedAt:   src.UpdatedAt,
					}
					if src.Status == "published" {
						rec.Title = src.Title
						rec.Featured = src.Featured
						rec.TagsJSON = cloneRawMessage(src.TagsJSON)
						rec.ArticleJSON = cloneRawMessage(src.ArticleJSON)
					} else {
						rec.TagsJSON = json.RawMessage(`[]`)
						rec.ArticleJSON = json.RawMessage(`{}`)
					}
					if studioStatusIsPublic(rec) {
						statusBySlug[rec.Slug] = rec.Status
					}
					if rec.Status == "published" {
						hydrateArticleJSONStaged(rec)
						publishedRecs = append(publishedRecs, rec)
					}
				}
				sortStudioArticles(publishedRecs)
				out := make([]publicStudioArticle, len(publishedRecs))
				for i, r := range publishedRecs {
					out[i] = publicStudioArticleOf(r)
				}
				return out, statusBySlug, nil
			},
		},
	}

	mux := http.NewServeMux()
	h.registerYouTubeStudioDBRoutes(mux)

	rec := studioDo(t, mux, http.MethodGet, "/api/articles/published", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if fullListLoads.Load() != 0 || publicFocusedLoads.Load() != 1 {
		t.Fatalf("expected focused public query (1) and zero full loadArticlesFromDB calls, got public=%d full=%d",
			publicFocusedLoads.Load(), fullListLoads.Load())
	}
	if strings.Contains(rec.Body.String(), "secret-note") ||
		strings.Contains(rec.Body.String(), "strip-me") ||
		strings.Contains(rec.Body.String(), "never-load") ||
		strings.Contains(rec.Body.String(), "private-unreleased-draft") {
		t.Fatalf("studio-only keys or draft data leaked into /api/articles/published: %s", rec.Body.String())
	}
	var resp struct {
		Articles     []publicStudioArticle `json:"articles"`
		StatusBySlug map[string]string     `json:"statusBySlug"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatal(err)
	}
	if len(resp.Articles) != 2 || resp.Articles[0].Slug != "live-staged" || resp.Articles[1].Slug != "live-featured" {
		t.Fatalf("unexpected published article order/list: %+v", resp.Articles)
	}
	wantStatus := map[string]string{
		"live-staged":        "published",
		"live-featured":      "published",
		"pulled-once-live":   "review",
		"your-mind-is-a-map": "unpublished",
	}
	if len(resp.StatusBySlug) != len(wantStatus) {
		t.Fatalf("statusBySlug = %v, want %v", resp.StatusBySlug, wantStatus)
	}
	for k, v := range wantStatus {
		if resp.StatusBySlug[k] != v {
			t.Fatalf("statusBySlug[%q] = %q, want %q", k, resp.StatusBySlug[k], v)
		}
	}
}
