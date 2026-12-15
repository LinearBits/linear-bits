package youtubestudio

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type writeRoute struct {
	pattern       string
	adminTierOnly bool
	body          string
}

var youtubeWriteRoutes = []writeRoute{
	{pattern: "POST /api/admin/youtube/scripts", body: `{}`},
	{pattern: "PUT /api/admin/youtube/scripts/{id}", body: `{}`},
	{pattern: "DELETE /api/admin/youtube/scripts/{id}"},
	{pattern: "POST /api/admin/youtube/scripts/{id}/versions", body: `{}`},
	{pattern: "PUT /api/admin/youtube/scripts/{id}/tags", body: `{}`},
	{pattern: "POST /api/admin/youtube/scripts/{id}/bookmarks", body: `{}`},
	{pattern: "DELETE /api/admin/youtube/scripts/{id}/bookmarks/{bookmarkId}"},
	{pattern: "PUT /api/admin/youtube/articles/{slug}", adminTierOnly: true, body: `{}`},
	{pattern: "PATCH /api/admin/youtube/articles/{slug}/status", adminTierOnly: true, body: `{}`},
	{pattern: "DELETE /api/admin/youtube/articles/{slug}", adminTierOnly: true},
	{pattern: "PUT /api/admin/youtube/preferences", adminTierOnly: true, body: `{}`},
	{pattern: "POST /api/admin/youtube/resources/seed", adminTierOnly: true, body: `{}`},
	{pattern: "POST /api/admin/youtube/resources", adminTierOnly: true, body: `{}`},
	{pattern: "PUT /api/admin/youtube/resources/{id}", adminTierOnly: true, body: `{}`},
	{pattern: "DELETE /api/admin/youtube/resources/{id}", adminTierOnly: true},
	{pattern: "POST /api/admin/youtube/ai/config", adminTierOnly: true, body: `{}`},
	{pattern: "POST /api/admin/youtube/ai/generate", adminTierOnly: true, body: `{}`},
}

var studioPlaceholder = regexp.MustCompile(`\{(\w+)\}`)

func studioRouteSample(pattern string) (string, string) {
	method, path, _ := strings.Cut(pattern, " ")
	path = studioPlaceholder.ReplaceAllString(path, "sample")
	return method, path
}

func probeStudioRoute(mux *http.ServeMux, route writeRoute) (code int, panicked any) {
	defer func() {
		if r := recover(); r != nil {
			code, panicked = 0, r
		}
	}()
	method, path := studioRouteSample(route.pattern)
	body := route.body
	if body == "" {
		body = `{}`
	}
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec.Code, nil
}

func TestEveryMutatingYouTubeRouteIsInTheGrantMatrix(t *testing.T) {
	files, err := filepath.Glob("*.go")
	if err != nil {
		t.Fatal(err)
	}
	re := regexp.MustCompile(`HandleFunc\("((?:POST|PUT|PATCH|DELETE) /api/admin/[^"]+)"`)
	registered := map[string]bool{}
	for _, name := range files {
		if strings.HasSuffix(name, "_test.go") {
			continue
		}
		src, err := os.ReadFile(name)
		if err != nil {
			t.Fatal(err)
		}
		for _, m := range re.FindAllSubmatch(src, -1) {
			registered[string(m[1])] = true
		}
	}
	declared := map[string]bool{}
	for _, r := range youtubeWriteRoutes {
		declared[r.pattern] = true
	}
	var missing, stale []string
	for p := range registered {
		if !declared[p] {
			missing = append(missing, p)
		}
	}
	for p := range declared {
		if !registered[p] {
			stale = append(stale, p)
		}
	}
	sort.Strings(missing)
	sort.Strings(stale)
	if len(missing) > 0 || len(stale) > 0 {
		t.Fatalf("missing=%v stale=%v", missing, stale)
	}
}

func TestYouTubeRoutesRefuseLegacyAndUngrantedRolesAppropriately(t *testing.T) {
	for _, role := range []string{identitykit.RoleSupport, identitykit.RoleEditor} {
		mux := bookMux(t, bookAuth{profile: &identitykit.Profile{
			ID: "00000000-0000-0000-0000-000000000001", AdminRole: role,
		}})
		for _, route := range youtubeWriteRoutes {
			if code, panicked := probeStudioRoute(mux, route); code != http.StatusForbidden {
				t.Errorf("%s as %s = %d (panicked=%v), want 403", route.pattern, role, code, panicked)
			}
		}
	}
	adminMux := bookMux(t, bookAuth{profile: &identitykit.Profile{
		ID: "00000000-0000-0000-0000-000000000001", AdminRole: identitykit.RoleAdmin,
	}})
	for _, route := range youtubeWriteRoutes {
		code, panicked := probeStudioRoute(adminMux, route)
		if route.adminTierOnly && panicked == nil && code == http.StatusForbidden {
			t.Errorf("%s as ungranted admin = 403, want handler reachable", route.pattern)
		}
		if !route.adminTierOnly && code != http.StatusForbidden {
			t.Errorf("%s as non-owner admin = %d (panicked=%v), want 403", route.pattern, code, panicked)
		}
	}
}
