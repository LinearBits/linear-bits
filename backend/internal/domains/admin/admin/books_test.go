package admin

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type bookAuth struct {
	profile       *identitykit.Profile
	code          int
	impersonating bool
}

func (a bookAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return a.profile, a.code, "session unavailable"
}
func (bookAuth) StartImpersonation(context.Context, string) error { return nil }
func (a bookAuth) IsImpersonating(context.Context) bool           { return a.impersonating }

func bookMux(t *testing.T, auth bookAuth) *http.ServeMux {
	t.Helper()
	h := NewHandler(closedTestDB(), nil, nil, nil, auth)
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

func TestProblemMemoryRoomsBookAccess(t *testing.T) {
	const content = "%PDF-1.7\nprivate book content\n"
	file := filepath.Join(t.TempDir(), "book.pdf")
	if err := os.WriteFile(file, []byte(content), 0600); err != nil {
		t.Fatal(err)
	}
	t.Setenv("PROBLEM_MEMORY_ROOMS_PDF", file)
	for _, tt := range []struct {
		name   string
		auth   bookAuth
		status int
	}{
		{"signed out", bookAuth{}, 401},
		{"guest", bookAuth{profile: &identitykit.Profile{IsAnonymous: true, IsAdmin: true}}, 401},
		{"learner", bookAuth{profile: &identitykit.Profile{}}, 403},
		{"support", bookAuth{profile: &identitykit.Profile{AdminRole: "support"}}, 403},
		{"editor", bookAuth{profile: &identitykit.Profile{AdminRole: "editor"}}, 403},
		{"ungranted admin", bookAuth{profile: &identitykit.Profile{AdminRole: "admin"}}, 403},
		{"other module admin", bookAuth{profile: &identitykit.Profile{AdminRole: "admin", AdminModules: map[string]string{"users": "manage"}}}, 403},
		{"content admin", bookAuth{profile: &identitykit.Profile{AdminRole: "admin", AdminModules: map[string]string{"content": "view"}}}, 200},
		{"owner", bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}}, 200},
		{"legacy admin", bookAuth{profile: &identitykit.Profile{IsAdmin: true}}, 403},
		{"expired owner session", bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}, code: 401}, 401},
		{"suspended owner", bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}, code: 403}, 403},
		{"impersonating owner", bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}, impersonating: true}, 403},
	} {
		t.Run(tt.name, func(t *testing.T) {
			for _, method := range []string{http.MethodGet, http.MethodHead} {
				request := httptest.NewRequest(method, "/api/admin/books/problem-memory-rooms.pdf?admin=true", nil)
				request.Header.Set("X-Admin-Role", "owner")
				response := httptest.NewRecorder()
				response.Header().Set("Vary", "Origin")
				bookMux(t, tt.auth).ServeHTTP(response, request)
				if response.Code != tt.status {
					t.Fatalf("%s status=%d want=%d", method, response.Code, tt.status)
				}
				if response.Header().Get("Cache-Control") != "private, no-store" {
					t.Fatal("private response must never be cached")
				}
				vary := strings.Join(response.Header().Values("Vary"), ",")
				if !strings.Contains(vary, "Origin") || !strings.Contains(vary, "Cookie") {
					t.Fatal("private download must preserve CORS and session cache variance")
				}
				if response.Header().Get("X-Robots-Tag") != "noindex, nofollow, noarchive" {
					t.Fatal("private response must not be indexed")
				}
				if tt.status != 200 {
					if strings.Contains(response.Body.String(), "private book content") {
						t.Fatal("book leaked to unauthorized reader")
					}
					continue
				}
				if response.Header().Get("Content-Type") != "application/pdf" {
					t.Fatal("expected PDF")
				}
				if !strings.Contains(response.Header().Get("Content-Disposition"), "attachment;") {
					t.Fatal("expected authenticated attachment")
				}
				if method == http.MethodGet && response.Body.String() != content {
					t.Fatal("download is incomplete")
				}
				if method == http.MethodHead && response.Body.Len() != 0 {
					t.Fatal("HEAD returned content")
				}
			}
		})
	}
}

func TestProblemMemoryRoomsBookRangeReauthorizes(t *testing.T) {
	file := filepath.Join(t.TempDir(), "book.pdf")
	if err := os.WriteFile(file, []byte("%PDF-1.7\nprivate book\n"), 0600); err != nil {
		t.Fatal(err)
	}
	t.Setenv("PROBLEM_MEMORY_ROOMS_PDF", file)
	for _, owner := range []bool{true, false} {
		auth := bookAuth{}
		if owner {
			auth.profile = &identitykit.Profile{AdminRole: "owner"}
		}
		request := httptest.NewRequest(http.MethodGet, "/api/admin/books/problem-memory-rooms.pdf", nil)
		request.Header.Set("Range", "bytes=0-4")
		response := httptest.NewRecorder()
		bookMux(t, auth).ServeHTTP(response, request)
		if owner {
			if response.Code != 206 || response.Body.String() != "%PDF-" {
				t.Fatalf("range failed: %d %q", response.Code, response.Body.String())
			}
		} else if response.Code != 401 || strings.Contains(response.Body.String(), "%PDF-") {
			t.Fatal("range bypassed authorization")
		}
	}
	request := httptest.NewRequest(http.MethodGet, "/api/admin/books/problem-memory-rooms.pdf", nil)
	request.Header.Set("If-Modified-Since", "Wed, 01 Jan 2031 00:00:00 GMT")
	response := httptest.NewRecorder()
	bookMux(t, bookAuth{}).ServeHTTP(response, request)
	if response.Code != 401 {
		t.Fatal("conditional request bypassed authorization")
	}
}

func TestProblemMemoryRoomsBookUnavailable(t *testing.T) {
	file := filepath.Join(t.TempDir(), "book.pdf")
	t.Setenv("PROBLEM_MEMORY_ROOMS_PDF", file)
	for _, data := range []string{"", "not a PDF"} {
		if data != "" {
			if err := os.WriteFile(file, []byte(data), 0600); err != nil {
				t.Fatal(err)
			}
		}
		response := httptest.NewRecorder()
		bookMux(t, bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}}).ServeHTTP(response, httptest.NewRequest("GET", "/api/admin/books/problem-memory-rooms.pdf", nil))
		if response.Code != 503 || strings.Contains(response.Body.String(), file) {
			t.Fatal("unavailable artifact must fail closed without a filesystem path")
		}
	}
	for _, path := range []string{"/downloads/problem-memory-rooms.pdf", "/private/books/problem-memory-rooms.pdf", "/private/books/problem-memory-rooms.pdf.gz"} {
		response := httptest.NewRecorder()
		bookMux(t, bookAuth{}).ServeHTTP(response, httptest.NewRequest("GET", path, nil))
		if response.Code != 404 {
			t.Fatalf("unexpected public alias: %s", path)
		}
	}
}
