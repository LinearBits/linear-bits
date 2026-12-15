package profile

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

type storageUploadStoreFake struct {
	integration  storedStorageIntegration
	configured   bool
	getCalls     int
	refresh      storedStorageIntegration
	credential   oauthCredentialPayload
	refreshErr   error
	refreshCalls int
	force        bool
}

type storageRoundTripFunc func(*http.Request) (*http.Response, error)

func (fn storageRoundTripFunc) RoundTrip(request *http.Request) (*http.Response, error) {
	return fn(request)
}

func (s *storageUploadStoreFake) GetActiveStorageIntegration(context.Context, string) (storedStorageIntegration, bool, error) {
	s.getCalls++
	return s.integration, s.configured, nil
}

func (s *storageUploadStoreFake) RefreshStorageOAuthCredential(_ context.Context, _, _ string, force bool) (storedStorageIntegration, oauthCredentialPayload, error) {
	s.refreshCalls++
	s.force = force
	return s.refresh, s.credential, s.refreshErr
}

func TestStorageUploadRejectsUnsafeFilenameBeforeLookup(t *testing.T) {
	store := &storageUploadStoreFake{}
	service := newStorageUploadService(store)
	_, err := service.upload(context.Background(), "profile-1", "../resume.pdf", "application/pdf", []byte("pdf"))
	if !errors.Is(err, ErrStorageUploadInvalid) || store.getCalls != 0 {
		t.Fatalf("err=%v getCalls=%d", err, store.getCalls)
	}
}

func TestStorageUploadRejectsOversizedProviderResponse(t *testing.T) {
	response := &http.Response{
		StatusCode: http.StatusOK,
		Body:       io.NopCloser(strings.NewReader(strings.Repeat("x", maxStorageUploadResponseBytes+1))),
	}
	var target map[string]any
	if err := decodeStorageUploadResponse(response, &target); !errors.Is(err, ErrStorageUploadFailed) {
		t.Fatalf("err=%v", err)
	}
}

func TestStorageUploadPreservesOAuthAndS3Deadlines(t *testing.T) {
	client := &http.Client{Transport: storageRoundTripFunc(func(*http.Request) (*http.Response, error) {
		return nil, context.DeadlineExceeded
	})}
	ctx, cancel := context.WithDeadline(context.Background(), time.Now().Add(-time.Second))
	defer cancel()
	_, oauthErr := uploadOAuthStorageObjectWithClient(ctx, client, oauthStorageUploadEndpoints{
		googleUpload: "https://provider.example/upload",
	}, "google_drive", "token", "Resume_fixed.pdf", "application/pdf", []byte("pdf"))
	if !errors.Is(oauthErr, context.DeadlineExceeded) {
		t.Fatalf("OAuth err=%v", oauthErr)
	}
	_, s3Err := uploadS3StorageObjectWithClient(ctx, client, s3StorageConfig{
		Endpoint: "https://storage.example", Region: "us-east-1", Bucket: "test-bucket",
	}, s3CredentialPayload{AccessKeyID: "access-key", SecretAccessKey: "test-secret-key"}, "Resume_fixed.pdf", "application/pdf", []byte("pdf"))
	if !errors.Is(s3Err, context.DeadlineExceeded) {
		t.Fatalf("S3 err=%v", s3Err)
	}
}

func TestCollisionSafeStorageFilenameUsesUniqueStableExtension(t *testing.T) {
	first, err := collisionSafeStorageFilename("Resume.pdf")
	if err != nil {
		t.Fatal(err)
	}
	second, err := collisionSafeStorageFilename("Resume.pdf")
	if err != nil {
		t.Fatal(err)
	}
	if first == second || !strings.HasPrefix(first, "Resume_") || !strings.HasSuffix(first, ".pdf") || !strings.HasSuffix(second, ".pdf") {
		t.Fatalf("first=%q second=%q", first, second)
	}
}

func TestStorageCredentialOperationSerializesRefreshAndDelete(t *testing.T) {
	releaseRefresh, err := acquireStorageCredentialOperation(context.Background(), "profile-1", "google_drive")
	if err != nil {
		t.Fatal(err)
	}
	attempted := make(chan struct{})
	deleteEntered := make(chan struct{})
	deleteDone := make(chan struct{})
	go func() {
		close(attempted)
		releaseDelete, acquireErr := acquireStorageCredentialOperation(context.Background(), "profile-1", "google_drive")
		if acquireErr == nil {
			close(deleteEntered)
			releaseDelete()
		}
		close(deleteDone)
	}()
	<-attempted
	select {
	case <-deleteEntered:
		t.Fatal("delete entered while refresh operation held the provider lock")
	case <-time.After(50 * time.Millisecond):
	}
	releaseRefresh()
	select {
	case <-deleteEntered:
	case <-time.After(time.Second):
		t.Fatal("delete did not proceed after refresh released the provider lock")
	}
	<-deleteDone
}

func TestStorageUploadForcesSerializedRefreshAndRetriesOnceOnUnauthorized(t *testing.T) {
	expires := time.Now().UTC().Add(time.Hour)
	integration := storedStorageIntegration{
		Provider: "google_drive", AuthKind: "oauth", CredentialsEnc: []byte("old"),
		TokenExpiresAt: &expires, Active: true,
	}
	store := &storageUploadStoreFake{
		integration: integration,
		configured:  true,
		refresh:     storedStorageIntegration{Provider: "google_drive", AuthKind: "oauth", Active: true},
		credential:  oauthCredentialPayload{AccessToken: "new-access", RefreshToken: "new-refresh", ExpiresAt: expires},
	}
	service := newStorageUploadService(store)
	service.uniqueName = func(string) (string, error) { return "Resume_fixed.pdf", nil }
	service.decrypt = func(_ []byte, scope string, target any) error {
		if scope != storageCredentialScope("profile-1", "google_drive") {
			t.Fatalf("scope=%q", scope)
		}
		credential := target.(*oauthCredentialPayload)
		*credential = oauthCredentialPayload{AccessToken: "old-access", RefreshToken: "old-refresh", ExpiresAt: expires}
		return nil
	}
	uploadCalls := 0
	service.uploadOAuth = func(_ context.Context, provider, token, filename, contentType string, body []byte) (storageRemoteObject, error) {
		uploadCalls++
		if uploadCalls == 1 {
			if token != "old-access" {
				t.Fatalf("first token=%q", token)
			}
			return storageRemoteObject{}, &storageUploadHTTPError{status: http.StatusUnauthorized}
		}
		if provider != "google_drive" || token != "new-access" || filename != "Resume_fixed.pdf" || contentType != "application/pdf" || string(body) != "pdf-data" {
			t.Fatalf("retry provider=%q token=%q filename=%q contentType=%q body=%q", provider, token, filename, contentType, body)
		}
		return storageRemoteObject{RemoteID: "file-1", Path: filename}, nil
	}

	result, err := service.upload(context.Background(), "profile-1", "Resume.pdf", "application/pdf", []byte("pdf-data"))
	if err != nil {
		t.Fatal(err)
	}
	if store.refreshCalls != 1 || !store.force || uploadCalls != 2 {
		t.Fatalf("refreshCalls=%d force=%v uploadCalls=%d", store.refreshCalls, store.force, uploadCalls)
	}
	if result.Provider != "google_drive" || result.Filename != "Resume_fixed.pdf" || result.RemoteID != "file-1" {
		t.Fatalf("result=%+v", result)
	}
}

func TestStorageUploadPreservesTransientRefreshFailure(t *testing.T) {
	expires := time.Now().UTC().Add(-time.Minute)
	store := &storageUploadStoreFake{
		integration: storedStorageIntegration{Provider: "dropbox", AuthKind: "oauth", CredentialsEnc: []byte("old"), TokenExpiresAt: &expires, Active: true},
		configured:  true,
		refreshErr:  ErrStorageProviderUnavailable,
	}
	service := newStorageUploadService(store)
	service.uniqueName = func(string) (string, error) { return "Resume_fixed.docx", nil }
	service.decrypt = func(_ []byte, _ string, target any) error {
		*target.(*oauthCredentialPayload) = oauthCredentialPayload{AccessToken: "old", RefreshToken: "refresh", ExpiresAt: expires}
		return nil
	}
	_, err := service.upload(context.Background(), "profile-1", "Resume.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", []byte("docx"))
	if !errors.Is(err, ErrStorageProviderUnavailable) || errors.Is(err, ErrStorageAuthorizationRequired) {
		t.Fatalf("err=%v", err)
	}
}

func TestGoogleDriveMultipartCapIsProviderSpecific(t *testing.T) {
	expires := time.Now().UTC().Add(time.Hour)
	store := &storageUploadStoreFake{
		integration: storedStorageIntegration{Provider: "google_drive", AuthKind: "oauth", CredentialsEnc: []byte("credential"), TokenExpiresAt: &expires, Active: true},
		configured:  true,
	}
	service := newStorageUploadService(store)
	service.uniqueName = func(string) (string, error) { return "Resume_fixed.pdf", nil }
	_, err := service.upload(context.Background(), "profile-1", "Resume.pdf", "application/pdf", make([]byte, maxGoogleDriveMultipartBytes+1))
	if !errors.Is(err, ErrStorageUploadInvalid) {
		t.Fatalf("err=%v", err)
	}
}

func TestOAuthStorageUploadsUseProviderSpecificHeadersAndSameFilename(t *testing.T) {
	const filename = "Resume_fixed.pdf"
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer access-token" {
			t.Errorf("authorization=%q", r.Header.Get("Authorization"))
		}
		if got := r.Header.Get("If-None-Match"); got != "" {
			t.Errorf("unexpected cross-provider precondition %q", got)
		}
		body, _ := io.ReadAll(r.Body)
		switch {
		case r.URL.Path == "/google":
			if r.Method != http.MethodPost || !strings.Contains(string(body), filename) || !strings.Contains(string(body), "pdf-data") {
				t.Errorf("invalid Google upload method=%s body=%q", r.Method, body)
			}
			_, _ = w.Write([]byte(`{"id":"google-1","webViewLink":"https://drive.google.com/file/google-1"}`))
		case strings.HasPrefix(r.URL.Path, "/onedrive/"):
			if r.Method != http.MethodPut || !strings.Contains(r.URL.Path, filename) || string(body) != "pdf-data" {
				t.Errorf("invalid OneDrive upload method=%s path=%s body=%q", r.Method, r.URL.Path, body)
			}
			_, _ = w.Write([]byte(`{"id":"onedrive-1","webUrl":"https://tenant.sharepoint.com/file"}`))
		case r.URL.Path == "/dropbox":
			argument := r.Header.Get("Dropbox-API-Arg")
			if r.Method != http.MethodPost || !strings.Contains(argument, `"path":"/`+filename+`"`) || !strings.Contains(argument, `"autorename":false`) || !strings.Contains(argument, `"strict_conflict":true`) {
				t.Errorf("invalid Dropbox upload method=%s arg=%s", r.Method, argument)
			}
			_, _ = w.Write([]byte(`{"id":"dropbox-1","path_display":"/provider-renamed.pdf"}`))
		default:
			http.NotFound(w, r)
		}
	}))
	defer server.Close()
	endpoints := oauthStorageUploadEndpoints{
		googleUpload:    server.URL + "/google?uploadType=multipart",
		oneDriveAppRoot: server.URL + "/onedrive",
		dropboxUpload:   server.URL + "/dropbox",
	}
	for _, test := range []struct {
		provider string
		path     string
	}{
		{provider: "google_drive", path: filename},
		{provider: "onedrive", path: filename},
		{provider: "dropbox", path: "/" + filename},
	} {
		t.Run(test.provider, func(t *testing.T) {
			result, err := uploadOAuthStorageObjectWithClient(context.Background(), server.Client(), endpoints, test.provider, "access-token", filename, "application/pdf", []byte("pdf-data"))
			if err != nil {
				t.Fatal(err)
			}
			if result.Path != test.path || result.RemoteID == "" {
				t.Fatalf("result=%+v", result)
			}
		})
	}
}

func TestS3StorageUploadUsesConditionalSignedPut(t *testing.T) {
	t.Setenv("APP_ENV", "")
	t.Setenv("GO_ENV", "")
	t.Setenv("ENVIRONMENT", "")
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "")
	t.Setenv("STORAGE_ALLOW_INSECURE_S3", "true")
	t.Setenv("STORAGE_ALLOW_PRIVATE_S3", "true")
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPut || r.URL.Path != "/test-bucket/exports/Resume_fixed.pdf" {
			t.Errorf("method=%s path=%s", r.Method, r.URL.Path)
		}
		if r.Header.Get("If-None-Match") != "*" || !strings.HasPrefix(r.Header.Get("Authorization"), "AWS4-HMAC-SHA256 Credential=access-key/") {
			t.Errorf("precondition=%q authorization=%q", r.Header.Get("If-None-Match"), r.Header.Get("Authorization"))
		}
		if r.Header.Get("Content-Type") != "application/pdf" {
			t.Errorf("content-type=%q", r.Header.Get("Content-Type"))
		}
		body, _ := io.ReadAll(r.Body)
		if string(body) != "pdf-data" {
			t.Errorf("body=%q", body)
		}
		w.Header().Set("ETag", `"etag-1"`)
		w.WriteHeader(http.StatusCreated)
	}))
	defer server.Close()
	config, _ := json.Marshal(s3StorageConfig{Endpoint: server.URL, Region: "us-east-1", Bucket: "test-bucket", Prefix: "exports"})
	store := &storageUploadStoreFake{
		integration: storedStorageIntegration{Provider: "s3", AuthKind: "s3", CredentialsEnc: []byte("credential"), Config: config, Active: true},
		configured:  true,
	}
	service := newStorageUploadService(store)
	service.uniqueName = func(string) (string, error) { return "Resume_fixed.pdf", nil }
	service.decrypt = func(_ []byte, scope string, target any) error {
		if scope != storageCredentialScope("profile-1", "s3") {
			t.Fatalf("scope=%q", scope)
		}
		*target.(*s3CredentialPayload) = s3CredentialPayload{AccessKeyID: "access-key", SecretAccessKey: "test-secret-key"}
		return nil
	}
	result, err := service.upload(context.Background(), "profile-1", "Resume.pdf", "application/pdf; name=foo\r\nX-Injected: 1", []byte("pdf-data"))
	if err != nil {
		t.Fatal(err)
	}
	if result.ContentType != "application/pdf" {
		t.Fatalf("ContentType=%q want canonical application/pdf", result.ContentType)
	}
	if result.Filename != "Resume_fixed.pdf" || result.Path != "test-bucket/exports/Resume_fixed.pdf" || result.RemoteID != "etag-1" {
		t.Fatalf("result=%+v", result)
	}
}
