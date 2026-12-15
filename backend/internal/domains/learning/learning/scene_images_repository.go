package learning

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
)

const memorySceneImageMetaColumns = `sha256, mime, width, height, byte_size, original_name,
       created_at, created_by_profile_id::text, created_by_email`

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

// SaveMemorySceneImage stores an upload once per content hash. A repeat upload
// of the same bytes returns the existing row with created=false and writes no
// second audit entry, so re-picking a file is harmless.
func (r *Repository) SaveMemorySceneImage(
	ctx context.Context,
	img memorySceneImage,
	audit memorySceneAuditContext,
) (memorySceneImage, bool, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return memorySceneImage{}, false, errorsSceneRetirementStoreUnavailable()
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return memorySceneImage{}, false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	saved, err := scanMemorySceneImageMeta(tx.QueryRow(ctx, `
insert into public.memory_scene_images
  (sha256, mime, width, height, byte_size, data, original_name,
   created_by_profile_id, created_by_email)
values ($1, $2, $3, $4, $5, $6, $7, $8::uuid, $9)
on conflict (sha256) do nothing
returning `+memorySceneImageMetaColumns,
		img.SHA256, img.Mime, img.Width, img.Height, img.ByteSize, img.Data, img.OriginalName,
		sceneNullIfEmpty(audit.ActorProfileID), sceneNullIfEmpty(audit.ActorEmail),
	))
	if errors.Is(err, pgx.ErrNoRows) {
		existing, err := scanMemorySceneImageMeta(tx.QueryRow(ctx, `
select `+memorySceneImageMetaColumns+`
from public.memory_scene_images
where sha256 = $1`, img.SHA256))
		if err != nil {
			return memorySceneImage{}, false, err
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
	if _, err := tx.Exec(ctx, `
insert into kernel.audit_logs
  (tenant_id, source_domain, actor_profile_id, actor_id, actor_email, user_email, actor_role, role_type,
   action, resource, record_id, entity_id, summary, before_json, after_json, ip_address, user_agent, request_id)
values
  (kernel.system_tenant_id(), 'pad_admin', $1::uuid, $1::text, $2, $2, $3, $3,
   'upload', 'memory_scene_images', $4, $4, $5, null, $6::jsonb, $7, $8, $9)`,
		sceneNullIfEmpty(audit.ActorProfileID), sceneNullIfEmpty(audit.ActorEmail),
		sceneNullIfEmpty(audit.ActorRole), saved.SHA256,
		fmt.Sprintf("Uploaded scene image %s (%dx%d, %d KB)",
			name, saved.Width, saved.Height, (saved.ByteSize+1023)/1024),
		string(after),
		sceneNullIfEmpty(audit.IP), sceneNullIfEmpty(audit.UserAgent),
		sceneNullIfEmpty(audit.RequestID),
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
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return memorySceneImage{}, errorsSceneRetirementStoreUnavailable()
	}
	var data []byte
	img, err := scanMemorySceneImageMeta(r.db.Pool().QueryRow(ctx, `
select `+memorySceneImageMetaColumns+`, data
from public.memory_scene_images
where sha256 = $1`, sha256), &data)
	if errors.Is(err, pgx.ErrNoRows) {
		return memorySceneImage{}, errMemorySceneImageNotFound
	}
	if err != nil {
		return memorySceneImage{}, err
	}
	img.Data = data
	return img, nil
}

func (r *Repository) MemorySceneImageMeta(
	ctx context.Context, sha256 string,
) (memorySceneImage, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return memorySceneImage{}, errorsSceneRetirementStoreUnavailable()
	}
	img, err := scanMemorySceneImageMeta(r.db.Pool().QueryRow(ctx, `
select `+memorySceneImageMetaColumns+`
from public.memory_scene_images
where sha256 = $1`, sha256))
	if errors.Is(err, pgx.ErrNoRows) {
		return memorySceneImage{}, errMemorySceneImageNotFound
	}
	return img, err
}

func (r *Repository) ListMemorySceneImages(
	ctx context.Context, limit int,
) ([]memorySceneImage, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return nil, errorsSceneRetirementStoreUnavailable()
	}
	rows, err := r.db.Pool().Query(ctx, `
select `+memorySceneImageMetaColumns+`
from public.memory_scene_images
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
