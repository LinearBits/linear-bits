package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type sceneAdminTestStore struct {
	coachingTestStore
	retirements      []memorySceneRetirement
	overrides        []memorySceneOverride
	display          []memorySceneDisplayRow
	retireCalls      int
	restoreCalls     int
	createCalls      int
	updateCalls      int
	reorderErr       error
	reorderCalls     int
	setDefaultErr    error
	setDefaultCalls  int
	lastTopic        string
	lastProblem      string
	lastScene        string
	lastDisplayItems []memorySceneDisplayOrderItem
	lastAudit        memorySceneAuditContext
	lastPublished    bool
}

func (s *sceneAdminTestStore) ListMemorySceneState(
	context.Context,
) (memorySceneState, error) {
	return memorySceneState{
		Retirements: append([]memorySceneRetirement(nil), s.retirements...),
		Overrides:   append([]memorySceneOverride(nil), s.overrides...),
		Display:     append([]memorySceneDisplayRow(nil), s.display...),
	}, nil
}

func (s *sceneAdminTestStore) ListMemorySceneStateForTopic(
	ctx context.Context,
	topicID string,
) (memorySceneState, error) {
	state, err := s.ListMemorySceneState(ctx)
	if err != nil || topicID == "" {
		return state, err
	}
	filtered := memorySceneState{}
	for _, row := range state.Retirements {
		if row.TopicID == topicID {
			filtered.Retirements = append(filtered.Retirements, row)
		}
	}
	for _, row := range state.Overrides {
		if row.TopicID == topicID {
			filtered.Overrides = append(filtered.Overrides, row)
		}
	}
	for _, row := range state.Display {
		if row.TopicID == topicID {
			filtered.Display = append(filtered.Display, row)
		}
	}
	return filtered, nil
}

func sceneDisplayRowsExcludingProblem(rows []memorySceneDisplayRow, problemID string) []memorySceneDisplayRow {
	out := make([]memorySceneDisplayRow, 0, len(rows))
	for _, row := range rows {
		if row.ProblemID != problemID {
			out = append(out, row)
		}
	}
	return out
}

// ReorderMemorySceneDisplay is a fake of the real CAS/exhaustiveness-checked
// repository method: real coverage of that behavior lives in
// memory_scene_display_contract_test.go against Postgres. This fake exists
// only so sceneAdminTestStore keeps satisfying memorySceneStore, and records
// enough to assert the handler validated + called through correctly.
func (s *sceneAdminTestStore) ReorderMemorySceneDisplay(
	_ context.Context,
	topicID string,
	problemID string,
	items []memorySceneDisplayOrderItem,
	audit memorySceneAuditContext,
) error {
	s.reorderCalls++
	s.lastTopic, s.lastProblem = topicID, problemID
	s.lastDisplayItems = append([]memorySceneDisplayOrderItem(nil), items...)
	s.lastAudit = audit
	if s.reorderErr != nil {
		return s.reorderErr
	}
	rows := make([]memorySceneDisplayRow, 0, len(items))
	for i, item := range items {
		order := i * 10
		rows = append(rows, memorySceneDisplayRow{
			TopicID: topicID, ProblemID: problemID, SceneID: item.SceneID,
			SortOrder: &order, Version: item.ExpectedVersion + 1,
		})
	}
	s.display = append(sceneDisplayRowsExcludingProblem(s.display, problemID), rows...)
	return nil
}

// SaveDefaultMemoryScene is likewise a simplified fake; the atomic
// clear-then-set behavior is covered against Postgres in
// TestMemorySceneSetDefaultClearsPreviousDefaultAtomically.
func (s *sceneAdminTestStore) SaveDefaultMemoryScene(
	_ context.Context,
	topicID string,
	problemID string,
	sceneID string,
	expectedVersion int64,
	audit memorySceneAuditContext,
) error {
	s.setDefaultCalls++
	s.lastTopic, s.lastProblem, s.lastScene = topicID, problemID, sceneID
	s.lastAudit = audit
	if s.setDefaultErr != nil {
		return s.setDefaultErr
	}
	updated := make([]memorySceneDisplayRow, 0, len(s.display)+1)
	found := false
	for _, row := range s.display {
		if row.ProblemID == problemID {
			row.IsDefault = row.SceneID == sceneID
			if row.SceneID == sceneID {
				found = true
				row.Version = expectedVersion + 1
			}
		}
		updated = append(updated, row)
	}
	if !found {
		updated = append(updated, memorySceneDisplayRow{
			TopicID: topicID, ProblemID: problemID, SceneID: sceneID,
			IsDefault: true, Version: expectedVersion + 1,
		})
	}
	s.display = updated
	return nil
}

func (s *sceneAdminTestStore) ListMemorySceneRetirements(
	context.Context,
) ([]memorySceneRetirement, error) {
	return append([]memorySceneRetirement(nil), s.retirements...), nil
}

func (s *sceneAdminTestStore) RetireMemoryScene(
	_ context.Context,
	topicID string,
	problemID string,
	sceneID string,
	audit memorySceneAuditContext,
) (bool, error) {
	s.retireCalls++
	s.lastTopic, s.lastProblem, s.lastScene = topicID, problemID, sceneID
	s.lastAudit = audit
	return true, nil
}

func (s *sceneAdminTestStore) RestoreMemoryScene(
	_ context.Context,
	topicID string,
	problemID string,
	sceneID string,
	audit memorySceneAuditContext,
) (bool, error) {
	s.restoreCalls++
	s.lastTopic, s.lastProblem, s.lastScene = topicID, problemID, sceneID
	s.lastAudit = audit
	return true, nil
}

func (s *sceneAdminTestStore) CreateMemoryScene(
	_ context.Context,
	override memorySceneOverride,
	published bool,
	audit memorySceneAuditContext,
) (memorySceneOverride, error) {
	s.createCalls++
	s.lastAudit = audit
	s.lastPublished = published
	override.Version = 1
	s.overrides = append(s.overrides, override)
	if !published {
		s.retirements = append(s.retirements, memorySceneRetirement{
			TopicID: override.TopicID, ProblemID: override.ProblemID, SceneID: override.SceneID,
		})
	}
	return override, nil
}

func (s *sceneAdminTestStore) UpdateMemoryScene(
	_ context.Context,
	_ memorySceneOverride,
	after memorySceneOverride,
	expectedVersion int64,
	audit memorySceneAuditContext,
) (memorySceneOverride, error) {
	s.updateCalls++
	s.lastAudit = audit
	after.Version = expectedVersion + 1
	return after, nil
}

func sceneAdminTestHandlerMux(p *identitykit.Profile, store *sceneAdminTestStore) (*Handler, *http.ServeMux) {
	h := NewHandler(store, coachingTestAuth{profile: p})
	mux := http.NewServeMux()
	h.Register(mux)
	return h, mux
}

func sceneAdminTestMux(p *identitykit.Profile, store *sceneAdminTestStore) *http.ServeMux {
	_, mux := sceneAdminTestHandlerMux(p, store)
	return mux
}

func serveSceneAdmin(mux http.Handler, method, path string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, nil)
	req.Header.Set("User-Agent", "scene-admin-test")
	req.Header.Set("X-Request-ID", "scene-admin-request")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec
}

func serveSceneAdminJSON(
	mux http.Handler,
	method string,
	path string,
	body any,
) *httptest.ResponseRecorder {
	encoded, _ := json.Marshal(body)
	req := httptest.NewRequest(method, path, strings.NewReader(string(encoded)))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("User-Agent", "scene-admin-test")
	req.Header.Set("X-Request-ID", "scene-admin-request")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec
}

func testSceneBook(t *testing.T) *sceneBookCache {
	t.Helper()
	var book sceneBookCache
	if err := book.load(); err != nil {
		t.Fatal(err)
	}
	return &book
}

func firstSceneProblemWithSamples() sceneCatalogProblem {
	var book sceneBookCache
	if err := book.load(); err != nil {
		panic(err)
	}
	for _, problem := range book.problems {
		if len(problem.Samples) > 0 {
			return problem
		}
	}
	panic("Scene Book has no remaining samples")
}

func TestAdminMemorySceneViewGrantListsWithoutAllowingWrites(t *testing.T) {
	_ = testSceneBook(t)
	store := &sceneAdminTestStore{}
	viewer := &identitykit.Profile{
		ID:           "11111111-1111-4111-8111-111111111111",
		AdminRole:    identitykit.RoleAdmin,
		AdminModules: map[string]string{identitykit.ModuleContent: identitykit.GrantView},
	}
	mux := sceneAdminTestMux(viewer, store)
	if got := serveSceneAdmin(mux, http.MethodGet, "/api/admin/memory-scenes"); got.Code != http.StatusOK {
		t.Fatalf("viewer list status=%d body=%s", got.Code, got.Body.String())
	}
	problemID := firstSceneProblemWithSamples().ProblemID
	if got := serveSceneAdminJSON(mux, http.MethodPost, "/api/admin/memory-scenes/"+problemID, map[string]any{}); got.Code != http.StatusForbidden || store.createCalls != 0 {
		t.Fatalf("viewer create status=%d calls=%d", got.Code, store.createCalls)
	}
	if got := serveSceneAdmin(mux, http.MethodPut, "/api/admin/memory-scenes/"+problemID+"/order"); got.Code != http.StatusForbidden || store.reorderCalls != 0 {
		t.Fatalf("viewer reorder status=%d calls=%d", got.Code, store.reorderCalls)
	}

	viewer.AdminModules = nil
	if got := serveSceneAdmin(mux, http.MethodGet, "/api/admin/memory-scenes"); got.Code != http.StatusForbidden {
		t.Fatalf("ungranted list status=%d", got.Code)
	}
}

func TestAdminMemorySceneListIncludesRetirementsAndLearnerPayloadFiltersThem(t *testing.T) {
	book := testSceneBook(t)
	problem := firstSceneProblemWithSamples()
	retiredSample := problem.Samples[0]
	deletedAt := time.Date(2026, 8, 16, 12, 0, 0, 0, time.UTC)
	deletedBy := "admin@example.com"
	store := &sceneAdminTestStore{retirements: []memorySceneRetirement{{
		TopicID: problem.TopicID, ProblemID: problem.ProblemID, SceneID: retiredSample.ID,
		DeletedAt: deletedAt, DeletedByEmail: &deletedBy,
	}}}

	editorMux := sceneAdminTestMux(&identitykit.Profile{
		ID: "11111111-1111-4111-8111-111111111111", Email: "editor@example.com",
		AdminRole: "editor",
	}, store)
	list := serveSceneAdmin(editorMux, http.MethodGet, "/api/admin/memory-scenes")
	if list.Code != http.StatusOK {
		t.Fatalf("list status=%d body=%s", list.Code, list.Body.String())
	}
	if got := list.Header().Get("Cache-Control"); got != "private, no-store" {
		t.Fatalf("Cache-Control=%q", got)
	}
	var listed struct {
		Problems []adminMemorySceneProblem `json:"problems"`
		Totals   struct {
			Problems int `json:"problems"`
			Active   int `json:"active"`
			Deleted  int `json:"deleted"`
		} `json:"totals"`
	}
	if err := json.Unmarshal(list.Body.Bytes(), &listed); err != nil {
		t.Fatal(err)
	}
	if listed.Totals.Problems != len(book.problems) || listed.Totals.Deleted != 1 {
		t.Fatalf("totals=%+v problems=%d", listed.Totals, len(book.problems))
	}
	var found *adminMemorySceneProblem
	for i := range listed.Problems {
		if listed.Problems[i].ProblemID == problem.ProblemID {
			found = &listed.Problems[i]
			break
		}
	}
	if found == nil || found.ActiveCount != len(problem.Samples)-1 {
		t.Fatalf("problem row=%+v", found)
	}
	if found.Scenes[0].Published || found.Scenes[0].DeletedBy == nil ||
		*found.Scenes[0].DeletedBy != deletedBy {
		t.Fatalf("deleted scene=%+v", found.Scenes[0])
	}

	adminMux := sceneAdminTestMux(&identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", Email: "admin@example.com",
		IsAdmin: true, AdminRole: "owner",
	}, store)
	learner := serveSceneAdmin(adminMux, http.MethodGet, "/api/learn/scenes/"+problem.TopicID)
	if learner.Code != http.StatusOK {
		t.Fatalf("learner status=%d body=%s", learner.Code, learner.Body.String())
	}
	var topic struct {
		Entries []json.RawMessage `json:"entries"`
	}
	if err := json.Unmarshal(learner.Body.Bytes(), &topic); err != nil {
		t.Fatal(err)
	}
	for _, raw := range topic.Entries {
		var entry sceneEntryMetadata
		if err := json.Unmarshal(raw, &entry); err != nil {
			t.Fatal(err)
		}
		if entry.Problem.ID != problem.ProblemID {
			continue
		}
		if len(entry.Samples) != len(problem.Samples)-1 {
			t.Fatalf("learner samples=%d want=%d", len(entry.Samples), len(problem.Samples)-1)
		}
		for _, sample := range entry.Samples {
			if sample.ID == retiredSample.ID {
				t.Fatalf("retired sample %q leaked to learner payload", sample.ID)
			}
		}
		return
	}
	t.Fatalf("problem %q missing from learner payload", problem.ProblemID)
}

func TestMemorySceneMutationsRequireFullAdminAndPreserveAuditContext(t *testing.T) {
	_ = testSceneBook(t)
	problem := firstSceneProblemWithSamples()
	sceneID := problem.Samples[0].ID
	path := "/api/admin/memory-scenes/" + problem.ProblemID + "/" + sceneID
	store := &sceneAdminTestStore{}

	editorMux := sceneAdminTestMux(&identitykit.Profile{
		ID: "11111111-1111-4111-8111-111111111111", AdminRole: "editor",
	}, store)
	denied := serveSceneAdmin(editorMux, http.MethodPost, path+"/unpublish")
	if denied.Code != http.StatusForbidden || store.retireCalls != 0 {
		t.Fatalf("editor unpublish status=%d calls=%d", denied.Code, store.retireCalls)
	}

	admin := &identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", Email: "admin@example.com",
		IsAdmin: true, AdminRole: "owner",
	}
	adminMux := sceneAdminTestMux(admin, store)
	unpublished := serveSceneAdmin(adminMux, http.MethodPost, path+"/unpublish")
	if unpublished.Code != http.StatusOK || !strings.Contains(unpublished.Body.String(), `"ok":true`) {
		t.Fatalf("unpublish status=%d body=%s", unpublished.Code, unpublished.Body.String())
	}
	if store.retireCalls != 1 || store.lastProblem != problem.ProblemID || store.lastScene != sceneID {
		t.Fatalf("retire calls=%d problem=%q scene=%q", store.retireCalls, store.lastProblem, store.lastScene)
	}
	if store.lastAudit.ActorEmail != admin.Email || store.lastAudit.ActorRole != "owner" ||
		store.lastAudit.UserAgent != "scene-admin-test" ||
		store.lastAudit.RequestID != "scene-admin-request" {
		t.Fatalf("audit context=%+v", store.lastAudit)
	}

	published := serveSceneAdmin(adminMux, http.MethodPost, path+"/publish")
	if published.Code != http.StatusOK || store.restoreCalls != 1 {
		t.Fatalf("publish status=%d calls=%d body=%s", published.Code, store.restoreCalls, published.Body.String())
	}
}

func TestActiveSceneEntriesPreservesAProblemWithNoActiveIllustrations(t *testing.T) {
	raw := json.RawMessage(`{"problem":{"id":"p"},"samples":[{"id":"s"}]}`)
	entries, err := activeSceneEntries([]json.RawMessage{raw}, memorySceneState{
		Retirements: []memorySceneRetirement{{ProblemID: "p", SceneID: "s"}},
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(entries) != 1 {
		t.Fatalf("entries=%s, want the problem notes preserved", entries)
	}
	var entry sceneEntryMetadata
	if err := json.Unmarshal(entries[0], &entry); err != nil {
		t.Fatal(err)
	}
	if entry.Problem.ID != "p" || len(entry.Samples) != 0 {
		t.Fatalf("entry=%+v", entry)
	}
}

func TestActiveSceneEntriesKeepsUnselectedSampleButRejectsSelectedOverride(t *testing.T) {
	raw := json.RawMessage(`{"problem":{"id":"two-sum-sorted"},"samples":[{"id":"pointer-penguins"},{"id":"kept-sample"}]}`)
	artSrc := "/catalog/learn-scenes/admin-image.webp"
	entries, err := activeSceneEntries([]json.RawMessage{raw}, memorySceneState{
		Overrides: []memorySceneOverride{{
			ProblemID: "two-sum-sorted", SceneID: "pointer-penguins",
			Source: memorySceneSourceCreated, Title: "Removed", Trigger: "Removed",
			Story: "A selected illustration is reintroduced.", ArtSrc: &artSrc,
		}},
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(entries) != 1 {
		t.Fatalf("entries=%d, want one problem with its unselected sample", len(entries))
	}
	var entry sceneEntryMetadata
	if err := json.Unmarshal(entries[0], &entry); err != nil {
		t.Fatal(err)
	}
	if len(entry.Samples) != 1 || entry.Samples[0].ID != "kept-sample" {
		t.Fatalf("samples=%+v", entry.Samples)
	}
}

func TestActiveSceneEntriesKeepsUnselectedSampleButRejectsSelectedFrontOverride(t *testing.T) {
	if len(removedIllustrationKeys) != 367 ||
		!isRemovedIllustration("imp-0-01-bfs-shortest-reach", "front-scene") ||
		isRemovedIllustration("two-sum-sorted", "front-scene") {
		t.Fatal("illustration guard must cover the original selections and reviewed mismatches")
	}
	raw := json.RawMessage(`{"problem":{"id":"binary-search"},"samples":[{"id":"kept-sample"}]}`)
	artSrc := "/catalog/learn-scenes/admin-image.webp"
	entries, err := activeSceneEntries([]json.RawMessage{raw}, memorySceneState{
		Overrides: []memorySceneOverride{{
			ProblemID: "binary-search", SceneID: "front-scene",
			Source: memorySceneSourceCreated, Title: "Removed", Trigger: "Removed",
			Story: "A selected front illustration is reintroduced.", ArtSrc: &artSrc,
		}},
	})
	if err != nil {
		t.Fatal(err)
	}
	var entry sceneEntryMetadata
	if len(entries) != 1 || json.Unmarshal(entries[0], &entry) != nil {
		t.Fatalf("entries=%s", entries)
	}
	if len(entry.Samples) != 1 || entry.Samples[0].ID != "kept-sample" {
		t.Fatalf("samples=%+v", entry.Samples)
	}
}

func TestRemovedFrontDefaultIsNotReportedToLearnersOrAdmins(t *testing.T) {
	book := testSceneBook(t)
	problem, ok := book.problemByID["binary-search"]
	if !ok || !isRemovedIllustration(problem.ProblemID, platformFrontSceneID) {
		t.Fatal("binary-search must have a removed front illustration")
	}
	state := memorySceneState{Display: []memorySceneDisplayRow{{
		TopicID: problem.TopicID, ProblemID: problem.ProblemID,
		SceneID: platformFrontSceneID, IsDefault: true, Version: 1,
	}}}
	adminProblems, _, _ := adminMemorySceneProblems(book, state)
	found := false
	for _, row := range adminProblems {
		if row.ProblemID != problem.ProblemID {
			continue
		}
		found = true
		if row.PlatformDefaultSceneID != "" {
			t.Fatalf("admin default=%q, want none", row.PlatformDefaultSceneID)
		}
	}
	if !found {
		t.Fatal("binary-search missing from admin catalog")
	}

	raw := json.RawMessage(`{"problem":{"id":"binary-search"},"samples":[]}`)
	entries, err := activeSceneEntries([]json.RawMessage{raw}, state)
	if err != nil {
		t.Fatal(err)
	}
	var public map[string]json.RawMessage
	if len(entries) != 1 || json.Unmarshal(entries[0], &public) != nil {
		t.Fatalf("public entries=%s", entries)
	}
	if _, present := public["platformDefaultSceneId"]; present {
		t.Fatalf("removed front remains public default: %s", entries[0])
	}
}

func TestAdminMemorySceneCreateAndEditValidateAssetsAndPermissions(t *testing.T) {
	_ = testSceneBook(t)
	problem := firstSceneProblemWithSamples()
	if len(problem.Samples[0].MotifIDs) == 0 {
		t.Fatal("scene fixture needs a motif")
	}
	asset := adminMemorySceneAsset{Src: "/catalog/learn-scenes/admin-test.webp", Label: "Admin test"}
	store := &sceneAdminTestStore{}
	body := map[string]any{
		"id": "admin-cafe", "title": "Admin Café", "trigger": "Look before storing",
		"story":  "The clerk checks the partner shelf before filing the current card.",
		"artSrc": asset.Src, "motifIds": []string{problem.Samples[0].MotifIDs[0]},
		"reason": "Add a clearer production association",
	}
	editorHandler, editorMux := sceneAdminTestHandlerMux(&identitykit.Profile{
		ID: "11111111-1111-4111-8111-111111111111", Email: "editor@example.com",
		AdminRole: "editor",
	}, store)
	_ = editorHandler.sceneBook.load()
	editorHandler.sceneBook.assets = []adminMemorySceneAsset{asset}
	editorHandler.sceneBook.assetBySrc = map[string]adminMemorySceneAsset{asset.Src: asset}
	denied := serveSceneAdminJSON(
		editorMux, http.MethodPost, "/api/admin/memory-scenes/"+problem.ProblemID, body,
	)
	if denied.Code != http.StatusForbidden || store.createCalls != 0 {
		t.Fatalf("editor create status=%d calls=%d", denied.Code, store.createCalls)
	}

	adminHandler, adminMux := sceneAdminTestHandlerMux(&identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", Email: "admin@example.com",
		IsAdmin: true, AdminRole: "owner",
	}, store)
	_ = adminHandler.sceneBook.load()
	adminHandler.sceneBook.assets = []adminMemorySceneAsset{asset}
	adminHandler.sceneBook.assetBySrc = map[string]adminMemorySceneAsset{asset.Src: asset}
	created := serveSceneAdminJSON(
		adminMux, http.MethodPost, "/api/admin/memory-scenes/"+problem.ProblemID, body,
	)
	if created.Code != http.StatusCreated || store.createCalls != 1 ||
		store.lastAudit.Reason != "Add a clearer production association" {
		t.Fatalf("create status=%d calls=%d audit=%+v body=%s",
			created.Code, store.createCalls, store.lastAudit, created.Body.String())
	}

	patch := map[string]any{
		"expectedVersion": 0, "title": "Sharper Café", "trigger": "Need then look",
		"story":  "The clerk names the missing partner, checks the shelf, and stores only on a miss.",
		"artSrc": asset.Src, "motifIds": problem.Samples[0].MotifIDs,
		"reason": "Clarify the learner story",
	}
	edited := serveSceneAdminJSON(
		editorMux, http.MethodPatch,
		"/api/admin/memory-scenes/"+problem.ProblemID+"/"+problem.Samples[0].ID,
		patch,
	)
	if edited.Code != http.StatusOK || store.updateCalls != 1 ||
		store.lastAudit.ActorEmail != "editor@example.com" {
		t.Fatalf("edit status=%d calls=%d audit=%+v body=%s",
			edited.Code, store.updateCalls, store.lastAudit, edited.Body.String())
	}

	body["id"] = "bad-asset"
	body["artSrc"] = "https://untrusted.example/missing.webp"
	invalid := serveSceneAdminJSON(
		adminMux, http.MethodPost, "/api/admin/memory-scenes/"+problem.ProblemID, body,
	)
	if invalid.Code != http.StatusBadRequest || store.createCalls != 1 {
		t.Fatalf("invalid asset status=%d calls=%d body=%s",
			invalid.Code, store.createCalls, invalid.Body.String())
	}
}

func TestActiveSceneEntriesMergesOverridesAndAdminCreatedScenes(t *testing.T) {
	raw := json.RawMessage(`{
  "problem":{"id":"p"},
  "samples":[{"id":"base","title":"Base","trigger":"Old","story":"Old story long enough","art":{"kind":"drawn","spec":{"archetype":"rail"}},"motifIds":["m"]}]
}`)
	asset := "https://assets.example/scene.webp"
	entries, err := activeSceneEntries([]json.RawMessage{raw}, memorySceneState{
		Overrides: []memorySceneOverride{
			{ProblemID: "p", SceneID: "base", Source: memorySceneSourceOverride,
				Title: "Edited", Trigger: "New", Story: "Updated story", MotifIDs: []string{"m"}},
			{ProblemID: "p", SceneID: "created", Source: memorySceneSourceCreated,
				Title: "Created", Trigger: "Recall", Story: "Created story", ArtSrc: &asset,
				MotifIDs: []string{"m"}},
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	var entry struct {
		Samples []sceneSampleMetadata `json:"samples"`
	}
	if err := json.Unmarshal(entries[0], &entry); err != nil {
		t.Fatal(err)
	}
	if len(entry.Samples) != 2 || entry.Samples[0].Title != "Edited" ||
		entry.Samples[1].ID != "created" || entry.Samples[1].Art.Src != asset {
		t.Fatalf("merged samples=%+v", entry.Samples)
	}
}

func TestTransitionAdminMemorySceneAllows500UTF8RunesAndRejectsUnknownProblem(t *testing.T) {
	_ = testSceneBook(t)
	sceneAssets := firstSceneProblemWithSamples()
	store := &sceneAdminTestStore{}
	mux := sceneAdminTestMux(&identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", Email: "admin@example.com",
		IsAdmin: true, AdminRole: "owner",
	}, store)

	// 500 two-byte runes (1000 bytes) must be accepted by rune-length validation.
	reason500 := strings.Repeat("é", 500)
	rec := serveSceneAdminJSON(
		mux,
		http.MethodPost,
		"/api/admin/memory-scenes/"+sceneAssets.ProblemID+"/missing-scene/unpublish",
		map[string]any{"reason": reason500},
	)
	if rec.Code == http.StatusBadRequest {
		t.Fatalf("500 UTF-8 runes rejected with 400: %s", rec.Body.String())
	}

	unknown := serveSceneAdminJSON(
		mux,
		http.MethodPatch,
		"/api/admin/memory-scenes/no-such-problem-xyz/scene-1",
		map[string]any{"expectedVersion": 0},
	)
	if unknown.Code != http.StatusNotFound {
		t.Fatalf("unknown problem status = %d, want 404: %s", unknown.Code, unknown.Body.String())
	}
}
