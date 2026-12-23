package canvas

import (
	"os"
	"strings"
	"testing"
	"time"
)

func TestNewRepository(t *testing.T) {
	repo := NewRepository(nil)
	if repo == nil {
		t.Errorf("expected non-nil repository")
	}
}

func TestListCanvasToMapCarriesArchivedAt(t *testing.T) {
	stamp := time.Date(2026, 11, 2, 9, 30, 0, 0, time.UTC).Format(time.RFC3339)
	working := listCanvasToMap(CanvasSummary{ID: "c1", Title: "Board", UpdatedAt: stamp})
	if v, ok := working["archivedAt"]; !ok || v.(*string) != nil {
		t.Fatalf("working canvas archivedAt = %#v, want nil", v)
	}
	archived := listCanvasToMap(CanvasSummary{
		ID: "c2", Title: "Old", UpdatedAt: stamp,
		ArchivedAt: &stamp,
	})
	if got := archived["archivedAt"].(*string); got == nil || *got != "2026-11-02T09:30:00Z" {
		t.Fatalf("archived canvas archivedAt = %v", got)
	}
}

// A canvas saved before the server minted its codes names whatever room its
// client was in, often a freeform room no record claims, and the purge wiped
// that board for everyone in it. Only a minted code may be purged, and the
// sqlc copy of the statement (which purged by code alone) must not come back.
func TestDeleteCanvasPurgesOnlyMintedRoomCodes(t *testing.T) {
	queries, err := os.ReadFile("../../../../db/queries/collab/canvases.sql")
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(queries), "name: DeleteCanvas") {
		t.Fatal("db/queries/collab/canvases.sql defines DeleteCanvas again; collab/canvas_store.go is the only guarded copy")
	}
	if !strings.Contains(string(queries), "room_code_minted") {
		t.Fatal("CreateCanvas no longer marks the code it stores as minted")
	}
	storeSrc, err := os.ReadFile("../collab/canvas_store.go")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(storeSrc), "returning id::text, room_code, room_code_minted") || !strings.Contains(string(storeSrc), "if roomCode.Valid && minted") {
		t.Fatal("collab/canvas_store.go no longer guards room-document purge on room_code_minted")
	}
}
