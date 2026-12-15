package youtubestudio

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestReconcileYouTubeEditorialScript(t *testing.T) {
	now := time.Date(2026, time.October, 31, 12, 0, 0, 0, time.UTC)
	old := YouTubeScriptVersion{ID: "ep-01:v1", ScriptID: "ep-01", VersionNumber: 1, Transcript: "Original transcript"}
	seed := &YouTubeScriptRecord{
		ID:                  "ep-01",
		Title:               "Original title",
		CategoryID:          "platform",
		ProductionStatus:    "ready",
		ActiveVersionID:     old.ID,
		ActiveVersionNumber: 1,
		KeyConcept:          "Original concept",
		ThumbnailIdea:       "Original thumbnail",
		YouTubeDesc:         "Original description",
		Versions:            []YouTubeScriptVersion{old},
		Tags:                []YouTubeScriptTag{{ID: "user-tag", Tag: "keep-me"}},
		Bookmarks:           []YouTubeScriptBookmark{{ID: "user-bookmark", Note: "keep-me"}},
	}
	item := youtubeEditorialScript{
		ID:             "ep-01",
		CategoryID:     "platform",
		Title:          "Revised title",
		Series:         "Learning Science",
		Pattern:        "Learning Science",
		Difficulty:     "All Levels",
		KeyConcept:     "Revised concept",
		ThumbnailIdea:  "Revised thumbnail",
		YouTubeDesc:    "Revised description",
		Transcript:     "[00:00] Chapter 1: Revised\n[ON CAMERA]\nA new idea.",
		ChaptersJSON:   json.RawMessage(`[{"time":"00:00","title":"Revised"}]`),
		BaselineDigest: youtubeEditorialBaselineDigest(seed, old),
	}
	revised, changed := reconcileYouTubeEditorialScript(seed, item, now)
	if !changed || revised.ActiveVersionID != "ep-01:v2" || revised.ProductionStatus != "review" ||
		revised.Title != item.Title || len(revised.Versions) != 2 || revised.Versions[0].Transcript != old.Transcript ||
		revised.Tags[0].ID != "user-tag" || revised.Bookmarks[0].ID != "user-bookmark" ||
		!strings.Contains(revised.Versions[1].Notes, "not a verbatim user transcript") {
		t.Fatalf("clean seed was not safely revised: %+v", revised)
	}
	if _, changed := reconcileYouTubeEditorialScript(revised, item, now); changed {
		t.Fatal("same editorial transcript added twice")
	}

	authored := *seed
	authored.Title = "My title"
	authored.YouTubeDesc = "My description"
	authored.Versions = append(append([]YouTubeScriptVersion(nil), seed.Versions...), YouTubeScriptVersion{
		ID: "ep-01:v2", ScriptID: "ep-01", VersionNumber: 2, Transcript: "My authored draft",
	})
	authored.ActiveVersionID = "ep-01:v2"
	authored.ActiveVersionNumber = 2
	authored.ProductionStatus = "recorded"
	withEditorial, changed := reconcileYouTubeEditorialScript(&authored, item, now)
	if !changed || len(withEditorial.Versions) != 3 || withEditorial.Versions[2].ID != "ep-01:v3" ||
		withEditorial.ActiveVersionID != authored.ActiveVersionID || withEditorial.Title != authored.Title ||
		withEditorial.YouTubeDesc != authored.YouTubeDesc || withEditorial.ProductionStatus != authored.ProductionStatus {
		t.Fatalf("authored script changed outside the new version: %+v", withEditorial)
	}

	editedV1 := *seed
	editedV1.Versions = []YouTubeScriptVersion{{ID: old.ID, ScriptID: old.ScriptID, VersionNumber: 1, Transcript: "Custom edited v1"}}
	withEditorial, changed = reconcileYouTubeEditorialScript(&editedV1, item, now)
	if !changed || withEditorial.ActiveVersionID != old.ID || withEditorial.Title != seed.Title {
		t.Fatalf("edited first version was activated or overwritten: %+v", withEditorial)
	}
	missingVersions := *seed
	missingVersions.Versions = nil
	if _, changed := reconcileYouTubeEditorialScript(&missingVersions, item, now); changed {
		t.Fatal("incomplete database record should not be rewritten")
	}

	newItem := item
	newItem.ID = "vision-array-city-language"
	newItem.CategoryID = "curriculum"
	newItem.BaselineDigest = ""
	created, changed := reconcileYouTubeEditorialScript(nil, newItem, now)
	if !changed || created.ProductionStatus != "draft" || created.ActiveVersionID != "vision-array-city-language:v1" ||
		created.Versions[0].Stage != "raw" {
		t.Fatalf("new editorial script was not created as a review draft: %+v", created)
	}
}

func TestYouTubeEditorialManifestMatchesBaselineSeed(t *testing.T) {
	root := findPrivateStudioRoot()
	requireStudioFixtureFile(t, root, "data/editorial-scripts.json")
	t.Setenv("YOUTUBE_STUDIO_ROOT", root)
	items := loadYouTubeEditorialScripts()
	if len(items) != 6 {
		t.Fatalf("expected six editorial scripts, got %d", len(items))
	}
	seedByID := make(map[string]*YouTubeScriptRecord)
	for _, seed := range buildSeedScriptsFromDisk() {
		seedByID[seed.ID] = seed
	}
	for _, item := range items {
		if item.BaselineDigest == "" {
			if seedByID[item.ID] != nil {
				t.Fatalf("new editorial script %s already has an old seed", item.ID)
			}
			continue
		}
		seed := seedByID[item.ID]
		if seed == nil || len(seed.Versions) != 1 ||
			youtubeEditorialBaselineDigest(seed, seed.Versions[0]) != item.BaselineDigest {
			t.Fatalf("baseline digest does not match seed %s", item.ID)
		}
	}
}

func requireStudioFixtureFile(t *testing.T, root, name string) {
	t.Helper()
	if _, err := os.Stat(filepath.Join(root, filepath.FromSlash(name))); os.IsNotExist(err) {
		t.Skipf("maintainer Studio fixture is unavailable: %s", name)
	} else if err != nil {
		t.Fatal(err)
	}
}

func TestYouTubeStudioDatabaseAPIs(t *testing.T) {
	t.Setenv("YOUTUBE_STUDIO_ROOT", youtubeStudioFixture(t))
	// Reset memory store for isolated test
	globalYouTubeMemStore.mu.Lock()
	globalYouTubeMemStore.seeded = false
	globalYouTubeMemStore.scripts = make(map[string]*YouTubeScriptRecord)
	globalYouTubeMemStore.articles = make(map[string]*StudioArticleRecord)
	globalYouTubeMemStore.mu.Unlock()

	owner := bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}}
	mux := bookMux(t, owner)

	// 1. GET /api/admin/youtube/library seeds initial episodes
	libRec := httptest.NewRecorder()
	mux.ServeHTTP(libRec, httptest.NewRequest(http.MethodGet, "/api/admin/youtube/library", nil))
	if libRec.Code != http.StatusOK {
		t.Fatalf("library status=%d body=%s", libRec.Code, libRec.Body.String())
	}
	var libOut struct {
		Scripts  []YouTubeScriptRecord `json:"scripts"`
		Articles []StudioArticleRecord `json:"articles"`
	}
	if err := json.Unmarshal(libRec.Body.Bytes(), &libOut); err != nil {
		t.Fatal(err)
	}
	if len(libOut.Scripts) == 0 {
		t.Fatal("expected seeded scripts from fixture")
	}

	// 2. POST /api/admin/youtube/scripts creates a new multi-version ready script
	createBody := `{
		"id": "custom-sliding-window",
		"title": "Sliding Window Masterclass",
		"categoryId": "patterns",
		"pattern": "Sliding Window",
		"difficulty": "Medium",
		"productionStatus": "ready",
		"transcript": "[00:00] Chapter 1: The Window Invariant\n[ON CAMERA]\nWelcome to the Sliding Window Masterclass.",
		"versionLabel": "v1 · Initial Draft",
		"stage": "raw",
		"tags": [{"tag": "sliding-window", "color": "sky"}, {"tag": "high-priority", "color": "amber"}]
	}`
	createRec := httptest.NewRecorder()
	mux.ServeHTTP(createRec, httptest.NewRequest(http.MethodPost, "/api/admin/youtube/scripts", bytes.NewBufferString(createBody)))
	if createRec.Code != http.StatusCreated {
		t.Fatalf("create status=%d body=%s", createRec.Code, createRec.Body.String())
	}
	var created YouTubeScriptRecord
	if err := json.Unmarshal(createRec.Body.Bytes(), &created); err != nil {
		t.Fatal(err)
	}
	if created.ID != "custom-sliding-window" || len(created.Versions) != 1 || len(created.Tags) != 2 {
		t.Fatalf("unexpected created script: %+v", created)
	}

	// 3. PUT /api/admin/youtube/scripts/{id} with createNewVersion=true creates v2 and updates tags in a single call
	updateBody := `{
		"title": "Sliding Window Masterclass (Polished)",
		"isBookmarked": true,
		"transcript": "[00:00] Chapter 1: The Window Invariant\n[ON CAMERA]\nPolished v2 script with block editor changes.",
		"createNewVersion": true,
		"versionLabel": "v2 · Block Editor Polish",
		"stage": "edited",
		"tags": [{"tag": "sliding-window", "color": "sky"}, {"tag": "camera-ready", "color": "emerald"}]
	}`
	updateRec := httptest.NewRecorder()
	mux.ServeHTTP(updateRec, httptest.NewRequest(http.MethodPut, "/api/admin/youtube/scripts/custom-sliding-window", bytes.NewBufferString(withStudioPrecondition(t, updateBody, created.UpdatedAt))))
	if updateRec.Code != http.StatusOK {
		t.Fatalf("update status=%d body=%s", updateRec.Code, updateRec.Body.String())
	}
	var updated YouTubeScriptRecord
	if err := json.Unmarshal(updateRec.Body.Bytes(), &updated); err != nil {
		t.Fatal(err)
	}
	if !updated.IsBookmarked || updated.ActiveVersionNumber != 2 || len(updated.Versions) != 2 || len(updated.Tags) != 2 || updated.Tags[1].Tag != "camera-ready" {
		t.Fatalf("expected 2 versions, bookmarked=true, and updated tags, got: %+v", updated)
	}

	// 4. POST /api/admin/youtube/scripts/{id}/bookmarks adds a line bookmark with note
	bmBody := `{
		"lineIndex": 2,
		"chapterTitle": "Chapter 1: The Window Invariant",
		"timestampLabel": "00:14",
		"excerpt": "Polished v2 script with block editor changes.",
		"note": "Pause for 1s and emphasize invariant here",
		"color": "amber"
	}`
	bmRec := httptest.NewRecorder()
	mux.ServeHTTP(bmRec, httptest.NewRequest(http.MethodPost, "/api/admin/youtube/scripts/custom-sliding-window/bookmarks", bytes.NewBufferString(bmBody)))
	if bmRec.Code != http.StatusCreated {
		t.Fatalf("bookmark status=%d body=%s", bmRec.Code, bmRec.Body.String())
	}
	var withBm YouTubeScriptRecord
	if err := json.Unmarshal(bmRec.Body.Bytes(), &withBm); err != nil {
		t.Fatal(err)
	}
	if len(withBm.Bookmarks) != 1 || withBm.Bookmarks[0].Note != "Pause for 1s and emphasize invariant here" {
		t.Fatalf("unexpected bookmarks: %+v", withBm.Bookmarks)
	}

	// 5. PUT /api/admin/youtube/articles/{slug} & PATCH status (published -> review -> unpublished)
	artBody := `{
		"title": "Two Sum: Check Before Store",
		"subtitle": "The complement invariant",
		"status": "published",
		"category": "Array & Hashing",
		"difficulty": "Beginner",
		"readMinutes": 7,
		"featured": true,
		"summary": "Why checking the hash map before inserting prevents self-pairing."
	}`
	artRec := httptest.NewRecorder()
	mux.ServeHTTP(artRec, httptest.NewRequest(http.MethodPut, "/api/admin/youtube/articles/two-sum-complement-lens", bytes.NewBufferString(artBody)))
	if artRec.Code != http.StatusOK {
		t.Fatalf("upsert article status=%d body=%s", artRec.Code, artRec.Body.String())
	}

	// Verify public /api/articles/published includes it when status="published"
	pubRec := httptest.NewRecorder()
	mux.ServeHTTP(pubRec, httptest.NewRequest(http.MethodGet, "/api/articles/published", nil))
	if pubRec.Code != http.StatusOK {
		t.Fatalf("public articles status=%d", pubRec.Code)
	}
	var pubOut struct {
		Articles     []StudioArticleRecord `json:"articles"`
		StatusBySlug map[string]string     `json:"statusBySlug"`
	}
	if err := json.Unmarshal(pubRec.Body.Bytes(), &pubOut); err != nil {
		t.Fatal(err)
	}
	if len(pubOut.Articles) != 1 || pubOut.StatusBySlug["two-sum-complement-lens"] != "published" {
		t.Fatalf("expected published article, got: %+v", pubOut)
	}
	// Anonymous readers get the live article, never the studio's notes or drafts.
	for _, internal := range []string{`"reviewNotes"`, `"stagedNote"`, `"versions"`, `"isStaged"`, `"isBookmarked"`} {
		if strings.Contains(pubRec.Body.String(), internal) {
			t.Fatalf("public articles leak %s: %s", internal, pubRec.Body.String())
		}
	}

	// Switch article status to "review"
	statusRec := httptest.NewRecorder()
	mux.ServeHTTP(statusRec, httptest.NewRequest(http.MethodPatch, "/api/admin/youtube/articles/two-sum-complement-lens/status", bytes.NewBufferString(`{"status":"review","reviewNotes":"Check memory room diagram"}`)))
	if statusRec.Code != http.StatusOK {
		t.Fatalf("patch status=%d", statusRec.Code)
	}

	// Verify public /api/articles/published now excludes the "review" article
	pubRec2 := httptest.NewRecorder()
	mux.ServeHTTP(pubRec2, httptest.NewRequest(http.MethodGet, "/api/articles/published", nil))
	if err := json.Unmarshal(pubRec2.Body.Bytes(), &pubOut); err != nil {
		t.Fatal(err)
	}
	if len(pubOut.Articles) != 0 || pubOut.StatusBySlug["two-sum-complement-lens"] != "review" {
		t.Fatalf("expected 0 published articles when in review, got: %+v", pubOut)
	}

	// 6. Verify in-place version metadata edit (stage, clearing notes) and retakes persistence on script
	inPlaceRec := httptest.NewRecorder()
	mux.ServeHTTP(inPlaceRec, httptest.NewRequest(
		http.MethodPut,
		"/api/admin/youtube/scripts/custom-sliding-window",
		bytes.NewBufferString(withStudioPrecondition(t, `{"stage":"final","notes":"","retakes":[{"time":"00:12","lineIndex":1,"text":"Polished v2 script"}]}`, withBm.UpdatedAt)),
	))
	if inPlaceRec.Code != http.StatusOK {
		t.Fatalf("in-place script update status=%d body=%s", inPlaceRec.Code, inPlaceRec.Body.String())
	}
	var inPlaceUpdated YouTubeScriptRecord
	if err := json.Unmarshal(inPlaceRec.Body.Bytes(), &inPlaceUpdated); err != nil {
		t.Fatal(err)
	}
	if len(inPlaceUpdated.Retakes) != 1 || inPlaceUpdated.Retakes[0].Time != "00:12" ||
		inPlaceUpdated.Versions[1].Stage != "final" || inPlaceUpdated.Versions[1].Notes != "" {
		t.Fatalf("expected retakes persisted and v2 stage=final notes='', got: %+v", inPlaceUpdated)
	}

	// 7. Verify article PUT preserves featured/isBookmarked when omitted and PATCH can clear reviewNotes to ""
	artSave2Rec := httptest.NewRecorder()
	mux.ServeHTTP(artSave2Rec, httptest.NewRequest(
		http.MethodPut,
		"/api/admin/youtube/articles/two-sum-complement-lens",
		bytes.NewBufferString(withStudioPrecondition(t, `{"title":"Two Sum: v2 Save","status":"published","createNewVersion":true,"versionLabel":"v2"}`, decodeStudioArticle(t, statusRec.Body.Bytes()).UpdatedAt)),
	))
	if artSave2Rec.Code != http.StatusOK {
		t.Fatalf("second article save status=%d body=%s", artSave2Rec.Code, artSave2Rec.Body.String())
	}
	var artSave2 StudioArticleRecord
	if err := json.Unmarshal(artSave2Rec.Body.Bytes(), &artSave2); err != nil {
		t.Fatal(err)
	}
	if !artSave2.Featured || artSave2.ActiveVersionNumber != 2 {
		t.Fatalf("expected featured=true preserved and activeVersionNumber=2, got: %+v", artSave2)
	}

	clearNotesRec := httptest.NewRecorder()
	mux.ServeHTTP(clearNotesRec, httptest.NewRequest(
		http.MethodPatch,
		"/api/admin/youtube/articles/two-sum-complement-lens/status",
		bytes.NewBufferString(`{"status":"published","reviewNotes":"","isBookmarked":true,"activeVersionNumber":1}`),
	))
	if clearNotesRec.Code != http.StatusOK {
		t.Fatalf("clear reviewNotes status=%d body=%s", clearNotesRec.Code, clearNotesRec.Body.String())
	}
	var clearedArt StudioArticleRecord
	if err := json.Unmarshal(clearNotesRec.Body.Bytes(), &clearedArt); err != nil {
		t.Fatal(err)
	}
	if clearedArt.ReviewNotes != "" || !clearedArt.IsBookmarked || clearedArt.ActiveVersionNumber != 1 {
		t.Fatalf("expected cleared reviewNotes='', isBookmarked=true, activeVersionNumber=1, got: %+v", clearedArt)
	}

	// 8. Verify studio preferences (teleprompterSettings) GET/PUT
	prefRec := httptest.NewRecorder()
	mux.ServeHTTP(prefRec, httptest.NewRequest(
		http.MethodPut,
		"/api/admin/youtube/preferences",
		bytes.NewBufferString(`{"teleprompterSettings":{"wpm":165,"fontSize":44}}`),
	))
	if prefRec.Code != http.StatusOK {
		t.Fatalf("PUT preferences status=%d body=%s", prefRec.Code, prefRec.Body.String())
	}
}

func TestYouTubeStudioArticleKeepsItsPublishDateAcrossFlagToggles(t *testing.T) {
	t.Setenv("YOUTUBE_STUDIO_ROOT", youtubeStudioFixture(t))
	globalYouTubeMemStore.mu.Lock()
	globalYouTubeMemStore.seeded = false
	globalYouTubeMemStore.scripts = make(map[string]*YouTubeScriptRecord)
	globalYouTubeMemStore.articles = make(map[string]*StudioArticleRecord)
	globalYouTubeMemStore.mu.Unlock()
	mux := bookMux(t, bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}})
	const path = "/api/admin/youtube/articles/publish-date-lens"
	send := func(method, url, body string) StudioArticleRecord {
		t.Helper()
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(method, url, bytes.NewBufferString(body)))
		if rec.Code != http.StatusOK {
			t.Fatalf("%s %s status=%d body=%s", method, url, rec.Code, rec.Body.String())
		}
		var out StudioArticleRecord
		if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
			t.Fatal(err)
		}
		return out
	}

	published := send(http.MethodPut, path, `{"title":"Publish date","status":"published"}`)
	if published.PublishedAt == nil {
		t.Fatal("a published article has no publish date")
	}
	firstPublished := *published.PublishedAt
	time.Sleep(2 * time.Millisecond)
	toggled := send(http.MethodPatch, path+"/status", `{"isBookmarked":true,"featured":true}`)
	if toggled.PublishedAt == nil || !toggled.PublishedAt.Equal(firstPublished) {
		t.Fatalf("bookmarking a live article re-dated it: %v -> %v", firstPublished, toggled.PublishedAt)
	}
	send(http.MethodPatch, path+"/status", `{"status":"unpublished"}`)
	time.Sleep(2 * time.Millisecond)
	republished := send(http.MethodPatch, path+"/status", `{"status":"published"}`)
	if republished.PublishedAt == nil || !republished.PublishedAt.After(firstPublished) {
		t.Fatalf("republishing must date the new release: %v", republished.PublishedAt)
	}
}

func TestYouTubeStudioArticleResponsesCarryVersionSummaries(t *testing.T) {
	t.Setenv("YOUTUBE_STUDIO_ROOT", youtubeStudioFixture(t))
	globalYouTubeMemStore.mu.Lock()
	globalYouTubeMemStore.seeded = false
	globalYouTubeMemStore.scripts = make(map[string]*YouTubeScriptRecord)
	globalYouTubeMemStore.articles = make(map[string]*StudioArticleRecord)
	globalYouTubeMemStore.mu.Unlock()
	mux := bookMux(t, bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}})
	const path = "/api/admin/youtube/articles/version-summary-lens"
	noVersionBodies := func(label string, rec *httptest.ResponseRecorder) {
		t.Helper()
		if rec.Code != http.StatusOK {
			t.Fatalf("%s status=%d body=%s", label, rec.Code, rec.Body.String())
		}
		if strings.Contains(rec.Body.String(), "body-of-v1") {
			t.Fatalf("%s carries a saved version's article body: %s", label, rec.Body.String())
		}
	}

	first := studioDo(t, mux, http.MethodPut, path, `{"title":"Versions","status":"review","create":true,"article":{"marker":"body-of-v1"}}`)
	if first.Code != http.StatusOK {
		t.Fatalf("create status=%d body=%s", first.Code, first.Body.String())
	}
	second := studioDo(t, mux, http.MethodPut, path, withStudioPrecondition(t, `{"title":"Versions","article":{"marker":"body-of-v2"},"createNewVersion":true}`, decodeStudioArticle(t, first.Body.Bytes()).UpdatedAt))
	noVersionBodies("save", second)
	if saved := decodeStudioArticle(t, second.Body.Bytes()); len(saved.Versions) != 2 || saved.ActiveVersionNumber != 2 ||
		!strings.Contains(string(saved.ArticleJSON), "body-of-v2") {
		t.Fatalf("save lost the version list or the live text: %+v", saved)
	}
	noVersionBodies("list", studioDo(t, mux, http.MethodGet, "/api/admin/youtube/articles", ""))
	noVersionBodies("library", studioDo(t, mux, http.MethodGet, "/api/admin/youtube/library", ""))

	// The server still holds every body, so switching versions restores v1.
	switched := studioDo(t, mux, http.MethodPatch, path+"/status", `{"activeVersionNumber":1}`)
	if switched.Code != http.StatusOK || !strings.Contains(string(decodeStudioArticle(t, switched.Body.Bytes()).ArticleJSON), "body-of-v1") {
		t.Fatalf("switching to v1 did not restore its text: %s", switched.Body.String())
	}
}

func TestYouTubeStudioOpenAICopilot(t *testing.T) {
	// Mock an OpenAI /v1/chat/completions server
	openAIServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/chat/completions" {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{
			"choices": [{
				"message": {
					"content": "[00:00] Chapter 1: OpenAI Live Polish\n[ON CAMERA]\nCheck the complement in the hash map before storing the current index.\nKEY IDEA: Query before insert."
				}
			}],
			"usage": {"prompt_tokens": 120, "completion_tokens": 45, "total_tokens": 165}
		}`))
	}))
	defer openAIServer.Close()

	t.Setenv("OPENAI_BASE_URL", openAIServer.URL)
	routeOpenAIToStub(t, openAIServer)
	t.Setenv("OPENAI_API_KEY", "")

	globalYouTubeAIConfig.mu.Lock()
	globalYouTubeAIConfig.apiKey = ""
	globalYouTubeAIConfig.model = "gpt-4o"
	globalYouTubeAIConfig.mu.Unlock()

	owner := bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}}
	mux := bookMux(t, owner)

	// 1. Check initial AI status (unconfigured -> uses studio-engine fallback)
	statusRec := httptest.NewRecorder()
	mux.ServeHTTP(statusRec, httptest.NewRequest(http.MethodGet, "/api/admin/youtube/ai/status", nil))
	if statusRec.Code != http.StatusOK {
		t.Fatalf("ai status code=%d body=%s", statusRec.Code, statusRec.Body.String())
	}
	var st YouTubeStudioAIStatusResponse
	if err := json.Unmarshal(statusRec.Body.Bytes(), &st); err != nil {
		t.Fatal(err)
	}
	if st.Configured {
		t.Fatalf("expected initial Configured=false, got %+v", st)
	}

	// 2. Generate script_to_article without key -> returns deterministic studio-engine output
	genFallbackRec := httptest.NewRecorder()
	mux.ServeHTTP(genFallbackRec, httptest.NewRequest(
		http.MethodPost,
		"/api/admin/youtube/ai/generate",
		bytes.NewBufferString(`{"action":"script_to_article","title":"Two Sum","pattern":"Arrays & Hashing","transcript":"[00:00] Chapter 1: Hook\nCheck before insert."}`),
	))
	if genFallbackRec.Code != http.StatusOK {
		t.Fatalf("generate fallback code=%d body=%s", genFallbackRec.Code, genFallbackRec.Body.String())
	}
	var genFallback YouTubeStudioAIGenerateResponse
	if err := json.Unmarshal(genFallbackRec.Body.Bytes(), &genFallback); err != nil {
		t.Fatal(err)
	}
	if genFallback.Source != "studio-engine" || genFallback.ArticleBody == "" {
		t.Fatalf("expected studio-engine article body, got %+v", genFallback)
	}

	// 3. Configure OpenAI API key via POST /api/admin/youtube/ai/config and run live OpenAI generation
	cfgRec := httptest.NewRecorder()
	mux.ServeHTTP(cfgRec, httptest.NewRequest(
		http.MethodPost,
		"/api/admin/youtube/ai/config",
		bytes.NewBufferString(`{"apiKey":"sk-test-openai-live-key-123456","model":"gpt-4o"}`),
	))
	if cfgRec.Code != http.StatusOK {
		t.Fatalf("ai config code=%d body=%s", cfgRec.Code, cfgRec.Body.String())
	}
	if err := json.Unmarshal(cfgRec.Body.Bytes(), &st); err != nil {
		t.Fatal(err)
	}
	if !st.Configured || st.ActiveModel != "gpt-4o" {
		t.Fatalf("expected Configured=true with gpt-4o, got %+v", st)
	}

	genLiveRec := httptest.NewRecorder()
	mux.ServeHTTP(genLiveRec, httptest.NewRequest(
		http.MethodPost,
		"/api/admin/youtube/ai/generate",
		bytes.NewBufferString(`{"action":"script_polish","title":"Two Sum","pattern":"Arrays & Hashing","transcript":"Draft script"}`),
	))
	if genLiveRec.Code != http.StatusOK {
		t.Fatalf("generate live code=%d body=%s", genLiveRec.Code, genLiveRec.Body.String())
	}
	var genLive YouTubeStudioAIGenerateResponse
	if err := json.Unmarshal(genLiveRec.Body.Bytes(), &genLive); err != nil {
		t.Fatal(err)
	}
	if genLive.Source != "openai" || genLive.Model != "gpt-4o" || genLive.Transcript == "" {
		t.Fatalf("expected live openai completion, got %+v", genLive)
	}

	// 4. Verify profile-scoped AI config isolation & UTF-8 safe truncation
	adminA := bookAuth{profile: &identitykit.Profile{ID: "admin-a", AdminRole: "owner"}}
	adminB := bookAuth{profile: &identitykit.Profile{ID: "admin-b", AdminRole: "admin"}}
	muxA := bookMux(t, adminA)
	muxB := bookMux(t, adminB)

	cfgARec := httptest.NewRecorder()
	muxA.ServeHTTP(cfgARec, httptest.NewRequest(
		http.MethodPost,
		"/api/admin/youtube/ai/config",
		bytes.NewBufferString(`{"apiKey":"sk-admin-a-secret-key-9999","model":"o3-mini"}`),
	))
	if cfgARec.Code != http.StatusOK {
		t.Fatalf("adminA config status=%d", cfgARec.Code)
	}
	statusBRec := httptest.NewRecorder()
	muxB.ServeHTTP(statusBRec, httptest.NewRequest(http.MethodGet, "/api/admin/youtube/ai/status", nil))
	var stB YouTubeStudioAIStatusResponse
	if err := json.Unmarshal(statusBRec.Body.Bytes(), &stB); err != nil {
		t.Fatal(err)
	}
	if stB.Configured || stB.KeyHint != "" {
		t.Fatalf("expected adminB not to see adminA session key, got %+v", stB)
	}

	if got := truncateForPrompt("Hello — world → test", 8); !strings.HasPrefix(got, "Hello — ") {
		t.Fatalf("expected UTF-8 rune-safe truncation, got %q", got)
	}
}

func TestYouTubeStudioReal511CorpusLoading(t *testing.T) {
	realRoot, err := filepath.Abs(findPrivateStudioRoot())
	if err != nil {
		t.Fatal(err)
	}
	requireStudioFixtureFile(t, realRoot, "js/data/linear-video-imports.js")
	t.Setenv("YOUTUBE_STUDIO_ROOT", realRoot)

	scripts := buildSeedScriptsFromDisk()
	if len(scripts) != 511 {
		t.Fatalf("expected exactly 511 scripts in real corpus, got %d", len(scripts))
	}

	categories := make(map[string]int)
	var twoSum, twoSumNarrative, twoSumShowcase *YouTubeScriptRecord
	for _, s := range scripts {
		categories[s.CategoryID]++
		switch s.ID {
		case "pe-two-sum-hash-map":
			twoSum = s
		case "ep-two-sum-narrative":
			twoSumNarrative = s
		case "ep-two-sum-showcase":
			twoSumShowcase = s
		}
	}
	if twoSum == nil {
		t.Fatal("expected pe-two-sum-hash-map in real corpus")
	}
	if !twoSum.IsArchived || twoSum.IsStaged || twoSum.ThumbnailIdea == "" {
		t.Fatalf("expected pe-two-sum-hash-map archived, unstaged, with a thumbnailIdea, got archived=%v staged=%v thumb=%q", twoSum.IsArchived, twoSum.IsStaged, twoSum.ThumbnailIdea)
	}
	if len(twoSum.Versions) != 4 {
		t.Fatalf("expected 4 paired versions (v1 Problem, v2 Method, v3 Merged, v4 Flagship) on pe-two-sum-hash-map, got %d", len(twoSum.Versions))
	}
	if twoSumNarrative == nil || twoSumNarrative.CategoryID != "patterns" || !twoSumNarrative.IsArchived {
		t.Fatalf("expected ep-two-sum-narrative in patterns and archived, got %+v", twoSumNarrative)
	}
	if twoSumShowcase == nil || twoSumShowcase.CategoryID != "patterns" {
		t.Fatalf("expected ep-two-sum-showcase in patterns, got %+v", twoSumShowcase)
	}
	for _, wantCat := range []string{"flagship", "merged", "patterns", "problems", "methods", "platform", "curriculum", "founder", "campaigns", "shorts", "archive"} {
		if categories[wantCat] == 0 {
			t.Fatalf("expected category %q to have scripts, got 0 (map=%v)", wantCat, categories)
		}
	}

}

func TestStudioSeedsArticlesWithoutPrivateScripts(t *testing.T) {
	t.Setenv("YOUTUBE_STUDIO_ROOT", studioSeedFixture(t))
	if articles := buildSeedArticlesFromDisk(); len(articles) != 21 {
		t.Fatalf("expected 21 seeded studio articles, got %d", len(articles))
	}
}

func TestYouTubeStudioPostgresEndToEndPersistence(t *testing.T) {
	realRoot, err := filepath.Abs(findPrivateStudioRoot())
	if err != nil {
		t.Fatal(err)
	}
	requireStudioFixtureFile(t, realRoot, "js/data/linear-video-imports.js")
	// TEST_DATABASE_URL only, fully migrated: this test truncates the studio
	// tables, so it must never fall back to a shared local database, and the
	// seed reads tables from later migrations (345 and 348 tombstones).
	pool := studioTestDB(t)
	ctx := context.Background()

	// Clean tables before running E2E check
	_, _ = pool.Exec(ctx, `TRUNCATE TABLE public.youtube_scripts, public.youtube_script_tombstones, public.youtube_studio_preferences CASCADE`)
	_, _ = pool.Exec(ctx, `DELETE FROM crm_ops.documents WHERE doc_kind = 'studio_article'`)
	_, _ = pool.Exec(ctx, `DELETE FROM crm_ops.document_tombstones`)

	t.Setenv("YOUTUBE_STUDIO_ROOT", realRoot)

	// The row only anchors the audit log's actor. Only the configured platform
	// address may hold the owner role (migration 335: profiles_owner_email_check
	// and one owner per database), so the fixture is a plain admin; the request
	// still runs as the owner bookAuth below supplies.
	const studioActorID = "5e1d0c4a-7a43-4c55-9d0e-6b1f3a2c9e10"
	if _, err := pool.Exec(ctx, `
insert into public.profiles
  (id, email, display_name, is_anonymous, is_admin, admin_role, plan_id, subscription_status)
values ($1, 'studio-e2e@linearbits.com', 'Studio E2E', false, false, 'admin', 'free', 'none')
on conflict (id) do nothing`, studioActorID); err != nil {
		t.Fatal(err)
	}
	started := time.Now().Add(-time.Second)

	db := database.NewDB(pool)
	owner := bookAuth{profile: &identitykit.Profile{ID: studioActorID, AdminRole: "owner"}}
	mux := http.NewServeMux()
	NewHandler(db, nil, owner).Register(mux)

	// 1. GET /api/admin/youtube/library seeds the corpus and two editorial drafts into PostgreSQL
	libRec := httptest.NewRecorder()
	mux.ServeHTTP(libRec, httptest.NewRequest(http.MethodGet, "/api/admin/youtube/library", nil))
	if libRec.Code != http.StatusOK {
		t.Fatalf("GET /api/admin/youtube/library status=%d body=%s", libRec.Code, libRec.Body.String())
	}

	var scriptCount, versionCount, tagCount int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM public.youtube_scripts`).Scan(&scriptCount); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM public.youtube_script_versions`).Scan(&versionCount); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM public.youtube_script_tags`).Scan(&tagCount); err != nil {
		t.Fatal(err)
	}
	if scriptCount < 513 {
		t.Fatalf("expected >= 513 rows in public.youtube_scripts, got %d", scriptCount)
	}
	if versionCount < 720 {
		t.Fatalf("expected >= 720 multi-version rows in public.youtube_script_versions, got %d", versionCount)
	}
	if tagCount < 600 {
		t.Fatalf("expected >= 600 rows in public.youtube_script_tags, got %d", tagCount)
	}

	// 2. Save a new version v5 on pe-two-sum-hash-map in PostgreSQL
	v5Rec := httptest.NewRecorder()
	mux.ServeHTTP(v5Rec, httptest.NewRequest(
		http.MethodPost,
		"/api/admin/youtube/scripts/pe-two-sum-hash-map/versions",
		bytes.NewBufferString(`{"versionLabel":"v5 · Camera Ready Polish","stage":"final","title":"Two Sum v5","transcript":"[00:00] Chapter 1: Hook\n[ON CAMERA]\nCamera ready v5 transcript."}`),
	))
	if v5Rec.Code != http.StatusCreated {
		t.Fatalf("POST version status=%d body=%s", v5Rec.Code, v5Rec.Body.String())
	}

	var twoSumVersions int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM public.youtube_script_versions WHERE script_id = 'pe-two-sum-hash-map'`).Scan(&twoSumVersions); err != nil {
		t.Fatal(err)
	}
	if twoSumVersions != 5 {
		t.Fatalf("expected 5 versions in PostgreSQL for pe-two-sum-hash-map, got %d", twoSumVersions)
	}

	// 3. Add a line bookmark in PostgreSQL
	bmRec := httptest.NewRecorder()
	mux.ServeHTTP(bmRec, httptest.NewRequest(
		http.MethodPost,
		"/api/admin/youtube/scripts/pe-two-sum-hash-map/bookmarks",
		bytes.NewBufferString(`{"lineIndex":1,"chapterTitle":"Chapter 1: Hook","timestampLabel":"00:05","excerpt":"Camera ready v5 transcript.","note":"Hold eye contact","color":"emerald"}`),
	))
	if bmRec.Code != http.StatusCreated {
		t.Fatalf("POST bookmark status=%d body=%s", bmRec.Code, bmRec.Body.String())
	}
	var bmCount int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM public.youtube_script_bookmarks WHERE script_id = 'pe-two-sum-hash-map'`).Scan(&bmCount); err != nil {
		t.Fatal(err)
	}
	if bmCount != 1 {
		t.Fatalf("expected 1 bookmark in PostgreSQL, got %d", bmCount)
	}
	// Another script naming that bookmark's id must not rewrite it.
	var victimID, otherScript string
	if err := pool.QueryRow(ctx, `SELECT id FROM public.youtube_script_bookmarks WHERE script_id = 'pe-two-sum-hash-map'`).Scan(&victimID); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `SELECT id FROM public.youtube_scripts WHERE id <> 'pe-two-sum-hash-map' ORDER BY id LIMIT 1`).Scan(&otherScript); err != nil {
		t.Fatal(err)
	}
	crossRec := httptest.NewRecorder()
	mux.ServeHTTP(crossRec, httptest.NewRequest(
		http.MethodPost,
		"/api/admin/youtube/scripts/"+otherScript+"/bookmarks",
		bytes.NewBufferString(`{"id":"`+victimID+`","lineIndex":3,"note":"hijack"}`),
	))
	if crossRec.Code != http.StatusCreated {
		t.Fatalf("POST cross-script bookmark status=%d body=%s", crossRec.Code, crossRec.Body.String())
	}
	var victimScript, victimNote string
	if err := pool.QueryRow(ctx, `SELECT script_id, note FROM public.youtube_script_bookmarks WHERE id = $1`, victimID).Scan(&victimScript, &victimNote); err != nil {
		t.Fatal(err)
	}
	if victimScript != "pe-two-sum-hash-map" || victimNote != "Hold eye contact" {
		t.Fatalf("another script's bookmark was rewritten: script=%q note=%q", victimScript, victimNote)
	}

	// 4. Upsert an article and transition status (published -> review -> unpublished) in PostgreSQL.
	// The bundled seed already stored this slug, so the edit carries its version.
	var seededArticleAt time.Time
	if err := pool.QueryRow(ctx, `SELECT updated_at FROM crm_ops.documents WHERE doc_kind = 'studio_article' AND slug = 'why-you-remember-the-road'`).Scan(&seededArticleAt); err != nil && !errors.Is(err, pgx.ErrNoRows) {
		t.Fatal(err)
	}
	artRec := httptest.NewRecorder()
	mux.ServeHTTP(artRec, httptest.NewRequest(
		http.MethodPut,
		"/api/admin/youtube/articles/why-you-remember-the-road",
		bytes.NewBufferString(withStudioPrecondition(t, `{"title":"Why You Remember the Road","subtitle":"Spatial memory","status":"published","category":"Memory science","readMinutes":8}`, seededArticleAt)),
	))
	if artRec.Code != http.StatusOK {
		t.Fatalf("PUT article status=%d body=%s", artRec.Code, artRec.Body.String())
	}
	patchRec := httptest.NewRecorder()
	mux.ServeHTTP(patchRec, httptest.NewRequest(
		http.MethodPatch,
		"/api/admin/youtube/articles/why-you-remember-the-road/status",
		bytes.NewBufferString(`{"status":"review","reviewNotes":"Ready for final copyedit"}`),
	))
	if patchRec.Code != http.StatusOK {
		t.Fatalf("PATCH article status=%d body=%s", patchRec.Code, patchRec.Body.String())
	}
	var dbArticleStatus, dbReviewNotes string
	if err := pool.QueryRow(ctx, `SELECT status, coalesce(review_notes, '') FROM crm_ops.documents WHERE doc_kind = 'studio_article' AND slug = 'why-you-remember-the-road'`).Scan(&dbArticleStatus, &dbReviewNotes); err != nil {
		t.Fatal(err)
	}
	if dbArticleStatus != "review" || dbReviewNotes != "Ready for final copyedit" {
		t.Fatalf("unexpected PostgreSQL article state: status=%q notes=%q", dbArticleStatus, dbReviewNotes)
	}

	// 5. Clear reviewNotes via PATCH and verify PostgreSQL stores empty string
	clearPatchRec := httptest.NewRecorder()
	mux.ServeHTTP(clearPatchRec, httptest.NewRequest(
		http.MethodPatch,
		"/api/admin/youtube/articles/why-you-remember-the-road/status",
		bytes.NewBufferString(`{"status":"published","reviewNotes":"","featured":true,"isBookmarked":true}`),
	))
	if clearPatchRec.Code != http.StatusOK {
		t.Fatalf("PATCH clear reviewNotes status=%d body=%s", clearPatchRec.Code, clearPatchRec.Body.String())
	}
	var dbFeatured, dbBookmarked bool
	if err := pool.QueryRow(ctx, `SELECT status, coalesce(review_notes, ''), featured, is_bookmarked FROM crm_ops.documents WHERE doc_kind = 'studio_article' AND slug = 'why-you-remember-the-road'`).Scan(&dbArticleStatus, &dbReviewNotes, &dbFeatured, &dbBookmarked); err != nil {
		t.Fatal(err)
	}
	if dbArticleStatus != "published" || dbReviewNotes != "" || !dbFeatured || !dbBookmarked {
		t.Fatalf("expected published, empty review_notes, featured=true, bookmarked=true in PostgreSQL; got status=%q notes=%q featured=%v bookmarked=%v", dbArticleStatus, dbReviewNotes, dbFeatured, dbBookmarked)
	}
	// Pulling an article from readers and putting it back are both on the record.
	var publishAudits, unpublishAudits int
	if err := pool.QueryRow(ctx, `
select count(*) filter (where action = 'publish'), count(*) filter (where action = 'unpublish')
from kernel.audit_logs
where resource = 'studio_articles' and record_id = 'why-you-remember-the-road'
  and actor_profile_id = $1 and created_at >= $2`, studioActorID, started).Scan(&publishAudits, &unpublishAudits); err != nil {
		t.Fatal(err)
	}
	if publishAudits < 1 || unpublishAudits < 1 {
		t.Fatalf("status changes were not audited: publish=%d unpublish=%d", publishAudits, unpublishAudits)
	}

	// 6. Persist teleprompter settings & AI config in PostgreSQL youtube_studio_preferences
	prefRec := httptest.NewRecorder()
	mux.ServeHTTP(prefRec, httptest.NewRequest(
		http.MethodPut,
		"/api/admin/youtube/preferences",
		bytes.NewBufferString(`{"aiModel":"o3-mini","teleprompterSettings":{"wpm":160,"fontSize":42}}`),
	))
	if prefRec.Code != http.StatusOK {
		t.Fatalf("PUT preferences status=%d body=%s", prefRec.Code, prefRec.Body.String())
	}
	var dbModel string
	if err := pool.QueryRow(ctx, `SELECT ai_model FROM public.youtube_studio_preferences WHERE profile_id = $1`, studioActorID).Scan(&dbModel); err != nil {
		t.Fatal(err)
	}
	if dbModel != "o3-mini" {
		t.Fatalf("expected ai_model='o3-mini' in PostgreSQL youtube_studio_preferences, got %q", dbModel)
	}
}

func TestYouTubeStudioScriptArchiveRoundTrip(t *testing.T) {
	t.Setenv("YOUTUBE_STUDIO_ROOT", youtubeStudioFixture(t))
	globalYouTubeMemStore.mu.Lock()
	globalYouTubeMemStore.seeded = false
	globalYouTubeMemStore.scripts = make(map[string]*YouTubeScriptRecord)
	globalYouTubeMemStore.articles = make(map[string]*StudioArticleRecord)
	globalYouTubeMemStore.mu.Unlock()

	mux := bookMux(t, bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}})
	var last time.Time
	put := func(body string) YouTubeScriptRecord {
		t.Helper()
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPut, "/api/admin/youtube/scripts/archive-me", bytes.NewBufferString(withStudioPrecondition(t, body, last))))
		if rec.Code != http.StatusOK {
			t.Fatalf("put status=%d body=%s", rec.Code, rec.Body.String())
		}
		var out YouTubeScriptRecord
		if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
			t.Fatal(err)
		}
		last = out.UpdatedAt
		return out
	}

	put(`{"title":"Archive me","isStaged":true,"transcript":"[00:00] Chapter 1: Intro\nHello."}`)
	archived := put(`{"isArchived":true}`)
	if !archived.IsArchived || archived.ArchivedAt == "" || archived.IsStaged {
		t.Fatalf("archive should set archivedAt and leave the Current story: %+v", archived)
	}
	var meta map[string]any
	if err := json.Unmarshal(archived.MetadataJSON, &meta); err != nil || meta["isArchived"] != true {
		t.Fatalf("archive flag must persist in metadata, got %s", archived.MetadataJSON)
	}

	restored := put(`{"isArchived":false}`)
	if restored.IsArchived || restored.ArchivedAt != "" {
		t.Fatalf("unarchive should clear the flag: %+v", restored)
	}
}

// Filing a script away is not an edit: it keeps updatedAt, an archived script
// cannot be staged as the Current story, and a save from a tab that predates
// the archive does not bring it back.
func TestYouTubeStudioScriptArchiveIsNotAnEdit(t *testing.T) {
	t.Setenv("YOUTUBE_STUDIO_ROOT", youtubeStudioFixture(t))
	globalYouTubeMemStore.mu.Lock()
	globalYouTubeMemStore.seeded = false
	globalYouTubeMemStore.scripts = make(map[string]*YouTubeScriptRecord)
	globalYouTubeMemStore.articles = make(map[string]*StudioArticleRecord)
	globalYouTubeMemStore.mu.Unlock()

	mux := bookMux(t, bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}})
	do := func(method, path, body string) *httptest.ResponseRecorder {
		t.Helper()
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(method, path, bytes.NewBufferString(body)))
		if rec.Code != http.StatusOK {
			t.Fatalf("%s %s status=%d body=%s", method, path, rec.Code, rec.Body.String())
		}
		return rec
	}
	var last time.Time
	put := func(body string) YouTubeScriptRecord {
		t.Helper()
		var out YouTubeScriptRecord
		if err := json.Unmarshal(do(http.MethodPut, "/api/admin/youtube/scripts/keep-date", withStudioPrecondition(t, body, last)).Body.Bytes(), &out); err != nil {
			t.Fatal(err)
		}
		last = out.UpdatedAt
		return out
	}

	created := put(`{"title":"Keep date","transcript":"[00:00] Chapter 1: Intro\nHello."}`)
	time.Sleep(5 * time.Millisecond)
	archived := put(`{"isArchived":true}`)
	if !archived.IsArchived || !archived.UpdatedAt.Equal(created.UpdatedAt) {
		t.Fatalf("archive moved updatedAt: %v -> %v", created.UpdatedAt, archived.UpdatedAt)
	}
	// The archive kept updatedAt, so a tab that loaded the script before it
	// still matches; a save that does not mention the archive keeps it.
	if stale := put(`{"keyConcept":"older tab"}`); !stale.IsArchived || stale.ArchivedAt != archived.ArchivedAt {
		t.Fatalf("a save from an older tab brought the archived script back: %+v", stale)
	}
	if staged := put(`{"isStaged":true}`); staged.IsStaged || !staged.IsArchived {
		t.Fatalf("an archived script was staged: %+v", staged)
	}
}

// withStudioPrecondition adds the expectedUpdatedAt an edit of a saved studio
// record must carry; a zero time (a create) leaves the body as it is.
func withStudioPrecondition(t *testing.T, body string, at time.Time) string {
	t.Helper()
	if at.IsZero() {
		return body
	}
	var m map[string]any
	if err := json.Unmarshal([]byte(body), &m); err != nil {
		t.Fatalf("precondition body %s: %v", body, err)
	}
	m["expectedUpdatedAt"] = at.UTC().Format(time.RFC3339Nano)
	out, err := json.Marshal(m)
	if err != nil {
		t.Fatal(err)
	}
	return string(out)
}

// An article status the studio does not know ("draft", a typo) used to
// publish the article, and a new slug saved without a status went live. Both
// now fail closed, and a create never overwrites a stored slug.
func TestStudioArticleStatusFailsClosed(t *testing.T) {
	t.Setenv("YOUTUBE_STUDIO_ROOT", youtubeStudioFixture(t))
	resetStudioMemStore(t)
	mux := bookMux(t, bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}})
	const path = "/api/admin/youtube/articles/fail-closed-article"

	for _, body := range []string{`{"title":"Typo","status":"Unpublish"}`, `{"title":"Draft","status":"draft"}`} {
		if rec := studioDo(t, mux, http.MethodPut, path, body); rec.Code != http.StatusBadRequest {
			t.Fatalf("PUT %s status=%d body=%s, want 400", body, rec.Code, rec.Body.String())
		}
	}
	if studioListHas(t, mux, "fail-closed-article") {
		t.Fatal("a refused status created the article")
	}
	created := studioDo(t, mux, http.MethodPut, path, `{"title":"New","create":true}`)
	if created.Code != http.StatusOK {
		t.Fatalf("create status=%d body=%s", created.Code, created.Body.String())
	}
	if got := decodeStudioArticle(t, created.Body.Bytes()); got.Status != "review" || got.PublishedAt != nil {
		t.Fatalf("a new article without a status went live: %+v", got)
	}
	if rec := studioDo(t, mux, http.MethodPut, path, `{"title":"Overwrite","status":"published","create":true}`); rec.Code != http.StatusConflict {
		t.Fatalf("create over a stored slug status=%d body=%s, want 409", rec.Code, rec.Body.String())
	}
	if rec := studioDo(t, mux, http.MethodPut, path, `{"title":"No precondition"}`); rec.Code != http.StatusPreconditionRequired {
		t.Fatalf("unconditional article edit status=%d body=%s, want 428", rec.Code, rec.Body.String())
	}
	if rec := studioDo(t, mux, http.MethodPatch, path+"/status", `{"status":"live"}`); rec.Code != http.StatusBadRequest {
		t.Fatalf("PATCH unknown status=%d body=%s, want 400", rec.Code, rec.Body.String())
	}
	globalYouTubeMemStore.mu.RLock()
	stored := globalYouTubeMemStore.articles["fail-closed-article"]
	globalYouTubeMemStore.mu.RUnlock()
	if stored.Title != "New" || stored.Status != "review" {
		t.Fatalf("a refused save was written: %+v", stored)
	}
	if normalizeArticleStatus("draft") != "review" {
		t.Fatal("an unknown stored status must read as review, never published")
	}
}

// The Learn app ships bundled articles, so deleting the studio row of an
// unpublished one made it read as published again. A delete now leaves a bare
// unpublished overlay instead, and a stale delete is refused.
func TestStudioDeletingABundledArticleKeepsItHidden(t *testing.T) {
	t.Setenv("YOUTUBE_STUDIO_ROOT", studioSeedFixture(t))
	resetStudioMemStore(t)
	mux := bookMux(t, bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}})
	const slug = "two-winters"
	path := "/api/admin/youtube/articles/" + slug

	hidden := studioDo(t, mux, http.MethodPatch, path+"/status", `{"status":"unpublished"}`)
	if hidden.Code != http.StatusOK {
		t.Fatalf("unpublish status=%d body=%s", hidden.Code, hidden.Body.String())
	}
	v1 := studioUpdatedAt(t, hidden)
	time.Sleep(3 * time.Millisecond)
	edited := studioDo(t, mux, http.MethodPut, path, `{"title":"Two winters, edited","article":{"title":"Two winters, edited","blocks":[]},"expectedUpdatedAt":"`+v1+`"}`)
	if edited.Code != http.StatusOK {
		t.Fatalf("edit status=%d body=%s", edited.Code, edited.Body.String())
	}
	if rec := studioDo(t, mux, http.MethodDelete, path+"?expectedUpdatedAt="+url.QueryEscape(v1), ""); rec.Code != http.StatusConflict {
		t.Fatalf("stale delete status=%d body=%s, want 409", rec.Code, rec.Body.String())
	}
	deleted := studioDo(t, mux, http.MethodDelete, path+"?expectedUpdatedAt="+url.QueryEscape(studioUpdatedAt(t, edited)), "")
	if deleted.Code != http.StatusOK {
		t.Fatalf("delete status=%d body=%s", deleted.Code, deleted.Body.String())
	}
	var out struct {
		Article StudioArticleRecord `json:"article"`
	}
	if err := json.Unmarshal(deleted.Body.Bytes(), &out); err != nil || out.Article.Status != "unpublished" {
		t.Fatalf("a bundled delete must answer with its unpublished overlay: %s (%v)", deleted.Body.String(), err)
	}

	public := studioDo(t, mux, http.MethodGet, "/api/articles/published", "")
	var pub struct {
		StatusBySlug map[string]string `json:"statusBySlug"`
	}
	if err := json.Unmarshal(public.Body.Bytes(), &pub); err != nil {
		t.Fatal(err)
	}
	if pub.StatusBySlug[slug] != "unpublished" {
		t.Fatalf("deleting a bundled article published it again: %s", public.Body.String())
	}
	globalYouTubeMemStore.mu.RLock()
	overlay := globalYouTubeMemStore.articles[slug]
	_, tombstoned := globalYouTubeMemStore.articleTombstones[slug]
	globalYouTubeMemStore.mu.RUnlock()
	if overlay == nil || overlay.Title != slug || string(overlay.ArticleJSON) != "{}" || tombstoned {
		t.Fatalf("the studio copy should be gone, leaving a bare overlay: %+v tombstoned=%v", overlay, tombstoned)
	}
}
