package storage

import (
	"bytes"
	"context"
	"crypto/md5"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	v4 "github.com/aws/aws-sdk-go-v2/aws/signer/v4"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	s3types "github.com/aws/aws-sdk-go-v2/service/s3/types"
)

type fakeS3API struct {
	stored      []byte
	corrupt     bool
	deleted     bool
	deleteMatch string
	getErr      error
	// etag answers PUT with this ETag; "md5" stands for the stored bytes' MD5.
	etag string
	// getETag overrides the ETag returned by GetObject (simulating a concurrent overwrite).
	getETag   string
	getStored []byte
}

type fakeRangedS3API struct {
	*fakeS3API
	requestedRange string
}

func (f *fakeRangedS3API) GetObject(ctx context.Context, input *s3.GetObjectInput, opts ...func(*s3.Options)) (*s3.GetObjectOutput, error) {
	if input.Range == nil {
		return f.fakeS3API.GetObject(ctx, input, opts...)
	}
	f.requestedRange = *input.Range
	if f.requestedRange != "bytes=2-5" {
		return nil, fmt.Errorf("unexpected range %q", f.requestedRange)
	}
	length := int64(4)
	contentRange := "bytes 2-5/10"
	return &s3.GetObjectOutput{
		Body:          io.NopCloser(bytes.NewReader(f.stored[2:6])),
		ContentRange:  &contentRange,
		ContentLength: &length,
	}, nil
}

func (f *fakeS3API) PutObject(_ context.Context, input *s3.PutObjectInput, _ ...func(*s3.Options)) (*s3.PutObjectOutput, error) {
	data, err := io.ReadAll(input.Body)
	if err != nil {
		return nil, err
	}
	f.stored = data
	out := &s3.PutObjectOutput{}
	if f.etag == "md5" {
		sum := md5.Sum(data)
		out.ETag = aws.String(`"` + hex.EncodeToString(sum[:]) + `"`)
	} else if f.etag != "" {
		out.ETag = aws.String(f.etag)
	}
	return out, nil
}

func (f *fakeS3API) GetObject(_ context.Context, _ *s3.GetObjectInput, _ ...func(*s3.Options)) (*s3.GetObjectOutput, error) {
	if f.getErr != nil {
		return nil, f.getErr
	}
	data := f.stored
	if f.getStored != nil {
		data = f.getStored
	}
	if f.corrupt {
		data = append([]byte(nil), data...)
		if len(data) > 0 {
			data[0] ^= 0xff
		}
	}
	out := &s3.GetObjectOutput{Body: io.NopCloser(bytes.NewReader(data))}
	if f.getETag != "" {
		out.ETag = aws.String(f.getETag)
	} else if f.etag != "" && f.etag != "md5" {
		out.ETag = aws.String(f.etag)
	}
	return out, nil
}

func (f *fakeS3API) DeleteObject(_ context.Context, input *s3.DeleteObjectInput, _ ...func(*s3.Options)) (*s3.DeleteObjectOutput, error) {
	f.deleteMatch = aws.ToString(input.IfMatch)
	f.deleted = true
	return &s3.DeleteObjectOutput{}, nil
}

func (f *fakeS3API) HeadObject(_ context.Context, _ *s3.HeadObjectInput, _ ...func(*s3.Options)) (*s3.HeadObjectOutput, error) {
	return &s3.HeadObjectOutput{ContentLength: aws.Int64(int64(len(f.stored)))}, f.getErr
}

func TestIsRailwayS3Endpoint(t *testing.T) {
	cases := []struct {
		endpoint string
		want     bool
	}{
		{"https://storage.railway.app", true},
		{"https://t3.storageapi.dev", true},
		{"https://bucket.storageapi.dev", true},
		{"https://s3.amazonaws.com", false},
		{"http://127.0.0.1:9000", false},
		{"", false},
	}
	for _, tc := range cases {
		if got := isRailwayS3Endpoint(tc.endpoint); got != tc.want {
			t.Fatalf("isRailwayS3Endpoint(%q)=%v want %v", tc.endpoint, got, tc.want)
		}
	}
}

func TestNewS3StorageRequiresBucket(t *testing.T) {
	_, err := NewS3Storage(map[string]string{"region": "auto"})
	if err == nil {
		t.Fatal("expected bucket required error")
	}
}

func TestNewS3StorageRailwayDefaults(t *testing.T) {
	store, err := NewS3Storage(map[string]string{
		"region":            "auto",
		"bucket":            "media-test",
		"endpoint":          "https://t3.storageapi.dev",
		"access_key_id":     "tid_test",
		"secret_access_key": "tsec_test",
	})
	if err != nil {
		t.Fatalf("NewS3Storage: %v", err)
	}
	if store.enableSSE {
		t.Fatal("Railway endpoints should disable SSE by default")
	}
	if store.client == nil {
		t.Fatal("expected s3 client")
	}
}

func TestS3HTTPSUploadSendsContentLength(t *testing.T) {
	const payload = "private source"
	digest := md5.Sum([]byte(payload))
	server := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.ContentLength != int64(len(payload)) || len(r.TransferEncoding) != 0 {
			w.WriteHeader(http.StatusLengthRequired)
			return
		}
		body, err := io.ReadAll(r.Body)
		if err != nil || string(body) != payload {
			t.Errorf("invalid upload: %d bytes, %v", len(body), err)
		}
		w.Header().Set("ETag", `"`+hex.EncodeToString(digest[:])+`"`)
	}))
	t.Cleanup(server.Close)
	store, err := NewS3Storage(map[string]string{
		"endpoint": server.URL, "bucket": "test-bucket", "region": "auto",
		"access_key_id": "test-key", "secret_access_key": "test-secret",
	})
	if err != nil {
		t.Fatal(err)
	}
	options := store.client.Options()
	options.HTTPClient = server.Client()
	store.api = s3.New(options)
	for _, body := range []io.Reader{bytes.NewReader([]byte(payload)), io.LimitReader(strings.NewReader(payload), int64(len(payload)))} {
		if _, err := store.Upload(t.Context(), "private/resumes/sample.pdf", body, "application/pdf"); err != nil {
			t.Fatal(err)
		}
	}
}

func TestS3HTTPUploadSignsAndRetriesNonSeekableBody(t *testing.T) {
	t.Setenv("AWS_MAX_ATTEMPTS", "2")
	const accessKey, secretKey, region = "test-access-key", "test-secret-key", "us-east-1"
	payload := strings.Repeat("private media bytes\n", 4_096)
	sha := sha256.Sum256([]byte(payload))
	payloadHash := hex.EncodeToString(sha[:])
	md5Sum := md5.Sum([]byte(payload))
	var attempts atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPut || r.URL.Path != "/test-bucket/media/sample.txt" {
			t.Errorf("unexpected request %s %s", r.Method, r.URL.Path)
			http.Error(w, "unexpected request", http.StatusBadRequest)
			return
		}
		body, err := io.ReadAll(r.Body)
		if err != nil || string(body) != payload || r.ContentLength != int64(len(payload)) {
			t.Errorf("invalid upload body: %d bytes, content length %d, error %v", len(body), r.ContentLength, err)
			http.Error(w, "bad payload", http.StatusBadRequest)
			return
		}
		if err := verifyS3UploadSignature(r, payloadHash, accessKey, secretKey, region); err != nil {
			t.Error(err)
			http.Error(w, "invalid signature", http.StatusForbidden)
			return
		}
		if attempts.Add(1) == 1 {
			http.Error(w, "transient PUT failure", http.StatusInternalServerError)
			return
		}
		w.Header().Set("ETag", `"`+hex.EncodeToString(md5Sum[:])+`"`)
	}))
	t.Cleanup(server.Close)
	storage, err := NewS3Storage(map[string]string{
		"endpoint": server.URL, "bucket": "test-bucket", "region": region,
		"access_key_id": accessKey, "secret_access_key": secretKey,
	})
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	u, err := storage.Upload(ctx, "media/sample.txt", io.LimitReader(strings.NewReader(payload), int64(len(payload))), "text/plain")
	if err != nil || u != "/media/sample.txt" || attempts.Load() != 2 {
		t.Fatalf("upload=%q attempts=%d err=%v", u, attempts.Load(), err)
	}
}

func verifyS3UploadSignature(r *http.Request, hash, accessKey, secretKey, region string) error {
	if got := r.Header.Get("X-Amz-Content-Sha256"); got != hash {
		return fmt.Errorf("payload SHA-256 = %q, want %q", got, hash)
	}
	auth := r.Header.Get("Authorization")
	_, signed, ok := strings.Cut(auth, "SignedHeaders=")
	if !ok {
		return fmt.Errorf("missing SigV4 signed headers")
	}
	signed, _, _ = strings.Cut(signed, ",")
	request := r.Clone(r.Context())
	request.Header = make(http.Header)
	for _, name := range strings.Split(signed, ";") {
		for _, value := range r.Header.Values(name) {
			request.Header.Add(name, value)
		}
	}
	signedAt, err := time.Parse("20060102T150405Z", request.Header.Get("X-Amz-Date"))
	if err != nil {
		return err
	}
	if err := v4.NewSigner().SignHTTP(r.Context(), aws.Credentials{AccessKeyID: accessKey, SecretAccessKey: secretKey}, request, hash, "s3", region, signedAt); err != nil {
		return err
	}
	if request.Header.Get("Authorization") != auth {
		return fmt.Errorf("SigV4 authorization does not match request body and headers")
	}
	return nil
}

func TestS3UploadVerifiesDownloadedDigest(t *testing.T) {
	api := &fakeS3API{}
	store := &S3Storage{api: api, bucket: "media", prefix: "prod/", baseURL: "https://media.example"}
	url, err := store.Upload(context.Background(), "recordings/take.webm", strings.NewReader("take"), "video/webm")
	if err != nil {
		t.Fatalf("Upload: %v", err)
	}
	if url != "https://media.example/prod/recordings/take.webm" {
		t.Fatalf("url = %q", url)
	}
	if api.deleted {
		t.Fatal("verified object was deleted")
	}
}

func TestS3UploadRejectsAndDeletesDigestMismatch(t *testing.T) {
	api := &fakeS3API{corrupt: true, etag: `"opaque-write-tag"`}
	store := &S3Storage{api: api, bucket: "media"}
	_, err := store.Upload(context.Background(), "recordings/take.webm", strings.NewReader("take"), "video/webm")
	if err == nil || !strings.Contains(err.Error(), "sha256 mismatch") {
		t.Fatalf("Upload error = %v", err)
	}
	if !api.deleted || api.deleteMatch != api.etag {
		t.Fatal("corrupt upload cleanup was not conditional on the uploaded version")
	}
}

func TestS3DownloadRangeFetchesOnlyRequestedBytes(t *testing.T) {
	api := &fakeRangedS3API{fakeS3API: &fakeS3API{stored: []byte("0123456789")}}
	store := &S3Storage{api: api, bucket: "media"}
	body, contentRange, length, err := store.DownloadRange(context.Background(), "public/clip.mp4", "bytes=2-5")
	if err != nil {
		t.Fatal(err)
	}
	defer body.Close()
	data, err := io.ReadAll(body)
	if err != nil {
		t.Fatal(err)
	}
	if api.requestedRange != "bytes=2-5" || contentRange != "bytes 2-5/10" ||
		length != 4 || string(data) != "2345" {
		t.Fatalf("range=%q contentRange=%q length=%d data=%q", api.requestedRange, contentRange, length, data)
	}
}

// S3 ignores a reversed range and answers 200 with the whole object and no
// Content-Range (fakeS3API does the same); that surfaced as a 502, not a 416.
func TestS3DownloadRangeRefusesAReversedRange(t *testing.T) {
	store := &S3Storage{api: &fakeS3API{stored: []byte("0123456789")}, bucket: "media"}
	if _, _, _, err := store.DownloadRange(context.Background(), "public/clip.mp4", "bytes=5-2"); !errors.Is(err, ErrInvalidRange) {
		t.Fatalf("reversed range err = %v, want ErrInvalidRange", err)
	}
	for _, valid := range []string{"bytes=2-2", "bytes=2-", "bytes=-3"} {
		if reversedByteRange(valid) {
			t.Fatalf("%s read as reversed", valid)
		}
	}
}

// A read-back that fails proves nothing about the object, and the key may be a
// stable plugin asset name: deleting it would lose the asset outright.
func TestS3UploadKeepsObjectWhenVerifyReadFails(t *testing.T) {
	api := &fakeS3API{getErr: fmt.Errorf("transient network error")}
	store := &S3Storage{api: api, bucket: "media"}
	_, err := store.Upload(context.Background(), "tenant/plugins/p1/logo.png", strings.NewReader("logo"), "image/png")
	if err == nil {
		t.Fatal("expected the failed verify to fail the upload")
	}
	if api.deleted {
		t.Fatal("an unverifiable overwrite deleted the object")
	}
}

// A single-part PUT's ETag is the MD5 of what the store received: when it
// matches what was sent, reading the whole object back again buys nothing.
func TestS3UploadTrustsAMatchingETagWithoutReadingBack(t *testing.T) {
	api := &fakeS3API{etag: "md5", getErr: fmt.Errorf("read-back must not run")}
	store := &S3Storage{api: api, bucket: "media"}
	if _, err := store.Upload(context.Background(), "public/clip.mp4", strings.NewReader("clip"), "video/mp4"); err != nil {
		t.Fatalf("Upload: %v", err)
	}

	// Any other ETag proves nothing either way: the read-back decides.
	api = &fakeS3API{etag: `"0123456789abcdef0123456789abcdef"`, corrupt: true}
	store = &S3Storage{api: api, bucket: "media"}
	_, err := store.Upload(context.Background(), "public/clip.mp4", strings.NewReader("clip"), "video/mp4")
	if err == nil || !strings.Contains(err.Error(), "sha256 mismatch") || !api.deleted {
		t.Fatalf("Upload error = %v deleted=%v; a non-matching ETag must fall back to the read-back", err, api.deleted)
	}
}

func TestS3UploadConcurrentOverwriteDoesNotDeleteNewerObject(t *testing.T) {
	api := &fakeS3API{
		etag:      `"kms-etag-writer-a"`,
		getETag:   `"kms-etag-writer-b"`,
		getStored: []byte("newer-live-plugin-asset"),
	}
	store := &S3Storage{api: api, bucket: "media"}
	_, err := store.Upload(context.Background(), "tenant/plugins/p1/bundle.js", strings.NewReader("older"), "application/javascript")
	if err == nil {
		t.Fatal("expected overwritten upload verification to report conflict")
	}
	if api.deleted {
		t.Fatal("concurrent overwrite deleted Writer B's live S3 object")
	}
}

func TestS3UnidentifiedMismatchCannotDeleteAReplacement(t *testing.T) {
	api := &fakeS3API{corrupt: true}
	store := &S3Storage{api: api, bucket: "media"}
	if _, err := store.Upload(t.Context(), "tenant/stable.js", strings.NewReader("test"), "text/javascript"); err == nil || api.deleted {
		t.Fatalf("err=%v deleted=%v", err, api.deleted)
	}
}

type http404Err struct{}

func (http404Err) Error() string       { return "404 not found" }
func (http404Err) HTTPStatusCode() int { return http.StatusNotFound }

func TestS3DownloadTreatsNotFoundAnd404AsErrNotFoundAndAllowsDoubleDotFilename(t *testing.T) {
	for _, getErr := range []error{&s3types.NotFound{}, http404Err{}} {
		store := &S3Storage{api: &fakeS3API{getErr: getErr}, bucket: "media"}
		if _, err := store.Download(context.Background(), "resumes/v1..final.pdf"); !errors.Is(err, ErrNotFound) {
			t.Fatalf("Download(%T) err=%v, want ErrNotFound", getErr, err)
		}
		if _, _, _, err := store.DownloadRange(context.Background(), "resumes/v1..final.pdf", "bytes=0-1"); !errors.Is(err, ErrNotFound) {
			t.Fatalf("DownloadRange(%T) err=%v, want ErrNotFound", getErr, err)
		}
	}
	store := &S3Storage{api: &fakeS3API{}, bucket: "media"}
	if store.objectKey("../escape.pdf") != "" {
		t.Fatal("expected ../escape.pdf to be rejected")
	}
}
