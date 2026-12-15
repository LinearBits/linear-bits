package content

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// A read that picks its cache policy before it fails must not hand the
// browser a failure it will replay for the policy's lifetime.
func TestNoStoreOnErrorOnlyTouchesFailures(t *testing.T) {
	for _, tc := range []struct {
		name   string
		preset string
		status int
		want   string
	}{
		{"success keeps the read policy", "private, max-age=60", http.StatusOK, "private, max-age=60"},
		{"unavailable is not replayed", "private, max-age=60", http.StatusServiceUnavailable, "no-store"},
		{"refusal is not replayed", "public, max-age=300", http.StatusNotFound, "no-store"},
		{"error with no policy gets one", "", http.StatusInternalServerError, "no-store"},
		{"an existing no-store stays as written", "private, no-store", http.StatusForbidden, "private, no-store"},
		{"not modified keeps the read policy", "public, max-age=300", http.StatusNotModified, "public, max-age=300"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			handler := NoStoreOnError(func(w http.ResponseWriter, _ *http.Request) {
				if tc.preset != "" {
					w.Header().Set("Cache-Control", tc.preset)
				}
				if tc.status >= http.StatusBadRequest {
					httputil.WriteErr(w, tc.status, "nope")
					return
				}
				w.WriteHeader(tc.status)
			})
			rec := httptest.NewRecorder()
			handler(rec, httptest.NewRequest(http.MethodGet, "/api/content/catalog", nil))
			if rec.Code != tc.status {
				t.Fatalf("status = %d, want %d", rec.Code, tc.status)
			}
			if got := rec.Header().Get("Cache-Control"); got != tc.want {
				t.Fatalf("Cache-Control = %q, want %q", got, tc.want)
			}
		})
	}
}

func TestContentReadFailuresAreNoStore(t *testing.T) {
	invalidateCatalogCache()
	t.Cleanup(invalidateCatalogCache)

	t.Run("signed-in catalog", func(t *testing.T) {
		h := NewHandler(&failingCatalogStore{&stubStore{}}, stubAuth{profile: &identitykit.Profile{ID: "profile-1"}})
		rec := serveCatalog(t, h, "")
		if rec.Code < http.StatusInternalServerError {
			t.Fatalf("status = %d, want a 5xx; body %s", rec.Code, rec.Body.String())
		}
		if got := rec.Header().Get("Cache-Control"); got != "no-store" {
			t.Fatalf("Cache-Control = %q, want no-store", got)
		}
	})

	t.Run("public previews", func(t *testing.T) {
		// stubStore cannot build previews, so the endpoint answers 503.
		mux := publicPreviewMux(&stubStore{}, stubAuth{})
		for _, path := range []string{"/api/content/public-previews", "/api/content/public-previews/two-sum-sorted"} {
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
			if rec.Code != http.StatusServiceUnavailable {
				t.Fatalf("%s status = %d, want 503", path, rec.Code)
			}
			if got := rec.Header().Get("Cache-Control"); got != "no-store" {
				t.Fatalf("%s Cache-Control = %q, want no-store", path, got)
			}
		}
	})
}
