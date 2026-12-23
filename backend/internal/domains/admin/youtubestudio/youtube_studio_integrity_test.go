package youtubestudio

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

const studioFixtureEditorialID = "ep-fixture-editorial"

// studioScriptFixture is the small studio fixture plus one editorial script,
// so both script seed paths (the disk seed and the editorial reconcile) run.
func studioScriptFixture(t *testing.T) string {
	t.Helper()
	root := youtubeStudioFixture(t)
	manifest := `{"schemaVersion":1,"scripts":[{"id":"` + studioFixtureEditorialID + `","categoryId":"platform",` +
		`"title":"Fixture editorial","transcript":"[00:00] Chapter 1: Hook\n[ON CAMERA]\nA fixture line.","chapters":[]}]}`
	path := filepath.Join(root, "data", "editorial-scripts.json")
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(manifest), 0o600); err != nil {
		t.Fatal(err)
	}
	return root
}

func studioScriptListHas(t *testing.T, mux *http.ServeMux, id string) bool {
	t.Helper()
	rec := studioDo(t, mux, http.MethodGet, "/api/admin/youtube/library", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("library status=%d body=%s", rec.Code, rec.Body.String())
	}
	var out struct {
		Scripts []YouTubeScriptRecord `json:"scripts"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatal(err)
	}
	for _, s := range out.Scripts {
		if s.ID == id {
			return true
		}
	}
	return false
}

// studioUpdatedAt is the updatedAt string a response carries, exactly as a
// client would hold it.
func studioUpdatedAt(t *testing.T, rec *httptest.ResponseRecorder) string {
	t.Helper()
	var out struct {
		UpdatedAt string `json:"updatedAt"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil || out.UpdatedAt == "" {
		t.Fatalf("no updatedAt in %s (%v)", rec.Body.String(), err)
	}
	return out.UpdatedAt
}

// Deleted scripts came back on restart: the disk seed and the editorial
// reconcile re-inserted every missing id (articles got tombstones in migration
// 345; scripts did not). A delete now tombstones the id, and only an explicit
// create of the same id lifts it.
func TestStudioDeletedScriptStaysDeletedInMemory(t *testing.T) {
	t.Setenv("YOUTUBE_STUDIO_ROOT", studioScriptFixture(t))
	resetStudioMemStore(t)
	mux := bookMux(t, bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}})
	ids := []string{"pe-two-sum-hash-map", studioFixtureEditorialID}

	for _, id := range ids {
		if !studioScriptListHas(t, mux, id) {
			t.Fatalf("the seed did not create %s", id)
		}
		if rec := studioDo(t, mux, http.MethodDelete, "/api/admin/youtube/scripts/"+id, ""); rec.Code != http.StatusOK {
			t.Fatalf("delete %s status=%d body=%s", id, rec.Code, rec.Body.String())
		}
	}
	// A fresh process: the in-memory store is empty and the seed runs again.
	globalYouTubeMemStore.mu.Lock()
	globalYouTubeMemStore.seeded = false
	globalYouTubeMemStore.scripts = make(map[string]*YouTubeScriptRecord)
	globalYouTubeMemStore.mu.Unlock()
	for _, id := range ids {
		if studioScriptListHas(t, mux, id) {
			t.Fatalf("a restart resurrected the deleted script %s", id)
		}
	}
	// A stale tab's autosave (no precondition, the shape the old client sent)
	// must not rebuild it from a partial payload either.
	if rec := studioDo(t, mux, http.MethodPut, "/api/admin/youtube/scripts/pe-two-sum-hash-map",
		`{"title":"stale copy"}`); rec.Code != http.StatusConflict {
		t.Fatalf("stale save status=%d body=%s, want 409", rec.Code, rec.Body.String())
	}
	if studioScriptListHas(t, mux, "pe-two-sum-hash-map") {
		t.Fatal("a stale save resurrected the deleted script")
	}
	// An explicit create of the id brings it back and lifts the tombstone.
	if rec := studioDo(t, mux, http.MethodPost, "/api/admin/youtube/scripts",
		`{"id":"pe-two-sum-hash-map","title":"Back on purpose"}`); rec.Code != http.StatusCreated {
		t.Fatalf("re-create status=%d body=%s", rec.Code, rec.Body.String())
	}
	if !studioScriptListHas(t, mux, "pe-two-sum-hash-map") {
		t.Fatal("an explicit create did not bring the script back")
	}
	globalYouTubeMemStore.mu.RLock()
	_, stillTombstoned := globalYouTubeMemStore.scriptTombstones["pe-two-sum-hash-map"]
	globalYouTubeMemStore.mu.RUnlock()
	if stillTombstoned {
		t.Fatal("an explicit create left the tombstone in place")
	}
}

// POST /scripts with an id that exists replaced the script, its versions,
// tags and bookmarks with a fresh v1. A create now never overwrites.
func TestStudioCreateScriptNeverOverwrites(t *testing.T) {
	t.Setenv("YOUTUBE_STUDIO_ROOT", youtubeStudioFixture(t))
	resetStudioMemStore(t)
	mux := bookMux(t, bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}})
	const id = "custom-create-twice"

	if rec := studioDo(t, mux, http.MethodPost, "/api/admin/youtube/scripts", `{"id":"`+id+`","title":"First","transcript":"one"}`); rec.Code != http.StatusCreated {
		t.Fatalf("create status=%d body=%s", rec.Code, rec.Body.String())
	}
	if rec := studioDo(t, mux, http.MethodPost, "/api/admin/youtube/scripts/"+id+"/versions", `{"transcript":"two"}`); rec.Code != http.StatusCreated {
		t.Fatalf("version status=%d body=%s", rec.Code, rec.Body.String())
	}
	rec := studioDo(t, mux, http.MethodPost, "/api/admin/youtube/scripts", `{"id":"`+id+`","title":"Second"}`)
	if rec.Code != http.StatusConflict {
		t.Fatalf("second create status=%d body=%s, want 409", rec.Code, rec.Body.String())
	}
	// A seed script that is not in the store yet still counts as existing.
	if rec := studioDo(t, mux, http.MethodPost, "/api/admin/youtube/scripts", `{"id":"pe-three-sum","title":"Shadow"}`); rec.Code != http.StatusConflict {
		t.Fatalf("create over a seed id status=%d body=%s, want 409", rec.Code, rec.Body.String())
	}
	globalYouTubeMemStore.mu.RLock()
	got := globalYouTubeMemStore.scripts[id]
	globalYouTubeMemStore.mu.RUnlock()
	if got == nil || got.Title != "First" || len(got.Versions) != 2 {
		t.Fatalf("the refused create changed the script: %+v", got)
	}
}

// Two tabs editing the same record: the later save used to write its stale
// copy over the earlier one. An edit that names the updatedAt it was made
// against is refused with 409 once the record has moved on or been deleted.
func TestStudioStaleEditIsAConflict(t *testing.T) {
	t.Setenv("YOUTUBE_STUDIO_ROOT", youtubeStudioFixture(t))
	resetStudioMemStore(t)
	mux := bookMux(t, bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}})
	const id = "custom-precondition"
	const slug = "custom-precondition-article"
	tick := func() { time.Sleep(3 * time.Millisecond) } // updatedAt compares at ms precision

	created := studioDo(t, mux, http.MethodPost, "/api/admin/youtube/scripts", `{"id":"`+id+`","title":"Race"}`)
	if created.Code != http.StatusCreated {
		t.Fatalf("create status=%d body=%s", created.Code, created.Body.String())
	}
	v1 := studioUpdatedAt(t, created)
	tick()
	first := studioDo(t, mux, http.MethodPut, "/api/admin/youtube/scripts/"+id, `{"keyConcept":"tab one","expectedUpdatedAt":"`+v1+`"}`)
	if first.Code != http.StatusOK {
		t.Fatalf("fresh edit status=%d body=%s", first.Code, first.Body.String())
	}
	v2 := studioUpdatedAt(t, first)
	tick()
	for _, tc := range []struct{ method, path, body string }{
		{http.MethodPut, "/api/admin/youtube/scripts/" + id, `{"keyConcept":"tab two","expectedUpdatedAt":"` + v1 + `"}`},
		{http.MethodPut, "/api/admin/youtube/scripts/" + id + "/tags", `{"tags":[{"tag":"stale"}],"expectedUpdatedAt":"` + v1 + `"}`},
	} {
		if rec := studioDo(t, mux, tc.method, tc.path, tc.body); rec.Code != http.StatusConflict {
			t.Fatalf("stale %s %s status=%d body=%s, want 409", tc.method, tc.path, rec.Code, rec.Body.String())
		}
	}
	if rec := studioDo(t, mux, http.MethodPut, "/api/admin/youtube/scripts/"+id, `{"keyConcept":"x","expectedUpdatedAt":"yesterday"}`); rec.Code != http.StatusBadRequest {
		t.Fatalf("malformed precondition status=%d, want 400", rec.Code)
	}
	globalYouTubeMemStore.mu.RLock()
	got := globalYouTubeMemStore.scripts[id]
	globalYouTubeMemStore.mu.RUnlock()
	if got.KeyConcept != "tab one" || len(got.Tags) != 0 {
		t.Fatalf("a refused stale edit was written: keyConcept=%q tags=%v", got.KeyConcept, got.Tags)
	}
	// An edit of a saved script must say which copy it was made from: without
	// that a stale tab could not be told apart from a current one.
	if rec := studioDo(t, mux, http.MethodPut, "/api/admin/youtube/scripts/"+id, `{"thumbnailIdea":"no precondition"}`); rec.Code != http.StatusPreconditionRequired {
		t.Fatalf("unconditional edit status=%d body=%s, want 428", rec.Code, rec.Body.String())
	}
	// A delete from a tab holding an older copy is refused, not applied over
	// work it never saw.
	if rec := studioDo(t, mux, http.MethodDelete, "/api/admin/youtube/scripts/"+id+"?expectedUpdatedAt="+url.QueryEscape(v1), ""); rec.Code != http.StatusConflict {
		t.Fatalf("stale delete status=%d body=%s, want 409", rec.Code, rec.Body.String())
	}
	// A stale tab cannot re-create a script deleted after it loaded.
	if rec := studioDo(t, mux, http.MethodDelete, "/api/admin/youtube/scripts/"+id+"?expectedUpdatedAt="+url.QueryEscape(v2), ""); rec.Code != http.StatusOK {
		t.Fatalf("delete status=%d", rec.Code)
	}
	if rec := studioDo(t, mux, http.MethodPut, "/api/admin/youtube/scripts/"+id, `{"keyConcept":"zombie","expectedUpdatedAt":"`+v2+`"}`); rec.Code != http.StatusConflict {
		t.Fatalf("edit of a deleted script status=%d body=%s, want 409", rec.Code, rec.Body.String())
	}
	if rec := studioDo(t, mux, http.MethodPut, "/api/admin/youtube/scripts/"+id, `{"keyConcept":"zombie"}`); rec.Code != http.StatusConflict {
		t.Fatalf("unconditional edit of a deleted script status=%d body=%s, want 409", rec.Code, rec.Body.String())
	}
	// Deleting what is already gone is a delete, not a conflict.
	if rec := studioDo(t, mux, http.MethodDelete, "/api/admin/youtube/scripts/"+id+"?expectedUpdatedAt="+url.QueryEscape(v2), ""); rec.Code != http.StatusOK {
		t.Fatalf("repeat delete status=%d body=%s", rec.Code, rec.Body.String())
	}
	globalYouTubeMemStore.mu.RLock()
	_, recreated := globalYouTubeMemStore.scripts[id]
	globalYouTubeMemStore.mu.RUnlock()
	if recreated {
		t.Fatal("a stale edit re-created a deleted script")
	}

	// Articles: PUT and the status PATCH honour the same precondition, and a
	// value that went through a browser Date (milliseconds) still matches.
	art := studioDo(t, mux, http.MethodPut, "/api/admin/youtube/articles/"+slug, `{"title":"Race","status":"review"}`)
	if art.Code != http.StatusOK {
		t.Fatalf("article create status=%d body=%s", art.Code, art.Body.String())
	}
	a1 := studioUpdatedAt(t, art)
	parsed, err := time.Parse(time.RFC3339Nano, a1)
	if err != nil {
		t.Fatal(err)
	}
	tick()
	patched := studioDo(t, mux, http.MethodPatch, "/api/admin/youtube/articles/"+slug+"/status",
		`{"featured":true,"expectedUpdatedAt":"`+parsed.UTC().Format("2006-01-02T15:04:05.000Z")+`"}`)
	if patched.Code != http.StatusOK {
		t.Fatalf("fresh article patch status=%d body=%s", patched.Code, patched.Body.String())
	}
	tick()
	if rec := studioDo(t, mux, http.MethodPut, "/api/admin/youtube/articles/"+slug, `{"title":"Stale","expectedUpdatedAt":"`+a1+`"}`); rec.Code != http.StatusConflict {
		t.Fatalf("stale article save status=%d body=%s, want 409", rec.Code, rec.Body.String())
	}
	if rec := studioDo(t, mux, http.MethodPatch, "/api/admin/youtube/articles/"+slug+"/status", `{"featured":false,"expectedUpdatedAt":"`+a1+`"}`); rec.Code != http.StatusConflict {
		t.Fatalf("stale article patch status=%d body=%s, want 409", rec.Code, rec.Body.String())
	}
	globalYouTubeMemStore.mu.RLock()
	article := globalYouTubeMemStore.articles[slug]
	globalYouTubeMemStore.mu.RUnlock()
	if article.Title != "Race" || !article.Featured {
		t.Fatalf("a refused stale article save was written: %+v", article)
	}
}

// Studio AI on the platform's key had only the platform-wide monthly ceiling,
// so one admin could spend the month's budget in a day. Each account now has
// a daily ceiling on server-paid calls; other accounts and an admin's own key
// are unaffected.
func TestStudioAIDailyCeilingIsPerAccount(t *testing.T) {
	var upstream atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		upstream.Add(1)
		w.Header().Set("Content-Type", "application/json")
		// One million prompt tokens: 250 cents at gpt-4o (and at the fallback rate).
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"[00:00] Hook\nCheck before insert."}}],
			"usage":{"prompt_tokens":1000000,"completion_tokens":0,"total_tokens":1000000}}`))
	}))
	t.Cleanup(server.Close)
	t.Setenv("OPENAI_BASE_URL", server.URL)
	routeOpenAIToStub(t, server)
	t.Setenv("OPENAI_API_KEY", "sk-platform-server-key-0003")
	t.Setenv("OPENAI_MODEL", "")
	t.Setenv(studioAIDailyCeilingEnv, "100")
	resetStudioMemStore(t)

	platform := &stubStudioSpendGuard{}
	meter := &stubStudioMeter{}
	h := NewHandler(nil, nil, bookAuth{profile: &identitykit.Profile{ID: "studio-daily-admin-a", AdminRole: "owner"}}, WithInMemoryStore(), WithStudioAISpend(platform, meter))
	mux := http.NewServeMux()
	h.Register(mux)
	const body = `{"action":"script_polish","title":"Two Sum","transcript":"[00:00] Hook","model":"gpt-4o"}`

	if rec := studioDo(t, mux, http.MethodPost, "/api/admin/youtube/ai/generate", body); rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"source":"openai"`) {
		t.Fatalf("first call status=%d body=%s", rec.Code, rec.Body.String())
	}
	rec := studioDo(t, mux, http.MethodPost, "/api/admin/youtube/ai/generate", body)
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("over the daily ceiling status=%d body=%s, want 429", rec.Code, rec.Body.String())
	}
	if upstream.Load() != 1 {
		t.Fatalf("the provider was called %d times, want 1 (the capped call must not reach it)", upstream.Load())
	}

	// Another admin still has their own day.
	h.auth = bookAuth{profile: &identitykit.Profile{ID: "studio-daily-admin-b", AdminRole: "owner"}}
	if rec := studioDo(t, mux, http.MethodPost, "/api/admin/youtube/ai/generate", body); rec.Code != http.StatusOK {
		t.Fatalf("another account status=%d body=%s", rec.Code, rec.Body.String())
	}
	// The capped admin's own key is their spend, not the platform's.
	h.auth = bookAuth{profile: &identitykit.Profile{ID: "studio-daily-admin-a", AdminRole: "owner"}}
	if rec := studioDo(t, mux, http.MethodPost, "/api/admin/youtube/ai/generate",
		`{"action":"script_polish","title":"Two Sum","transcript":"[00:00] Hook","apiKey":"sk-admin-own-key-0004"}`); rec.Code != http.StatusOK {
		t.Fatalf("own-key call status=%d body=%s", rec.Code, rec.Body.String())
	}
	if upstream.Load() != 3 {
		t.Fatalf("upstream calls = %d, want 3", upstream.Load())
	}
	meter.mu.Lock()
	metered := len(meter.usages)
	meter.mu.Unlock()
	if metered != 2 {
		t.Fatalf("platform meter saw %d calls, want the 2 server-paid ones", metered)
	}
	if ceiling := h.studioAIDailyGuard().CeilingCents(); ceiling != 100 {
		t.Fatalf("ceiling = %d, want the configured 100", ceiling)
	}
	if got, _ := (studioAIDailyLedger{h: h}).AccountDayCents(context.Background(), "studio-daily-admin-a", time.Now()); got < 250 {
		t.Fatalf("admin-a's day recorded %.2f cents, want >= 250", got)
	}
}

// The same guarantees against PostgreSQL (TEST_DATABASE_URL only): a deleted
// script stays deleted across a restart and a stale sync, a create never
// overwrites, and an updatedAt that made the round trip through the database
// (which keeps microseconds) still satisfies the precondition.
func TestStudioScriptIntegrityPostgres(t *testing.T) {
	pool := studioTestDB(t)
	ctx := context.Background()
	t.Setenv("YOUTUBE_STUDIO_ROOT", studioScriptFixture(t))
	const fresh = "r3-precondition-script"
	ids := []string{studioFixtureEditorialID, fresh}
	for _, s := range buildSeedScriptsFromDisk() {
		ids = append(ids, s.ID)
	}
	cleanup := func() {
		_, _ = pool.Exec(ctx, `DELETE FROM public.youtube_scripts WHERE id = ANY($1)`, ids)
		_, _ = pool.Exec(ctx, `DELETE FROM public.studio_script_tombstones WHERE id = ANY($1)`, ids)
	}
	cleanup()
	t.Cleanup(cleanup)
	tombstoned := func(id string) int {
		t.Helper()
		var n int
		if err := pool.QueryRow(ctx, `SELECT count(*) FROM public.studio_script_tombstones WHERE id = $1`, id).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}

	_, first := studioPostgresHandler(t, pool)
	for _, id := range []string{"pe-two-sum-hash-map", studioFixtureEditorialID} {
		if !studioScriptListHas(t, first, id) {
			t.Fatalf("the seed did not create %s", id)
		}
		if rec := studioDo(t, first, http.MethodDelete, "/api/admin/youtube/scripts/"+id, ""); rec.Code != http.StatusOK {
			t.Fatalf("delete %s status=%d body=%s", id, rec.Code, rec.Body.String())
		}
		if tombstoned(id) != 1 {
			t.Fatalf("delete of %s left no tombstone", id)
		}
	}

	// A new handler is a restart: its seed and editorial reconcile run again.
	_, restarted := studioPostgresHandler(t, pool)
	for _, id := range []string{"pe-two-sum-hash-map", studioFixtureEditorialID} {
		if studioScriptListHas(t, restarted, id) {
			t.Fatalf("a restart resurrected the deleted script %s", id)
		}
	}
	if rec := studioDo(t, restarted, http.MethodPut, "/api/admin/youtube/scripts/pe-two-sum-hash-map",
		`{"title":"stale copy"}`); rec.Code != http.StatusConflict {
		t.Fatalf("stale save status=%d body=%s, want 409", rec.Code, rec.Body.String())
	}
	if studioScriptListHas(t, restarted, "pe-two-sum-hash-map") || tombstoned("pe-two-sum-hash-map") != 1 {
		t.Fatal("a stale save resurrected the deleted script")
	}
	if rec := studioDo(t, restarted, http.MethodPost, "/api/admin/youtube/scripts", `{"id":"pe-two-sum-hash-map","title":"Back"}`); rec.Code != http.StatusCreated {
		t.Fatalf("re-create status=%d body=%s", rec.Code, rec.Body.String())
	}
	if tombstoned("pe-two-sum-hash-map") != 0 {
		t.Fatal("an explicit create left the tombstone in place")
	}
	if rec := studioDo(t, restarted, http.MethodPost, "/api/admin/youtube/scripts", `{"id":"pe-two-sum-hash-map","title":"Again"}`); rec.Code != http.StatusConflict {
		t.Fatalf("create over an existing id status=%d body=%s, want 409", rec.Code, rec.Body.String())
	}
	if got, err := loadScriptByID(ctx, pool, "pe-two-sum-hash-map"); err != nil || got.Title != "Back" {
		t.Fatalf("the refused create changed the script: %+v (%v)", got, err)
	}

	created := studioDo(t, restarted, http.MethodPost, "/api/admin/youtube/scripts", `{"id":"`+fresh+`","title":"Precondition"}`)
	if created.Code != http.StatusCreated {
		t.Fatalf("create status=%d body=%s", created.Code, created.Body.String())
	}
	v1 := studioUpdatedAt(t, created)
	time.Sleep(3 * time.Millisecond)
	edited := studioDo(t, restarted, http.MethodPut, "/api/admin/youtube/scripts/"+fresh, `{"keyConcept":"one","expectedUpdatedAt":"`+v1+`"}`)
	if edited.Code != http.StatusOK {
		t.Fatalf("edit against the stored copy status=%d body=%s", edited.Code, edited.Body.String())
	}
	v2 := studioUpdatedAt(t, edited)
	time.Sleep(3 * time.Millisecond)
	if rec := studioDo(t, restarted, http.MethodPut, "/api/admin/youtube/scripts/"+fresh, `{"keyConcept":"stale","expectedUpdatedAt":"`+v1+`"}`); rec.Code != http.StatusConflict {
		t.Fatalf("stale edit status=%d body=%s, want 409", rec.Code, rec.Body.String())
	}
	if rec := studioDo(t, restarted, http.MethodPut, "/api/admin/youtube/scripts/"+fresh, `{"keyConcept":"two","expectedUpdatedAt":"`+v2+`"}`); rec.Code != http.StatusOK {
		t.Fatalf("edit against the latest copy status=%d body=%s", rec.Code, rec.Body.String())
	}
	if got, err := loadScriptByID(ctx, pool, fresh); err != nil || got.KeyConcept != "two" {
		t.Fatalf("stored keyConcept: %+v (%v)", got, err)
	}
}

// The daily tally lives on the admin's studio preferences row: it adds up
// within a UTC day, starts again on the next, and neither it nor a preferences
// save overwrites the other's columns.
func TestStudioAIDailySpendLedgerPostgres(t *testing.T) {
	pool := studioTestDB(t)
	ctx := context.Background()
	const profileID = "r3-studio-ai-daily"
	cleanup := func() {
		_, _ = pool.Exec(ctx, `DELETE FROM public.youtube_studio_preferences WHERE profile_id = $1`, profileID)
	}
	cleanup()
	t.Cleanup(cleanup)
	h := &Handler{db: database.NewDB(pool), auth: bookAuth{profile: &identitykit.Profile{ID: profileID, AdminRole: "owner"}}}
	mux := http.NewServeMux()
	h.registerYouTubeStudioDBRoutes(mux)
	ledger := studioAIDailyLedger{h: h}
	day := time.Date(2026, 11, 1, 23, 59, 0, 0, time.UTC)

	if err := ledger.AddAccountDay(ctx, profileID, day, 2.5); err != nil {
		t.Fatal(err)
	}
	// The tally created the row; it must read as the defaults it replaced.
	pref, err := h.loadStudioPreferences(ctx, profileID)
	if err != nil || pref.AIProvider != "openai" || pref.AIModel != "gpt-4o" || pref.AIAPIKey != "" || string(pref.TeleprompterSettings) != "{}" {
		t.Fatalf("a tally-created row changed the preferences: %+v (%v)", pref, err)
	}
	if rec := studioDo(t, mux, http.MethodPut, "/api/admin/youtube/preferences", `{"aiModel":"o3-mini","teleprompterSettings":{"wpm":150}}`); rec.Code != http.StatusOK {
		t.Fatalf("preferences save status=%d body=%s", rec.Code, rec.Body.String())
	}
	if err := ledger.AddAccountDay(ctx, profileID, day, 1.25); err != nil {
		t.Fatal(err)
	}
	got, err := ledger.AccountDayCents(ctx, profileID, day)
	if err != nil || got != 3.75 {
		t.Fatalf("day total = %v (%v), want 3.75", got, err)
	}
	var calls int
	var model string
	if err := pool.QueryRow(ctx, `SELECT ai_spend_calls, ai_model FROM public.youtube_studio_preferences WHERE profile_id = $1`, profileID).Scan(&calls, &model); err != nil || calls != 2 || model != "o3-mini" {
		t.Fatalf("calls = %d model = %q (%v), want 2 and the saved o3-mini", calls, model, err)
	}
	next := day.Add(time.Minute)
	if total, err := ledger.AccountDayCents(ctx, profileID, next); err != nil || total != 0 {
		t.Fatalf("next UTC day total = %v (%v), want 0", total, err)
	}
	if err := ledger.AddAccountDay(ctx, profileID, next, 0.5); err != nil {
		t.Fatal(err)
	}
	if total, err := ledger.AccountDayCents(ctx, profileID, next); err != nil || total != 0.5 {
		t.Fatalf("a new day did not start a new tally: %v (%v)", total, err)
	}
}

// The restart seed re-applied the seed's category to every seed script whose
// stored category differed, so a script an operator moved in the Block Editor
// went back to its seed category on the next deploy. The repair now moves only
// legacy "origin" rows and rows nobody has saved since they were seeded.
func TestStudioOperatorCategoryMoveSurvivesARestartPostgres(t *testing.T) {
	pool := studioTestDB(t)
	ctx := context.Background()
	t.Setenv("YOUTUBE_STUDIO_ROOT", studioScriptFixture(t))
	var ids []string
	seedCategory := map[string]string{}
	for _, s := range buildSeedScriptsFromDisk() {
		ids = append(ids, s.ID)
		seedCategory[s.ID] = s.CategoryID
	}
	ids = append(ids, studioFixtureEditorialID)
	cleanup := func() {
		_, _ = pool.Exec(ctx, `DELETE FROM public.youtube_scripts WHERE id = ANY($1)`, ids)
		_, _ = pool.Exec(ctx, `DELETE FROM public.studio_script_tombstones WHERE id = ANY($1)`, ids)
	}
	cleanup()
	t.Cleanup(cleanup)
	const moved, legacy = "pe-two-sum-hash-map", "pe-three-sum"
	if seedCategory[moved] == "" || seedCategory[legacy] == "" || seedCategory[moved] == "archive" {
		t.Fatalf("fixture seed categories changed: %v", seedCategory)
	}

	_, first := studioPostgresHandler(t, pool)
	if !studioScriptListHas(t, first, moved) {
		t.Fatal("the seed did not create the script")
	}
	stored, err := loadScriptByID(ctx, pool, moved)
	if err != nil {
		t.Fatal(err)
	}
	if rec := studioDo(t, first, http.MethodPut, "/api/admin/youtube/scripts/"+moved, withStudioPrecondition(t, `{"categoryId":"archive","series":"Moved by hand"}`, stored.UpdatedAt)); rec.Code != http.StatusOK {
		t.Fatalf("move status=%d body=%s", rec.Code, rec.Body.String())
	}
	// A row still on the legacy designation is what the repair is for.
	if _, err := pool.Exec(ctx, `UPDATE public.youtube_scripts SET category_id = 'origin' WHERE id = $1`, legacy); err != nil {
		t.Fatal(err)
	}

	_, restarted := studioPostgresHandler(t, pool)
	studioScriptListHas(t, restarted, moved) // runs the restart seed
	got, err := loadScriptByID(ctx, pool, moved)
	if err != nil {
		t.Fatal(err)
	}
	if got.CategoryID != "archive" || got.Series != "Moved by hand" {
		t.Fatalf("a restart reverted the operator's move: category=%q series=%q", got.CategoryID, got.Series)
	}
	repaired, err := loadScriptByID(ctx, pool, legacy)
	if err != nil {
		t.Fatal(err)
	}
	if repaired.CategoryID != seedCategory[legacy] {
		t.Fatalf("the legacy origin row was not repaired: %q, want %q", repaired.CategoryID, seedCategory[legacy])
	}
}

// The model on a server-paid call came straight from the request, and the
// ceilings price an unknown model at the gpt-4o fallback rate, so naming a
// dearer model spent the platform's money past both ceilings. The platform key
// now runs only the studio's listed models (or OPENAI_MODEL); an admin's own
// key still runs whatever they ask for.
func TestStudioAIServerKeyRunsOnlyListedModels(t *testing.T) {
	models := make(chan string, 4)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Model string `json:"model"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		models <- body.Model
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"[00:00] Hook"}}],"usage":{"prompt_tokens":10,"completion_tokens":5}}`))
	}))
	t.Cleanup(server.Close)
	t.Setenv("OPENAI_BASE_URL", server.URL)
	routeOpenAIToStub(t, server)
	t.Setenv("OPENAI_API_KEY", "sk-platform-server-key-0005")
	t.Setenv("OPENAI_MODEL", "")
	resetStudioMemStore(t)
	mux := bookMux(t, bookAuth{profile: &identitykit.Profile{ID: "studio-model-allowlist-admin", AdminRole: "owner"}})

	for _, tc := range []struct{ body, want string }{
		{`{"action":"script_polish","title":"t","transcript":"x","model":"gpt-4.5-preview"}`, "gpt-4o"},
		{`{"action":"script_polish","title":"t","transcript":"x","model":"gpt-4o-mini"}`, "gpt-4o-mini"},
		{`{"action":"script_polish","title":"t","transcript":"x","model":"gpt-4.5-preview","apiKey":"sk-admin-own-key-0006"}`, "gpt-4.5-preview"},
	} {
		if rec := studioDo(t, mux, http.MethodPost, "/api/admin/youtube/ai/generate", tc.body); rec.Code != http.StatusOK {
			t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
		}
		select {
		case got := <-models:
			if got != tc.want {
				t.Fatalf("request %s ran model %q, want %q", tc.body, got, tc.want)
			}
		default:
			t.Fatalf("request %s never reached the provider", tc.body)
		}
	}
}
