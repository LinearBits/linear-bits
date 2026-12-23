package admin

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type errorSourceMapStoreOutcome int

const (
	errorSourceMapCreated errorSourceMapStoreOutcome = iota
	errorSourceMapAlreadyStored
	errorSourceMapConflict
	errorSourceMapUnavailable
	errorSourceMapFailed
	errorSourceMapAuditFailed
)

func (h *Handler) storeErrorSourceMap(
	ctx context.Context,
	actor *identitykit.Profile,
	meta audit.RequestMeta,
	release, asset string,
	raw []byte,
) errorSourceMapStoreOutcome {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return errorSourceMapUnavailable
	}
	defer tx.Rollback(ctx)
	result, err := tx.Exec(ctx, `insert into public.error_source_maps(release_id,asset,source_map) values($1,$2,$3::jsonb) on conflict(release_id,asset) do nothing`, release, asset, string(raw))
	if err != nil {
		return errorSourceMapFailed
	}
	if result.RowsAffected() == 0 {
		var identical bool
		if err := tx.QueryRow(ctx, `select source_map = $3::jsonb from public.error_source_maps where release_id=$1 and asset=$2`, release, asset, string(raw)).Scan(&identical); err == nil && identical {
			return errorSourceMapAlreadyStored
		}
		return errorSourceMapConflict
	}
	if err := insertAuditWithMeta(ctx, tx, actor, meta, auditEntry{Action: auditUpdate, Resource: "error_source_maps", RecordID: release + "/" + asset, Summary: "Stored private error source map"}); err != nil {
		return errorSourceMapAuditFailed
	}
	if err := tx.Commit(ctx); err != nil {
		return errorSourceMapFailed
	}
	return errorSourceMapCreated
}

func (h *Handler) loadErrorSourceMap(ctx context.Context, release, asset string) ([]byte, error) {
	var raw []byte
	err := h.db.Pool().QueryRow(ctx, `select source_map from public.error_source_maps where release_id=$1 and asset=$2`, release, asset).Scan(&raw)
	return raw, err
}
