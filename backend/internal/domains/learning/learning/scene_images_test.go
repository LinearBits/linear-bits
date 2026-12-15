package learning

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"image"
	"image/color"
	"image/jpeg"
	"image/png"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// Real encoder output (sharp/libwebp), one per WebP bitstream header, so the
// dimension reader is proven against files a browser actually produces.
var (
	webpLossy120x80 = mustDecodeBase64(
		"UklGRmoAAABXRUJQVlA4IF4AAABQBQCdASp4AFAAPtFosFMoJiSioMgBABoJaQDTjoAACWRdTfRtQ5xlAPdTfxL1CDSqLgAA+47/1qZGPoxf8UApHDR6LFBI5Pmd1khZhl0iXko0vFibZMQI+k8AAAAA",
	)
	webpLossless96x72 = mustDecodeBase64(
		"UklGRiQAAABXRUJQVlA4TBcAAAAvX8ARAAdQvCIXpf8BICH8v69E9D/1AgA=",
	)
	webpExtended130x70 = mustDecodeBase64(
		"UklGRpoAAABXRUJQVlA4WAoAAAAQAAAAgQAARQAAQUxQSBEAAAABB1DAiAgDkBD+75ci+p+SAgBWUDggYgAAANAFAJ0BKoIARgA+0WiwUygmJKKgyAEAGglpChbH0RAAAlkXU30bUOcchF5YB7qjs1OLtY5xcAAA/qCv/G83mta3/tswfQW/+UBQKbPDmZ7NuZbDWfRGbabxLwLIMY6oAAAA",
	)
)

func mustDecodeBase64(value string) []byte {
	decoded, err := base64.StdEncoding.DecodeString(value)
	if err != nil {
		panic(err)
	}
	return decoded
}

func testRaster(width, height int) *image.RGBA {
	img := image.NewRGBA(image.Rect(0, 0, width, height))
	for y := 0; y < height; y++ {
		for x := 0; x < width; x++ {
			img.Set(x, y, color.RGBA{R: uint8(x), G: uint8(y), B: 120, A: 255})
		}
	}
	return img
}

func testPNG(t *testing.T, width, height int) []byte {
	t.Helper()
	var buf bytes.Buffer
	if err := png.Encode(&buf, testRaster(width, height)); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func testJPEG(t *testing.T, width, height int) []byte {
	t.Helper()
	var buf bytes.Buffer
	if err := jpeg.Encode(&buf, testRaster(width, height), &jpeg.Options{Quality: 80}); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func TestInspectMemorySceneImageReadsEveryAllowedFormat(t *testing.T) {
	cases := []struct {
		name   string
		mime   string
		data   []byte
		width  int
		height int
	}{
		{"webp lossy (VP8)", "image/webp", webpLossy120x80, 120, 80},
		{"webp lossless (VP8L)", "image/webp", webpLossless96x72, 96, 72},
		{"webp extended (VP8X)", "image/webp", webpExtended130x70, 130, 70},
		{"png", "image/png", testPNG(t, 160, 90), 160, 90},
		{"jpeg", "image/jpeg", testJPEG(t, 200, 100), 200, 100},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			width, height, err := inspectMemorySceneImage(tc.mime, tc.data)
			if err != nil {
				t.Fatalf("inspect: %v", err)
			}
			if width != tc.width || height != tc.height {
				t.Fatalf("size=%dx%d want %dx%d", width, height, tc.width, tc.height)
			}
		})
	}
}

func TestInspectMemorySceneImageRejectsMislabelledTruncatedAndTinyFiles(t *testing.T) {
	cases := []struct {
		name string
		mime string
		data []byte
		want string
	}{
		{"empty", "image/webp", nil, "empty"},
		{"png bytes declared as webp", "image/webp", testPNG(t, 100, 100), "not a valid webp"},
		{"webp bytes declared as png", "image/png", webpLossy120x80, "not a valid png"},
		{"html declared as jpeg", "image/jpeg", []byte("<html><script>alert(1)</script></html>"), "not a valid jpg"},
		{"truncated webp", "image/webp", webpLossy120x80[:60], "could not be read"},
		{"too small", "image/png", testPNG(t, 32, 200), "64-8192 pixels"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, _, err := inspectMemorySceneImage(tc.mime, tc.data)
			if err == nil || !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("err=%v, want it to mention %q", err, tc.want)
			}
		})
	}
}

func TestNormalizeMemorySceneImageMimeAcceptsOnlyTheThreeStoredFormats(t *testing.T) {
	cases := map[string]string{
		"image/webp":               "image/webp",
		"IMAGE/PNG":                "image/png",
		"image/jpeg; charset=utf8": "image/jpeg",
		"image/svg+xml":            "",
		"image/gif":                "",
		"application/json":         "",
		"":                         "",
	}
	for input, want := range cases {
		if got := normalizeMemorySceneImageMime(input); got != want {
			t.Errorf("normalize(%q)=%q want %q", input, got, want)
		}
	}
}

func TestParseMemorySceneImageSrcRecognisesOnlyUploadedPaths(t *testing.T) {
	hash := strings.Repeat("ab", 32)
	if got, ext, ok := parseMemorySceneImageSrc(memorySceneImageRoutePrefix + hash + ".webp"); !ok ||
		got != hash || ext != "webp" {
		t.Fatalf("parse uploaded=%q,%q,%v", got, ext, ok)
	}
	for _, src := range []string{
		"https://assets.linearbits.com/catalog/learn-scenes/hash-brown-cafe.9dd7a4e1cb9c.webp",
		memorySceneImageRoutePrefix + hash + ".gif",
		memorySceneImageRoutePrefix + strings.ToUpper(hash) + ".webp",
		memorySceneImageRoutePrefix + hash[:40] + ".webp",
		memorySceneImageRoutePrefix + "../" + hash + ".webp",
		"https://api.linearbits.com" + memorySceneImageRoutePrefix + hash + ".webp",
	} {
		if _, _, ok := parseMemorySceneImageSrc(src); ok {
			t.Errorf("parse(%q) accepted a non-upload src", src)
		}
	}
}

func TestSanitizeMemorySceneImageNameKeepsAPrintableBoundedLabel(t *testing.T) {
	if got := sanitizeMemorySceneImageName("  \x00 \t "); got != nil {
		t.Fatalf("blank name=%q, want nil", *got)
	}
	got := sanitizeMemorySceneImageName(" two-sum\x07 café.webp ")
	if got == nil || *got != "two-sum café.webp" {
		t.Fatalf("name=%v", got)
	}
	long := sanitizeMemorySceneImageName(strings.Repeat("é", 250))
	if long == nil || len([]rune(*long)) != maxMemorySceneImageName {
		t.Fatalf("long name was not bounded: %v", long)
	}
}

// sceneImageTestStore adds the optional image store to the scene admin fake.
type sceneImageTestStore struct {
	sceneAdminTestStore
	images         map[string]memorySceneImage
	saveCalls      int
	lastImageAudit memorySceneAuditContext
}

func (s *sceneImageTestStore) SaveMemorySceneImage(
	_ context.Context, img memorySceneImage, audit memorySceneAuditContext,
) (memorySceneImage, bool, error) {
	s.saveCalls++
	s.lastImageAudit = audit
	if s.images == nil {
		s.images = make(map[string]memorySceneImage)
	}
	if existing, ok := s.images[img.SHA256]; ok {
		existing.Data = nil
		return existing, false, nil
	}
	img.CreatedAt = time.Date(2026, 9, 19, 8, 0, 0, 0, time.UTC)
	email := audit.ActorEmail
	img.CreatedByEmail = &email
	s.images[img.SHA256] = img
	saved := img
	saved.Data = nil
	return saved, true, nil
}

func (s *sceneImageTestStore) GetMemorySceneImage(
	_ context.Context, hash string,
) (memorySceneImage, error) {
	img, ok := s.images[hash]
	if !ok {
		return memorySceneImage{}, errMemorySceneImageNotFound
	}
	return img, nil
}

func (s *sceneImageTestStore) MemorySceneImageMeta(
	ctx context.Context, hash string,
) (memorySceneImage, error) {
	img, err := s.GetMemorySceneImage(ctx, hash)
	img.Data = nil
	return img, err
}

func (s *sceneImageTestStore) ListMemorySceneImages(
	_ context.Context, limit int,
) ([]memorySceneImage, error) {
	out := make([]memorySceneImage, 0, len(s.images))
	for _, img := range s.images {
		img.Data = nil
		out = append(out, img)
	}
	if len(out) > limit {
		out = out[:limit]
	}
	return out, nil
}

var (
	sceneImageEditor = &identitykit.Profile{
		ID: "11111111-1111-4111-8111-111111111111", Email: "editor@example.com", AdminRole: "editor",
	}
	sceneImageOwner = &identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", Email: "admin@example.com",
		IsAdmin: true, AdminRole: "owner",
	}
	sceneImageLearner = &identitykit.Profile{
		ID: "33333333-3333-4333-8333-333333333333", Email: "learner@example.com",
	}
)

func sceneImageMux(p *identitykit.Profile, store *sceneImageTestStore) *http.ServeMux {
	h := NewHandler(store, coachingTestAuth{profile: p})
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

func uploadSceneImage(
	mux http.Handler, contentType string, name string, data []byte,
) *httptest.ResponseRecorder {
	path := "/api/admin/memory-scene-images"
	if name != "" {
		path += "?name=" + name
	}
	req := httptest.NewRequest(http.MethodPost, path, bytes.NewReader(data))
	req.Header.Set("Content-Type", contentType)
	req.Header.Set("User-Agent", "scene-image-test")
	req.Header.Set("X-Request-ID", "scene-image-request")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec
}

type uploadedSceneImageBody struct {
	Image adminMemorySceneUpload `json:"image"`
}

func TestSceneImageUploadStoresOnceAndAuditsTheEditor(t *testing.T) {
	store := &sceneImageTestStore{}
	editorMux := sceneImageMux(sceneImageEditor, store)

	created := uploadSceneImage(editorMux, "image/webp", "two-sum%20plate.webp", webpLossy120x80)
	if created.Code != http.StatusCreated {
		t.Fatalf("upload status=%d body=%s", created.Code, created.Body.String())
	}
	if got := created.Header().Get("Cache-Control"); got != "private, no-store" {
		t.Fatalf("Cache-Control=%q", got)
	}
	var body uploadedSceneImageBody
	if err := json.Unmarshal(created.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	sum := sha256.Sum256(webpLossy120x80)
	wantSrc := memorySceneImageRoutePrefix + hex.EncodeToString(sum[:]) + ".webp"
	if body.Image.Src != wantSrc || body.Image.Width != 120 || body.Image.Height != 80 ||
		body.Image.Bytes != len(webpLossy120x80) || body.Image.Label != "two-sum plate.webp" ||
		body.Image.Mime != "image/webp" {
		t.Fatalf("upload body=%+v want src %s", body.Image, wantSrc)
	}
	if store.lastImageAudit.ActorEmail != sceneImageEditor.Email ||
		store.lastImageAudit.RequestID != "scene-image-request" {
		t.Fatalf("audit=%+v", store.lastImageAudit)
	}

	again := uploadSceneImage(editorMux, "image/webp", "", webpLossy120x80)
	if again.Code != http.StatusOK || store.saveCalls != 2 || len(store.images) != 1 {
		t.Fatalf("re-upload status=%d saves=%d images=%d", again.Code, store.saveCalls, len(store.images))
	}
}

func TestSceneImageUploadRejectsBadRequestsBeforeTouchingTheStore(t *testing.T) {
	store := &sceneImageTestStore{}
	learner := uploadSceneImage(sceneImageMux(sceneImageLearner, store), "image/webp", "", webpLossy120x80)
	if learner.Code != http.StatusForbidden {
		t.Fatalf("learner status=%d", learner.Code)
	}
	anonymous := uploadSceneImage(sceneImageMux(nil, store), "image/webp", "", webpLossy120x80)
	if anonymous.Code != http.StatusUnauthorized {
		t.Fatalf("anonymous status=%d", anonymous.Code)
	}

	editorMux := sceneImageMux(sceneImageEditor, store)
	if rec := uploadSceneImage(editorMux, "image/svg+xml", "", []byte("<svg/>")); rec.Code != http.StatusUnsupportedMediaType {
		t.Fatalf("svg status=%d", rec.Code)
	}
	if rec := uploadSceneImage(editorMux, "image/png", "", webpLossy120x80); rec.Code != http.StatusBadRequest {
		t.Fatalf("mislabelled status=%d", rec.Code)
	}
	oversize := append(append([]byte(nil), webpLossy120x80...), make([]byte, maxMemorySceneImageBytes)...)
	if rec := uploadSceneImage(editorMux, "image/webp", "", oversize); rec.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("oversize status=%d body=%s", rec.Code, rec.Body.String())
	}
	if store.saveCalls != 0 {
		t.Fatalf("rejected uploads reached the store %d times", store.saveCalls)
	}
}

func TestSceneImageIsServedPubliclyWithAnImmutableCachePolicy(t *testing.T) {
	store := &sceneImageTestStore{}
	upload := uploadSceneImage(sceneImageMux(sceneImageEditor, store), "image/webp", "", webpLossy120x80)
	var body uploadedSceneImageBody
	if err := json.Unmarshal(upload.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	publicMux := sceneImageMux(nil, store)

	rec := serveSceneAdmin(publicMux, http.MethodGet, body.Image.Src)
	if rec.Code != http.StatusOK || !bytes.Equal(rec.Body.Bytes(), webpLossy120x80) {
		t.Fatalf("serve status=%d len=%d", rec.Code, rec.Body.Len())
	}
	headers := map[string]string{
		"Content-Type":                 "image/webp",
		"Cache-Control":                "public, max-age=31536000, immutable",
		"Cross-Origin-Resource-Policy": "cross-origin",
	}
	for name, want := range headers {
		if got := rec.Header().Get(name); got != want {
			t.Errorf("%s=%q want %q", name, got, want)
		}
	}
	etag := rec.Header().Get("ETag")
	if !strings.Contains(etag, strings.TrimSuffix(strings.TrimPrefix(body.Image.Src, memorySceneImageRoutePrefix), ".webp")) {
		t.Fatalf("ETag=%q does not name the content hash", etag)
	}

	req := httptest.NewRequest(http.MethodGet, body.Image.Src, nil)
	req.Header.Set("If-None-Match", etag)
	notModified := httptest.NewRecorder()
	publicMux.ServeHTTP(notModified, req)
	if notModified.Code != http.StatusNotModified {
		t.Fatalf("revalidation status=%d", notModified.Code)
	}

	pngPath := strings.TrimSuffix(body.Image.Src, ".webp") + ".png"
	for _, path := range []string{
		pngPath,
		memorySceneImageRoutePrefix + strings.Repeat("0", 64) + ".webp",
		memorySceneImageRoutePrefix + "not-a-hash.webp",
	} {
		if rec := serveSceneAdmin(publicMux, http.MethodGet, path); rec.Code != http.StatusNotFound {
			t.Errorf("GET %s status=%d, want 404", path, rec.Code)
		}
	}
}

func TestSceneWritesAcceptOnlyStoredUploads(t *testing.T) {
	if err := loadSceneBook(); err != nil {
		t.Fatal(err)
	}
	problem := firstSceneProblemWithSamples()
	store := &sceneImageTestStore{}
	upload := uploadSceneImage(sceneImageMux(sceneImageEditor, store), "image/webp", "", webpLossy120x80)
	var uploaded uploadedSceneImageBody
	if err := json.Unmarshal(upload.Body.Bytes(), &uploaded); err != nil {
		t.Fatal(err)
	}
	adminMux := sceneImageMux(sceneImageOwner, store)
	body := map[string]any{
		"id": "uploaded-plate", "title": "Uploaded plate", "trigger": "Look before storing",
		"story":    "The clerk checks the partner shelf before filing the current card.",
		"artSrc":   memorySceneImageRoutePrefix + strings.Repeat("0", 64) + ".webp",
		"motifIds": []string{problem.Samples[0].MotifIDs[0]},
		"reason":   "Publish new artwork",
	}
	missing := serveSceneAdminJSON(adminMux, http.MethodPost, "/api/admin/memory-scenes/"+problem.ProblemID, body)
	if missing.Code != http.StatusBadRequest || store.createCalls != 0 {
		t.Fatalf("missing upload status=%d calls=%d body=%s", missing.Code, store.createCalls, missing.Body.String())
	}

	body["artSrc"] = strings.TrimSuffix(uploaded.Image.Src, ".webp") + ".png"
	mismatched := serveSceneAdminJSON(adminMux, http.MethodPost, "/api/admin/memory-scenes/"+problem.ProblemID, body)
	if mismatched.Code != http.StatusBadRequest || store.createCalls != 0 {
		t.Fatalf("mismatched ext status=%d calls=%d", mismatched.Code, store.createCalls)
	}

	body["artSrc"] = uploaded.Image.Src
	created := serveSceneAdminJSON(adminMux, http.MethodPost, "/api/admin/memory-scenes/"+problem.ProblemID, body)
	if created.Code != http.StatusCreated || store.createCalls != 1 || !store.lastPublished {
		t.Fatalf("create status=%d calls=%d published=%v body=%s",
			created.Code, store.createCalls, store.lastPublished, created.Body.String())
	}

	patch := map[string]any{
		"expectedVersion": 0, "title": "Sharper plate", "trigger": "Need then look",
		"story":    "The clerk names the missing partner, checks the shelf, and stores only on a miss.",
		"artSrc":   uploaded.Image.Src,
		"motifIds": problem.Samples[0].MotifIDs,
		"reason":   "Swap in the uploaded artwork",
	}
	edited := serveSceneAdminJSON(
		sceneImageMux(sceneImageEditor, store), http.MethodPatch,
		"/api/admin/memory-scenes/"+problem.ProblemID+"/"+problem.Samples[0].ID, patch,
	)
	if edited.Code != http.StatusOK || store.updateCalls != 1 {
		t.Fatalf("edit status=%d calls=%d body=%s", edited.Code, store.updateCalls, edited.Body.String())
	}

	patch["publish"] = false
	rejected := serveSceneAdminJSON(
		sceneImageMux(sceneImageEditor, store), http.MethodPatch,
		"/api/admin/memory-scenes/"+problem.ProblemID+"/"+problem.Samples[0].ID, patch,
	)
	if rejected.Code != http.StatusBadRequest || store.updateCalls != 1 {
		t.Fatalf("publish-on-patch status=%d calls=%d", rejected.Code, store.updateCalls)
	}
}

func TestSceneCreatedAsDraftStaysOffTheLearnerPayloadUntilPublished(t *testing.T) {
	if err := loadSceneBook(); err != nil {
		t.Fatal(err)
	}
	problem := firstSceneProblemWithSamples()
	store := &sceneImageTestStore{}
	adminMux := sceneImageMux(sceneImageOwner, store)
	upload := uploadSceneImage(adminMux, "image/webp", "", webpLossless96x72)
	var uploaded uploadedSceneImageBody
	if err := json.Unmarshal(upload.Body.Bytes(), &uploaded); err != nil {
		t.Fatal(err)
	}
	created := serveSceneAdminJSON(adminMux, http.MethodPost, "/api/admin/memory-scenes/"+problem.ProblemID, map[string]any{
		"id": "draft-plate", "title": "Draft plate", "trigger": "Look before storing",
		"story":    "The clerk checks the partner shelf before filing the current card.",
		"artSrc":   uploaded.Image.Src,
		"motifIds": []string{problem.Samples[0].MotifIDs[0]},
		"reason":   "Stage new artwork for review",
		"publish":  false,
	})
	if created.Code != http.StatusCreated || store.lastPublished ||
		!strings.Contains(created.Body.String(), `"published":false`) {
		t.Fatalf("draft create status=%d published=%v body=%s",
			created.Code, store.lastPublished, created.Body.String())
	}

	list := serveSceneAdmin(adminMux, http.MethodGet, "/api/admin/memory-scenes")
	var listed struct {
		Problems []adminMemorySceneProblem `json:"problems"`
		Uploads  []adminMemorySceneUpload  `json:"uploads"`
	}
	if err := json.Unmarshal(list.Body.Bytes(), &listed); err != nil {
		t.Fatal(err)
	}
	if len(listed.Uploads) != 1 || listed.Uploads[0].Src != uploaded.Image.Src {
		t.Fatalf("uploads=%+v", listed.Uploads)
	}
	var draft *adminMemoryScene
	for i := range listed.Problems {
		if listed.Problems[i].ProblemID != problem.ProblemID {
			continue
		}
		for j := range listed.Problems[i].Scenes {
			scene := &listed.Problems[i].Scenes[j]
			if scene.ID == "draft-plate" {
				draft = scene
			} else if !scene.Published {
				t.Fatalf("untouched scene %q is not published: %+v", scene.ID, scene)
			}
		}
	}
	if draft == nil || draft.Published || draft.ImageURL != uploaded.Image.Src {
		t.Fatalf("draft row=%+v", draft)
	}

	learner := serveSceneAdmin(adminMux, http.MethodGet, "/api/learn/scenes/"+problem.TopicID)
	if learner.Code != http.StatusOK {
		t.Fatalf("learner status=%d", learner.Code)
	}
	if strings.Contains(learner.Body.String(), "draft-plate") {
		t.Fatal("an unpublished draft leaked into the learner payload")
	}

	// Publish behind the handler's back, as another replica would; a fresh
	// handler stands in for this replica once its topic cache expires.
	store.retirements = nil
	published := serveSceneAdmin(sceneImageMux(sceneImageOwner, store), http.MethodGet, "/api/learn/scenes/"+problem.TopicID)
	if !strings.Contains(published.Body.String(), uploaded.Image.Src) {
		t.Fatal("the published scene does not carry its uploaded artwork to learners")
	}
}

func TestScenePublishAndUnpublishRequireFullAdminAndAuditTheVerb(t *testing.T) {
	if err := loadSceneBook(); err != nil {
		t.Fatal(err)
	}
	problem := firstSceneProblemWithSamples()
	path := "/api/admin/memory-scenes/" + problem.ProblemID + "/" + problem.Samples[1].ID
	store := &sceneImageTestStore{}

	denied := serveSceneAdminJSON(sceneImageMux(sceneImageEditor, store), http.MethodPost, path+"/unpublish", map[string]string{})
	if denied.Code != http.StatusForbidden || store.retireCalls != 0 {
		t.Fatalf("editor unpublish status=%d calls=%d", denied.Code, store.retireCalls)
	}

	adminMux := sceneImageMux(sceneImageOwner, store)
	unpublished := serveSceneAdminJSON(adminMux, http.MethodPost, path+"/unpublish", map[string]string{
		"reason": "Art is off-model",
	})
	if unpublished.Code != http.StatusOK || store.retireCalls != 1 ||
		store.lastAudit.Action != "unpublish" || store.lastAudit.Reason != "Art is off-model" ||
		store.lastScene != problem.Samples[1].ID {
		t.Fatalf("unpublish status=%d calls=%d audit=%+v body=%s",
			unpublished.Code, store.retireCalls, store.lastAudit, unpublished.Body.String())
	}
	if !strings.Contains(unpublished.Body.String(), `"published":false`) {
		t.Fatalf("unpublish body=%s", unpublished.Body.String())
	}

	bodyless := serveSceneAdmin(adminMux, http.MethodPost, path+"/publish")
	if bodyless.Code != http.StatusOK || store.restoreCalls != 1 ||
		store.lastAudit.Action != "publish" || store.lastAudit.Reason != "" {
		t.Fatalf("publish status=%d calls=%d audit=%+v", bodyless.Code, store.restoreCalls, store.lastAudit)
	}

	tooLong := serveSceneAdminJSON(adminMux, http.MethodPost, path+"/publish", map[string]string{
		"reason": strings.Repeat("x", 501),
	})
	unknown := serveSceneAdminJSON(adminMux, http.MethodPost, path+"/publish", map[string]string{
		"status": "published",
	})
	if tooLong.Code != http.StatusBadRequest || unknown.Code != http.StatusBadRequest || store.restoreCalls != 1 {
		t.Fatalf("bad bodies status=%d/%d calls=%d", tooLong.Code, unknown.Code, store.restoreCalls)
	}

	missing := serveSceneAdmin(adminMux, http.MethodPost,
		"/api/admin/memory-scenes/"+problem.ProblemID+"/no-such-scene/publish")
	if missing.Code != http.StatusNotFound {
		t.Fatalf("unknown scene status=%d", missing.Code)
	}
}
