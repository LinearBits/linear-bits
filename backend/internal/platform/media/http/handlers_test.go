package http

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"net/textproto"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/media/auth"
	"github.com/LinearBits/linear-bits/internal/platform/media/config"
	"github.com/LinearBits/linear-bits/internal/platform/media/signing"
	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
)

func testConfig(t *testing.T) (config.Config, storage.Storage) {
	t.Helper()
	dir := t.TempDir()
	cfg := config.Config{
		Port:            "8083",
		StorageProvider: "local",
		FileUploadDir:   dir,
		FileUploadMaxMB: 1,
		ServiceToken:    "test-token",
		SigningSecret:   "sign-secret",
	}
	store := storage.NewLocalStorage(dir, "/uploads", cfg.SigningSecret)
	return cfg, store
}

func withToken(req *http.Request) {
	req.Header.Set(auth.HeaderName, "test-token")
}

func withTenant(req *http.Request, tenant string) {
	req.Header.Set(auth.TenantHeaderName, tenant)
}

func TestHealth(t *testing.T) {
	t.Setenv("RAILWAY_GIT_COMMIT_SHA", "0123456789abcdef0123456789abcdef01234567")
	cfg, store := testConfig(t)
	srv := NewServer(cfg, store)

	req := httptest.NewRequest(http.MethodGet, "/health", nil)
	rec := httptest.NewRecorder()
	srv.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d", rec.Code)
	}
	var body map[string]string
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body["gitSha"] != "0123456789abcdef0123456789abcdef01234567" {
		t.Fatalf("gitSha = %q", body["gitSha"])
	}
}

func TestMountWithoutSecretsLeavesPublicServingUnavailable(t *testing.T) {
	t.Setenv("LINEAR_ASSET_SERVICE_TOKEN", "")
	t.Setenv("SIGNING_SECRET", "")
	mux := http.NewServeMux()
	if store := Mount(mux); store != nil {
		t.Fatal("unmounted media server returned a storage provider")
	}
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/uploads/public/example.mp4", nil))
	if rec.Code != http.StatusNotFound {
		t.Fatalf("public route status = %d", rec.Code)
	}
}

func TestProtectedRoutesRequireServiceToken(t *testing.T) {
	cfg, store := testConfig(t)
	srv := NewServer(cfg, store)
	for _, route := range []struct{ method, path string }{
		{http.MethodPost, "/v1/objects/public"},
		{http.MethodPost, "/v1/objects/private"},
		{http.MethodPost, "/v1/files/"},
		{http.MethodGet, "/v1/files/example"},
		{http.MethodPut, "/v1/plugins/tenant/plugin/file"},
		{http.MethodGet, "/v1/plugins/tenant/plugin/file"},
	} {
		req := httptest.NewRequest(route.method, route.path, nil)
		rec := httptest.NewRecorder()
		srv.ServeHTTP(rec, req)
		if rec.Code != http.StatusUnauthorized {
			t.Errorf("%s %s: status = %d, want 401", route.method, route.path, rec.Code)
		}
	}
}

func TestPublicUploadAndServe(t *testing.T) {
	cfg, store := testConfig(t)
	srv := NewServer(cfg, store)

	body, contentType := multipartBody(t, "file", "photo.png", []byte("png-bytes"))
	req := httptest.NewRequest(http.MethodPost, "/v1/objects/public", body)
	req.Header.Set("Content-Type", contentType)
	withToken(req)
	rec := httptest.NewRecorder()
	srv.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("upload status = %d body=%s", rec.Code, rec.Body.String())
	}

	var payload map[string]string
	if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
		t.Fatal(err)
	}
	if payload["url"] == "" || payload["name"] == "" {
		t.Fatalf("unexpected payload: %#v", payload)
	}

	for _, path := range []string{"/uploads/public/" + payload["name"], "/v1/public/" + payload["name"]} {
		getReq := httptest.NewRequest(http.MethodGet, path, nil)
		getRec := httptest.NewRecorder()
		srv.ServeHTTP(getRec, getReq)
		if getRec.Code != http.StatusOK {
			t.Fatalf("GET %s status = %d", path, getRec.Code)
		}
		if got := getRec.Body.String(); got != "png-bytes" {
			t.Fatalf("GET %s body = %q", path, got)
		}
		if got := getRec.Header().Get("Cache-Control"); got != "public, max-age=31536000, immutable" {
			t.Fatalf("GET %s Cache-Control = %q; a uuid-named public image never changes", path, got)
		}
	}
}

func TestPublicLessonMediaSupportsInlineByteRanges(t *testing.T) {
	cfg, store := testConfig(t)
	name := "4a82eb3b-ec7e-47a6-809f-dd806321d71e.mp4"
	data := []byte("0123456789")
	if _, err := store.Upload(context.Background(), "public/"+name, bytes.NewReader(data), "video/mp4"); err != nil {
		t.Fatal(err)
	}
	srv := NewServer(cfg, store)
	req := httptest.NewRequest(http.MethodGet, "/uploads/public/"+name, nil)
	req.Header.Set("Range", "bytes=2-5")
	rec := httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusPartialContent || rec.Body.String() != "2345" ||
		rec.Header().Get("Content-Range") != "bytes 2-5/10" ||
		rec.Header().Get("Content-Type") != "video/mp4" ||
		rec.Header().Get("Accept-Ranges") != "bytes" ||
		!strings.HasPrefix(rec.Header().Get("Content-Disposition"), "inline;") {
		t.Fatalf("range response: status=%d headers=%v body=%q", rec.Code, rec.Header(), rec.Body.String())
	}
}

type rangedPublicTestStorage struct {
	storage.Storage
	key, byteRange string
}

func (s *rangedPublicTestStorage) DownloadRange(_ context.Context, key, byteRange string) (io.ReadCloser, string, int64, error) {
	s.key, s.byteRange = key, byteRange
	return io.NopCloser(strings.NewReader("2345")), "bytes 2-5/10", 4, nil
}

func TestPublicLessonMediaUsesProviderRangeWithoutFullDownload(t *testing.T) {
	cfg, _ := testConfig(t)
	store := &rangedPublicTestStorage{}
	srv := NewServer(cfg, store)
	name := "4a82eb3b-ec7e-47a6-809f-dd806321d71e.mp4"
	req := httptest.NewRequest(http.MethodGet, "/uploads/public/"+name, nil)
	req.Header.Set("Range", "bytes=2-5")

	rec := httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusPartialContent || rec.Body.String() != "2345" ||
		rec.Header().Get("Content-Range") != "bytes 2-5/10" ||
		rec.Header().Get("Content-Length") != "4" ||
		store.key != "public/"+name || store.byteRange != "bytes=2-5" {
		t.Fatalf("range response: status=%d headers=%v body=%q key=%q range=%q", rec.Code, rec.Header(), rec.Body.String(), store.key, store.byteRange)
	}
}

type invalidRangeTestStorage struct{ storage.Storage }

func (invalidRangeTestStorage) DownloadRange(context.Context, string, string) (io.ReadCloser, string, int64, error) {
	return nil, "", 0, storage.ErrInvalidRange
}

func TestPublicLessonMediaAnswers416ForAnUnsatisfiableProviderRange(t *testing.T) {
	cfg, _ := testConfig(t)
	req := httptest.NewRequest(http.MethodGet, "/uploads/public/4a82eb3b-ec7e-47a6-809f-dd806321d71e.mp4", nil)
	req.Header.Set("Range", "bytes=5-2")
	rec := httptest.NewRecorder()
	NewServer(cfg, invalidRangeTestStorage{}).ServeHTTP(rec, req)
	if rec.Code != http.StatusRequestedRangeNotSatisfiable {
		t.Fatalf("status = %d, want 416", rec.Code)
	}
}

func TestObjectUploadRejectsBodyOverConfiguredLimit(t *testing.T) {
	cfg, store := testConfig(t)
	srv := NewServer(cfg, store)
	body, contentType := multipartBody(t, "file", "oversized.png", bytes.Repeat([]byte("x"), int(cfg.MaxBytes())))
	req := httptest.NewRequest(http.MethodPost, "/v1/objects/public", body)
	req.Header.Set("Content-Type", contentType)
	withToken(req)
	rec := httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("status = %d, want %d; body=%s", rec.Code, http.StatusRequestEntityTooLarge, rec.Body.String())
	}
}

type diskBackedUploadStorage struct {
	storage.Storage
	tempPath string
}

func (s *diskBackedUploadStorage) Upload(ctx context.Context, key string, reader io.Reader, contentType string) (string, error) {
	if file, ok := reader.(*os.File); ok {
		s.tempPath = file.Name()
	}
	return s.Storage.Upload(ctx, key, reader, contentType)
}

func TestMultipartUploadsSpillToDiskAndCleanUp(t *testing.T) {
	for _, route := range []string{"/v1/objects/public", "/v1/files/"} {
		t.Run(route, func(t *testing.T) {
			cfg, store := testConfig(t)
			cfg.FileUploadMaxMB = 12
			observed := &diskBackedUploadStorage{Storage: store}
			srv := NewServer(cfg, observed)
			body, contentType := multipartBody(t, "file", "large.png", bytes.Repeat([]byte("x"), multipartMemoryLimit+1))
			req := httptest.NewRequest(http.MethodPost, route, body)
			req.Header.Set("Content-Type", contentType)
			withToken(req)
			if route == "/v1/files/" {
				withTenant(req, "tenant-a")
			}
			rec := httptest.NewRecorder()
			srv.ServeHTTP(rec, req)
			if rec.Code != http.StatusOK {
				t.Fatalf("upload status = %d body=%s", rec.Code, rec.Body.String())
			}
			if observed.tempPath == "" {
				t.Fatal("multipart file was retained in memory")
			}
			if _, err := os.Stat(observed.tempPath); !os.IsNotExist(err) {
				t.Fatalf("multipart temporary file was not removed: %v", err)
			}
		})
	}
}

func TestPrivateUploadSignedAccess(t *testing.T) {
	cfg, store := testConfig(t)
	srv := NewServer(cfg, store)

	body, contentType := multipartBody(t, "file", "doc.pdf", []byte("pdf-bytes"))
	req := httptest.NewRequest(http.MethodPost, "/v1/objects/private", body)
	req.Header.Set("Content-Type", contentType)
	withToken(req)
	rec := httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("upload status = %d", rec.Code)
	}

	var payload map[string]string
	if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
		t.Fatal(err)
	}
	uri := payload["uri"]
	expires := time.Now().Add(time.Hour).Unix()
	mac := hmac.New(sha256.New, []byte(cfg.SigningSecret))
	_, _ = fmt.Fprintf(mac, "%s:%d", uri, expires)
	sig := hex.EncodeToString(mac.Sum(nil))

	signedURL := fmt.Sprintf("/v1/signed?uri=%s&expires=%d&sig=%s", uri, expires, sig)
	getReq := httptest.NewRequest(http.MethodGet, signedURL, nil)
	getRec := httptest.NewRecorder()
	srv.ServeHTTP(getRec, getReq)
	if getRec.Code != http.StatusOK {
		t.Fatalf("signed GET status = %d body=%s", getRec.Code, getRec.Body.String())
	}
	if got := getRec.Body.String(); got != "pdf-bytes" {
		t.Fatalf("body = %q", got)
	}
	if got := getRec.Header().Get("Cache-Control"); got != "private, no-store" {
		t.Fatalf("private object served with Cache-Control %q, want %q", got, "private, no-store")
	}
}

func TestFilesUploadDownload(t *testing.T) {
	cfg, store := testConfig(t)
	srv := NewServer(cfg, store)

	var buf bytes.Buffer
	writer := multipart.NewWriter(&buf)
	_ = writer.WriteField("tenant_id", "tenant-a")
	_ = writer.WriteField("company_id", "co-1")
	part, err := writer.CreateFormFile("file", "note.txt")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := part.Write([]byte("hello")); err != nil {
		t.Fatal(err)
	}
	writer.Close()

	req := httptest.NewRequest(http.MethodPost, "/v1/files/", &buf)
	req.Header.Set("Content-Type", writer.FormDataContentType())
	withToken(req)
	withTenant(req, "tenant-a")
	rec := httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("upload status = %d body=%s", rec.Code, rec.Body.String())
	}

	var payload map[string]string
	if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
		t.Fatal(err)
	}
	if payload["key"] == "" {
		t.Fatal("missing key")
	}

	getReq := httptest.NewRequest(http.MethodGet, "/v1/files/"+payload["key"], nil)
	withToken(getReq)
	withTenant(getReq, "tenant-a")
	getRec := httptest.NewRecorder()
	srv.ServeHTTP(getRec, getReq)
	if getRec.Code != http.StatusOK {
		t.Fatalf("download status = %d", getRec.Code)
	}
	if got := getRec.Body.String(); got != "hello" {
		t.Fatalf("download body = %q", got)
	}

	// Raw non-multipart upload with query params and application/x-www-form-urlencoded
	// must not have its body drained by r.FormValue.
	rawBytes := []byte("raw-binary-payload-123=456&789=0")
	rawReq := httptest.NewRequest(http.MethodPost, "/v1/files/?tenant_id=tenant-a&company_id=co-1", bytes.NewReader(rawBytes))
	rawReq.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	withToken(rawReq)
	withTenant(rawReq, "tenant-a")
	rawRec := httptest.NewRecorder()
	srv.ServeHTTP(rawRec, rawReq)
	if rawRec.Code != http.StatusOK {
		t.Fatalf("raw upload status = %d body=%s", rawRec.Code, rawRec.Body.String())
	}
	var rawPayload map[string]string
	if err := json.Unmarshal(rawRec.Body.Bytes(), &rawPayload); err != nil {
		t.Fatal(err)
	}
	rc, err := store.Download(t.Context(), rawPayload["key"])
	if err != nil {
		t.Fatal(err)
	}
	defer rc.Close()
	downloaded, _ := io.ReadAll(rc)
	if !bytes.Equal(downloaded, rawBytes) {
		t.Fatalf("downloaded = %q, want %q", downloaded, rawBytes)
	}
}

func TestPluginAssetPutGet(t *testing.T) {
	cfg, store := testConfig(t)
	srv := NewServer(cfg, store)

	putReq := httptest.NewRequest(http.MethodPut, "/v1/plugins/t1/p1/config.json", strings.NewReader(`{"ok":true}`))
	putReq.Header.Set("Content-Type", "application/json")
	withToken(putReq)
	withTenant(putReq, "t1")
	putRec := httptest.NewRecorder()
	srv.ServeHTTP(putRec, putReq)
	if putRec.Code != http.StatusOK {
		t.Fatalf("put status = %d body=%s", putRec.Code, putRec.Body.String())
	}

	getReq := httptest.NewRequest(http.MethodGet, "/v1/plugins/t1/p1/config.json", nil)
	withToken(getReq)
	withTenant(getReq, "t1")
	getRec := httptest.NewRecorder()
	srv.ServeHTTP(getRec, getReq)
	if getRec.Code != http.StatusOK {
		t.Fatalf("get status = %d", getRec.Code)
	}
	if !strings.Contains(getRec.Body.String(), `"ok":true`) {
		t.Fatalf("unexpected body %q", getRec.Body.String())
	}
}

func TestProtectedRouteRequiresToken(t *testing.T) {
	cfg, store := testConfig(t)
	srv := NewServer(cfg, store)

	req := httptest.NewRequest(http.MethodGet, "/v1/files/tenant-a/x", nil)
	rec := httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d want 401", rec.Code)
	}
}

func TestExtensionlessUploadRejected(t *testing.T) {
	cfg, store := testConfig(t)
	srv := NewServer(cfg, store)

	body, contentType := multipartBody(t, "file", "payload", []byte("bytes"))
	req := httptest.NewRequest(http.MethodPost, "/v1/objects/public", body)
	req.Header.Set("Content-Type", contentType)
	withToken(req)
	rec := httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d want 400", rec.Code)
	}
}

func TestDownloadFileRejectsOtherTenant(t *testing.T) {
	cfg, store := testConfig(t)
	srv := NewServer(cfg, store)

	key := "tenant-a/note.txt"
	if _, err := store.Upload(t.Context(), key, strings.NewReader("secret"), "text/plain"); err != nil {
		t.Fatal(err)
	}

	req := httptest.NewRequest(http.MethodGet, "/v1/files/"+key, nil)
	withToken(req)
	withTenant(req, "tenant-b")
	rec := httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("status = %d want 403", rec.Code)
	}
}

func TestHealthMisconfiguredWithoutSecrets(t *testing.T) {
	dir := t.TempDir()
	cfg := config.Config{
		Port:            "8083",
		StorageProvider: "local",
		FileUploadDir:   dir,
	}
	store := storage.NewLocalStorage(dir, "/uploads", "")
	srv := NewServer(cfg, store)

	req := httptest.NewRequest(http.MethodGet, "/health", nil)
	rec := httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d want 503", rec.Code)
	}
}

func TestExpiredRolloverCutoffKeepsReadinessAndActiveURLsValid(t *testing.T) {
	dir := t.TempDir()
	const (
		activeSecret   = "active-signing-key"
		previousSecret = "previous-signing-key"
		uri            = "private://doc.pdf"
	)
	store := storage.NewLocalStorage(dir, "/uploads", activeSecret)
	if _, err := store.Upload(t.Context(), "private/doc.pdf", strings.NewReader("pdf-bytes"), "application/pdf"); err != nil {
		t.Fatal(err)
	}
	cfg := config.Config{
		Port:                "8083",
		StorageProvider:     "local",
		FileUploadDir:       dir,
		ServiceToken:        "test-token",
		SigningSecret:       activeSecret,
		SigningSecretPrev:   previousSecret,
		SigningPrevNotAfter: fmt.Sprintf("%d", time.Now().Add(-time.Minute).Unix()),
	}
	srv := NewServer(cfg, store)

	healthReq := httptest.NewRequest(http.MethodGet, "/health", nil)
	healthRec := httptest.NewRecorder()
	srv.ServeHTTP(healthRec, healthReq)
	if healthRec.Code != http.StatusOK {
		t.Fatalf("health status = %d, want 200", healthRec.Code)
	}

	expiresAt := time.Now().Add(time.Hour).Unix()
	for _, tc := range []struct {
		name       string
		secret     string
		wantStatus int
	}{
		{name: "active", secret: activeSecret, wantStatus: http.StatusOK},
		{name: "previous", secret: previousSecret, wantStatus: http.StatusForbidden},
	} {
		t.Run(tc.name, func(t *testing.T) {
			sig, err := signing.SignPrivateURI(tc.secret, uri, expiresAt)
			if err != nil {
				t.Fatal(err)
			}
			req := httptest.NewRequest(http.MethodGet, signing.BuildSignedPrivateURL(uri, expiresAt, sig), nil)
			rec := httptest.NewRecorder()
			srv.ServeHTTP(rec, req)
			if rec.Code != tc.wantStatus {
				t.Fatalf("status = %d, want %d", rec.Code, tc.wantStatus)
			}
		})
	}
}

func TestLocalStorageSignedURLMatchesHTTP(t *testing.T) {
	dir := t.TempDir()
	secret := "sign-secret"
	store := storage.NewLocalStorage(dir, "/uploads", secret)
	key := "private/doc.pdf"
	if _, err := store.Upload(t.Context(), key, strings.NewReader("pdf-bytes"), "application/pdf"); err != nil {
		t.Fatal(err)
	}

	signedPath, err := store.SignedURL(t.Context(), key, time.Hour)
	if err != nil {
		t.Fatal(err)
	}

	cfg := config.Config{
		Port:            "8083",
		StorageProvider: "local",
		FileUploadDir:   dir,
		ServiceToken:    "test-token",
		SigningSecret:   secret,
	}
	srv := NewServer(cfg, store)
	getReq := httptest.NewRequest(http.MethodGet, signedPath, nil)
	getRec := httptest.NewRecorder()
	srv.ServeHTTP(getRec, getReq)
	if getRec.Code != http.StatusOK {
		t.Fatalf("signed GET status = %d body=%s", getRec.Code, getRec.Body.String())
	}
	if got := getRec.Body.String(); got != "pdf-bytes" {
		t.Fatalf("body = %q", got)
	}
	if ct := getRec.Header().Get("Content-Type"); ct == "" {
		t.Fatal("missing Content-Type")
	}
	if nosniff := getRec.Header().Get("X-Content-Type-Options"); nosniff != "nosniff" {
		t.Fatalf("X-Content-Type-Options = %q", nosniff)
	}
}

func multipartBody(t *testing.T, field, filename string, data []byte) (io.Reader, string) {
	t.Helper()
	var buf bytes.Buffer
	writer := multipart.NewWriter(&buf)
	part, err := writer.CreateFormFile(field, filename)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := part.Write(data); err != nil {
		t.Fatal(err)
	}
	writer.Close()
	return &buf, writer.FormDataContentType()
}

func TestLocalStorageRoundTrip(t *testing.T) {
	dir := t.TempDir()
	store := storage.NewLocalStorage(dir, "/uploads", "secret")
	key := "public/test.txt"
	_, err := store.Upload(t.Context(), key, strings.NewReader("data"), "text/plain")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(dir, key)); err != nil {
		t.Fatal(err)
	}
	rc, err := store.Download(t.Context(), key)
	if err != nil {
		t.Fatal(err)
	}
	defer rc.Close()
	body, _ := io.ReadAll(rc)
	if string(body) != "data" {
		t.Fatalf("body = %q", body)
	}
}

func TestSignedPrivateXMLDownloadsInsteadOfRendering(t *testing.T) {
	cfg, store := testConfig(t)
	srv := NewServer(cfg, store)
	for _, tc := range []struct {
		filename    string
		disposition string
	}{
		{"feed.xml", "attachment"},
		{"doc.pdf", "inline"},
	} {
		t.Run(tc.filename, func(t *testing.T) {
			body, contentType := multipartBody(t, "file", tc.filename,
				[]byte(`<html xmlns="http://www.w3.org/1999/xhtml"><script>alert(1)</script></html>`))
			req := httptest.NewRequest(http.MethodPost, "/v1/objects/private", body)
			req.Header.Set("Content-Type", contentType)
			withToken(req)
			rec := httptest.NewRecorder()
			srv.ServeHTTP(rec, req)
			if rec.Code != http.StatusOK {
				t.Fatalf("upload status = %d", rec.Code)
			}
			var payload map[string]string
			if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
				t.Fatal(err)
			}
			expires := time.Now().Add(time.Hour).Unix()
			sig, err := signing.SignPrivateURI(cfg.SigningSecret, payload["uri"], expires)
			if err != nil {
				t.Fatal(err)
			}
			getRec := httptest.NewRecorder()
			srv.ServeHTTP(getRec, httptest.NewRequest(http.MethodGet,
				signing.BuildSignedPrivateURL(payload["uri"], expires, sig), nil))
			if getRec.Code != http.StatusOK {
				t.Fatalf("signed GET status = %d body=%s", getRec.Code, getRec.Body.String())
			}
			if got := getRec.Header().Get("Content-Disposition"); !strings.HasPrefix(got, tc.disposition+";") {
				t.Fatalf("Content-Disposition = %q, want %s", got, tc.disposition)
			}
		})
	}
}

type contentTypeRecordingStorage struct {
	storage.Storage
	types map[string]string
}

func (s *contentTypeRecordingStorage) Upload(ctx context.Context, key string, reader io.Reader, contentType string) (string, error) {
	s.types[key] = contentType
	return s.Storage.Upload(ctx, key, reader, contentType)
}

// The stored type comes from the name, never the caller's header: S3 serves an
// object with its stored type, so HTML labelled text/html under x.png would
// render on the bucket origin.
func TestUploadsStoreTypeFromNameNotClientHeader(t *testing.T) {
	cfg, store := testConfig(t)
	recorder := &contentTypeRecordingStorage{Storage: store, types: map[string]string{}}
	srv := NewServer(cfg, recorder)

	var buf bytes.Buffer
	writer := multipart.NewWriter(&buf)
	header := textproto.MIMEHeader{}
	header.Set("Content-Disposition", `form-data; name="file"; filename="x.png"`)
	header.Set("Content-Type", "text/html")
	part, err := writer.CreatePart(header)
	if err != nil {
		t.Fatal(err)
	}
	_, _ = part.Write([]byte("<script>alert(1)</script>"))
	writer.Close()
	req := httptest.NewRequest(http.MethodPost, "/v1/objects/public", &buf)
	req.Header.Set("Content-Type", writer.FormDataContentType())
	withToken(req)
	rec := httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("upload status=%d body=%s", rec.Code, rec.Body.String())
	}

	put := httptest.NewRequest(http.MethodPut, "/v1/plugins/tenant-a/p1/page.html", strings.NewReader("<html></html>"))
	put.Header.Set("Content-Type", "text/html")
	withToken(put)
	withTenant(put, "tenant-a")
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, put)
	if rec.Code != http.StatusOK {
		t.Fatalf("plugin put status=%d body=%s", rec.Code, rec.Body.String())
	}

	for key, ct := range recorder.types {
		want := "image/png"
		if strings.HasSuffix(key, ".html") {
			want = "application/octet-stream"
		}
		if ct != want {
			t.Errorf("%s stored as %q, want %q", key, ct, want)
		}
	}
	if len(recorder.types) != 2 {
		t.Fatalf("uploads recorded: %v", recorder.types)
	}
}

// A local tenant upload's url must be one this service serves.
func TestLocalTenantUploadURLIsServed(t *testing.T) {
	cfg, store := testConfig(t)
	srv := NewServer(cfg, store)
	body, contentType := multipartBody(t, "file", "note.txt", []byte("hello"))
	req := httptest.NewRequest(http.MethodPost, "/v1/files/", body)
	req.Header.Set("Content-Type", contentType)
	withToken(req)
	withTenant(req, "tenant-a")
	rec := httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	var payload map[string]string
	if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
		t.Fatal(err)
	}
	if payload["url"] != "/v1/files/"+payload["key"] {
		t.Fatalf("url=%q key=%q", payload["url"], payload["key"])
	}
	get := httptest.NewRequest(http.MethodGet, payload["url"], nil)
	withToken(get)
	withTenant(get, "tenant-a")
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, get)
	if rec.Code != http.StatusOK || rec.Body.String() != "hello" {
		t.Fatalf("GET url status=%d body=%q", rec.Code, rec.Body.String())
	}
}

// A ten-year request is clamped to the verifier's maximum, so the link the
// service mints still opens.
func TestLocalSignedURLClampsToMaxTTL(t *testing.T) {
	dir := t.TempDir()
	store := storage.NewLocalStorage(dir, "/uploads", "sign-secret")
	if _, err := store.Upload(t.Context(), "private/doc.pdf", strings.NewReader("pdf"), "application/pdf"); err != nil {
		t.Fatal(err)
	}
	signed, err := store.SignedURL(t.Context(), "private/doc.pdf", 10*365*24*time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	srv := NewServer(config.Config{StorageProvider: "local", FileUploadDir: dir, ServiceToken: "test-token", SigningSecret: "sign-secret"}, store)
	rec := httptest.NewRecorder()
	srv.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, signed, nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("clamped link status=%d body=%s", rec.Code, rec.Body.String())
	}
}

// Tenant files and plugin assets can be removed through the service, only by
// their own tenant, and a repeat delete is not an error.
func TestTenantFileAndPluginAssetDelete(t *testing.T) {
	cfg, store := testConfig(t)
	srv := NewServer(cfg, store)
	for _, key := range []string{"tenant-a/co-1/doc.pdf", "tenant-a/plugins/p1/logo.png"} {
		if _, err := store.Upload(t.Context(), key, strings.NewReader("x"), "application/octet-stream"); err != nil {
			t.Fatal(err)
		}
	}
	del := func(target, tenant string) int {
		req := httptest.NewRequest(http.MethodDelete, target, nil)
		withToken(req)
		withTenant(req, tenant)
		rec := httptest.NewRecorder()
		srv.ServeHTTP(rec, req)
		return rec.Code
	}
	if code := del("/v1/files/tenant-a/co-1/doc.pdf", "tenant-b"); code != http.StatusForbidden {
		t.Fatalf("cross-tenant file delete=%d", code)
	}
	if code := del("/v1/plugins/tenant-a/p1/logo.png", "tenant-b"); code != http.StatusForbidden {
		t.Fatalf("cross-tenant plugin delete=%d", code)
	}
	if code := del("/v1/files/tenant-a", "tenant-a"); code != http.StatusForbidden {
		t.Fatalf("bare tenant prefix delete=%d", code)
	}
	for _, target := range []string{"/v1/files/tenant-a/co-1/doc.pdf", "/v1/plugins/tenant-a/p1/logo.png"} {
		if code := del(target, "tenant-a"); code != http.StatusNoContent {
			t.Fatalf("%s delete=%d", target, code)
		}
		if code := del(target, "tenant-a"); code != http.StatusNoContent {
			t.Fatalf("%s repeat delete=%d", target, code)
		}
	}
	for _, key := range []string{"tenant-a/co-1/doc.pdf", "tenant-a/plugins/p1/logo.png"} {
		if _, err := store.Download(t.Context(), key); !errors.Is(err, storage.ErrNotFound) {
			t.Fatalf("%s still stored: %v", key, err)
		}
	}
}

// The stored key keeps the upload's extension, and the URL handed back is the
// key itself. An extension carrying '?', '#', '%' or a space ("cv.pdf?v=1")
// made a URL that names some other key, so the file was stored but could
// never be read back through it.
func TestTenantUploadURLSurvivesAnOddExtension(t *testing.T) {
	cfg, store := testConfig(t)
	srv := NewServer(cfg, store)
	for _, name := range []string{"cv.pdf?v=1", "cv.p#df", "cv.p%2Fdf", "cv.p df", "cv.PDF"} {
		body, contentType := multipartBody(t, "file", name, []byte("hello"))
		req := httptest.NewRequest(http.MethodPost, "/v1/files/", body)
		req.Header.Set("Content-Type", contentType)
		withToken(req)
		withTenant(req, "tenant-a")
		rec := httptest.NewRecorder()
		srv.ServeHTTP(rec, req)
		var payload map[string]string
		if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil || rec.Code != http.StatusOK {
			t.Fatalf("%q: upload status=%d body=%s", name, rec.Code, rec.Body.String())
		}
		get := httptest.NewRequest(http.MethodGet, payload["url"], nil)
		withToken(get)
		withTenant(get, "tenant-a")
		rec = httptest.NewRecorder()
		srv.ServeHTTP(rec, get)
		if rec.Code != http.StatusOK || rec.Body.String() != "hello" {
			t.Errorf("%q: GET %s status=%d, want the stored file back", name, payload["url"], rec.Code)
		}
	}
}

type metadataMediaStore struct {
	*rangedPublicTestStorage
	metadataReads int
}

func (s *metadataMediaStore) ObjectSize(context.Context, string) (int64, error) {
	s.metadataReads++
	return 10, nil
}
func TestPublicMediaHeadReadsOnlyMetadataAndIgnoresRange(t *testing.T) {
	cfg, _ := testConfig(t)
	store := &metadataMediaStore{rangedPublicTestStorage: &rangedPublicTestStorage{}}
	req := httptest.NewRequest(http.MethodHead, "/uploads/public/4a82eb3b-ec7e-47a6-809f-dd806321d71e.mp4", nil)
	req.Header.Set("Range", "bytes=2-5")
	rec := httptest.NewRecorder()
	NewServer(cfg, store).ServeHTTP(rec, req)
	if rec.Code != 200 || rec.Header().Get("Content-Length") != "10" || rec.Body.Len() != 0 || store.metadataReads != 1 || store.byteRange != "" {
		t.Fatalf("status=%d headers=%v body=%q", rec.Code, rec.Header(), rec.Body.String())
	}
}

func TestChangedPublicMediaIgnoresOldIfRange(t *testing.T) {
	cfg, local := testConfig(t)
	name := "4a82eb3b-ec7e-47a6-809f-dd806321d71e.mp4"
	if _, err := local.Upload(context.Background(), "public/"+name, strings.NewReader("new version"), "video/mp4"); err != nil {
		t.Fatal(err)
	}
	provider := &rangedPublicTestStorage{Storage: local}
	req := httptest.NewRequest(http.MethodGet, "/uploads/public/"+name, nil)
	req.Header.Set("Range", "bytes=2-5")
	req.Header.Set("If-Range", `"previous-object"`)
	rec := httptest.NewRecorder()
	NewServer(cfg, provider).ServeHTTP(rec, req)
	if rec.Code != http.StatusOK || rec.Body.String() != "new version" || provider.key != "" {
		t.Fatalf("status=%d body=%q provider range=%s", rec.Code, rec.Body.String(), provider.byteRange)
	}
}
