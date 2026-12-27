package youtubestudio

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// An operator who edited the editorial version in place left no version equal
// to the manifest text, so every process start appended the canonical draft
// again. The applied draft is now recorded in the script's metadata.
func TestReconcileEditorialSkipsADraftEditedInPlace(t *testing.T) {
	now := time.Date(2026, 11, 3, 0, 0, 0, 0, time.UTC)
	item := youtubeEditorialScript{
		ID: "ep-edit", CategoryID: "platform", Title: "Editorial",
		Transcript: "[00:00] Chapter 1: Hook\nThe manifest text.", ChaptersJSON: json.RawMessage(`[]`),
	}
	created, changed := reconcileYouTubeEditorialScript(nil, item, now)
	if !changed || scriptEditorialDigest(created) != youtubeEditorialDigest(item) {
		t.Fatalf("a created editorial script does not record its draft: %s", created.MetadataJSON)
	}
	edited := cloneScriptRecord(created)
	edited.Versions[0].Transcript = "The operator rewrote this in place."
	if _, changed := reconcileYouTubeEditorialScript(edited, item, now); changed {
		t.Fatal("the editorial draft was appended again after an in-place edit")
	}

	// A row reconciled before the digest existed: its editorial version is there.
	legacy := cloneScriptRecord(edited)
	legacy.MetadataJSON = json.RawMessage(`{}`)
	if _, changed := reconcileYouTubeEditorialScript(legacy, item, now); changed {
		t.Fatal("a legacy row's edited editorial draft was appended again")
	}

	// A new manifest draft still lands once, and only once.
	revised := item
	revised.Transcript = "[00:00] Chapter 1: Hook\nA revised manifest text."
	next, changed := reconcileYouTubeEditorialScript(edited, revised, now)
	if !changed || len(next.Versions) != 2 || scriptEditorialDigest(next) != youtubeEditorialDigest(revised) {
		t.Fatalf("a revised manifest draft was not appended: changed=%v versions=%d", changed, len(next.Versions))
	}
	next.Versions[1].Transcript = "Edited again."
	if _, changed := reconcileYouTubeEditorialScript(next, revised, now); changed {
		t.Fatal("the revised draft was appended twice")
	}
}

func TestStudioScriptEstimatedMinutesLivesInMetadata(t *testing.T) {
	rec := &YouTubeScriptRecord{EstimatedMinutes: 12, MetadataJSON: json.RawMessage(`{"other":1}`)}
	syncScriptMetadataStaged(rec)
	loaded := &YouTubeScriptRecord{MetadataJSON: rec.MetadataJSON}
	hydrateScriptMetadataStaged(loaded)
	if loaded.EstimatedMinutes != 12 || !strings.Contains(string(rec.MetadataJSON), `"other":1`) {
		t.Fatalf("estimatedMinutes did not round-trip through metadata: %s", rec.MetadataJSON)
	}
	rec.EstimatedMinutes = 0
	syncScriptMetadataStaged(rec)
	if strings.Contains(string(rec.MetadataJSON), "estimatedMinutes") {
		t.Fatalf("a cleared runtime stayed in metadata: %s", rec.MetadataJSON)
	}
}

func studioScriptBody(t *testing.T, raw []byte) YouTubeScriptRecord {
	t.Helper()
	var out YouTubeScriptRecord
	if err := json.Unmarshal(raw, &out); err != nil {
		t.Fatal(err)
	}
	return out
}

func TestStudioScriptPutValidatesAndClears(t *testing.T) {
	t.Setenv("YOUTUBE_STUDIO_ROOT", youtubeStudioFixture(t))
	resetStudioMemStore(t)
	mux := bookMux(t, bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}})
	const id = "custom-input-rules"

	for _, bad := range []string{"Has Spaces", "../escape", strings.Repeat("a", 121)} {
		body, _ := json.Marshal(map[string]string{"id": bad, "title": "Bad"})
		if rec := studioDo(t, mux, http.MethodPost, "/api/admin/youtube/scripts", string(body)); rec.Code != http.StatusBadRequest {
			t.Fatalf("create with id %q status=%d, want 400", bad, rec.Code)
		}
	}
	if rec := studioDo(t, mux, http.MethodPut, "/api/admin/youtube/scripts/Bad%20Id", `{"title":"Bad"}`); rec.Code != http.StatusBadRequest {
		t.Fatalf("PUT creating a bad id status=%d, want 400", rec.Code)
	}

	created := studioDo(t, mux, http.MethodPost, "/api/admin/youtube/scripts", `{"id":"`+id+`","title":"Rules","transcript":"one","leetcodeNumber":42}`)
	if created.Code != http.StatusCreated {
		t.Fatalf("create status=%d body=%s", created.Code, created.Body.String())
	}
	at := studioUpdatedAt(t, created)

	// A pointer to a version that was never saved is refused.
	rec := studioDo(t, mux, http.MethodPut, "/api/admin/youtube/scripts/"+id, `{"activeVersionNumber":42,"expectedUpdatedAt":"`+at+`"}`)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("dangling activeVersionNumber status=%d body=%s, want 400", rec.Code, rec.Body.String())
	}
	if rec := studioDo(t, mux, http.MethodPut, "/api/admin/youtube/scripts/"+id, `{"activeVersionId":"nope:v9","expectedUpdatedAt":"`+at+`"}`); rec.Code != http.StatusBadRequest {
		t.Fatalf("dangling activeVersionId status=%d body=%s, want 400", rec.Code, rec.Body.String())
	}

	// leetcodeNumber: null clears it; the target runtime is kept.
	rec = studioDo(t, mux, http.MethodPut, "/api/admin/youtube/scripts/"+id, `{"leetcodeNumber":null,"estimatedMinutes":14,"activeVersionNumber":1,"expectedUpdatedAt":"`+at+`"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("clear status=%d body=%s", rec.Code, rec.Body.String())
	}
	got := studioScriptBody(t, rec.Body.Bytes())
	if got.LeetcodeNumber != nil || got.EstimatedMinutes != 14 || got.ActiveVersionID != id+":v1" {
		t.Fatalf("leetcodeNumber=%v estimatedMinutes=%d active=%q", got.LeetcodeNumber, got.EstimatedMinutes, got.ActiveVersionID)
	}
	// Leaving fields out keeps them.
	rec = studioDo(t, mux, http.MethodPut, "/api/admin/youtube/scripts/"+id, `{"keyConcept":"k","expectedUpdatedAt":"`+studioUpdatedAt(t, rec)+`"}`)
	if got := studioScriptBody(t, rec.Body.Bytes()); rec.Code != http.StatusOK || got.EstimatedMinutes != 14 {
		t.Fatalf("an unrelated edit dropped the runtime: status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestStudioArticlePutKeepsOmittedFieldsAndChecksInput(t *testing.T) {
	t.Setenv("YOUTUBE_STUDIO_ROOT", youtubeStudioFixture(t))
	resetStudioMemStore(t)
	mux := bookMux(t, bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}})
	const slug = "custom-keeps-fields"

	if rec := studioDo(t, mux, http.MethodPut, "/api/admin/youtube/articles/has%20space", `{"title":"Bad","create":true}`); rec.Code != http.StatusBadRequest {
		t.Fatalf("bad slug status=%d, want 400", rec.Code)
	}
	if rec := studioDo(t, mux, http.MethodPut, "/api/admin/youtube/articles/%E6%95%B0%E7%BB%84-guide", `{"title":"Unicode","create":true}`); rec.Code != http.StatusOK {
		t.Fatalf("a non-Latin slug status=%d body=%s, want 200", rec.Code, rec.Body.String())
	}

	created := studioDo(t, mux, http.MethodPut, "/api/admin/youtube/articles/"+slug,
		`{"title":"Keep","subtitle":"Sub","pattern":"Pat","summary":"Sum","invariant":"Inv","create":true}`)
	if created.Code != http.StatusOK {
		t.Fatalf("create status=%d body=%s", created.Code, created.Body.String())
	}
	rec := studioDo(t, mux, http.MethodPut, "/api/admin/youtube/articles/"+slug, `{"featured":true,"expectedUpdatedAt":"`+studioUpdatedAt(t, created)+`"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("partial save status=%d body=%s", rec.Code, rec.Body.String())
	}
	var got StudioArticleRecord
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got.Subtitle != "Sub" || got.Pattern != "Pat" || got.Summary != "Sum" || got.Invariant != "Inv" {
		t.Fatalf("a partial save wiped text fields: %+v", got)
	}
	at := studioUpdatedAt(t, rec)
	if rec := studioDo(t, mux, http.MethodPatch, "/api/admin/youtube/articles/"+slug+"/status", `{"activeVersionNumber":9,"expectedUpdatedAt":"`+at+`"}`); rec.Code != http.StatusBadRequest {
		t.Fatalf("dangling article version via PATCH status=%d, want 400", rec.Code)
	}
	if rec := studioDo(t, mux, http.MethodPut, "/api/admin/youtube/articles/"+slug, `{"activeVersionNumber":9,"expectedUpdatedAt":"`+at+`"}`); rec.Code != http.StatusBadRequest {
		t.Fatalf("dangling article version via PUT status=%d, want 400", rec.Code)
	}
}

// Staging notes and archive flags are mirrored into the article body for the
// studio; the reader-facing list must not carry them.
func TestPublicStudioArticleDropsStagingKeys(t *testing.T) {
	pub := publicStudioArticleOf(&StudioArticleRecord{
		Slug:        "live",
		Status:      "published",
		ArticleJSON: json.RawMessage(`{"body":"text","isStaged":true,"stagedNote":"legal hold","isArchived":true,"archivedAt":"2026-11-01T00:00:00Z"}`),
	})
	for _, key := range []string{"stagedNote", "isStaged", "isArchived", "archivedAt"} {
		if strings.Contains(string(pub.ArticleJSON), key) {
			t.Fatalf("public article body carries %s: %s", key, pub.ArticleJSON)
		}
	}
	if !strings.Contains(string(pub.ArticleJSON), `"body":"text"`) {
		t.Fatalf("public article lost its body: %s", pub.ArticleJSON)
	}
}

// The target runtime was dropped by the admin PUT, and the editorial reconcile
// re-appended its draft after an in-place edit; both now live in metadata_json.
func TestStudioScriptMetadataSurvivesTheDatabasePostgres(t *testing.T) {
	pool := studioTestDB(t)
	ctx := context.Background()
	t.Setenv("YOUTUBE_STUDIO_ROOT", studioScriptFixture(t))
	const id = "custom-runtime-postgres"
	cleanup := func() {
		_, _ = pool.Exec(ctx, `DELETE FROM video.youtube_scripts WHERE id = ANY($1)`, []string{id, studioFixtureEditorialID})
		_, _ = pool.Exec(ctx, `DELETE FROM video.studio_script_tombstones WHERE id = ANY($1)`, []string{id, studioFixtureEditorialID})
	}
	cleanup()
	t.Cleanup(cleanup)

	_, mux := studioPostgresHandler(t, pool)
	created := studioDo(t, mux, http.MethodPost, "/api/admin/youtube/scripts", `{"id":"`+id+`","title":"Runtime","transcript":"one"}`)
	if created.Code != http.StatusCreated {
		t.Fatalf("create status=%d body=%s", created.Code, created.Body.String())
	}
	if rec := studioDo(t, mux, http.MethodPut, "/api/admin/youtube/scripts/"+id, `{"estimatedMinutes":14,"expectedUpdatedAt":"`+studioUpdatedAt(t, created)+`"}`); rec.Code != http.StatusOK {
		t.Fatalf("runtime save status=%d body=%s", rec.Code, rec.Body.String())
	}
	stored, err := loadScriptByID(ctx, pool, id)
	if err != nil || stored.EstimatedMinutes != 14 {
		t.Fatalf("stored runtime = %+v, %v; want 14", stored, err)
	}

	// The restart seed writes the fixture editorial script with its digest; an
	// in-place edit of that draft must not bring the draft back on restart.
	if !studioScriptListHas(t, mux, studioFixtureEditorialID) {
		t.Fatal("the editorial script was not seeded")
	}
	editorial, err := loadScriptByID(ctx, pool, studioFixtureEditorialID)
	if err != nil || scriptEditorialDigest(editorial) == "" {
		t.Fatalf("seeded editorial script has no digest: %v", err)
	}
	if rec := studioDo(t, mux, http.MethodPut, "/api/admin/youtube/scripts/"+studioFixtureEditorialID,
		withStudioPrecondition(t, `{"transcript":"Rewritten in place"}`, editorial.UpdatedAt)); rec.Code != http.StatusOK {
		t.Fatalf("in-place edit status=%d body=%s", rec.Code, rec.Body.String())
	}
	_, restarted := studioPostgresHandler(t, pool)
	studioScriptListHas(t, restarted, studioFixtureEditorialID)
	after, err := loadScriptByID(ctx, pool, studioFixtureEditorialID)
	if err != nil || len(after.Versions) != len(editorial.Versions) {
		t.Fatalf("a restart re-appended the editorial draft: %d versions, want %d (%v)", len(after.Versions), len(editorial.Versions), err)
	}
}

func TestUpsertArticleSwitchingActiveVersionPreservesVersionSnapshots(t *testing.T) {
	t.Setenv("YOUTUBE_STUDIO_ROOT", youtubeStudioFixture(t))
	resetStudioMemStore(t)
	mux := bookMux(t, bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}})
	const slug = "version-switch-preserves-snapshots"

	v1 := studioDo(t, mux, http.MethodPut, "/api/admin/youtube/articles/"+slug,
		`{"title":"Draft V1","status":"unpublished","article":{"body":"version one body"},"create":true}`)
	if v1.Code != http.StatusOK {
		t.Fatalf("v1 create status=%d body=%s", v1.Code, v1.Body.String())
	}
	v2 := studioDo(t, mux, http.MethodPut, "/api/admin/youtube/articles/"+slug,
		`{"title":"Draft V2","status":"review","article":{"body":"version two body"},"createNewVersion":true,"expectedUpdatedAt":"`+studioUpdatedAt(t, v1)+`"}`)
	if v2.Code != http.StatusOK {
		t.Fatalf("v2 create status=%d body=%s", v2.Code, v2.Body.String())
	}
	switched := studioDo(t, mux, http.MethodPut, "/api/admin/youtube/articles/"+slug,
		`{"activeVersionNumber":1,"expectedUpdatedAt":"`+studioUpdatedAt(t, v2)+`"}`)
	if switched.Code != http.StatusOK {
		t.Fatalf("switch to v1 status=%d body=%s", switched.Code, switched.Body.String())
	}
	var got StudioArticleRecord
	if err := json.Unmarshal(switched.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got.ActiveVersionNumber != 1 || !strings.Contains(string(got.ArticleJSON), "version one body") || got.Title != "Draft V1" {
		t.Fatalf("active article did not restore v1 snapshot: active=%d title=%q body=%s", got.ActiveVersionNumber, got.Title, got.ArticleJSON)
	}

	globalYouTubeMemStore.mu.RLock()
	stored := globalYouTubeMemStore.articles[slug]
	globalYouTubeMemStore.mu.RUnlock()
	if stored == nil || len(stored.Versions) != 2 {
		t.Fatalf("stored versions = %+v", stored)
	}
	if !strings.Contains(string(stored.Versions[0].ArticleJSON), "version one body") {
		t.Fatalf("v1 snapshot was clobbered by v2: %s", stored.Versions[0].ArticleJSON)
	}
	if !strings.Contains(string(stored.Versions[1].ArticleJSON), "version two body") {
		t.Fatalf("v2 snapshot was lost: %s", stored.Versions[1].ArticleJSON)
	}
}

func TestStudioNewVersionCopiesTheVersionBeingEdited(t *testing.T) {
	t.Setenv("YOUTUBE_STUDIO_ROOT", youtubeStudioFixture(t))
	resetStudioMemStore(t)
	mux := bookMux(t, bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}})
	const path = "/api/admin/youtube/scripts/custom-version-source"

	rec := studioDo(t, mux, http.MethodPost, "/api/admin/youtube/scripts",
		`{"id":"custom-version-source","title":"T","transcript":"first","blocks":[{"b":1}],"chapters":[{"c":1}]}`)
	if rec.Code != http.StatusCreated {
		t.Fatalf("create status=%d body=%s", rec.Code, rec.Body.String())
	}
	rec = studioDo(t, mux, http.MethodPut, path,
		`{"transcript":"second","createNewVersion":true,"expectedUpdatedAt":"`+studioUpdatedAt(t, rec)+`"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("v2 status=%d body=%s", rec.Code, rec.Body.String())
	}
	rec = studioDo(t, mux, http.MethodPut, path,
		`{"activeVersionNumber":1,"versionLabel":"from v1","createNewVersion":true,"expectedUpdatedAt":"`+studioUpdatedAt(t, rec)+`"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("v3 status=%d body=%s", rec.Code, rec.Body.String())
	}
	got := studioScriptBody(t, rec.Body.Bytes())
	v3 := got.Versions[len(got.Versions)-1]
	if v3.VersionNumber != 3 || v3.Transcript != "first" ||
		!strings.Contains(string(v3.BlocksJSON), `"b"`) || !strings.Contains(string(v3.ChaptersJSON), `"c"`) {
		t.Fatalf("v3 = %+v, want a copy of v1", v3)
	}
}

func TestStudioNumbersStayInsideTheirColumns(t *testing.T) {
	t.Setenv("YOUTUBE_STUDIO_ROOT", youtubeStudioFixture(t))
	resetStudioMemStore(t)
	mux := bookMux(t, bookAuth{profile: &identitykit.Profile{AdminRole: "owner"}})
	if rec := studioDo(t, mux, http.MethodPost, "/api/admin/youtube/scripts", `{"id":"custom-big","title":"T","leetcodeNumber":9999999999}`); rec.Code != http.StatusBadRequest {
		t.Fatalf("oversized leetcodeNumber status=%d, want 400", rec.Code)
	}
	rec := studioDo(t, mux, http.MethodPut, "/api/admin/youtube/articles/custom-long-read", `{"title":"T","create":true,"readMinutes":9999999999}`)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"readMinutes":600`) {
		t.Fatalf("readMinutes status=%d body=%s, want a clamp to 600", rec.Code, rec.Body.String())
	}
}

func TestResourceWriteNamesTheRealProblem(t *testing.T) {
	order := 9_999_999_999
	base := resourceWrite{Name: "N", URL: "https://example.com", Lane: anyResourceLane()}
	long := base
	long.Name = strings.Repeat("a", 161)
	source := base
	source.SourceURL = "https://example.com/" + strings.Repeat("a", 500)
	sorted := base
	sorted.SortOrder = &order
	for _, tc := range []struct {
		in   resourceWrite
		want string
	}{{long, "160 characters"}, {source, "source link is too long"}, {sorted, "sort order"}} {
		if _, _, err := validateResourceWrite(tc.in, false); err == nil || !strings.Contains(err.Error(), tc.want) {
			t.Fatalf("err=%v, want %q", err, tc.want)
		}
	}
	if _, _, err := validateResourceWrite(base, false); err != nil {
		t.Fatalf("a valid link was refused: %v", err)
	}
}

func anyResourceLane() string {
	for lane := range resourceLanes {
		return lane
	}
	return ""
}
