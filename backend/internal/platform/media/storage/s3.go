package storage

import (
	"bytes"
	"context"
	"crypto/md5" // #nosec G501 -- compared with the ETag S3 computes, not used for security
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	s3types "github.com/aws/aws-sdk-go-v2/service/s3/types"
)

type s3API interface {
	HeadObject(context.Context, *s3.HeadObjectInput, ...func(*s3.Options)) (*s3.HeadObjectOutput, error)
	PutObject(context.Context, *s3.PutObjectInput, ...func(*s3.Options)) (*s3.PutObjectOutput, error)
	GetObject(context.Context, *s3.GetObjectInput, ...func(*s3.Options)) (*s3.GetObjectOutput, error)
	DeleteObject(context.Context, *s3.DeleteObjectInput, ...func(*s3.Options)) (*s3.DeleteObjectOutput, error)
}

type byteCounter struct{ n int64 }

func (c *byteCounter) Write(p []byte) (int, error) {
	c.n += int64(len(p))
	return len(p), nil
}

type s3UploadReader struct {
	ctx context.Context
	io.Reader
}

func (r s3UploadReader) Read(p []byte) (int, error) {
	if err := r.ctx.Err(); err != nil {
		return 0, err
	}
	return r.Reader.Read(p)
}

// S3Storage implements Storage using AWS S3 or an S3-compatible endpoint.
type S3Storage struct {
	client           *s3.Client
	api              s3API
	bucket           string
	prefix           string
	baseURL          string
	enableSSE        bool
	stageHTTPUploads bool
	requireLength    bool
}

func NewS3Storage(cfg map[string]string) (*S3Storage, error) {
	region := cfg["region"]
	bucket := cfg["bucket"]
	if bucket == "" {
		return nil, fmt.Errorf("s3 storage: bucket is required")
	}
	if region == "" {
		region = "us-east-1"
	}
	prefix := strings.Trim(strings.TrimSpace(cfg["prefix"]), "/")
	if prefix != "" {
		prefix += "/"
	}
	baseURL := strings.TrimSuffix(cfg["base_url"], "/")
	endpoint := cfg["endpoint"]
	accessKey := strings.TrimSpace(cfg["access_key_id"])
	secretKey := strings.TrimSpace(cfg["secret_access_key"])
	if (accessKey == "") != (secretKey == "") {
		return nil, fmt.Errorf("s3 storage: access key id and secret access key must be configured together")
	}

	opts := []func(*config.LoadOptions) error{
		config.WithRegion(region),
	}
	if accessKey != "" {
		opts = append(opts, config.WithCredentialsProvider(
			credentials.NewStaticCredentialsProvider(accessKey, secretKey, ""),
		))
	}

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	loaded, err := config.LoadDefaultConfig(ctx, opts...)
	if err != nil {
		return nil, fmt.Errorf("s3 config: %w", err)
	}

	// AWS and Railway Buckets use virtual-hosted–style URLs. Path-style is
	// still useful for some S3-compatible servers (e.g. MinIO); opt in via
	// force_path_style=true. Railway Buckets do not support PutObject SSE.
	usePathStyle := false
	switch strings.ToLower(strings.TrimSpace(cfg["force_path_style"])) {
	case "1", "true", "yes", "on":
		usePathStyle = true
	case "0", "false", "no", "off":
		usePathStyle = false
	default:
		// Legacy default for generic custom endpoints; Railway Buckets are virtual-hosted.
		if endpoint != "" && !isRailwayS3Endpoint(endpoint) {
			usePathStyle = true
		}
	}
	enableSSE := endpoint == "" || strings.EqualFold(strings.TrimSpace(cfg["sse"]), "true")

	clientOpts := []func(*s3.Options){
		func(o *s3.Options) {
			o.UsePathStyle = usePathStyle
			// Railway Buckets / other S3-compatible APIs often omit AWS-style
			// trailing checksums; keep uploads working and avoid SDK WARN noise.
			if endpoint != "" {
				o.RequestChecksumCalculation = aws.RequestChecksumCalculationWhenRequired
				o.ResponseChecksumValidation = aws.ResponseChecksumValidationWhenRequired
				o.DisableLogOutputChecksumValidationSkipped = true
			}
		},
	}
	if endpoint != "" {
		clientOpts = append(clientOpts, func(o *s3.Options) {
			o.BaseEndpoint = aws.String(endpoint)
		})
	}

	client := s3.NewFromConfig(loaded, clientOpts...)
	return &S3Storage{
		client:           client,
		api:              client,
		bucket:           bucket,
		prefix:           prefix,
		baseURL:          baseURL,
		enableSSE:        enableSSE,
		stageHTTPUploads: strings.HasPrefix(strings.ToLower(aws.ToString(client.Options().BaseEndpoint)), "http://"),
		requireLength:    endpoint != "",
	}, nil
}

func isRailwayS3Endpoint(endpoint string) bool {
	ep := strings.ToLower(endpoint)
	return strings.Contains(ep, "storage.railway.app") ||
		strings.Contains(ep, "storageapi.dev") ||
		strings.Contains(ep, "t3.storageapi.dev")
}

func (s *S3Storage) objectKey(key string) string {
	cleaned := path.Clean(strings.TrimSpace(key))
	if cleaned == "" || cleaned == "." || strings.HasPrefix(cleaned, "/") || slices.Contains(strings.Split(cleaned, "/"), "..") {
		return ""
	}
	return s.prefix + cleaned
}

func isS3NotFound(err error) bool {
	var noKey *s3types.NoSuchKey
	var notFound *s3types.NotFound
	var status interface{ HTTPStatusCode() int }
	return errors.As(err, &noKey) ||
		errors.As(err, &notFound) ||
		(errors.As(err, &status) && status.HTTPStatusCode() == http.StatusNotFound)
}

func (s *S3Storage) Upload(ctx context.Context, key string, reader io.Reader, contentType string) (string, error) {
	objKey := s.objectKey(key)
	if objKey == "" {
		return "", fmt.Errorf("invalid key")
	}
	expectedHash := sha256.New()
	sentMD5 := md5.New() // #nosec G401 -- integrity check against the ETag only
	uploadedBytes := &byteCounter{}
	input := &s3.PutObjectInput{
		Bucket:      aws.String(s.bucket),
		Key:         aws.String(objKey),
		Body:        io.TeeReader(reader, io.MultiWriter(expectedHash, sentMD5, uploadedBytes)),
		ContentType: aws.String(contentType),
	}
	if s.enableSSE {
		input.ServerSideEncryption = s3types.ServerSideEncryptionAes256
	}
	// TeeReader hides the underlying length from the SDK. Railway rejects chunked PUTs.
	if sized, ok := reader.(interface{ Len() int }); ok {
		input.ContentLength = aws.Int64(int64(sized.Len()))
	}
	if s.stageHTTPUploads || (s.requireLength && input.ContentLength == nil) {
		// HTTP signing needs a rewindable body. Unknown-length streams also need a size.
		staged, err := os.CreateTemp("", "s3-upload-*")
		if err != nil {
			return "", fmt.Errorf("s3 stage upload: %w", err)
		}
		defer func() {
			_ = staged.Close()
			_ = os.Remove(staged.Name())
		}()
		if _, err := io.Copy(staged, s3UploadReader{ctx: ctx, Reader: input.Body}); err != nil {
			return "", fmt.Errorf("s3 stage upload: %w", err)
		}
		if _, err := staged.Seek(0, io.SeekStart); err != nil {
			return "", fmt.Errorf("s3 rewind upload: %w", err)
		}
		input.Body = staged
		input.ContentLength = aws.Int64(uploadedBytes.n)
	}
	put, err := s.api.PutObject(ctx, input)
	if err != nil {
		return "", fmt.Errorf("s3 put object: %w", err)
	}
	// A single-part PUT's ETag is the MD5 the store computed over the bytes it
	// received, so a match proves the object without reading it all back. Any
	// other ETag (a provider that does not use MD5, or a mismatch) falls back
	// to the read-back, which alone may declare the object corrupt.
	if !etagIsMD5(put.ETag, sentMD5.Sum(nil)) {
		err = s.verifyUpload(ctx, objKey, put.ETag, uploadedBytes.n, expectedHash.Sum(nil))
	}
	if err != nil {
		// Only a read-back that proved the object corrupt deletes it. A
		// failed read-back proves nothing, and the key may be a stable name
		// (plugin assets) whose deletion would lose the asset outright.
		version := strings.TrimSpace(aws.ToString(put.VersionId))
		etag := strings.TrimSpace(aws.ToString(put.ETag))
		if !errors.Is(err, errUploadMismatch) || ((version == "" || version == "null") && (etag == "" || etag == "*")) {
			return "", err
		}
		cleanupCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 10*time.Second)
		defer cancel()
		_, cleanupErr := s.api.DeleteObject(cleanupCtx, &s3.DeleteObjectInput{
			Bucket:    aws.String(s.bucket),
			Key:       aws.String(objKey),
			IfMatch:   put.ETag,
			VersionId: put.VersionId,
		})
		if cleanupErr != nil {
			return "", fmt.Errorf("%w; corrupt-object cleanup failed: %w", err, cleanupErr)
		}
		return "", err
	}
	if s.baseURL != "" {
		return fmt.Sprintf("%s/%s", s.baseURL, objKey), nil
	}
	return path.Join("/", objKey), nil
}

func (s *S3Storage) verifyUpload(ctx context.Context, objKey string, putETag *string, expectedBytes int64, expectedHash []byte) error {
	verifyCtx, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()
	out, err := s.api.GetObject(verifyCtx, &s3.GetObjectInput{
		Bucket: aws.String(s.bucket),
		Key:    aws.String(objKey),
	})
	if err != nil {
		return fmt.Errorf("s3 verify get object: %w", err)
	}
	if putETag != nil && strings.TrimSpace(*putETag) != "" && out.ETag != nil && strings.TrimSpace(*out.ETag) != "" {
		if strings.Trim(*out.ETag, `"`) != strings.Trim(*putETag, `"`) {
			_ = out.Body.Close()
			return fmt.Errorf("%w: put etag %s replaced by %s", errUploadOverwritten, *putETag, *out.ETag)
		}
	}
	actualHash := sha256.New()
	actualBytes, copyErr := io.Copy(actualHash, io.LimitReader(out.Body, expectedBytes+1))
	closeErr := out.Body.Close()
	if copyErr != nil {
		return fmt.Errorf("s3 verify read object: %w", copyErr)
	}
	if closeErr != nil {
		return fmt.Errorf("s3 verify close object: %w", closeErr)
	}
	if actualBytes != expectedBytes {
		return fmt.Errorf("%w: s3 verify byte mismatch: expected %d, got %d", errUploadMismatch, expectedBytes, actualBytes)
	}
	if !bytes.Equal(actualHash.Sum(nil), expectedHash) {
		return fmt.Errorf("%w: s3 verify sha256 mismatch: expected %x, got %x", errUploadMismatch, expectedHash, actualHash.Sum(nil))
	}
	return nil
}

func etagIsMD5(etag *string, sum []byte) bool {
	if etag == nil {
		return false
	}
	return strings.EqualFold(strings.Trim(*etag, `"`), hex.EncodeToString(sum))
}

// errUploadMismatch marks a read-back that differs from what was sent.
var errUploadMismatch = errors.New("uploaded object is corrupt")

// errUploadOverwritten marks a read-back where a concurrent writer already
// replaced the key under a different ETag; cleanup must not delete the live
// replacement object.
var errUploadOverwritten = errors.New("uploaded object was overwritten during verification")

func (s *S3Storage) ObjectSize(ctx context.Context, key string) (int64, error) {
	objKey := s.objectKey(key)
	if objKey == "" {
		return 0, fmt.Errorf("invalid key")
	}
	out, err := s.api.HeadObject(ctx, &s3.HeadObjectInput{Bucket: aws.String(s.bucket), Key: aws.String(objKey)})
	if err != nil {
		if isS3NotFound(err) {
			return 0, ErrNotFound
		}
		return 0, err
	}
	if out.ContentLength == nil || *out.ContentLength < 0 {
		return 0, errors.New("s3 metadata missing object length")
	}
	return *out.ContentLength, nil
}

func (s *S3Storage) Download(ctx context.Context, key string) (io.ReadCloser, error) {
	objKey := s.objectKey(key)
	if objKey == "" {
		return nil, fmt.Errorf("invalid key")
	}
	out, err := s.api.GetObject(ctx, &s3.GetObjectInput{
		Bucket: aws.String(s.bucket),
		Key:    aws.String(objKey),
	})
	if err != nil {
		if isS3NotFound(err) {
			return nil, fmt.Errorf("s3 get object: %w", ErrNotFound)
		}
		return nil, fmt.Errorf("s3 get object: %w", err)
	}
	return out.Body, nil
}

func (s *S3Storage) DownloadRange(ctx context.Context, key, byteRange string) (io.ReadCloser, string, int64, error) {
	objKey := s.objectKey(key)
	if objKey == "" {
		return nil, "", 0, fmt.Errorf("invalid key")
	}
	// S3 ignores a range whose last byte precedes its first and answers 200
	// with the whole object and no Content-Range, which read as a bad gateway.
	if reversedByteRange(byteRange) {
		return nil, "", 0, ErrInvalidRange
	}
	out, err := s.api.GetObject(ctx, &s3.GetObjectInput{
		Bucket: aws.String(s.bucket),
		Key:    aws.String(objKey),
		Range:  aws.String(byteRange),
	})
	if err != nil {
		if isS3NotFound(err) {
			return nil, "", 0, fmt.Errorf("s3 get object: %w", ErrNotFound)
		}
		var coded interface{ ErrorCode() string }
		var response interface{ HTTPStatusCode() int }
		if (errors.As(err, &coded) && coded.ErrorCode() == "InvalidRange") ||
			(errors.As(err, &response) && response.HTTPStatusCode() == http.StatusRequestedRangeNotSatisfiable) {
			return nil, "", 0, fmt.Errorf("s3 get object: %w", ErrInvalidRange)
		}
		return nil, "", 0, fmt.Errorf("s3 get object: %w", err)
	}
	if out.Body == nil || out.ContentRange == nil || out.ContentLength == nil || *out.ContentLength < 0 {
		if out.Body != nil {
			_ = out.Body.Close()
		}
		return nil, "", 0, fmt.Errorf("s3 range response missing body or length")
	}
	return out.Body, *out.ContentRange, *out.ContentLength, nil
}

func (s *S3Storage) Delete(ctx context.Context, key string) error {
	objKey := s.objectKey(key)
	if objKey == "" {
		return fmt.Errorf("invalid key")
	}
	_, err := s.api.DeleteObject(ctx, &s3.DeleteObjectInput{
		Bucket: aws.String(s.bucket),
		Key:    aws.String(objKey),
	})
	if err != nil {
		return fmt.Errorf("s3 delete object: %w", err)
	}
	return nil
}

func (s *S3Storage) SignedURL(ctx context.Context, key string, expiry time.Duration) (string, error) {
	objKey := s.objectKey(key)
	if objKey == "" {
		return "", fmt.Errorf("invalid key")
	}
	presignClient := s3.NewPresignClient(s.client)
	req, err := presignClient.PresignGetObject(ctx, &s3.GetObjectInput{
		Bucket: aws.String(s.bucket),
		Key:    aws.String(objKey),
	}, s3.WithPresignExpires(expiry))
	if err != nil {
		return "", fmt.Errorf("s3 presign: %w", err)
	}
	return req.URL, nil
}

// CanReleaseDatabaseCopy distinguishes shared object storage from per-instance disk.
func (s *S3Storage) CanReleaseDatabaseCopy() bool { return true }

// reversedByteRange reports a "bytes=first-last" range with last < first.
func reversedByteRange(byteRange string) bool {
	first, last, ok := strings.Cut(strings.TrimPrefix(byteRange, "bytes="), "-")
	if !ok || first == "" || last == "" {
		return false
	}
	from, err1 := strconv.ParseUint(first, 10, 64)
	to, err2 := strconv.ParseUint(last, 10, 64)
	return err1 == nil && err2 == nil && to < from
}
