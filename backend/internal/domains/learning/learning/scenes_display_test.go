package learning

import (
	"encoding/json"
	"testing"
)

func rawScene(id string) json.RawMessage {
	encoded, err := json.Marshal(map[string]any{
		"id": id, "title": id, "trigger": "trigger " + id, "story": "story " + id,
		"art": map[string]string{"kind": "image", "src": id + ".webp"}, "motifIds": []string{},
	})
	if err != nil {
		panic(err)
	}
	return encoded
}

func rawSceneEntry(problemID string, sceneIDs ...string) json.RawMessage {
	samples := make([]json.RawMessage, 0, len(sceneIDs))
	for _, id := range sceneIDs {
		samples = append(samples, rawScene(id))
	}
	encoded, err := json.Marshal(map[string]any{
		"problem": map[string]string{"id": problemID, "title": problemID},
		"samples": samples,
	})
	if err != nil {
		panic(err)
	}
	return encoded
}

func sceneIDsOf(t *testing.T, entries []json.RawMessage, problemID string) []string {
	t.Helper()
	for _, raw := range entries {
		var entry sceneEntryMetadata
		if err := json.Unmarshal(raw, &entry); err != nil {
			t.Fatal(err)
		}
		if entry.Problem.ID != problemID {
			continue
		}
		ids := make([]string, 0, len(entry.Samples))
		for _, sample := range entry.Samples {
			ids = append(ids, sample.ID)
		}
		return ids
	}
	t.Fatalf("problem %q missing from entries", problemID)
	return nil
}

// TestActiveSceneEntriesDisplayOrderIsAdditive covers point 4 of the memory
// scene display feature: a problem with zero memory_scene_display rows must
// come out of activeSceneEntries in exactly the pre-existing
// embedded-then-admin-created order, and a problem WITH display rows must be
// reordered is_default first then sort_order.
func TestActiveSceneEntriesDisplayOrderIsAdditive(t *testing.T) {
	entries := []json.RawMessage{rawSceneEntry("demo-problem", "scene-a", "scene-b", "scene-c")}

	// No display rows at all: order must be byte-identical to the input order.
	unchanged, err := activeSceneEntries(entries, memorySceneState{})
	if err != nil {
		t.Fatal(err)
	}
	if got := sceneIDsOf(t, unchanged, "demo-problem"); len(got) != 3 ||
		got[0] != "scene-a" || got[1] != "scene-b" || got[2] != "scene-c" {
		t.Fatalf("no-display order = %v, want [scene-a scene-b scene-c]", got)
	}

	// A different problem in the same call with no display rows for IT
	// specifically must also stay unchanged even though the state carries
	// display rows for a sibling problem.
	multi := []json.RawMessage{
		rawSceneEntry("demo-problem", "scene-a", "scene-b", "scene-c"),
		rawSceneEntry("other-problem", "scene-x", "scene-y"),
	}
	orderA := 5
	orderB := 1
	state := memorySceneState{Display: []memorySceneDisplayRow{
		{ProblemID: "demo-problem", SceneID: "scene-a", SortOrder: &orderA},
		{ProblemID: "demo-problem", SceneID: "scene-b", SortOrder: &orderB},
		{ProblemID: "demo-problem", SceneID: "scene-c", IsDefault: true},
	}}
	reordered, err := activeSceneEntries(multi, state)
	if err != nil {
		t.Fatal(err)
	}
	if got := sceneIDsOf(t, reordered, "demo-problem"); len(got) != 3 ||
		got[0] != "scene-c" || got[1] != "scene-b" || got[2] != "scene-a" {
		t.Fatalf("display order = %v, want [scene-c scene-b scene-a] (default first, then sort_order)", got)
	}
	if got := sceneIDsOf(t, reordered, "other-problem"); len(got) != 2 ||
		got[0] != "scene-x" || got[1] != "scene-y" {
		t.Fatalf("sibling problem with no display rows = %v, want unchanged [scene-x scene-y]", got)
	}
}

// A scene with no display row (created after the last reorder) must rank on the
// same position*10 scale reorder writes, i.e. after the saved scenes.
func TestUnsavedSceneRanksAfterReorderedScenes(t *testing.T) {
	order := func(n int) *int { return &n }
	samples := []json.RawMessage{rawScene("a"), rawScene("b"), rawScene("c"), rawScene("d")}
	ids := []string{"a", "b", "c", "d"}
	rows := map[string]memorySceneDisplayRow{
		"a": {SortOrder: order(20)}, "b": {SortOrder: order(0)}, "c": {SortOrder: order(10)},
	}
	got := applyMemorySceneDisplayOrder(samples, ids, rows, nil)
	var gotIDs []string
	for _, raw := range got {
		var scene struct {
			ID string `json:"id"`
		}
		if err := json.Unmarshal(raw, &scene); err != nil {
			t.Fatal(err)
		}
		gotIDs = append(gotIDs, scene.ID)
	}
	want := []string{"b", "c", "a", "d"}
	for i := range want {
		if gotIDs[i] != want[i] {
			t.Fatalf("order = %v, want %v", gotIDs, want)
		}
	}

	// A scene with no display row (created after the last reorder) must rank on the
	// same position*10 scale reorder writes, i.e. after the saved scenes.
	admin := reorderAdminMemorySceneList([]adminMemoryScene{
		{ID: "gone", Deleted: true}, {ID: "x", SortOrder: order(10)}, {ID: "y", SortOrder: order(0)}, {ID: "new"},
	})
	if admin[0].ID != "y" || admin[1].ID != "x" || admin[2].ID != "new" || admin[3].ID != "gone" {
		t.Fatalf("admin order = %+v", admin)
	}
}

// Mixing explicit admin sort_order on some scenes with community reaction
// scores on untouched scenes must remain a strict weak order (no A < C < B < A
// cycle) and use reactions only as a tie-breaker on equal numeric order.
func TestMixedAdminOrderAndReactionScoresFormsTotalOrder(t *testing.T) {
	order := func(n int) *int { return &n }
	samples := []json.RawMessage{rawScene("a"), rawScene("b"), rawScene("c")}
	ids := []string{"a", "b", "c"}
	// a has fallback order 0 (score 0), b has fallback order 10 (score 100),
	// c has explicit admin sort_order 5 (score 0).
	rows := map[string]memorySceneDisplayRow{
		"c": {SortOrder: order(5)},
	}
	reactions := map[string]memorySceneReactionSummary{
		"b": {Score: 100, Counts: map[string]int{SceneReactionLocksIn: 50}},
	}
	got := applyMemorySceneDisplayOrder(samples, ids, rows, reactions)
	var gotIDs []string
	for _, raw := range got {
		var scene struct {
			ID string `json:"id"`
		}
		if err := json.Unmarshal(raw, &scene); err != nil {
			t.Fatal(err)
		}
		gotIDs = append(gotIDs, scene.ID)
	}
	want := []string{"a", "c", "b"}
	for i := range want {
		if gotIDs[i] != want[i] {
			t.Fatalf("mixed order = %v, want %v", gotIDs, want)
		}
	}
}

func TestReorderIgnoresAStoredRowForARemovedIllustration(t *testing.T) {
	const problemID, removed = "prep-arrays-merge-two-sorted-arrays", "merge-icebreaker"
	if !isRemovedIllustration(problemID, removed) {
		t.Fatal("fixture must be a removed illustration")
	}
	submitted := map[string]bool{"kept-scene": true}
	retired := map[string]bool{}
	// The admin view never offers a removed illustration, so no order can name
	// it; its stored row must not make every reorder of the problem stale.
	if displayRowMustBeResubmitted(problemID, removed, submitted, retired) {
		t.Fatal("a removed illustration's display row blocked the reorder")
	}
	if !displayRowMustBeResubmitted(problemID, "live-scene-left-out", submitted, retired) {
		t.Fatal("an active scene left out of the order must still read as a stale order")
	}
	if displayRowMustBeResubmitted(problemID, platformFrontSceneID, submitted, retired) ||
		displayRowMustBeResubmitted(problemID, "kept-scene", submitted, retired) {
		t.Fatal("front pin and submitted rows are never stale")
	}
}
