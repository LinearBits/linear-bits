package youtubestudio

import (
	"context"
	"encoding/json"
	"net/http"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func decodeStudioArticle(t *testing.T, body []byte) StudioArticleRecord {
	t.Helper()
	var out StudioArticleRecord
	if err := json.Unmarshal(body, &out); err != nil {
		t.Fatalf("decode article: %v body=%s", err, body)
	}
	return out
}

// Archiving a published article only tidies the admin list: the status, the
// publish date and the public list stay as they were, and a restore clears it.
func TestYouTubeStudioArticleArchiveKeepsPublishStatus(t *testing.T) {
	t.Setenv("YOUTUBE_STUDIO_ROOT", youtubeStudioFixture(t))
	resetStudioMemStore(t)
	mux := bookMux(t, bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}})
	const path = "/api/admin/youtube/articles/archive-me-article"

	created := studioDo(t, mux, http.MethodPut, path, `{"title":"Archive me","status":"published","isStaged":true,"article":{"title":"Archive me","blocks":[]}}`)
	if created.Code != http.StatusOK {
		t.Fatalf("create status=%d body=%s", created.Code, created.Body.String())
	}
	before := decodeStudioArticle(t, created.Body.Bytes())
	if before.Status != "published" || before.PublishedAt == nil || !before.IsStaged {
		t.Fatalf("seed article: %+v", before)
	}

	time.Sleep(5 * time.Millisecond)
	rec := studioDo(t, mux, http.MethodPatch, path+"/status", `{"isArchived":true}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("archive status=%d body=%s", rec.Code, rec.Body.String())
	}
	archived := decodeStudioArticle(t, rec.Body.Bytes())
	if !archived.UpdatedAt.Equal(before.UpdatedAt) {
		t.Fatalf("archive re-dated the article: %v want %v", archived.UpdatedAt, before.UpdatedAt)
	}
	rec = studioDo(t, mux, http.MethodPatch, path+"/status", `{"isStaged":true}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("stage status=%d body=%s", rec.Code, rec.Body.String())
	}
	stageTried := decodeStudioArticle(t, rec.Body.Bytes())
	if stageTried.IsStaged {
		t.Fatalf("an archived article was staged: %s", rec.Body.String())
	}
	if !archived.IsArchived || archived.ArchivedAt == "" || archived.IsStaged {
		t.Fatalf("archive should set archivedAt and leave the Current story: %+v", archived)
	}
	if archived.Status != "published" || archived.PublishedAt == nil || !archived.PublishedAt.Equal(*before.PublishedAt) {
		t.Fatalf("archive changed the publish state: status=%q publishedAt=%v want %v", archived.Status, archived.PublishedAt, before.PublishedAt)
	}
	var art map[string]any
	if err := json.Unmarshal(archived.ArticleJSON, &art); err != nil || art["isArchived"] != true || art["archivedAt"] != archived.ArchivedAt {
		t.Fatalf("archive flag must persist in article_json, got %s", archived.ArticleJSON)
	}

	public := studioDo(t, mux, http.MethodGet, "/api/articles/published", "")
	var out struct {
		StatusBySlug map[string]string `json:"statusBySlug"`
	}
	if err := json.Unmarshal(public.Body.Bytes(), &out); err != nil {
		t.Fatal(err)
	}
	if out.StatusBySlug["archive-me-article"] != "published" {
		t.Fatalf("an archived published article left the public list: %s", public.Body.String())
	}

	// A full save that does not mention the archive keeps it, even when the
	// article body it sends has no archive keys.
	rec = studioDo(t, mux, http.MethodPut, path, withStudioPrecondition(t, `{"title":"Archive me","status":"published","article":{"title":"Archive me, edited","blocks":[]}}`, stageTried.UpdatedAt))
	if rec.Code != http.StatusOK {
		t.Fatalf("save status=%d body=%s", rec.Code, rec.Body.String())
	}
	saved := decodeStudioArticle(t, rec.Body.Bytes())
	if !saved.IsArchived || saved.ArchivedAt != archived.ArchivedAt {
		t.Fatalf("a save dropped the archive: %+v", saved)
	}

	rec = studioDo(t, mux, http.MethodPut, path, withStudioPrecondition(t, `{"title":"Archive me","isArchived":false}`, saved.UpdatedAt))
	if rec.Code != http.StatusOK {
		t.Fatalf("restore status=%d body=%s", rec.Code, rec.Body.String())
	}
	restored := decodeStudioArticle(t, rec.Body.Bytes())
	if restored.IsArchived || restored.ArchivedAt != "" || restored.Status != "published" {
		t.Fatalf("restore should clear the archive only: %+v", restored)
	}
	var restoredArt map[string]any
	if err := json.Unmarshal(restored.ArticleJSON, &restoredArt); err != nil || restoredArt["isArchived"] != nil || restoredArt["archivedAt"] != nil {
		t.Fatalf("restore left archive keys in article_json: %s", restored.ArticleJSON)
	}
}

func putResource(t *testing.T, mux *http.ServeMux, id, body string) YouTubeResourceRecord {
	t.Helper()
	rec := studioDo(t, mux, http.MethodPut, "/api/admin/youtube/resources/"+id, body)
	if rec.Code != http.StatusOK {
		t.Fatalf("put status=%d body=%s", rec.Code, rec.Body.String())
	}
	var out struct {
		Resource YouTubeResourceRecord `json:"resource"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatal(err)
	}
	return out.Resource
}

const archiveResourceSeed = `{"resources":[{"id":"pexels","name":"Pexels","url":"https://www.pexels.com/","lane":"images","summary":"Photos.","license":"Pexels License.","sortOrder":1}]}`
const archiveResourceBase = `"name":"Pexels","url":"https://www.pexels.com/","lane":"images","summary":"Photos.","license":"Pexels License.","sortOrder":1`

func checkResourceArchiveRoundTrip(t *testing.T, mux *http.ServeMux) {
	t.Helper()
	if rec := studioDo(t, mux, http.MethodPost, "/api/admin/youtube/resources/seed", archiveResourceSeed); rec.Code != http.StatusOK {
		t.Fatalf("seed status=%d body=%s", rec.Code, rec.Body.String())
	}

	archived := putResource(t, mux, "pexels", `{`+archiveResourceBase+`,"archived":true}`)
	if archived.ArchivedAt == nil {
		t.Fatalf("archive did not set archivedAt: %+v", archived)
	}
	first := *archived.ArchivedAt

	again := putResource(t, mux, "pexels", `{`+archiveResourceBase+`,"archived":true}`)
	if again.ArchivedAt == nil || !again.ArchivedAt.Equal(first) {
		t.Fatalf("archiving twice moved archivedAt: %v want %v", again.ArchivedAt, first)
	}

	edited := putResource(t, mux, "pexels", `{`+archiveResourceBase+`,"summary":"Stock photos."}`)
	if edited.ArchivedAt == nil || !edited.ArchivedAt.Equal(first) || edited.Summary != "Stock photos." {
		t.Fatalf("an edit without the flag dropped the archive: %+v", edited)
	}

	// A re-seed never un-archives a stored link.
	reseed := studioDo(t, mux, http.MethodPost, "/api/admin/youtube/resources/seed", archiveResourceSeed)
	if reseed.Code != http.StatusOK {
		t.Fatalf("reseed status=%d body=%s", reseed.Code, reseed.Body.String())
	}
	for _, res := range decodeResourceLibrary(t, reseed).Resources {
		if res.ID == "pexels" && (res.ArchivedAt == nil || !res.ArchivedAt.Equal(first)) {
			t.Fatalf("re-seed changed the archive: %+v", res)
		}
	}
	listed := studioDo(t, mux, http.MethodGet, "/api/admin/youtube/resources", "")
	found := false
	for _, res := range decodeResourceLibrary(t, listed).Resources {
		if res.ID == "pexels" {
			found = true
			if res.ArchivedAt == nil {
				t.Fatalf("list lost the archive: %+v", res)
			}
		}
	}
	if !found {
		t.Fatal("an archived link must stay in the list")
	}

	restored := putResource(t, mux, "pexels", `{`+archiveResourceBase+`,"summary":"Stock photos.","archived":false}`)
	if restored.ArchivedAt != nil {
		t.Fatalf("restore kept archivedAt: %+v", restored)
	}
	if !restored.UpdatedAt.Equal(edited.UpdatedAt) {
		t.Fatalf("a restore re-dated the link: %v want %v", restored.UpdatedAt, edited.UpdatedAt)
	}

	// The studio never sends sortOrder on edit or archive; the stored order stays.
	unsorted := putResource(t, mux, "pexels", `{"name":"Pexels","url":"https://www.pexels.com/","lane":"images","summary":"Stock photos.","license":"Pexels License.","archived":true}`)
	if unsorted.SortOrder != 1 || !unsorted.UpdatedAt.Equal(edited.UpdatedAt) {
		t.Fatalf("a write without sortOrder moved or re-dated the link: %+v", unsorted)
	}
}

func TestYouTubeResourceArchiveRoundTrip(t *testing.T) {
	checkResourceArchiveRoundTrip(t, resourceOwnerMux(t))
}

func TestYouTubeResourceArchiveRoundTripPostgres(t *testing.T) {
	pool := studioTestDB(t)
	ctx := context.Background()
	cleanup := func() {
		_, _ = pool.Exec(ctx, `DELETE FROM public.youtube_studio_resources WHERE id = 'pexels'`)
	}
	cleanup()
	t.Cleanup(cleanup)
	var seededAt *time.Time
	_ = pool.QueryRow(ctx, `SELECT seeded_at FROM public.youtube_studio_resource_meta WHERE singleton`).Scan(&seededAt)
	if seededAt != nil {
		// The seed runs once per database; insert the link it would have added.
		if _, err := pool.Exec(ctx, `
			INSERT INTO public.youtube_studio_resources (id, name, url, lane, summary, license_note, sort_order)
			VALUES ('pexels', 'Pexels', 'https://www.pexels.com/', 'images', 'Photos.', 'Pexels License.', 1)`); err != nil {
			t.Fatal(err)
		}
	}
	_, mux := studioPostgresHandler(t, pool)
	checkResourceArchiveRoundTrip(t, mux)
}
