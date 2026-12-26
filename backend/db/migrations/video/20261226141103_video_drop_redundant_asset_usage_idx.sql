-- Migration: video/20261226141103_video_drop_redundant_asset_usage_idx.sql
-- video.asset_usages.asset_usages_asset_idx (asset_key) is a strict leading
-- prefix of video.asset_usages.asset_usages_unique (asset_key, entity_key,
-- relation, piece_id).

DROP INDEX IF EXISTS video.asset_usages_asset_idx;
