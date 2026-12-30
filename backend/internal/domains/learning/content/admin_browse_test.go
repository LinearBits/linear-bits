package content

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgconn"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type archivedCategoryBrowseStore struct{ *stubStore }

func (s *archivedCategoryBrowseStore) BrowseTaxonomy(context.Context) (*BrowseTaxonomy, error) {
	return &BrowseTaxonomy{
		Tracks: []BrowseTrack{{ID: "tr-1", CategoryIDs: []string{"cat-live", "cat-archived"}}},
		Categories: []BrowseCategory{
			{ID: "cat-live", Sources: []BrowseCategorySource{}},
		},
	}, nil
}

func TestPublicBrowseDropsTrackRefsToUnlistedCategories(t *testing.T) {
	h := NewHandler(&archivedCategoryBrowseStore{stubStore: &stubStore{}}, stubAuth{})
	rec := httptest.NewRecorder()
	h.handleContentBrowse(rec, httptest.NewRequest(http.MethodGet, "/api/content/browse", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var body BrowseTaxonomy
	if err := json.NewDecoder(rec.Body).Decode(&body); err != nil {
		t.Fatal(err)
	}
	if got := body.Tracks[0].CategoryIDs; !reflect.DeepEqual(got, []string{"cat-live"}) {
		t.Fatalf("track categoryIds=%v want [cat-live]", got)
	}
}

type browseWriteStore struct {
	*stubStore
	trackErr       error
	lastTrack      BrowseTrackInput
	lastCategory   BrowseCategoryInput
	categoryWrites int
}

func (s *browseWriteStore) UpsertBrowseTrack(_ context.Context, in BrowseTrackInput) (*BrowseTrack, error) {
	s.lastTrack = in
	if s.trackErr != nil {
		return nil, s.trackErr
	}
	return &BrowseTrack{ID: in.ID, CategoryIDs: in.CategoryIDs}, nil
}

func (s *browseWriteStore) UpdateBrowseCategory(_ context.Context, id string, in BrowseCategoryInput) (*BrowseCategory, error) {
	s.lastCategory = in
	s.categoryWrites++
	return &BrowseCategory{ID: id, Sources: in.Sources}, nil
}

func serveAdmin(t *testing.T, store Store, method, path, body string) *httptest.ResponseRecorder {
	t.Helper()
	h := NewHandler(store, stubAuth{profile: &identitykit.Profile{ID: "a", IsAdmin: true, AdminRole: identitykit.RoleOwner}})
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(method, path, strings.NewReader(body)))
	return rec
}

func TestCreateBrowseTrackUnknownCategoryIsBadRequest(t *testing.T) {
	store := &browseWriteStore{stubStore: &stubStore{}, trackErr: &pgconn.PgError{Code: "23503"}}
	rec := serveAdmin(t, store, http.MethodPost, "/api/content/browse/tracks",
		`{"id":"tr","title":"T","categoryIds":[" cat-a ","","cat-a","cat-b"]}`)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d want 400 body=%s", rec.Code, rec.Body.String())
	}
	if got := store.lastTrack.CategoryIDs; !reflect.DeepEqual(got, []string{"cat-a", "cat-b"}) {
		t.Fatalf("categoryIds=%v want trimmed, deduped [cat-a cat-b]", got)
	}
}

func TestUpdateBrowseCategoryRejectsDuplicateSourceCourse(t *testing.T) {
	store := &browseWriteStore{stubStore: &stubStore{}}
	rec := serveAdmin(t, store, http.MethodPut, "/api/content/browse/categories/cat",
		`{"sources":[{"courseId":"arrays"},{"courseId":" arrays "}]}`)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d want 400 body=%s", rec.Code, rec.Body.String())
	}
	if store.categoryWrites != 0 {
		t.Fatalf("store written %d times; want refusal before the write", store.categoryWrites)
	}

	rec = serveAdmin(t, store, http.MethodPut, "/api/content/browse/categories/cat",
		`{"sources":[{"courseId":" arrays ","topicIds":[" t1 ","","t1"]},{"courseId":""}]}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	want := []BrowseCategorySource{{CourseID: "arrays", TopicIDs: []string{"t1"}}}
	if !reflect.DeepEqual(store.lastCategory.Sources, want) {
		t.Fatalf("sources=%+v want %+v", store.lastCategory.Sources, want)
	}
}

type topiclessReorderStore struct{ *stubStore }

func (s *topiclessReorderStore) ReorderItem(context.Context, string, int) (*ContentItem, error) {
	return nil, errItemNoTopic
}

func TestReorderTopiclessItemIsBadRequest(t *testing.T) {
	rec := serveAdmin(t, &topiclessReorderStore{stubStore: &stubStore{}}, http.MethodPost,
		"/api/content/items/i1/reorder", `{"delta":1}`)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d want 400 body=%s", rec.Code, rec.Body.String())
	}
}

type emptyMembershipBrowseStore struct{ *stubStore }

func (s *emptyMembershipBrowseStore) BrowseTaxonomy(context.Context) (*BrowseTaxonomy, error) {
	return &BrowseTaxonomy{
		Tracks:     []BrowseTrack{{ID: "tr-empty", CategoryIDs: []string{}}},
		Categories: []BrowseCategory{{ID: "cat-empty", Sources: []BrowseCategorySource{}}},
	}, nil
}

// categoryIds and sources carry no omitempty: an empty list must reach the
// client as [] rather than null.
func TestPublicBrowseKeepsEmptyListsAsArrays(t *testing.T) {
	h := NewHandler(&emptyMembershipBrowseStore{stubStore: &stubStore{}}, stubAuth{})
	rec := httptest.NewRecorder()
	h.handleContentBrowse(rec, httptest.NewRequest(http.MethodGet, "/api/content/browse", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	body := rec.Body.String()
	if strings.Contains(body, "null") {
		t.Fatalf("browse payload carries null lists: %s", body)
	}
	if !strings.Contains(body, `"categoryIds":[]`) || !strings.Contains(body, `"sources":[]`) {
		t.Fatalf("browse payload lost its empty arrays: %s", body)
	}
}
