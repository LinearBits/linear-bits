package learning

import (
	"net/http"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// Resetting an item's room overrides and clearing a room's dots destroy
// authored work. The console offers both only with the content `delete`
// permission, which the legacy editor role does not hold (CanDeleteContent,
// the same rule scene retire follows); the routes used to answer to
// CanEditContent and let an editor do either by calling the API directly.
func TestMemoryRoomDestructiveRoutesRefuseTheLegacyEditor(t *testing.T) {
	editor := &identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", Email: "editor@linearbits.com", AdminRole: identitykit.RoleEditor,
	}
	contentManager := &identitykit.Profile{
		ID: "33333333-3333-4333-8333-333333333333", Email: "staff@linearbits.com", AdminRole: identitykit.RoleAdmin,
		AdminModules: map[string]string{identitykit.ModuleContent: identitykit.GrantManage},
	}
	const annotationsPath = "/api/admin/memory-rooms/two-sum-sorted/problem/annotations"
	const overridesPath = "/api/admin/memory-rooms/two-sum-sorted"
	resetBody := map[string]any{"reason": "back to the authored set", "expectedVersions": map[string]int64{"problem": 4}}
	overrideRows := func() []memoryRoomOverrideRow {
		return []memoryRoomOverrideRow{{
			ItemID: "two-sum-sorted", RoomID: "problem", PublishStatus: memoryRoomUnpublished, Hidden: true, Version: 4,
		}}
	}

	for _, tc := range []struct {
		name  string
		actor *identitykit.Profile
		want  int
	}{
		{"legacy editor", editor, http.StatusForbidden},
		{"content manage", contentManager, http.StatusOK},
	} {
		t.Run(tc.name, func(t *testing.T) {
			annotations := &memoryRoomAnnotationTestStore{}
			mux := memoryRoomAnnotationTestMux(tc.actor, annotations)
			cleared := serveSceneAdmin(mux, "DELETE", annotationsPath+"?reason=clear+the+dots")
			if cleared.Code != tc.want {
				t.Errorf("clear dots status=%d want %d body=%s", cleared.Code, tc.want, cleared.Body.String())
			}
			if wantCalls := boolToCalls(tc.want == http.StatusOK); annotations.deleteCalls != wantCalls {
				t.Errorf("clear dots reached the store %d times, want %d", annotations.deleteCalls, wantCalls)
			}

			overrides := &memoryRoomAdminTestStore{rows: overrideRows()}
			mux = memoryRoomAdminTestMux(tc.actor, overrides)
			reset := serveSceneAdminJSON(mux, "DELETE", overridesPath, resetBody)
			if reset.Code != tc.want {
				t.Errorf("reset status=%d want %d body=%s", reset.Code, tc.want, reset.Body.String())
			}
			if wantCalls := boolToCalls(tc.want == http.StatusOK); overrides.deleteCalls != wantCalls {
				t.Errorf("reset reached the store %d times, want %d", overrides.deleteCalls, wantCalls)
			}
		})
	}

	// Authoring stays open to the editor: only removal moved.
	annotations := &memoryRoomAnnotationTestStore{}
	put := serveSceneAdminJSON(memoryRoomAnnotationTestMux(editor, annotations), "PUT", annotationsPath,
		memoryRoomAnnotationBody(nil))
	if put.Code == http.StatusForbidden || annotations.putCalls != 1 {
		t.Fatalf("editor placing dots status=%d putCalls=%d, want the write to land", put.Code, annotations.putCalls)
	}
}

func boolToCalls(b bool) int {
	if b {
		return 1
	}
	return 0
}

// An empty-placements PUT wipes a plate's dots as surely as the DELETE route,
// so it needs the same content delete permission when the plate has dots. The
// editor still places and moves dots, and may save a plate that has none.
func TestMemoryRoomAnnotationPutClearingAPlateNeedsDelete(t *testing.T) {
	editor := &identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", Email: "editor@linearbits.com", AdminRole: identitykit.RoleEditor,
	}
	contentManager := &identitykit.Profile{
		ID: "33333333-3333-4333-8333-333333333333", Email: "staff@linearbits.com", AdminRole: identitykit.RoleAdmin,
		AdminModules: map[string]string{identitykit.ModuleContent: identitykit.GrantManage},
	}
	const path = "/api/admin/memory-rooms/two-sum-sorted/problem/annotations"
	const otherPlate = "memory-scenes/problems/arrays/two-sum-sorted.0123456789ab.webp"
	plate := func(assetKey string, version int64, dots int) memoryRoomAnnotationRow {
		row := memoryRoomAnnotationRow{
			ItemID: "two-sum-sorted", RoomID: "problem", AssetKey: assetKey, SpecGrammar: "v2.0", Version: version,
		}
		for i := 0; i < dots; i++ {
			row.Placements = append(row.Placements, memoryRoomPlacement{FactID: "anchor", X: 10, Y: 10})
		}
		return row
	}
	empty := []map[string]any{}
	moved := []map[string]any{{"factId": "anchor", "x": 40, "y": 60}}

	for _, tc := range []struct {
		name       string
		actor      *identitykit.Profile
		rows       []memoryRoomAnnotationRow
		assetKey   string
		placements []map[string]any
		expected   int64
		want       int
	}{
		{"editor clears a plate with dots", editor, []memoryRoomAnnotationRow{plate(memoryRoomTestPlate, 3, 2)}, memoryRoomTestPlate, empty, 3, http.StatusForbidden},
		{"content manager clears a plate with dots", contentManager, []memoryRoomAnnotationRow{plate(memoryRoomTestPlate, 3, 2)}, memoryRoomTestPlate, empty, 3, http.StatusOK},
		{"editor moves a dot", editor, []memoryRoomAnnotationRow{plate(memoryRoomTestPlate, 3, 2)}, memoryRoomTestPlate, moved, 3, http.StatusOK},
		{"editor saves a plate that has no dots", editor, []memoryRoomAnnotationRow{plate(memoryRoomTestPlate, 2, 0)}, memoryRoomTestPlate, empty, 2, http.StatusOK},
		{"editor saves an empty new plate revision", editor, []memoryRoomAnnotationRow{plate(otherPlate, 3, 2)}, memoryRoomTestPlate, empty, 0, http.StatusOK},
		{"editor clears from a stale version", editor, []memoryRoomAnnotationRow{plate(memoryRoomTestPlate, 4, 0)}, memoryRoomTestPlate, empty, 3, http.StatusConflict},
	} {
		t.Run(tc.name, func(t *testing.T) {
			store := &memoryRoomAnnotationTestStore{rows: tc.rows}
			rec := serveSceneAdminJSON(memoryRoomAnnotationTestMux(tc.actor, store), "PUT", path,
				memoryRoomAnnotationBody(map[string]any{
					"assetKey": tc.assetKey, "placements": tc.placements, "expectedVersion": tc.expected,
				}))
			if rec.Code != tc.want {
				t.Fatalf("status=%d want %d body=%s", rec.Code, tc.want, rec.Body.String())
			}
			if wantCalls := boolToCalls(tc.want == http.StatusOK); store.putCalls != wantCalls {
				t.Fatalf("write reached the store %d times, want %d", store.putCalls, wantCalls)
			}
		})
	}
}
