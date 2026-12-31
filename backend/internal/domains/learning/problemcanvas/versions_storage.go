package problemcanvas

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"strconv"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
)

const (
	canvasVersionStoragePrefix  = "private/problem-canvas-versions/"
	canvasVersionStorageTimeout = 30 * time.Second
	canvasVersionDeleteTimeout  = 15 * time.Second
)

// VersionStorage persists cold Study Canvas version snapshots in shared object
// storage (Railway Bucket / S3) so historical Yjs blobs stay out of Postgres.
type VersionStorage interface {
	Upload(ctx context.Context, key string, reader io.Reader, contentType string) (string, error)
	Download(ctx context.Context, key string) (io.ReadCloser, error)
	Delete(ctx context.Context, key string) error
}

func canvasVersionStorageKey(owner, item string, updatedAt time.Time) string {
	itemHash := sha256.Sum256([]byte(item))
	return canvasVersionStoragePrefix +
		owner + "/" +
		hex.EncodeToString(itemHash[:16]) + "/" +
		strconv.FormatInt(updatedAt.UTC().UnixNano(), 10) + ".bin"
}

func uploadCanvasVersionObject(
	ctx context.Context,
	store VersionStorage,
	owner, item string,
	updatedAt time.Time,
	doc []byte,
) (string, bool, error) {
	if !storage.IsDurable(store) || len(doc) == 0 {
		return "", false, nil
	}
	key := canvasVersionStorageKey(owner, item, updatedAt)
	uploadCtx, cancel := context.WithTimeout(ctx, canvasVersionStorageTimeout)
	defer cancel()
	if _, err := store.Upload(uploadCtx, key, bytes.NewReader(doc), "application/octet-stream"); err != nil {
		return "", false, fmt.Errorf("upload problem canvas version: %w", err)
	}
	return key, true, nil
}

func downloadCanvasVersionObject(
	ctx context.Context,
	store VersionStorage,
	key string,
) ([]byte, error) {
	if store == nil {
		return nil, errors.New("problem canvas version object storage unavailable")
	}
	readCtx, cancel := context.WithTimeout(ctx, canvasVersionStorageTimeout)
	defer cancel()
	rc, err := store.Download(readCtx, key)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rc.Close() }()
	doc, err := io.ReadAll(io.LimitReader(rc, maxVersionBytes+1))
	if err != nil {
		return nil, fmt.Errorf("read problem canvas version object: %w", err)
	}
	if len(doc) == 0 {
		return nil, storage.ErrNotFound
	}
	if len(doc) > maxVersionBytes {
		return nil, fmt.Errorf("problem canvas version object exceeds %d bytes", maxVersionBytes)
	}
	return doc, nil
}

func deleteCanvasVersionObject(ctx context.Context, store VersionStorage, key string) {
	if store == nil || key == "" {
		return
	}
	delCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), canvasVersionDeleteTimeout)
	defer cancel()
	if err := store.Delete(delCtx, key); err != nil && !errors.Is(err, storage.ErrNotFound) {
		slog.WarnContext(ctx, "problemcanvas: failed to delete version object", "key", key, "error", err)
	}
}

// PurgeVersionsForProfile deletes every bucket-backed Study Canvas snapshot
// owned by profileID before account erasure deletes the database rows.
func (r *Repository) PurgeVersionsForProfile(ctx context.Context, profileID string) {
	if r == nil || r.versions == nil {
		return
	}
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return
	}
	rows, err := r.db.Pool().Query(ctx, `
select storage_key
from learn.problem_canvas_versions
where profile_id = $1::uuid
  and storage_key is not null
  and storage_key <> ''`, database.PgUUIDString(uid))
	if err != nil {
		slog.WarnContext(ctx, "problemcanvas: list versions for profile purge failed", "profile", profileID, "error", err)
		return
	}
	defer rows.Close()
	var keys []string
	for rows.Next() {
		var key string
		if err := rows.Scan(&key); err != nil {
			slog.ErrorContext(ctx, "problemcanvas: a drawing version was not purged with its account", "profile", profileID, "error", err)
			continue
		}
		keys = append(keys, key)
	}
	if err := rows.Err(); err != nil {
		slog.WarnContext(ctx, "problemcanvas: iterate versions for profile purge failed", "profile", profileID, "error", err)
	}
	for _, key := range keys {
		deleteCanvasVersionObject(ctx, r.versions, key)
	}
}

// HydrateExportedVersions populates the doc field for bucket-backed rows in a
// GDPR Art. 20 portability export so callers receive the same shape as legacy
// bytea rows. Callers that can return an error should prefer
// HydrateExportedVersionsErr.
func (r *Repository) HydrateExportedVersions(ctx context.Context, profileID string, raw any) {
	if err := r.HydrateExportedVersionsErr(ctx, profileID, raw); err != nil {
		slog.ErrorContext(ctx, "problemcanvas: exported drawing hydration failed", "profile", profileID, "error", err)
	}
}

// HydrateExportedVersionsErr populates the doc field for bucket-backed rows in
// a GDPR Art. 20 portability export and returns an error instead of shipping
// doc: nil when a snapshot cannot be loaded.
func (r *Repository) HydrateExportedVersionsErr(ctx context.Context, profileID string, raw any) error {
	if r == nil || r.versions == nil || raw == nil {
		return nil
	}
	rows, ok := raw.([]map[string]any)
	if !ok || len(rows) == 0 {
		return nil
	}
	var errs []error
	for _, row := range rows {
		if row["doc"] != nil {
			continue
		}
		itemID, _ := row["item_id"].(string)
		when, ok := exportTimestamp(row["canvas_updated_at"])
		if itemID == "" || !ok {
			errs = append(errs, fmt.Errorf("problemcanvas: invalid export metadata for item %q", itemID))
			continue
		}
		version, err := r.getVersion(ctx, profileID, itemID, when)
		if err != nil {
			slog.ErrorContext(ctx, "problemcanvas: exported drawing is missing its content", "profile", profileID, "item", itemID, "error", err)
			errs = append(errs, fmt.Errorf("load exported canvas version for item %q: %w", itemID, err))
			continue
		}
		if version == nil || len(version.Doc) == 0 {
			errs = append(errs, fmt.Errorf("load exported canvas version for item %q: %w", itemID, storage.ErrNotFound))
			continue
		}
		row["doc"] = version.Doc
	}
	return errors.Join(errs...)
}

func exportTimestamp(value any) (time.Time, bool) {
	switch v := value.(type) {
	case time.Time:
		return v, !v.IsZero()
	case *time.Time:
		if v == nil {
			return time.Time{}, false
		}
		return *v, !v.IsZero()
	case string:
		if parsed, err := time.Parse(time.RFC3339Nano, v); err == nil {
			return parsed, true
		}
		return time.Time{}, false
	default:
		return time.Time{}, false
	}
}
