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
	defer func() { _ = tx.Rollback(ctx) }()
	outcome, err := h.h1.ClientErrors.InsertSourceMapTx(ctx, tx, release, asset, raw)
	if err != nil {
		return errorSourceMapFailed
	}
	switch outcome {
	case H1SourceMapIdentical:
		return errorSourceMapAlreadyStored
	case H1SourceMapConflict:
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
	return h.h1.ClientErrors.LoadSourceMap(ctx, release, asset)
}
