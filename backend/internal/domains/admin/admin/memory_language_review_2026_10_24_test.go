package admin

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestMemoryLanguageReviewIsAdminOnly(t *testing.T) {
	root := t.TempDir()
	if err := os.MkdirAll(filepath.Join(root, "docs"), 0700); err != nil {
		t.Fatal(err)
	}
	const source = "# private authoring rule\n"
	if err := os.WriteFile(filepath.Join(root, "docs", "rule-2026-10-24.md"), []byte(source), 0600); err != nil {
		t.Fatal(err)
	}
	t.Setenv("MEMORY_LANGUAGE_REVIEW_ROOT", root)
	for _, tt := range []struct {
		name   string
		auth   bookAuth
		status int
	}{
		{"signed out", bookAuth{}, 401},
		{"learner", bookAuth{profile: &identitykit.Profile{}}, 403},
		{"editor", bookAuth{profile: &identitykit.Profile{AdminRole: "editor"}}, 403},
		{"ungranted admin", bookAuth{profile: &identitykit.Profile{AdminRole: "admin"}}, 403},
		{"content admin", bookAuth{profile: &identitykit.Profile{AdminRole: "admin", AdminModules: map[string]string{"content": "view"}}}, 200},
		{"owner", bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}}, 200},
		{"impersonating owner", bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}, impersonating: true}, 403},
	} {
		t.Run(tt.name, func(t *testing.T) {
			for _, method := range []string{http.MethodGet, http.MethodHead} {
				request := httptest.NewRequest(method, "/api/admin/memory-language/review-2026-10-24/docs/rule-2026-10-24.md", nil)
				response := httptest.NewRecorder()
				bookMux(t, tt.auth).ServeHTTP(response, request)
				if response.Code != tt.status {
					t.Fatalf("%s status=%d want=%d", method, response.Code, tt.status)
				}
				if response.Header().Get("Cache-Control") != "private, no-store" || response.Header().Get("X-Robots-Tag") != "noindex, nofollow, noarchive" || !strings.Contains(strings.Join(response.Header().Values("Vary"), ","), "Cookie") {
					t.Fatal("private headers missing")
				}
				if tt.status == 200 && method == http.MethodGet && response.Body.String() != source {
					t.Fatal("authorized response missing source")
				}
				if (tt.status != 200 || method == http.MethodHead) && strings.Contains(response.Body.String(), source) {
					t.Fatal("private source leaked")
				}
			}
		})
	}
}

func TestMemoryLanguageReviewRangeAndPathValidation(t *testing.T) {
	root := t.TempDir()
	if err := os.MkdirAll(filepath.Join(root, "assets"), 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "assets", "plate-2026-10-24.webp"), []byte("RIFFprivateWEBP"), 0600); err != nil {
		t.Fatal(err)
	}
	t.Setenv("MEMORY_LANGUAGE_REVIEW_ROOT", root)
	path := "/api/admin/memory-language/review-2026-10-24/assets/plate-2026-10-24.webp"
	request := httptest.NewRequest(http.MethodGet, path, nil)
	request.Header.Set("Range", "bytes=0-3")
	response := httptest.NewRecorder()
	bookMux(t, bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}}).ServeHTTP(response, request)
	if response.Code != http.StatusPartialContent || response.Body.String() != "RIFF" || response.Header().Get("Content-Type") != "image/webp" {
		t.Fatalf("authorized range: status=%d body=%q", response.Code, response.Body.String())
	}
	response = httptest.NewRecorder()
	bookMux(t, bookAuth{}).ServeHTTP(response, request)
	if response.Code != http.StatusUnauthorized || strings.Contains(response.Body.String(), "RIFF") {
		t.Fatal("range bypassed authorization")
	}
	for _, bad := range []string{
		"/api/admin/memory-language/review-2026-10-24/docs/.env",
		"/api/admin/memory-language/review-2026-10-24/assets/plate-2026-10-24.svg",
		"/api/admin/memory-language/review-2026-10-24/assets/%2e%2e",
	} {
		response = httptest.NewRecorder()
		bookMux(t, bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}}).ServeHTTP(response, httptest.NewRequest("GET", bad, nil))
		if response.Code == http.StatusOK || response.Code == http.StatusPartialContent {
			t.Fatalf("invalid item served: %s", bad)
		}
	}
}

func TestMemoryLanguagePhotoCatalogIsPrivate(t *testing.T) {
	root := t.TempDir()
	if err := os.MkdirAll(filepath.Join(root, "manifest"), 0700); err != nil {
		t.Fatal(err)
	}
	const source = `{"schemaVersion":1,"assets":[]}`
	if err := os.WriteFile(filepath.Join(root, "manifest", "photo-catalog.json"), []byte(source), 0600); err != nil {
		t.Fatal(err)
	}
	t.Setenv("MEMORY_LANGUAGE_REVIEW_ROOT", root)
	path := "/api/admin/memory-language/review-2026-10-24/manifest/photo-catalog.json"
	for _, tt := range []struct {
		auth   bookAuth
		status int
	}{
		{bookAuth{}, http.StatusUnauthorized},
		{bookAuth{profile: &identitykit.Profile{}}, http.StatusForbidden},
		{bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}}, http.StatusOK},
	} {
		response := httptest.NewRecorder()
		bookMux(t, tt.auth).ServeHTTP(response, httptest.NewRequest(http.MethodGet, path, nil))
		if response.Code != tt.status {
			t.Fatalf("status=%d want=%d", response.Code, tt.status)
		}
		if tt.status == http.StatusOK && (response.Body.String() != source || !strings.Contains(response.Header().Get("Content-Type"), "application/json")) {
			t.Fatal("owner cannot read photo catalog")
		}
		if tt.status != http.StatusOK && strings.Contains(response.Body.String(), "schemaVersion") {
			t.Fatal("photo catalog leaked")
		}
	}
}
