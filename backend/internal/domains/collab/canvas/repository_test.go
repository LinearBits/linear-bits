package canvas

import (
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/collab/canvas/sqlcgen"
	"github.com/jackc/pgx/v5/pgtype"
)

func TestNewRepository(t *testing.T) {
	repo := NewRepository(nil)
	if repo == nil {
		t.Errorf("expected non-nil repository")
	}
}

func TestListCanvasToMapCarriesArchivedAt(t *testing.T) {
	stamp := time.Date(2026, 11, 2, 9, 30, 0, 0, time.UTC)
	working := listCanvasToMap(sqlcgen.ListCanvasesRow{ID: "c1", Title: "Board", UpdatedAt: pgtype.Timestamptz{Time: stamp, Valid: true}})
	if v, ok := working["archivedAt"]; !ok || v.(*string) != nil {
		t.Fatalf("working canvas archivedAt = %#v, want nil", v)
	}
	archived := listCanvasToMap(sqlcgen.ListCanvasesRow{
		ID: "c2", Title: "Old", UpdatedAt: pgtype.Timestamptz{Time: stamp, Valid: true},
		ArchivedAt: pgtype.Timestamptz{Time: stamp, Valid: true},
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
	flat := strings.Join(strings.Fields(deleteCanvasQuery), " ")
	if !strings.Contains(flat, "returning id, room_code, room_code_minted") || !strings.Contains(flat, "and d.room_code_minted") {
		t.Fatalf("the room-document purge does not require a minted code:\n%s", flat)
	}
	queries, err := os.ReadFile("../../../../db/queries/canvas/canvases.sql")
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(queries), "name: DeleteCanvas") {
		t.Fatal("db/queries/canvas/canvases.sql defines DeleteCanvas again; deleteCanvasQuery is the only guarded copy")
	}
	if !strings.Contains(string(queries), "room_code_minted") {
		t.Fatal("CreateCanvas no longer marks the code it stores as minted")
	}
}
