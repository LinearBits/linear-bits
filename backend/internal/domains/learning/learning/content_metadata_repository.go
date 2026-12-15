package learning

import (
	"context"
	"errors"
	"net/url"
	"time"

	"github.com/jackc/pgx/v5"
)

func contentMetadataTime(t time.Time) *string {
	value := t.UTC().Format(time.RFC3339)
	return &value
}

func (r *Repository) MemoryRoomOperatorMetadata(
	ctx context.Context, itemID, roomID string,
) (operatorContentMetadata, error) {
	meta := operatorContentMetadata{Kind: "memory-room", ItemID: itemID, RoomID: &roomID}
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return meta, errMemoryRoomOverrideStoreUnavailable()
	}

	var indexedAt, indexUpdatedAt time.Time
	var sourceDigest string
	err := r.db.Pool().QueryRow(ctx, `
select created_at, updated_at, source_digest
from public.memory_room_specs where item_id = $1`, itemID).Scan(
		&indexedAt, &indexUpdatedAt, &sourceDigest,
	)
	switch {
	case err == nil:
		meta.RoomIndexedAt = contentMetadataTime(indexedAt)
		meta.RoomIndexUpdatedAt = contentMetadataTime(indexUpdatedAt)
		meta.SourceDigest = &sourceDigest
		source := "derived room inventory"
		meta.Source = &source
	case !errors.Is(err, pgx.ErrNoRows):
		return meta, err
	}

	var createdAt, updatedAt, statusChangedAt time.Time
	var status string
	var updatedBy *string
	var version int64
	err = r.db.Pool().QueryRow(ctx, `
select created_at, updated_at, status_changed_at, publish_status,
       updated_by_email, version
from public.memory_room_overrides
where item_id = $1 and room_id = $2`, itemID, roomID).Scan(
		&createdAt, &updatedAt, &statusChangedAt, &status, &updatedBy, &version,
	)
	switch {
	case err == nil:
		meta.CreatedAt = contentMetadataTime(createdAt)
		meta.UpdatedAt = contentMetadataTime(updatedAt)
		meta.StatusChangedAt = contentMetadataTime(statusChangedAt)
		meta.Status = &status
		meta.UpdatedBy = updatedBy
		meta.Version = &version
		source := "admin display record"
		meta.Source = &source
	case !errors.Is(err, pgx.ErrNoRows):
		return meta, err
	}

	var assetKey, sourceImagePath string
	err = r.db.Pool().QueryRow(ctx, `
select asset_key, source_image_path
from public.memory_room_assets
where item_id = $1 and room_id = $2`, itemID, roomID).Scan(&assetKey, &sourceImagePath)
	switch {
	case err == nil:
		meta.AssetKey = &assetKey
		meta.SourceImagePath = &sourceImagePath
	case !errors.Is(err, pgx.ErrNoRows):
		return meta, err
	}
	return meta, nil
}

func (r *Repository) IllustrationOperatorMetadata(
	ctx context.Context, itemID, sampleID, src string,
) (operatorContentMetadata, error) {
	meta := operatorContentMetadata{Kind: "illustration", ItemID: itemID}
	if sampleID != "" {
		meta.SampleID = &sampleID
	}
	source := "catalog illustration"
	meta.Source = &source
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return meta, errMemoryRoomOverrideStoreUnavailable()
	}
	assetSrc := src
	if parsed, err := url.Parse(src); err == nil && parsed.Path != "" {
		assetSrc = parsed.Path
	}
	if sampleID != "" {
		var createdAt, updatedAt time.Time
		var updatedBy, artSrc *string
		var sceneSource string
		var version int64
		err := r.db.Pool().QueryRow(ctx, `
select created_at, updated_at, updated_by_email, art_src, source, version
from public.memory_scene_overrides
where problem_id = $1 and scene_id = $2`, itemID, sampleID).Scan(
			&createdAt, &updatedAt, &updatedBy, &artSrc, &sceneSource, &version,
		)
		switch {
		case err == nil && (src == "" || (artSrc != nil && (*artSrc == src || *artSrc == assetSrc))):
			meta.CreatedAt = contentMetadataTime(createdAt)
			meta.UpdatedAt = contentMetadataTime(updatedAt)
			meta.UpdatedBy = updatedBy
			meta.Version = &version
			meta.Source = &sceneSource
		case err != nil && !errors.Is(err, pgx.ErrNoRows):
			return meta, err
		}
	}
	if src == "" {
		return meta, nil
	}
	meta.SourceImagePath = &assetSrc
	hash, _, uploaded := parseMemorySceneImageSrc(assetSrc)
	if !uploaded {
		return meta, nil
	}
	image, err := r.MemorySceneImageMeta(ctx, hash)
	if errors.Is(err, errMemorySceneImageNotFound) {
		return meta, nil
	}
	if err != nil {
		return meta, err
	}
	meta.AssetCreatedAt = contentMetadataTime(image.CreatedAt)
	meta.AssetCreatedBy = image.CreatedByEmail
	meta.AssetWidth = &image.Width
	meta.AssetHeight = &image.Height
	meta.AssetBytes = &image.ByteSize
	meta.OriginalName = image.OriginalName
	if meta.CreatedAt == nil {
		imageSource := "admin-uploaded image"
		meta.Source = &imageSource
	}
	return meta, nil
}
