package problemcanvas

import (
	"context"
	"errors"
	"log/slog"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
)

func (r *Repository) listVersions(ctx context.Context, owner, item string) ([]versionSummary, error) {
	rows, err := r.db.Pool().Query(ctx, `
select canvas_updated_at,captured_at from learn.problem_canvas_versions
where profile_id = $1::uuid and item_id = $2 and captured_at >= now() - make_interval(days => $3)
order by captured_at desc,canvas_updated_at desc`, owner, item, VersionRetentionDays)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]versionSummary, 0)
	for rows.Next() {
		var v versionSummary
		if err := rows.Scan(&v.CanvasUpdatedAt, &v.CapturedAt); err != nil {
			return nil, err
		}
		out = append(out, v)
	}
	return out, rows.Err()
}

func (r *Repository) getVersion(ctx context.Context, owner, item string, when time.Time) (*canvasVersion, error) {
	var (
		v          canvasVersion
		storageKey string
	)
	err := r.db.Pool().QueryRow(ctx, `
select canvas_updated_at,captured_at,coalesce(storage_key, ''),doc from learn.problem_canvas_versions
where profile_id = $1::uuid and item_id = $2 and canvas_updated_at = $3
  and captured_at >= now() - make_interval(days => $4)`, owner, item, when, VersionRetentionDays).
		Scan(&v.CanvasUpdatedAt, &v.CapturedAt, &storageKey, &v.Doc)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if storageKey != "" {
		loaded, loadErr := downloadCanvasVersionObject(ctx, r.versions, storageKey)
		if loadErr == nil {
			v.Doc = loaded
			return &v, nil
		}
		if len(v.Doc) > 0 {
			slog.WarnContext(ctx, "problemcanvas: version bucket read failed; falling back to legacy DB bytes",
				"item", item, "error", loadErr)
			return &v, nil
		}
		if errors.Is(loadErr, storage.ErrNotFound) {
			return nil, nil
		}
		return nil, loadErr
	}
	return &v, nil
}

func (r *Repository) captureVersion(ctx context.Context, owner, item string) (*versionSummary, error) {
	// Pre-upload to durable object storage outside the advisory-locked
	// transaction so PostgreSQL never holds a lock across network I/O.
	var (
		preUploadedKey   string
		preUploadedAt    time.Time
		preUploadedBytes int
	)
	if storage.IsDurable(r.versions) {
		var updated time.Time
		var doc []byte
		err := r.db.Pool().QueryRow(ctx, `
select updated_at, doc from learn.problem_canvases
where profile_id = $1::uuid and item_id = $2`, owner, item).Scan(&updated, &doc)
		if database.IsNoRows(err) || (err == nil && len(doc) == 0) {
			return nil, nil
		}
		if err != nil {
			return nil, err
		}
		if len(doc) > maxVersionBytes {
			return nil, errVersionTooLarge
		}
		var exists bool
		if err := r.db.Pool().QueryRow(ctx, `
select exists(
  select 1 from learn.problem_canvas_versions
  where profile_id = $1::uuid and item_id = $2 and canvas_updated_at = $3
)`, owner, item, updated).Scan(&exists); err != nil {
			return nil, err
		}
		if !exists {
			key, uploaded, upErr := uploadCanvasVersionObject(ctx, r.versions, owner, item, updated, doc)
			if upErr != nil {
				return nil, upErr
			}
			if uploaded {
				preUploadedKey = key
				preUploadedAt = updated
				preUploadedBytes = len(doc)
			}
		}
	}

	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		if preUploadedKey != "" {
			deleteCanvasVersionObject(ctx, r.versions, preUploadedKey)
		}
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	// Capture and retain within the same owner lock. Another canvas cannot
	// concurrently push this account beyond the total count or byte budget.
	if _, err = tx.Exec(ctx, `select pg_advisory_xact_lock(hashtextextended('problem-canvas-versions:' || $1::uuid::text,0))`, owner); err != nil {
		return nil, err
	}
	var updated time.Time
	var size int
	err = tx.QueryRow(ctx, `select updated_at,octet_length(doc) from learn.problem_canvases
where profile_id=$1::uuid and item_id=$2 for share`, owner, item).Scan(&updated, &size)
	if database.IsNoRows(err) {
		if preUploadedKey != "" {
			deleteCanvasVersionObject(ctx, r.versions, preUploadedKey)
		}
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if size == 0 {
		if preUploadedKey != "" {
			deleteCanvasVersionObject(ctx, r.versions, preUploadedKey)
		}
		return nil, nil
	}
	if size > maxVersionBytes {
		if preUploadedKey != "" {
			deleteCanvasVersionObject(ctx, r.versions, preUploadedKey)
		}
		return nil, errVersionTooLarge
	}

	var keysToDelete []string
	expiredRows, err := tx.Query(ctx, `delete from learn.problem_canvas_versions
where profile_id=$1::uuid and captured_at < now() - make_interval(days => $2)
returning coalesce(storage_key, '')`, owner, VersionRetentionDays)
	if err != nil {
		return nil, err
	}
	for expiredRows.Next() {
		var key string
		if scanErr := expiredRows.Scan(&key); scanErr != nil {
			expiredRows.Close()
			return nil, scanErr
		}
		if key != "" {
			keysToDelete = append(keysToDelete, key)
		}
	}
	if err := expiredRows.Err(); err != nil {
		expiredRows.Close()
		return nil, err
	}
	expiredRows.Close()

	usedPreUpload := preUploadedKey != "" && updated.Equal(preUploadedAt) && size == preUploadedBytes
	if usedPreUpload {
		tag, insErr := tx.Exec(ctx, `
insert into learn.problem_canvas_versions(profile_id,item_id,canvas_updated_at,captured_at,doc,storage_key,byte_size)
values ($1::uuid,$2,$3,clock_timestamp(),null,$4,$5)
on conflict (profile_id,item_id,canvas_updated_at) do nothing`,
			owner, item, updated, preUploadedKey, preUploadedBytes)
		if insErr != nil {
			deleteCanvasVersionObject(ctx, r.versions, preUploadedKey)
			return nil, insErr
		}
		if tag.RowsAffected() == 0 {
			// A concurrent capture already inserted this exact timestamp.
			usedPreUpload = false
		}
	} else {
		if preUploadedKey != "" {
			keysToDelete = append(keysToDelete, preUploadedKey)
		}
		if _, err = tx.Exec(ctx, `insert into learn.problem_canvas_versions(profile_id,item_id,canvas_updated_at,captured_at,doc,byte_size)
select profile_id,item_id,updated_at,clock_timestamp(),doc,octet_length(doc) from learn.problem_canvases where profile_id=$1::uuid and item_id=$2
on conflict (profile_id,item_id,canvas_updated_at) do nothing`, owner, item); err != nil {
			return nil, err
		}
	}

	evictedRows, err := tx.Query(ctx, `
with per_canvas as (
  select item_id,canvas_updated_at,captured_at,coalesce(byte_size, octet_length(doc)) as bytes,
    row_number() over (partition by item_id order by captured_at desc,canvas_updated_at desc) as canvas_position
  from learn.problem_canvas_versions where profile_id=$1::uuid
), account_window as (
  select item_id,canvas_updated_at,
    row_number() over (order by captured_at desc,canvas_updated_at desc,item_id) as account_position,
    sum(bytes) over (order by captured_at desc,canvas_updated_at desc,item_id) as bytes
  from per_canvas where canvas_position <= $2
)
delete from learn.problem_canvas_versions v where v.profile_id=$1::uuid
  and not exists(select 1 from account_window k where k.item_id=v.item_id
    and k.canvas_updated_at=v.canvas_updated_at and k.account_position<=$3 and k.bytes<=$4)
returning coalesce(v.storage_key, '')`,
		owner, maxItemVersions, maxOwnerVersions, maxHistoryBytes)
	if err != nil {
		if usedPreUpload {
			deleteCanvasVersionObject(ctx, r.versions, preUploadedKey)
		}
		return nil, err
	}
	for evictedRows.Next() {
		var key string
		if scanErr := evictedRows.Scan(&key); scanErr != nil {
			evictedRows.Close()
			return nil, scanErr
		}
		if key != "" {
			keysToDelete = append(keysToDelete, key)
		}
	}
	if err := evictedRows.Err(); err != nil {
		evictedRows.Close()
		return nil, err
	}
	evictedRows.Close()

	var v versionSummary
	err = tx.QueryRow(ctx, `select canvas_updated_at,captured_at from learn.problem_canvas_versions
where profile_id=$1::uuid and item_id=$2 and canvas_updated_at=$3`, owner, item, updated).Scan(&v.CanvasUpdatedAt, &v.CapturedAt)
	if err != nil {
		if usedPreUpload {
			deleteCanvasVersionObject(ctx, r.versions, preUploadedKey)
		}
		return nil, err
	}
	if err = tx.Commit(ctx); err != nil {
		if usedPreUpload {
			deleteCanvasVersionObject(ctx, r.versions, preUploadedKey)
		}
		return nil, err
	}
	for _, key := range keysToDelete {
		if usedPreUpload && key == preUploadedKey {
			continue
		}
		deleteCanvasVersionObject(ctx, r.versions, key)
	}
	return &v, nil
}

func (r *Repository) deleteVersion(ctx context.Context, owner, item string, when time.Time) (bool, error) {
	var storageKey string
	err := r.db.Pool().QueryRow(ctx, `delete from learn.problem_canvas_versions
where profile_id=$1::uuid and item_id=$2 and canvas_updated_at=$3
returning coalesce(storage_key, '')`, owner, item, when).Scan(&storageKey)
	if database.IsNoRows(err) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	if storageKey != "" {
		deleteCanvasVersionObject(ctx, r.versions, storageKey)
	}
	return true, nil
}
