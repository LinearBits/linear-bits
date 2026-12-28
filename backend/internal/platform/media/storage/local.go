package storage

import (
	"context"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/LinearBits/linear-bits/internal/platform/media/signing"
)

// LocalStorage persists files on the local filesystem.
type LocalStorage struct {
	baseDir       string
	baseURL       string
	signingSecret string
}

func NewLocalStorage(baseDir, baseURL, signingSecret string) *LocalStorage {
	return &LocalStorage{
		baseDir:       baseDir,
		baseURL:       baseURL,
		signingSecret: signingSecret,
	}
}

func (s *LocalStorage) Upload(ctx context.Context, key string, reader io.Reader, _ string) (string, error) {
	cleanKey, err := sanitizeKey(key)
	if err != nil {
		return "", err
	}

	dir := filepath.Join(s.baseDir, filepath.Dir(cleanKey))
	if err := os.MkdirAll(dir, 0o750); err != nil {
		return "", fmt.Errorf("mkdir: %w", err)
	}

	if filepath.Base(cleanKey) == "" || filepath.Base(cleanKey) == "." {
		cleanKey = filepath.Join(filepath.Dir(cleanKey), uuid.New().String())
	}

	fullPath := filepath.Join(s.baseDir, cleanKey)
	if err := ensureWithinBase(s.baseDir, fullPath); err != nil {
		return "", err
	}

	// Stage the bytes in a sibling temp file and rename over the target only
	// once the copy succeeds, so a failed or oversized overwrite of an existing
	// key (plugin assets are PUT by stable name) never destroys the old object.
	f, err := os.CreateTemp(dir, ".upload-*")
	if err != nil {
		return "", fmt.Errorf("create: %w", err)
	}
	tmpPath := f.Name()
	if err := f.Chmod(0o600); err != nil {
		_ = f.Close()
		_ = os.Remove(tmpPath)
		return "", fmt.Errorf("chmod: %w", err)
	}

	if _, err := io.Copy(f, reader); err != nil {
		_ = f.Close()
		_ = os.Remove(tmpPath)
		return "", fmt.Errorf("write: %w", err)
	}
	if err := f.Close(); err != nil {
		_ = os.Remove(tmpPath)
		return "", fmt.Errorf("close: %w", err)
	}
	if err := os.Rename(tmpPath, fullPath); err != nil {
		_ = os.Remove(tmpPath)
		return "", fmt.Errorf("rename: %w", err)
	}

	return fmt.Sprintf("%s/%s", s.baseURL, cleanKey), nil
}

func (s *LocalStorage) Download(ctx context.Context, key string) (io.ReadCloser, error) {
	cleanKey, err := sanitizeKey(key)
	if err != nil {
		return nil, err
	}
	fullPath := filepath.Join(s.baseDir, cleanKey)
	if err := ensureWithinBase(s.baseDir, fullPath); err != nil {
		return nil, err
	}
	f, err := os.Open(fullPath) // #nosec G304
	if err != nil {
		if errors.Is(err, fs.ErrNotExist) {
			return nil, fmt.Errorf("open %s: %w", cleanKey, ErrNotFound)
		}
		return nil, fmt.Errorf("open: %w", err)
	}
	// A key naming a directory (e.g. a bare tenant prefix) is not an object.
	if info, err := f.Stat(); err != nil || info.IsDir() {
		_ = f.Close()
		return nil, fmt.Errorf("open %s: %w", cleanKey, ErrNotFound)
	}
	return f, nil
}

func (s *LocalStorage) Delete(ctx context.Context, key string) error {
	cleanKey, err := sanitizeKey(key)
	if err != nil {
		return err
	}
	fullPath := filepath.Join(s.baseDir, cleanKey)
	if err := ensureWithinBase(s.baseDir, fullPath); err != nil {
		return err
	}
	if err := os.Remove(fullPath); err != nil && !os.IsNotExist(err) {
		return fmt.Errorf("remove: %w", err)
	}
	return nil
}

func (s *LocalStorage) SignedURL(ctx context.Context, key string, expiry time.Duration) (string, error) {
	if s.signingSecret == "" {
		return "", fmt.Errorf("signing secret is not configured")
	}
	if !strings.HasPrefix(key, "private/") {
		return "", fmt.Errorf("signed urls only supported for private objects")
	}
	name := strings.TrimPrefix(key, "private/")
	if name == "" || name == "." || name == ".." || strings.ContainsAny(name, `/\`) {
		return "", fmt.Errorf("invalid private key")
	}
	uri := signing.PrivateURIPrefix + name
	expiry = min(expiry, signing.MaxPrivateURLTTL)
	expiresAt := time.Now().Add(expiry).Unix()
	sig, err := signing.SignPrivateURI(s.signingSecret, uri, expiresAt)
	if err != nil {
		return "", fmt.Errorf("sign: %w", err)
	}
	return signing.BuildSignedPrivateURL(uri, expiresAt, sig), nil
}

func sanitizeKey(key string) (string, error) {
	cleanKey := filepath.Clean(key)
	if slices.Contains(strings.Split(filepath.ToSlash(cleanKey), "/"), "..") {
		return "", fmt.Errorf("invalid path traversal in key")
	}
	return cleanKey, nil
}

func ensureWithinBase(baseDir, fullPath string) error {
	cleanBase := filepath.Clean(baseDir)
	cleanFull := filepath.Clean(fullPath)
	prefix := cleanBase + string(filepath.Separator)
	if !strings.HasPrefix(cleanFull+string(filepath.Separator), prefix) {
		return fmt.Errorf("storage: key escapes base directory")
	}
	realBase, baseErr := filepath.EvalSymlinks(cleanBase)
	if baseErr != nil {
		//nolint:nilerr // base dir may not exist yet; lexical prefix already checked
		return nil
	}
	// Resolve the deepest existing ancestor so non-existent upload destinations still verify.
	probe := cleanFull
	for {
		realProbe, err := filepath.EvalSymlinks(probe)
		if err == nil {
			realPrefix := realBase + string(filepath.Separator)
			if !strings.HasPrefix(realProbe+string(filepath.Separator), realPrefix) {
				return fmt.Errorf("storage: key escapes base directory via symlink")
			}
			return nil
		}
		parent := filepath.Dir(probe)
		if parent == probe {
			return nil
		}
		probe = parent
	}
}
