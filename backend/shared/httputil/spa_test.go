package httputil

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestNewSPAHandlerReturnsNilWhenMissing(t *testing.T) {
	if h := NewSPAHandler(""); h != nil {
		t.Fatal("expected nil handler for empty distDir")
	}
	if h := NewSPAHandler(t.TempDir()); h != nil {
		t.Fatal("expected nil handler when index.html is absent")
	}
}

func TestNewSPAHandlerServesAssetsAndClientRoutes(t *testing.T) {
	dir := t.TempDir()
	if err := os.MkdirAll(filepath.Join(dir, "assets"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "index.html"), []byte("<!doctype html><html><body>SPA</body></html>"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "assets", "app-abc123.js"), []byte("console.log('ok');"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "sw.js"), []byte("// sw"), 0o644); err != nil {
		t.Fatal(err)
	}

	h := NewSPAHandler(dir)
	if h == nil {
		t.Fatal("expected non-nil SPA handler")
	}

	t.Run("client route falls back to index.html", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/learn/problems/two-sum", nil)
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "SPA") {
			t.Fatalf("got status=%d body=%q", rec.Code, rec.Body.String())
		}
		if got := rec.Header().Get("Cache-Control"); got != "no-cache" {
			t.Fatalf("Cache-Control = %q, want no-cache", got)
		}
	})

	t.Run("hashed asset gets immutable cache", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/assets/app-abc123.js", nil)
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "console.log") {
			t.Fatalf("got status=%d body=%q", rec.Code, rec.Body.String())
		}
		if got := rec.Header().Get("Cache-Control"); !strings.Contains(got, "immutable") {
			t.Fatalf("Cache-Control = %q, want immutable", got)
		}
	})

	t.Run("service worker is not cached forever", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/sw.js", nil)
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK || rec.Header().Get("Cache-Control") != "no-cache" {
			t.Fatalf("got status=%d cc=%q", rec.Code, rec.Header().Get("Cache-Control"))
		}
	})

	t.Run("missing file extension returns 404 instead of index.html", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/assets/missing.js", nil)
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		if rec.Code != http.StatusNotFound {
			t.Fatalf("got status=%d, want 404", rec.Code)
		}
	})

	t.Run("reserved api prefixes and traversal return 404", func(t *testing.T) {
		for _, target := range []string{"/api/unknown", "/api", "/internal/v1/x", "/learn/../api/x", "/readyz"} {
			req := httptest.NewRequest(http.MethodGet, target, nil)
			rec := httptest.NewRecorder()
			h.ServeHTTP(rec, req)
			if rec.Code != http.StatusNotFound {
				t.Fatalf("%s got status=%d, want 404", target, rec.Code)
			}
		}
	})

	t.Run("POST returns 404", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodPost, "/learn", nil)
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		if rec.Code != http.StatusNotFound {
			t.Fatalf("POST got status=%d, want 404", rec.Code)
		}
	})
}
