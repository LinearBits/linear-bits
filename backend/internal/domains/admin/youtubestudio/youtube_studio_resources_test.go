package youtubestudio

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func resourceOwnerMux(t *testing.T) *http.ServeMux {
	t.Helper()
	resetYouTubeResourceMem()
	t.Cleanup(resetYouTubeResourceMem)
	return bookMux(t, bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}})
}

func decodeResourceLibrary(t *testing.T, rec *httptest.ResponseRecorder) resourceLibraryResponse {
	t.Helper()
	var body resourceLibraryResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode library: %v body=%s", err, rec.Body.String())
	}
	return body
}

func TestYouTubeResourceLibraryRoundTrip(t *testing.T) {
	mux := resourceOwnerMux(t)

	getRec := httptest.NewRecorder()
	mux.ServeHTTP(getRec, httptest.NewRequest(http.MethodGet, "/api/admin/youtube/resources", nil))
	if getRec.Code != http.StatusOK {
		t.Fatalf("list status=%d body=%s", getRec.Code, getRec.Body.String())
	}
	if library := decodeResourceLibrary(t, getRec); library.SeededAt != nil || library.Persisted != "memory" || len(library.Resources) != 0 {
		t.Fatalf("expected an empty memory library, got %+v", library)
	}

	seedBody := []byte(`{"resources":[{"id":"pexels","name":"Pexels","url":"https://www.pexels.com/","lane":"images","summary":"Photos and video clips.","license":"Pexels License.","sortOrder":1},{"id":"obs-studio","name":"OBS Studio","url":"https://obsproject.com/","lane":"record","summary":"Screen recorder.","license":"GPL-2.0-or-later.","sourceUrl":"https://github.com/obsproject/obs-studio","sourceForge":"github","sortOrder":2}]}`)
	seedRec := httptest.NewRecorder()
	mux.ServeHTTP(seedRec, httptest.NewRequest(http.MethodPost, "/api/admin/youtube/resources/seed", bytes.NewReader(seedBody)))
	if seedRec.Code != http.StatusOK {
		t.Fatalf("seed status=%d body=%s", seedRec.Code, seedRec.Body.String())
	}
	seeded := decodeResourceLibrary(t, seedRec)
	if seeded.SeededAt == nil || len(seeded.Resources) != 2 || seeded.Resources[1].Source == nil || seeded.Resources[1].Source.Forge != "github" {
		t.Fatalf("seed did not store both links: %+v", seeded)
	}

	again := httptest.NewRecorder()
	mux.ServeHTTP(again, httptest.NewRequest(http.MethodPost, "/api/admin/youtube/resources/seed", bytes.NewReader(seedBody)))
	if again.Code != http.StatusOK || len(decodeResourceLibrary(t, again).Resources) != 2 {
		t.Fatalf("second seed changed the library: %s", again.Body.String())
	}

	createRec := httptest.NewRecorder()
	mux.ServeHTTP(createRec, httptest.NewRequest(http.MethodPost, "/api/admin/youtube/resources", bytes.NewBufferString(`{"name":"Coverr","url":"https://coverr.co/","lane":"footage","summary":"Short clips.","license":"Free for commercial use."}`)))
	if createRec.Code != http.StatusOK {
		t.Fatalf("create status=%d body=%s", createRec.Code, createRec.Body.String())
	}
	var created struct {
		Resource  YouTubeResourceRecord `json:"resource"`
		Persisted string                `json:"persisted"`
	}
	if err := json.Unmarshal(createRec.Body.Bytes(), &created); err != nil {
		t.Fatal(err)
	}
	if created.Persisted != "memory" || created.Resource.Lane != "footage" || created.Resource.ID == "" {
		t.Fatalf("create response: %+v", created)
	}

	updateRec := httptest.NewRecorder()
	mux.ServeHTTP(updateRec, httptest.NewRequest(http.MethodPut, "/api/admin/youtube/resources/"+created.Resource.ID, bytes.NewBufferString(`{"name":"Coverr","url":"https://coverr.co/","lane":"footage","summary":"Cinematic clips.","license":"Free for commercial use."}`)))
	if updateRec.Code != http.StatusOK || !bytes.Contains(updateRec.Body.Bytes(), []byte("Cinematic clips.")) {
		t.Fatalf("update status=%d body=%s", updateRec.Code, updateRec.Body.String())
	}

	bad := httptest.NewRecorder()
	mux.ServeHTTP(bad, httptest.NewRequest(http.MethodPost, "/api/admin/youtube/resources", bytes.NewBufferString(`{"name":"Broken","url":"http://example.com","lane":"edit"}`)))
	if bad.Code != http.StatusBadRequest {
		t.Fatalf("http link status=%d", bad.Code)
	}

	del := httptest.NewRecorder()
	mux.ServeHTTP(del, httptest.NewRequest(http.MethodDelete, "/api/admin/youtube/resources/"+created.Resource.ID, nil))
	if del.Code != http.StatusOK {
		t.Fatalf("delete status=%d body=%s", del.Code, del.Body.String())
	}
	listed := httptest.NewRecorder()
	mux.ServeHTTP(listed, httptest.NewRequest(http.MethodGet, "/api/admin/youtube/resources", nil))
	if library := decodeResourceLibrary(t, listed); len(library.Resources) != 2 {
		t.Fatalf("delete left %d resources", len(library.Resources))
	}
}

func TestYouTubeResourceLibraryRefusesEditors(t *testing.T) {
	mux := bookMux(t, bookAuth{profile: &identitykit.Profile{AdminRole: "editor"}})
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/admin/youtube/resources", nil))
	if rec.Code != http.StatusForbidden {
		t.Fatalf("editor status=%d", rec.Code)
	}
}

// Every resource-link write leaves an audit row, not only the delete: create,
// edit and the one-time library seed are recorded under the same resource.
func TestYouTubeResourceWritesAreAuditedPostgres(t *testing.T) {
	pool := studioTestDB(t)
	ctx := context.Background()
	const operatorID = "52000000-0000-4000-8000-000000000401"
	const seedID = "audit-seed-link"
	var priorSeededAt *time.Time
	_ = pool.QueryRow(ctx, `SELECT seeded_at FROM learn.article_resource_meta WHERE singleton`).Scan(&priorSeededAt)
	created := ""
	cleanup := func() {
		_, _ = pool.Exec(ctx, `DELETE FROM learn.article_resources WHERE id = ANY($1)`, []string{seedID, created})
		_, _ = pool.Exec(ctx, `DELETE FROM platform.audit_logs WHERE actor_profile_id = $1`, operatorID)
		_, _ = pool.Exec(ctx, `DELETE FROM identity.user_roles WHERE user_id = $1`, operatorID)
		_, _ = pool.Exec(ctx, `DELETE FROM identity.users WHERE id = $1`, operatorID)
	}
	cleanup()
	t.Cleanup(func() {
		cleanup()
		_, _ = pool.Exec(ctx, `UPDATE learn.article_resource_meta SET seeded_at = $1 WHERE singleton`, priorSeededAt)
	})
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous)
values ($1, 'yt-resource-op-401@example.com', 'Resource Op', false)`, operatorID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into identity.user_roles (user_id, role) values ($1, 'admin')`, operatorID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `UPDATE learn.article_resource_meta SET seeded_at = NULL WHERE singleton`); err != nil {
		t.Fatal(err)
	}
	h := &Handler{db: database.NewDB(pool), auth: bookAuth{profile: &identitykit.Profile{
		ID: operatorID, Email: "yt-resource-op-401@example.com", AdminRole: "owner",
	}}}
	mux := http.NewServeMux()
	h.registerYouTubeStudioDBRoutes(mux)

	seed := `{"resources":[{"id":"` + seedID + `","name":"Audit Seed","url":"https://example.com/seed","lane":"images","summary":"Seed.","license":"Free.","sortOrder":1}]}`
	for i := 0; i < 2; i++ {
		if rec := studioDo(t, mux, http.MethodPost, "/api/admin/youtube/resources/seed", seed); rec.Code != http.StatusOK {
			t.Fatalf("seed %d status=%d body=%s", i, rec.Code, rec.Body.String())
		}
	}
	createRec := studioDo(t, mux, http.MethodPost, "/api/admin/youtube/resources",
		`{"name":"Audit Link","url":"https://example.com/link","lane":"footage","summary":"Clips.","license":"Free."}`)
	if createRec.Code != http.StatusOK {
		t.Fatalf("create status=%d body=%s", createRec.Code, createRec.Body.String())
	}
	var out struct {
		Resource YouTubeResourceRecord `json:"resource"`
	}
	if err := json.Unmarshal(createRec.Body.Bytes(), &out); err != nil || out.Resource.ID == "" {
		t.Fatalf("create body=%s err=%v", createRec.Body.String(), err)
	}
	created = out.Resource.ID
	if rec := studioDo(t, mux, http.MethodPut, "/api/admin/youtube/resources/"+created,
		`{"name":"Audit Link","url":"https://example.com/link","lane":"footage","summary":"Edited.","license":"Free."}`); rec.Code != http.StatusOK {
		t.Fatalf("update status=%d body=%s", rec.Code, rec.Body.String())
	}
	if rec := studioDo(t, mux, http.MethodDelete, "/api/admin/youtube/resources/"+created, ""); rec.Code != http.StatusOK {
		t.Fatalf("delete status=%d body=%s", rec.Code, rec.Body.String())
	}

	rows, err := pool.Query(ctx, `
select action, coalesce(record_id, '') from platform.audit_logs
where actor_profile_id = $1 and resource = 'youtube_studio_resources' order by seq_id`, operatorID)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	var got []string
	for rows.Next() {
		var action, recordID string
		if err := rows.Scan(&action, &recordID); err != nil {
			t.Fatal(err)
		}
		got = append(got, action+":"+recordID)
	}
	want := []string{"create:", "create:" + created, "update:" + created, "delete:" + created}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("audit rows=%v want %v (a repeat seed must not add a row)", got, want)
	}
}
