package learning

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

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
)

const (
	memorySceneImageMetaColumns = `sha256, mime, width, height, byte_size, original_name,
       created_at, created_by_profile_id::text, created_by_email`
	memorySceneImageStoragePrefix  = "private/scene-images/"
	memorySceneImageStorageTimeout = 30 * time.Second
)

// SceneImageStorage persists Scene Book binary image payloads in shared object
// storage (Railway Bucket / S3) so multi-megabyte artwork stays out of Postgres.
type SceneImageStorage interface {
	Upload(ctx context.Context, key string, reader io.Reader, contentType string) (string, error)
	Download(ctx context.Context, key string) (io.ReadCloser, error)
	Delete(ctx context.Context, key string) error
}

func memorySceneImageStorageKey(sha, mimeType string) string {
	ext := memorySceneImageExtByMime[mimeType]
	if ext == "" {
		return ""
	}
	return memorySceneImageStoragePrefix + sha + "." + ext
}

func readVerifiedSceneImage(
	ctx context.Context,
	store SceneImageStorage,
	key string,
	expectedSHA string,
	expectedBytes int,
) ([]byte, error) {
	if store == nil {
		return nil, errors.New("scene image object storage unavailable")
	}
	readCtx, cancel := context.WithTimeout(ctx, memorySceneImageStorageTimeout)
	defer cancel()

	rc, err := store.Download(readCtx, key)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rc.Close() }()

	data, err := io.ReadAll(io.LimitReader(rc, maxMemorySceneImageBytes+1))
	if err != nil {
		return nil, fmt.Errorf("read scene image object: %w", err)
	}
	if len(data) != expectedBytes {
		return nil, fmt.Errorf("scene image object size mismatch: got %d, want %d", len(data), expectedBytes)
	}
	sum := sha256.Sum256(data)
	if hex.EncodeToString(sum[:]) != expectedSHA {
		return nil, errors.New("scene image object checksum mismatch")
	}
	return data, nil
}

type memorySceneImageRow interface {
	Scan(dest ...any) error
}

func scanMemorySceneImageMeta(row memorySceneImageRow, extra ...any) (memorySceneImage, error) {
	var img memorySceneImage
	dest := append([]any{
		&img.SHA256, &img.Mime, &img.Width, &img.Height, &img.ByteSize, &img.OriginalName,
		&img.CreatedAt, &img.CreatedByID, &img.CreatedByEmail,
	}, extra...)
	if err := row.Scan(dest...); err != nil {
		return memorySceneImage{}, err
	}
	img.CreatedAt = img.CreatedAt.UTC()
	return img, nil
}

// SaveMemorySceneImage stores an upload once per content hash. When durable
// object storage (S3 / Railway Bucket) is configured, the image bytes live in
// the bucket and only metadata and storage_key are written to PostgreSQL. A
// repeat upload of the same bytes returns the existing row with created=false
// and writes no second audit entry, so re-picking a file is harmless.
func (r *Repository) SaveMemorySceneImage(
	ctx context.Context,
	img memorySceneImage,
	audit memorySceneAuditContext,
) (memorySceneImage, bool, error) {
	var storageKey *string
	dbData := img.Data
	if storage.IsDurable(r.sceneImages) {
		key := memorySceneImageStorageKey(img.SHA256, img.Mime)
		if key == "" {
			return memorySceneImage{}, false, fmt.Errorf("unsupported scene image mime %q", img.Mime)
		}
		// Fast-path: if this content hash is already indexed in object storage,
		// avoid re-uploading multi-megabyte identical bytes to the bucket.
		var existingKey string
		existing, lookupErr := scanMemorySceneImageMeta(r.db.Pool().QueryRow(ctx, `
select `+memorySceneImageMetaColumns+`, coalesce(storage_key, '')
from learn.memory_scene_images
where sha256 = $1`, img.SHA256), &existingKey)
		if lookupErr == nil && existingKey != "" {
			return existing, false, nil
		}
		if lookupErr != nil && !errors.Is(lookupErr, pgx.ErrNoRows) {
			return memorySceneImage{}, false, lookupErr
		}
		uploadCtx, cancel := context.WithTimeout(ctx, memorySceneImageStorageTimeout)
		_, err := r.sceneImages.Upload(uploadCtx, key, bytes.NewReader(img.Data), img.Mime)
		cancel()
		if err != nil {
			return memorySceneImage{}, false, fmt.Errorf("upload scene image to object storage: %w", err)
		}
		storageKey = &key
		dbData = nil
	}

	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return memorySceneImage{}, false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	saved, err := scanMemorySceneImageMeta(tx.QueryRow(ctx, `
insert into learn.memory_scene_images
  (sha256, mime, width, height, byte_size, data, storage_key, original_name,
   created_by_profile_id, created_by_email)
values ($1, $2, $3, $4, $5, $6, $7, $8, $9::uuid, $10)
on conflict (sha256) do nothing
returning `+memorySceneImageMetaColumns,
		img.SHA256, img.Mime, img.Width, img.Height, img.ByteSize, dbData, storageKey, img.OriginalName,
		sceneNullIfEmpty(audit.ActorProfileID), sceneNullIfEmpty(audit.ActorEmail),
	))
	if errors.Is(err, pgx.ErrNoRows) {
		existing, err := scanMemorySceneImageMeta(tx.QueryRow(ctx, `
select `+memorySceneImageMetaColumns+`
from learn.memory_scene_images
where sha256 = $1`, img.SHA256))
		if err != nil {
			return memorySceneImage{}, false, err
		}
		// If an earlier row still kept its copy in PostgreSQL and we just
		// uploaded the identical content-addressed bytes to durable storage,
		// promote it to object storage and release the database bytea.
		if storageKey != nil {
			if _, updErr := tx.Exec(ctx, `
update learn.memory_scene_images
set storage_key = $2, data = null
where sha256 = $1 and storage_key is null`, img.SHA256, *storageKey); updErr != nil {
				slog.WarnContext(ctx, "learning: failed to release legacy scene image bytea", "sha256", img.SHA256, "error", updErr)
			}
		}
		if err := tx.Commit(ctx); err != nil {
			return memorySceneImage{}, false, err
		}
		return existing, false, nil
	}
	if err != nil {
		return memorySceneImage{}, false, err
	}

	after, err := json.Marshal(map[string]any{
		"sha256": saved.SHA256, "mime": saved.Mime, "width": saved.Width,
		"height": saved.Height, "bytes": saved.ByteSize, "originalName": saved.OriginalName,
		"src": saved.src(),
	})
	if err != nil {
		return memorySceneImage{}, false, err
	}
	name := "image"
	if saved.OriginalName != nil {
		name = *saved.OriginalName
	}
	if err := insertLearningAuditTx(ctx, tx,
		audit.ActorProfileID, audit.ActorEmail, audit.ActorRole,
		audit.IP, audit.UserAgent, audit.RequestID,
		"upload", "memory_scene_images", saved.SHA256,
		fmt.Sprintf("Uploaded scene image %s (%dx%d, %d KB)",
			name, saved.Width, saved.Height, (saved.ByteSize+1023)/1024),
		nil, after,
	); err != nil {
		return memorySceneImage{}, false, err
	}
	if err := tx.Commit(ctx); err != nil {
		return memorySceneImage{}, false, err
	}
	return saved, true, nil
}

func (r *Repository) GetMemorySceneImage(
	ctx context.Context, sha256 string,
) (memorySceneImage, error) {
	var (
		storageKey string
		data       []byte
	)
	img, err := scanMemorySceneImageMeta(r.db.Pool().QueryRow(ctx, `
select `+memorySceneImageMetaColumns+`, coalesce(storage_key, ''), data
from learn.memory_scene_images
where sha256 = $1`, sha256), &storageKey, &data)
	if errors.Is(err, pgx.ErrNoRows) {
		return memorySceneImage{}, errMemorySceneImageNotFound
	}
	if err != nil {
		return memorySceneImage{}, err
	}
	if storageKey != "" {
		loaded, loadErr := readVerifiedSceneImage(ctx, r.sceneImages, storageKey, img.SHA256, img.ByteSize)
		if loadErr == nil {
			img.Data = loaded
			return img, nil
		}
		if len(data) > 0 {
			slog.WarnContext(ctx, "learning: scene image bucket read failed; falling back to legacy DB bytes",
				"sha256", img.SHA256, "error", loadErr)
			img.Data = data
			return img, nil
		}
		if errors.Is(loadErr, storage.ErrNotFound) {
			return memorySceneImage{}, errMemorySceneImageNotFound
		}
		return memorySceneImage{}, loadErr
	}
	if len(data) == 0 {
		return memorySceneImage{}, errMemorySceneImageNotFound
	}
	img.Data = data
	return img, nil
}

func (r *Repository) MemorySceneImageMeta(
	ctx context.Context, sha256 string,
) (memorySceneImage, error) {
	img, err := scanMemorySceneImageMeta(r.db.Pool().QueryRow(ctx, `
select `+memorySceneImageMetaColumns+`
from learn.memory_scene_images
where sha256 = $1`, sha256))
	if errors.Is(err, pgx.ErrNoRows) {
		return memorySceneImage{}, errMemorySceneImageNotFound
	}
	return img, err
}

func (r *Repository) ListMemorySceneImages(
	ctx context.Context, limit int,
) ([]memorySceneImage, error) {
	rows, err := r.db.Pool().Query(ctx, `
select `+memorySceneImageMetaColumns+`
from learn.memory_scene_images
order by created_at desc, sha256
limit $1`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]memorySceneImage, 0)
	for rows.Next() {
		img, err := scanMemorySceneImageMeta(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, img)
	}
	return out, rows.Err()
}

var _ memorySceneImageStore = (*Repository)(nil)
