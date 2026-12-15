package content

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"unicode/utf8"
)

// idSpyStore records every id a public handler hands to the database layer.
type idSpyStore struct {
	*stubStore
	asked []string
}

func (s *idSpyStore) PublicContentItemByID(ctx context.Context, id string) (*ContentItem, error) {
	s.asked = append(s.asked, id)
	return s.stubStore.PublicContentItemByID(ctx, id)
}

func (s *idSpyStore) ContentProblemByID(ctx context.Context, id string) (*ContentProblem, error) {
	s.asked = append(s.asked, id)
	return s.stubStore.ContentProblemByID(ctx, id)
}

func serveSpy(t *testing.T, store *idSpyStore, path string) *httptest.ResponseRecorder {
	t.Helper()
	h := withOpenCatalogEngine(NewHandler(store, stubAuth{}))
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
	return rec
}

// Postgres text parameters reject NUL and invalid UTF-8 outright, so an id
// carrying either used to reach the query and come back as a 500 that an
// anonymous caller could mint at will. No row can have such an id: it is a 404.
func TestPublicContentRoutesAnswerNotFoundForIDsNoRowCanHave(t *testing.T) {
	item := publishedContentItemForTest(&ContentItem{ID: "arrays-checkpoint", CourseID: "arrays", Kind: "quiz", Title: "t"})
	for _, route := range []string{"items", "problems", "checkpoints"} {
		for name, id := range map[string]string{
			"nul":                "a%00b",
			"invalid utf-8":      "a%FFb",
			"lone continuation":  "%80",
			"trailing lead byte": "ab%C3",
		} {
			t.Run(route+"/"+name, func(t *testing.T) {
				store := &idSpyStore{stubStore: &stubStore{item: item, problem: &ContentProblem{ID: "two-sum"}}}
				rec := serveSpy(t, store, "/api/content/"+route+"/"+id)
				if rec.Code != http.StatusNotFound {
					t.Fatalf("status = %d, want 404 (body=%s)", rec.Code, rec.Body.String())
				}
				if len(store.asked) != 0 {
					t.Fatalf("an id no row can have reached the store: %q", store.asked)
				}
			})
		}
	}
}

func TestPublicContentRoutesStillServeOrdinaryIDs(t *testing.T) {
	item := publishedContentItemForTest(&ContentItem{ID: "arrays-intro", CourseID: "arrays", Kind: "reading", Title: "Intro"})
	store := &idSpyStore{stubStore: &stubStore{item: item}}
	if rec := serveSpy(t, store, "/api/content/items/arrays-intro"); rec.Code != http.StatusOK {
		t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
	}
	if len(store.asked) != 1 || store.asked[0] != "arrays-intro" {
		t.Fatalf("store asked for %q", store.asked)
	}
}

// An id longer than the limit is cut to it. Cutting by bytes could land inside
// a multi-byte rune, and half a rune is invalid UTF-8: Postgres rejects it, so
// an overlong non-ASCII id was a 500 as well.
func TestSanitizeIDCutsOnARuneBoundary(t *testing.T) {
	// One byte, then two-byte runes: byte 200 falls between the halves of a rune.
	long := "a" + strings.Repeat("é", 150)
	got := sanitizeID(long)
	if !utf8.ValidString(got) {
		t.Fatalf("sanitizeID produced invalid UTF-8: % x", got[len(got)-3:])
	}
	if want := "a" + strings.Repeat("é", 99); got != want {
		t.Fatalf("sanitizeID kept %d bytes, want the %d-byte prefix that ends on a rune", len(got), len(want))
	}

	// Ordinary ids, and ids exactly at the limit, are untouched.
	for _, id := range []string{"two-sum", strings.Repeat("x", 200), strings.Repeat("é", 100)} {
		if sanitizeID(id) != id {
			t.Fatalf("sanitizeID rewrote %.20q", id)
		}
	}
	if got := sanitizeID(strings.Repeat("x", 201)); len(got) != 200 {
		t.Fatalf("overlong ASCII id kept %d bytes, want 200", len(got))
	}
	if got := sanitizeID("  padded  "); got != "padded" {
		t.Fatalf("sanitizeID(%q) = %q", "  padded  ", got)
	}
}

func TestSanitizeTitleCutsOnARuneBoundary(t *testing.T) {
	got := sanitizeTitle("a"+strings.Repeat("é", 200), "fallback")
	if !utf8.ValidString(got) || got != "a"+strings.Repeat("é", 149) {
		t.Fatalf("sanitizeTitle kept %d bytes, valid utf-8 = %v", len(got), utf8.ValidString(got))
	}
}

func TestPublicItemRouteQueriesTheStoreWithAnIDCutOnARuneBoundary(t *testing.T) {
	store := &idSpyStore{stubStore: &stubStore{}}
	rec := serveSpy(t, store, "/api/content/items/a"+strings.Repeat("%C3%A9", 150))
	if rec.Code != http.StatusNotFound {
		t.Fatalf("status = %d", rec.Code)
	}
	if len(store.asked) != 1 || !utf8.ValidString(store.asked[0]) || len(store.asked[0]) > 200 {
		t.Fatalf("store asked for %d-byte id, valid utf-8 = %v", len(store.asked[0]), utf8.ValidString(store.asked[0]))
	}
}
