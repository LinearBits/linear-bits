package collab

import (
	"context"
	"log/slog"
)

// StartWorkers declares the sweeper that reclaims abandoned collab documents.
// Deleting a canvas now takes its board with it, but a freeform room has no
// canvas row to delete and an ended interview leaves its board behind, so
// without this every room ever opened keeps its bytea forever. The documents
// live in the database the room store was built on.
func (h *Handler) StartWorkers(_ context.Context, run func(name string, fn func(ctx context.Context))) {
	if h == nil {
		return
	}
	rooms, ok := h.store.(*PgRoomStore)
	if !ok || rooms == nil {
		if h.store != nil && !ok {
			slog.Warn("collab: document retention sweeper not started: the room store is not the Postgres store")
		}
		return
	}
	sweeper := NewYjsSweeper(rooms.db)
	if sweeper != nil {
		sweeper = sweeper.WithRoomClaimGuards(rooms.guards)
		if h.protectedDocs != nil {
			sweeper = sweeper.WithProtectedDocs(h.protectedDocs)
		}
	}
	run("yjs-retention", sweeper.Run)
}
