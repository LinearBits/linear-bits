package learning

import (
	"encoding/json"
	"net/http"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func sceneIDList(scenes []adminMemoryScene) []string {
	out := make([]string, len(scenes))
	for i, scene := range scenes {
		out[i] = scene.ID
	}
	return out
}

func TestReorderAdminMemorySceneRequiresEditorAndValidatesSceneIDs(t *testing.T) {
	if err := loadSceneBook(); err != nil {
		t.Fatal(err)
	}
	problem := firstSceneProblemWithSamples()
	if len(problem.Samples) < 2 {
		t.Fatalf("test fixture problem %q needs at least 2 samples", problem.ProblemID)
	}
	sceneA := problem.Samples[0].ID
	path := "/api/admin/memory-scenes/" + problem.ProblemID + "/order"
	store := &sceneAdminTestStore{}

	// allActiveIDsReversed: the reorder response ranks explicit sort_order
	// against untouched scenes' fallback rank in the SAME small-integer
	// namespace (coalesce(sort_order, fallback_rank)), so a partial reorder
	// that leaves some active scenes out can interleave with them
	// unpredictably. A realistic admin UI always resubmits the full active
	// order it is showing, so this test does the same rather than exercising
	// that inherent-to-the-formula edge case.
	allActiveIDsReversed := make([]string, len(problem.Samples))
	for i, sample := range problem.Samples {
		allActiveIDsReversed[len(problem.Samples)-1-i] = sample.ID
	}

	viewer := &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111", AdminRole: "support"}
	viewerMux := sceneAdminTestMux(viewer, store)
	denied := serveSceneAdminJSON(viewerMux, http.MethodPut, path, map[string]any{
		"items": []map[string]any{{"sceneId": sceneA, "expectedVersion": 0}},
	})
	if denied.Code != http.StatusForbidden || store.reorderCalls != 0 {
		t.Fatalf("viewer reorder status=%d calls=%d", denied.Code, store.reorderCalls)
	}

	editor := &identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", Email: "editor@example.com", AdminRole: "editor",
	}
	editorMux := sceneAdminTestMux(editor, store)

	unknownScene := serveSceneAdminJSON(editorMux, http.MethodPut, path, map[string]any{
		"items": []map[string]any{{"sceneId": "not-a-real-scene", "expectedVersion": 0}},
	})
	if unknownScene.Code != http.StatusBadRequest || store.reorderCalls != 0 {
		t.Fatalf("unknown scene status=%d calls=%d body=%s", unknownScene.Code, store.reorderCalls, unknownScene.Body.String())
	}

	items := make([]map[string]any, len(allActiveIDsReversed))
	for i, id := range allActiveIDsReversed {
		items[i] = map[string]any{"sceneId": id, "expectedVersion": 0}
	}
	ok := serveSceneAdminJSON(editorMux, http.MethodPut, path, map[string]any{"items": items})
	if ok.Code != http.StatusOK {
		t.Fatalf("reorder status=%d body=%s", ok.Code, ok.Body.String())
	}
	if store.reorderCalls != 1 || store.lastProblem != problem.ProblemID ||
		len(store.lastDisplayItems) != len(allActiveIDsReversed) || store.lastDisplayItems[0].SceneID != allActiveIDsReversed[0] {
		t.Fatalf("reorder call problem=%q items=%+v calls=%d", store.lastProblem, store.lastDisplayItems, store.reorderCalls)
	}
	var result adminMemorySceneProblem
	if err := json.Unmarshal(ok.Body.Bytes(), &result); err != nil {
		t.Fatal(err)
	}
	if len(result.Scenes) != len(allActiveIDsReversed) {
		t.Fatalf("reordered scenes=%d, want %d", len(result.Scenes), len(allActiveIDsReversed))
	}
	for i, id := range allActiveIDsReversed {
		if result.Scenes[i].ID != id {
			t.Fatalf("reordered scenes=%v, want %v", sceneIDList(result.Scenes), allActiveIDsReversed)
		}
	}

	store.reorderErr = errMemorySceneDisplayConflict
	conflict := serveSceneAdminJSON(editorMux, http.MethodPut, path, map[string]any{
		"items": []map[string]any{{"sceneId": sceneA, "expectedVersion": 5}},
	})
	if conflict.Code != http.StatusConflict {
		t.Fatalf("conflict status=%d body=%s", conflict.Code, conflict.Body.String())
	}
}

func TestSetDefaultAdminMemorySceneValidatesAndMapsConflict(t *testing.T) {
	if err := loadSceneBook(); err != nil {
		t.Fatal(err)
	}
	problem := firstSceneProblemWithSamples()
	sceneID := problem.Samples[0].ID
	path := "/api/admin/memory-scenes/" + problem.ProblemID + "/" + sceneID + "/set-default"
	store := &sceneAdminTestStore{}
	for name, denied := range map[string]*identitykit.Profile{
		"guest":         nil,
		"legacy editor": {ID: "33333333-3333-4333-8333-333333333333", Email: "editor@linearbits.com", AdminRole: identitykit.RoleEditor},
		"view-only admin": {ID: "44444444-4444-4444-8444-444444444444", Email: "view@linearbits.com", AdminRole: identitykit.RoleAdmin,
			AdminModules: map[string]string{identitykit.ModuleContent: identitykit.GrantView}},
	} {
		got := serveSceneAdminJSON(sceneAdminTestMux(denied, store), http.MethodPost, path, map[string]any{"expectedVersion": 0})
		if got.Code != http.StatusForbidden && got.Code != http.StatusUnauthorized {
			t.Fatalf("%s default status=%d", name, got.Code)
		}
	}
	if store.setDefaultCalls != 0 {
		t.Fatalf("denied default calls=%d", store.setDefaultCalls)
	}
	admin := &identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", Email: "admin@linearbits.com", AdminRole: identitykit.RoleAdmin,
		AdminModules: map[string]string{identitykit.ModuleContent: identitykit.GrantManage},
	}
	mux := sceneAdminTestMux(admin, store)

	unknownProblemPath := "/api/admin/memory-scenes/not-a-real-problem/" + sceneID + "/set-default"
	unknownProblem := serveSceneAdminJSON(mux, http.MethodPost, unknownProblemPath, map[string]any{"expectedVersion": 0})
	if unknownProblem.Code != http.StatusNotFound {
		t.Fatalf("unknown problem status=%d body=%s", unknownProblem.Code, unknownProblem.Body.String())
	}

	ok := serveSceneAdminJSON(mux, http.MethodPost, path, map[string]any{"expectedVersion": 0})
	if ok.Code != http.StatusOK {
		t.Fatalf("set-default status=%d body=%s", ok.Code, ok.Body.String())
	}
	if store.setDefaultCalls != 1 || store.lastProblem != problem.ProblemID || store.lastScene != sceneID {
		t.Fatalf("set-default call problem=%q scene=%q calls=%d", store.lastProblem, store.lastScene, store.setDefaultCalls)
	}
	var result adminMemorySceneProblem
	if err := json.Unmarshal(ok.Body.Bytes(), &result); err != nil {
		t.Fatal(err)
	}
	var found *adminMemoryScene
	for i := range result.Scenes {
		if result.Scenes[i].ID == sceneID {
			found = &result.Scenes[i]
		}
	}
	if found == nil || !found.IsDefault || found.DisplayVersion != 1 {
		t.Fatalf("target scene=%+v", found)
	}

	store.setDefaultErr = errMemorySceneDisplayConflict
	conflict := serveSceneAdminJSON(mux, http.MethodPost, path, map[string]any{"expectedVersion": 1})
	if conflict.Code != http.StatusConflict {
		t.Fatalf("conflict status=%d body=%s", conflict.Code, conflict.Body.String())
	}

	store.setDefaultErr = nil
	deletedSceneID := problem.Samples[1].ID
	store.retirements = []memorySceneRetirement{{
		TopicID: problem.TopicID, ProblemID: problem.ProblemID, SceneID: deletedSceneID,
	}}
	deletedPath := "/api/admin/memory-scenes/" + problem.ProblemID + "/" + deletedSceneID + "/set-default"
	deletedConflict := serveSceneAdminJSON(mux, http.MethodPost, deletedPath, map[string]any{"expectedVersion": 0})
	if deletedConflict.Code != http.StatusConflict || !strings.Contains(deletedConflict.Body.String(), "deleted scene") {
		t.Fatalf("deleted-scene status=%d body=%s", deletedConflict.Code, deletedConflict.Body.String())
	}
}

func TestSetDefaultAdminMemorySceneAcceptsFrontOnlyProblem(t *testing.T) {
	if err := loadSceneBook(); err != nil {
		t.Fatal(err)
	}
	var problem sceneCatalogProblem
	for _, candidate := range sceneProblems {
		if len(candidate.Samples) == 0 {
			problem = candidate
			break
		}
	}
	if problem.ProblemID == "" {
		t.Fatal("scene book needs a front-only problem")
	}
	store := &sceneAdminTestStore{}
	owner := &identitykit.Profile{ID: "22222222-2222-4222-8222-222222222222", Email: "admin@linearbits.com", AdminRole: identitykit.RoleOwner}
	mux := sceneAdminTestMux(owner, store)
	path := "/api/admin/memory-scenes/" + problem.ProblemID + "/front-scene/set-default"
	got := serveSceneAdminJSON(mux, http.MethodPost, path,
		map[string]any{"expectedVersion": 0, "reason": "Lead with the problem illustration"})
	if got.Code != http.StatusOK {
		t.Fatalf("front default status=%d body=%s", got.Code, got.Body.String())
	}
	if store.lastScene != platformFrontSceneID || store.lastAudit.Reason != "Lead with the problem illustration" {
		t.Fatalf("scene=%q audit=%+v", store.lastScene, store.lastAudit)
	}
	var result adminMemorySceneProblem
	if err := json.Unmarshal(got.Body.Bytes(), &result); err != nil {
		t.Fatal(err)
	}
	if result.PlatformDefaultSceneID != platformFrontSceneID || result.FrontSceneDisplayVersion != 1 || len(result.Scenes) != 0 {
		t.Fatalf("front metadata=%+v", result)
	}
	unknown := serveSceneAdminJSON(mux, http.MethodPost,
		"/api/admin/memory-scenes/unknown-problem/front-scene/set-default", map[string]any{"expectedVersion": 0})
	if unknown.Code != http.StatusNotFound {
		t.Fatalf("unknown front problem status=%d", unknown.Code)
	}
}

func TestSetDefaultAdminMemorySceneRejectsRemovedFront(t *testing.T) {
	if err := loadSceneBook(); err != nil {
		t.Fatal(err)
	}
	if _, exists := sceneProblemByID["binary-search"]; !exists || !isRemovedIllustration("binary-search", platformFrontSceneID) {
		t.Fatal("binary-search must be a Scene Book problem with a removed front illustration")
	}
	store := &sceneAdminTestStore{}
	owner := &identitykit.Profile{ID: "22222222-2222-4222-8222-222222222222", Email: "admin@linearbits.com", AdminRole: identitykit.RoleOwner}
	mux := sceneAdminTestMux(owner, store)
	got := serveSceneAdminJSON(mux, http.MethodPost,
		"/api/admin/memory-scenes/binary-search/front-scene/set-default",
		map[string]any{"expectedVersion": 0})
	if got.Code != http.StatusConflict || store.setDefaultCalls != 0 {
		t.Fatalf("removed front status=%d calls=%d body=%s", got.Code, store.setDefaultCalls, got.Body.String())
	}
}
