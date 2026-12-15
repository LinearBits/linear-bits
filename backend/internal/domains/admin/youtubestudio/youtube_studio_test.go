package youtubestudio

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5/pgxpool"
)

func youtubeStudioFixture(t *testing.T) string {
	t.Helper()
	root := t.TempDir()
	files := map[string]string{
		"index.html":                                "<!doctype html><title>Studio</title>",
		"css/main.css":                              "body{}",
		"js/app.js":                                 "console.log(1)",
		"js/data/problems/two-sum-hash-map.js":      "({\n  id: \"pe-two-sum-hash-map\",\n  order: 1,\n  title: \"Two Sum in Java: \\\"One\\\" Pass\",\n})",
		"js/data/problems/three-sum.js":             "({\n  id: \"pe-three-sum\",\n  order: 3,\n  title: \"3Sum\",\n})",
		"js/data/problems/draft.js":                 "({ title: 'no fields at line start' })",
		"assets/problems/three-sum/01-overview.jpg": "\xff\xd8\xff",
		"assets/problems/three-sum/02-brief.jpg":    "\xff\xd8\xff",
		"assets/problems/three-sum/manifest.json":   "{}",
		"data/source_docs/story.md":                 "# story",
		"README.md":                                 "# readme",
		"bin/InvisiblePrompter":                     "\x7fELF",
		"scripts/capture-problem-shots.mjs":         "secret tooling",
		"native/main.swift":                         "import Cocoa",
		"assets/problems/.hidden.jpg":               "\xff\xd8\xff",
	}
	for name, body := range files {
		path := filepath.Join(root, filepath.FromSlash(name))
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, []byte(body), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	return root
}

func TestYouTubeStudioAccess(t *testing.T) {
	t.Setenv("YOUTUBE_STUDIO_ROOT", youtubeStudioFixture(t))
	for _, tt := range []struct {
		name   string
		auth   bookAuth
		status int
	}{
		{"signed out", bookAuth{}, 401},
		{"guest", bookAuth{profile: &identitykit.Profile{IsAnonymous: true, AdminRole: "owner"}}, 401},
		{"learner", bookAuth{profile: &identitykit.Profile{}}, 403},
		{"support", bookAuth{profile: &identitykit.Profile{AdminRole: "support"}}, 403},
		{"editor", bookAuth{profile: &identitykit.Profile{AdminRole: "editor"}}, 403},
		// Not a grantable module: a stale grid key does not lift a legacy role.
		{"support with a stale youtube key", bookAuth{profile: &identitykit.Profile{AdminRole: "support", AdminModules: map[string]string{"youtube": "manage"}}}, 403},
		// The studio bundle carries the channel transcripts: platform owner only.
		{"admin with no grants", bookAuth{profile: &identitykit.Profile{AdminRole: "admin"}}, 403},
		{"content admin", bookAuth{profile: &identitykit.Profile{AdminRole: "admin", AdminModules: map[string]string{"content": "manage"}}}, 403},
		{"legacy admin flag", bookAuth{profile: &identitykit.Profile{IsAdmin: true}}, 403},
		{"platform admin", bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}}, 200},
		{"expired session", bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}, code: 401}, 401},
		{"impersonating owner", bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}, impersonating: true}, 403},
		{"impersonating admin", bookAuth{profile: &identitykit.Profile{AdminRole: "admin"}, impersonating: true}, 403},
	} {
		t.Run(tt.name, func(t *testing.T) {
			for _, target := range []string{"/api/admin/youtube/studio/", "/api/admin/youtube/studio/js/app.js", "/api/admin/youtube/summary", "/api/admin/youtube/library"} {
				response := httptest.NewRecorder()
				bookMux(t, tt.auth).ServeHTTP(response, httptest.NewRequest(http.MethodGet, target, nil))
				if response.Code != tt.status {
					t.Fatalf("%s status=%d want=%d body=%s", target, response.Code, tt.status, response.Body.String())
				}
				if !strings.Contains(strings.Join(response.Header().Values("Vary"), ","), "Cookie") {
					t.Fatalf("%s must vary on the session cookie", target)
				}
				if response.Header().Get("X-Robots-Tag") != "noindex, nofollow, noarchive" {
					t.Fatalf("%s must not be indexed", target)
				}
				if tt.status != 200 && strings.Contains(response.Body.String(), "<title>Studio</title>") {
					t.Fatalf("%s leaked the studio to %s", target, tt.name)
				}
			}
		})
	}
}

func TestYouTubeStudioServesOnlyTheBrowserApp(t *testing.T) {
	t.Setenv("YOUTUBE_STUDIO_ROOT", youtubeStudioFixture(t))
	t.Setenv("ALLOWED_ORIGINS", "https://linearbits.com, https://staging.linearbits.com")
	owner := bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}}
	for _, tt := range []struct {
		path        string
		status      int
		contentType string
	}{
		{"", 200, "text/html; charset=utf-8"},
		{"index.html", 200, "text/html; charset=utf-8"},
		{"css/main.css", 200, "text/css; charset=utf-8"},
		{"js/app.js", 200, "text/javascript; charset=utf-8"},
		{"js/data/problems/three-sum.js", 200, "text/javascript; charset=utf-8"},
		{"assets/problems/three-sum/01-overview.jpg", 200, "image/jpeg"},
		{"data/source_docs/story.md", 200, "text/markdown; charset=utf-8"},
		{"assets/problems/three-sum/manifest.json", 404, ""},
		{"README.md", 404, ""},
		{"bin/InvisiblePrompter", 404, ""},
		{"scripts/capture-problem-shots.mjs", 404, ""},
		{"native/main.swift", 404, ""},
		{"assets/problems/.hidden.jpg", 404, ""},
		{"js/missing.js", 404, ""},
		// ServeMux cleans dot segments with a redirect before any handler runs,
		// so traversal never reaches the file system.
		{"../youtube_studio.go", http.StatusTemporaryRedirect, ""},
		{"js/../../secret.js", http.StatusTemporaryRedirect, ""},
	} {
		t.Run(tt.path, func(t *testing.T) {
			response := httptest.NewRecorder()
			bookMux(t, owner).ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/api/admin/youtube/studio/"+tt.path, nil))
			if response.Code != tt.status {
				t.Fatalf("status=%d want=%d", response.Code, tt.status)
			}
			if tt.status != 200 {
				if loc := response.Header().Get("Location"); loc != "" && strings.HasPrefix(loc, "/api/admin/youtube/studio/") && strings.Contains(loc, "..") {
					t.Fatalf("redirect kept a dot segment: %q", loc)
				}
				return
			}
			if got := response.Header().Get("Content-Type"); got != tt.contentType {
				t.Fatalf("content-type=%q want=%q", got, tt.contentType)
			}
			csp := response.Header().Get("Content-Security-Policy")
			for _, want := range []string{"frame-ancestors 'self' https://linearbits.com https://staging.linearbits.com", "object-src 'none'", "default-src 'self'"} {
				if !strings.Contains(csp, want) {
					t.Fatalf("CSP %q lacks %q", csp, want)
				}
			}
			if response.Header().Get("X-Frame-Options") != "" {
				t.Fatal("frame-ancestors replaces the global DENY so the console can embed the studio")
			}
		})
	}
}

func TestYouTubeStudioRedirectsToTheTrailingSlash(t *testing.T) {
	t.Setenv("YOUTUBE_STUDIO_ROOT", youtubeStudioFixture(t))
	response := httptest.NewRecorder()
	bookMux(t, bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}}).
		ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/api/admin/youtube/studio?mode=notch&id=pe-three-sum", nil))
	if response.Code != http.StatusMovedPermanently || response.Header().Get("Location") != "/api/admin/youtube/studio/?mode=notch&id=pe-three-sum" {
		t.Fatalf("status=%d location=%q", response.Code, response.Header().Get("Location"))
	}
	signedOut := httptest.NewRecorder()
	bookMux(t, bookAuth{}).ServeHTTP(signedOut, httptest.NewRequest(http.MethodGet, "/api/admin/youtube/studio", nil))
	if signedOut.Code != http.StatusUnauthorized {
		t.Fatalf("the redirect must not reveal the route to a signed-out visitor: %d", signedOut.Code)
	}
}

func TestYouTubeStudioSummary(t *testing.T) {
	owner := bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}}
	read := func(t *testing.T) youtubeStudioSummary {
		t.Helper()
		response := httptest.NewRecorder()
		bookMux(t, owner).ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/api/admin/youtube/summary", nil))
		if response.Code != 200 {
			t.Fatalf("status=%d", response.Code)
		}
		if response.Header().Get("Cache-Control") != "private, no-store" {
			t.Fatal("summary must not be cached")
		}
		var out youtubeStudioSummary
		if err := json.Unmarshal(response.Body.Bytes(), &out); err != nil {
			t.Fatal(err)
		}
		return out
	}
	t.Run("deployed", func(t *testing.T) {
		t.Setenv("YOUTUBE_STUDIO_ROOT", youtubeStudioFixture(t))
		got := read(t)
		if !got.Available || got.ProblemExplanations != 3 || got.Screenshots != 3 || got.UpdatedAt == nil {
			t.Fatalf("summary=%+v", got)
		}
		want := []youtubeStudioEpisode{
			{Slug: "two-sum-hash-map", ID: "pe-two-sum-hash-map", Order: 1, Title: `Two Sum in Java: "One" Pass`},
			{Slug: "three-sum", ID: "pe-three-sum", Order: 3, Title: "3Sum"},
			{Slug: "draft", ID: "pe-draft"},
		}
		if len(got.Episodes) != len(want) {
			t.Fatalf("episodes=%+v", got.Episodes)
		}
		for i := range want {
			if got.Episodes[i] != want[i] {
				t.Fatalf("episode %d = %+v, want %+v (series order, not file name)", i, got.Episodes[i], want[i])
			}
		}
	})
	t.Run("not deployed", func(t *testing.T) {
		t.Setenv("YOUTUBE_STUDIO_ROOT", filepath.Join(t.TempDir(), "missing"))
		got := read(t)
		if got.Available || got.Episodes == nil {
			t.Fatalf("summary=%+v", got)
		}
		response := httptest.NewRecorder()
		bookMux(t, owner).ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/api/admin/youtube/studio/", nil))
		if response.Code != http.StatusServiceUnavailable {
			t.Fatalf("missing studio status=%d", response.Code)
		}
	})
}

func TestYouTubeStudioShipsWithTheAPI(t *testing.T) {
	root := findPrivateStudioRoot()
	if _, err := os.Stat(filepath.Join(root, "index.html")); os.IsNotExist(err) {
		root = filepath.Join(t.TempDir(), "youtube-studio")
		for _, sub := range []string{"js", "css"} {
			if err := os.MkdirAll(filepath.Join(root, sub), 0o755); err != nil {
				t.Fatal(err)
			}
		}
		if err := os.WriteFile(filepath.Join(root, "index.html"), []byte("<!doctype html><title>Studio</title>\n"), 0o644); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(root, "js", "app.js"), []byte("// app\n"), 0o644); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(root, "js", "teleprompter.js"), []byte("// prompter\n"), 0o644); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(root, "css", "main.css"), []byte("body{}\n"), 0o644); err != nil {
			t.Fatal(err)
		}
		prob := filepath.Join(root, "js", "data", "problems", "two-sum-hash-map.js")
		if err := os.MkdirAll(filepath.Dir(prob), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(prob, []byte("window.__EPISODE = {\n  order: 1,\n  id: \"pe-two-sum-hash-map\",\n  slug: \"two-sum-hash-map\",\n  title: \"Two Sum\",\n};\n"), 0o644); err != nil {
			t.Fatal(err)
		}
		for _, excluded := range []string{"bin", "native", "scripts", "transcripts"} {
			if err := os.MkdirAll(filepath.Join(root, excluded), 0o755); err != nil {
				t.Fatal(err)
			}
			if err := os.WriteFile(filepath.Join(root, excluded, "private.txt"), []byte("ignored\n"), 0o644); err != nil {
				t.Fatal(err)
			}
		}
	}
	// The shipped episodes must parse into series order with ids and titles.
	problems, _ := filepath.Glob(filepath.Join(root, "js", "data", "problems", "*.js"))
	orders := map[int]string{}
	for _, file := range problems {
		ep := readYouTubeEpisode(file)
		if ep.Order == 0 || ep.Title == "" || !strings.HasPrefix(ep.ID, "pe-") {
			t.Fatalf("%s did not parse: %+v", file, ep)
		}
		if other, dup := orders[ep.Order]; dup {
			t.Fatalf("%s and %s share episode order %d", ep.Slug, other, ep.Order)
		}
		orders[ep.Order] = ep.Slug
	}
	dockerfile, err := os.ReadFile(filepath.Join("..", "..", "..", "..", "..", "Dockerfile"))
	if err != nil {
		t.Fatal(err)
	}
	for _, step := range []string{
		"sh scripts/stage-runtime-private.sh private /out/private",
		"/out/private/ ./private/",
	} {
		if !strings.Contains(string(dockerfile), step) {
			t.Fatalf("Dockerfile is missing private runtime staging step %q", step)
		}
	}
	stage := func(t *testing.T, source string) string {
		t.Helper()
		out := t.TempDir()
		command := exec.Command("sh", "../../../../scripts/stage-runtime-private.sh", source, out)
		if output, err := command.CombinedOutput(); err != nil {
			t.Fatalf("stage private runtime inputs: %v\n%s", err, output)
		}
		return filepath.Join(out, "youtube-studio")
	}
	t.Run("studio files", func(t *testing.T) {
		out := stage(t, filepath.Dir(root))
		for _, file := range []string{"index.html", "js/app.js", "js/teleprompter.js", "js/data/problems/two-sum-hash-map.js", "css/main.css"} {
			if _, err := os.Stat(filepath.Join(out, filepath.FromSlash(file))); err != nil {
				t.Errorf("staged %s: %v", file, err)
			}
		}
		for _, file := range []string{"assets", "data/editorial-scripts.json", "data/source_docs"} {
			_, sourceErr := os.Stat(filepath.Join(root, filepath.FromSlash(file)))
			_, stagedErr := os.Stat(filepath.Join(out, filepath.FromSlash(file)))
			if (sourceErr == nil && stagedErr != nil) || (os.IsNotExist(sourceErr) && !os.IsNotExist(stagedErr)) {
				t.Errorf("staged optional %s: source %v, output %v", file, sourceErr, stagedErr)
			}
		}
		for _, dir := range []string{"bin", "native", "scripts", "transcripts"} {
			if _, err := os.Stat(filepath.Join(out, dir)); !os.IsNotExist(err) {
				t.Errorf("authoring directory %s in runtime: %v", dir, err)
			}
		}
	})
	t.Run("absent inputs", func(t *testing.T) {
		out := stage(t, t.TempDir())
		if _, err := os.Stat(filepath.Join(out, "index.html")); !os.IsNotExist(err) {
			t.Fatalf("unexpected studio index: %v", err)
		}
	})
}

func TestStudioAIModelForKeepsOpenAINamesOffOtherProviders(t *testing.T) {
	openAI := []string{"gpt-4o", "gpt-4o-mini", "o3-mini"}
	cases := []struct {
		provider, chosen, stored, want string
	}{
		{"openai", "gpt-4o-mini", "", "gpt-4o-mini"},
		{"anthropic", "gpt-4o", "claude-sonnet-4-6", "claude-sonnet-4-6"},
		{"anthropic", "gpt-4o", "", ""},
		{"gemini", "gemini-3.5-flash", "gemini-3.5-pro", "gemini-3.5-flash"},
	}
	for _, c := range cases {
		if got := studioAIModelFor(c.provider, c.chosen, c.stored, openAI); got != c.want {
			t.Fatalf("studioAIModelFor(%q, %q, %q) = %q, want %q", c.provider, c.chosen, c.stored, got, c.want)
		}
	}
}

// A studio settings write that does not reach the database must fail loudly.
// It used to land only in process memory and answer 200, so the next read
// from the database showed the old row.
func TestYouTubeStudioSettingsSaveReportsADatabaseFailure(t *testing.T) {
	pool, err := pgxpool.New(context.Background(), "postgres://studio@127.0.0.1:1/none?sslmode=disable&connect_timeout=1")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	const profileID = "studio-settings-save-failure"
	t.Cleanup(func() {
		globalYouTubeMemStore.mu.Lock()
		delete(globalYouTubeMemStore.preferences, profileID)
		globalYouTubeMemStore.mu.Unlock()
		globalYouTubeAIConfig.mu.Lock()
		delete(globalYouTubeAIConfig.byProfile, profileID)
		globalYouTubeAIConfig.mu.Unlock()
	})
	h := &Handler{db: database.NewDB(pool), auth: bookAuth{profile: &identitykit.Profile{ID: profileID, AdminRole: "owner"}}}

	rec := httptest.NewRecorder()
	h.handleYouTubeStudioPutPreferences(rec, httptest.NewRequest(http.MethodPut,
		"/api/admin/youtube/preferences", strings.NewReader(`{"aiModel":"o3-mini"}`)))
	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("preferences status = %d, want 500; body = %s", rec.Code, rec.Body.String())
	}
	globalYouTubeMemStore.mu.RLock()
	_, parked := globalYouTubeMemStore.preferences[profileID]
	globalYouTubeMemStore.mu.RUnlock()
	if parked {
		t.Fatal("a failed preferences write was parked in process memory")
	}

	rec = httptest.NewRecorder()
	h.handleYouTubeStudioAIConfig(rec, httptest.NewRequest(http.MethodPost,
		"/api/admin/youtube/ai/config", strings.NewReader(`{"apiKey":"sk-not-saved","model":"o3-mini"}`)))
	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("AI config status = %d, want 500; body = %s", rec.Code, rec.Body.String())
	}
	globalYouTubeAIConfig.mu.RLock()
	scoped := globalYouTubeAIConfig.byProfile[profileID]
	globalYouTubeAIConfig.mu.RUnlock()
	if scoped.apiKey != "" || scoped.model != "" {
		t.Fatalf("a failed AI config write still changed the session: %+v", scoped)
	}
}
