package techskills

// GET /api/tech-skills/categories had no test. It is the browse spine of the
// encyclopedia — a bare array, not the {categories,skills} envelope its sibling
// serves — and it shares the release flag and no-store policy with the rest of
// the read surface.

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
)

func categoriesMux(enabled bool) *http.ServeMux {
	h := NewHandler(nil, nil)
	h.SetFeatureGate(featureflags.StaticGate{featureflags.Tech: enabled})
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

func TestCategoriesServeTheEmbeddedFallbackAsABareArray(t *testing.T) {
	rec := httptest.NewRecorder()
	categoriesMux(true).ServeHTTP(
		rec, httptest.NewRequest(http.MethodGet, "/api/tech-skills/categories", nil),
	)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	// A bare array, not {"categories":[...]}: the client indexes it directly,
	// and wrapping it would be a silent breaking change.
	var categories []Category
	if err := json.Unmarshal(rec.Body.Bytes(), &categories); err != nil {
		t.Fatalf("decode: %v (%s)", err, rec.Body.String())
	}
	if len(categories) == 0 {
		t.Fatal("expected the embedded bootstrap categories, got 0")
	}
	for _, category := range categories {
		if category.ID == "" || category.Title == "" {
			t.Fatalf("category missing id/title: %+v", category)
		}
	}
	if rec.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("cache control = %q, want no-store", rec.Header().Get("Cache-Control"))
	}
}

func TestCategoriesMatchTheCatalogEnvelope(t *testing.T) {
	mux := categoriesMux(true)

	catRec := httptest.NewRecorder()
	mux.ServeHTTP(catRec, httptest.NewRequest(http.MethodGet, "/api/tech-skills/categories", nil))
	var categories []Category
	if err := json.Unmarshal(catRec.Body.Bytes(), &categories); err != nil {
		t.Fatalf("decode categories: %v", err)
	}

	fullRec := httptest.NewRecorder()
	mux.ServeHTTP(fullRec, httptest.NewRequest(http.MethodGet, "/api/tech-skills", nil))
	var catalog Catalog
	if err := json.Unmarshal(fullRec.Body.Bytes(), &catalog); err != nil {
		t.Fatalf("decode catalog: %v", err)
	}

	// Both reads resolve the same catalog. A drift here means one of them is
	// reading around the cache.
	if len(categories) != len(catalog.Categories) {
		t.Fatalf("categories=%d catalog.categories=%d", len(categories), len(catalog.Categories))
	}
	for i := range categories {
		if categories[i].ID != catalog.Categories[i].ID {
			t.Fatalf("order/content drift at %d: %q vs %q",
				i, categories[i].ID, catalog.Categories[i].ID)
		}
	}
}

func TestCategoriesStopWithTheTechFlag(t *testing.T) {
	rec := httptest.NewRecorder()
	categoriesMux(false).ServeHTTP(
		rec, httptest.NewRequest(http.MethodGet, "/api/tech-skills/categories", nil),
	)
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status=%d want 503 body=%s", rec.Code, rec.Body.String())
	}
	if rec.Header().Get("Retry-After") == "" {
		t.Fatal("a killed feature must tell the client when to come back")
	}
}
