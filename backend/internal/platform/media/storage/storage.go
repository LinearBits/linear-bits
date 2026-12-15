package storage

import (
	"context"
	"errors"
	"fmt"
	"io"
	"time"
)

// ErrNotFound is wrapped by Download when the key names no stored object, so
// callers can tell a missing object (404) from a backend failure (5xx).
var ErrNotFound = errors.New("storage: object not found")
var ErrInvalidRange = errors.New("storage: invalid byte range")

// RangeDownloader is implemented by providers that can fetch only the requested
// bytes instead of reading a whole video to answer one seek.
type RangeDownloader interface {
	DownloadRange(ctx context.Context, key, byteRange string) (io.ReadCloser, string, int64, error)
}

// Storage abstracts file persistence so the service can swap between providers
// without changing callers. Prefer S3 (Railway Bucket); fall back to local/volume.
type Storage interface {
	Upload(ctx context.Context, key string, reader io.Reader, contentType string) (string, error)
	Download(ctx context.Context, key string) (io.ReadCloser, error)
	Delete(ctx context.Context, key string) error
	SignedURL(ctx context.Context, key string, expiry time.Duration) (string, error)
}

// NewStorage returns a Storage implementation based on provider.
// Recognised providers: "s3" and "local" (Railway volume / disk).
func NewStorage(provider string, config map[string]string) (Storage, error) {
	switch provider {
	case "s3":
		return NewS3Storage(config)

	case "", "local":
		baseDir := config["base_dir"]
		if baseDir == "" {
			baseDir = "./uploads"
		}
		baseURL := config["base_url"]
		if baseURL == "" {
			baseURL = "/uploads"
		}
		return NewLocalStorage(baseDir, baseURL, config["signing_secret"]), nil

	default:
		return nil, fmt.Errorf("unknown storage provider %q", provider)
	}
}
