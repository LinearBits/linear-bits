package clienterror

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
)

const (
	sourceMapStoragePrefix  = "private/error-source-maps/"
	sourceMapStorageTimeout = 30 * time.Second
	sourceMapDeleteTimeout  = 15 * time.Second
	sourceMapMaxBytes       = 10_000_000
)

// SourceMapStorage persists private JavaScript source maps in shared object
// storage (Railway Bucket / S3) so multi-megabyte maps stay out of Postgres.
type SourceMapStorage interface {
	Upload(ctx context.Context, key string, reader io.Reader, contentType string) (string, error)
	Download(ctx context.Context, key string) (io.ReadCloser, error)
	Delete(ctx context.Context, key string) error
}

// canonicalSourceMapHash returns the SHA-256 hex digest of the canonicalized
// JSON representation of raw so semantically identical maps match regardless of
// key ordering or whitespace (matching PostgreSQL jsonb equality).
func canonicalSourceMapHash(raw []byte) (string, error) {
	var parsed any
	if err := json.Unmarshal(raw, &parsed); err != nil {
		return "", fmt.Errorf("canonicalize source map json: %w", err)
	}
	canonical, err := json.Marshal(parsed)
	if err != nil {
		return "", fmt.Errorf("marshal canonical source map json: %w", err)
	}
	sum := sha256.Sum256(canonical)
	return hex.EncodeToString(sum[:]), nil
}

func sourceMapStorageKey(release, asset, contentSHA string) string {
	scopeSum := sha256.Sum256([]byte(release + "\x00" + asset))
	return sourceMapStoragePrefix + hex.EncodeToString(scopeSum[:16]) + "/" + contentSHA + ".map.json"
}

func uploadSourceMapObject(
	ctx context.Context,
	store SourceMapStorage,
	release, asset string,
	raw []byte,
) (key string, contentSHA string, uploaded bool, err error) {
	if !storage.IsDurable(store) {
		return "", "", false, nil
	}
	contentSHA, err = canonicalSourceMapHash(raw)
	if err != nil {
		return "", "", false, err
	}
	key = sourceMapStorageKey(release, asset, contentSHA)
	uploadCtx, cancel := context.WithTimeout(ctx, sourceMapStorageTimeout)
	defer cancel()
	if _, err := store.Upload(uploadCtx, key, bytes.NewReader(raw), "application/json"); err != nil {
		return "", "", false, fmt.Errorf("upload source map to object storage: %w", err)
	}
	return key, contentSHA, true, nil
}

func downloadSourceMapObject(ctx context.Context, store SourceMapStorage, key string) ([]byte, error) {
	if store == nil {
		return nil, errors.New("source map object storage unavailable")
	}
	readCtx, cancel := context.WithTimeout(ctx, sourceMapStorageTimeout)
	defer cancel()
	rc, err := store.Download(readCtx, key)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rc.Close() }()
	raw, err := io.ReadAll(io.LimitReader(rc, sourceMapMaxBytes+1))
	if err != nil {
		return nil, fmt.Errorf("read source map object: %w", err)
	}
	if len(raw) == 0 {
		return nil, storage.ErrNotFound
	}
	if len(raw) > sourceMapMaxBytes {
		return nil, fmt.Errorf("source map object exceeds %d bytes", sourceMapMaxBytes)
	}
	return raw, nil
}

func deleteSourceMapObject(ctx context.Context, store SourceMapStorage, key string) {
	if store == nil || key == "" {
		return
	}
	delCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), sourceMapDeleteTimeout)
	defer cancel()
	if err := store.Delete(delCtx, key); err != nil && !errors.Is(err, storage.ErrNotFound) {
		slog.WarnContext(ctx, "clienterror: failed to delete source map object", "key", key, "error", err)
	}
}
