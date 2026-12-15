package learning

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type memoryScenePreferenceTestStore struct {
	coachingTestStore
	owner     string
	lastLimit int
	prefs     map[string]MemoryScenePreferenceDTO
}

func (s *memoryScenePreferenceTestStore) key(problemID, sceneID string) string {
	return problemID + ":" + sceneID
}

func (s *memoryScenePreferenceTestStore) ListMemoryScenePreferences(
	_ context.Context,
	ownerID string,
	limit int,
) ([]MemoryScenePreferenceDTO, error) {
	s.owner = ownerID
	s.lastLimit = limit
	out := make([]MemoryScenePreferenceDTO, 0, len(s.prefs))
	for _, pref := range s.prefs {
		out = append(out, pref)
	}
	return out, nil
}

func (s *memoryScenePreferenceTestStore) UpsertMemoryScenePreferences(
	_ context.Context,
	ownerID string,
	prefs []MemoryScenePreferenceDTO,
) ([]MemoryScenePreferenceDTO, error) {
	s.owner = ownerID
	if s.prefs == nil {
		s.prefs = make(map[string]MemoryScenePreferenceDTO)
	}
	// Resolve at most one winning pin per problem across the batch before
	// mutating s.prefs, matching the SQL CTE's candidate_pins/winning_pins.
	winningPinByProblem := make(map[string]int)
	for i, incoming := range prefs {
		k := s.key(incoming.ProblemID, incoming.SceneID)
		current, exists := s.prefs[k]
		applies := !exists || !incoming.UpdatedAt.Before(current.UpdatedAt)
		if !applies || !incoming.IsDefault {
			continue
		}
		newerDefaultExists := false
		for _, existing := range s.prefs {
			if existing.ProblemID == incoming.ProblemID &&
				existing.SceneID != incoming.SceneID &&
				existing.IsDefault &&
				existing.UpdatedAt.After(incoming.UpdatedAt) {
				newerDefaultExists = true
				break
			}
		}
		if newerDefaultExists {
			continue
		}
		if prevIdx, ok := winningPinByProblem[incoming.ProblemID]; !ok || !incoming.UpdatedAt.Before(prefs[prevIdx].UpdatedAt) {
			winningPinByProblem[incoming.ProblemID] = i
		}
	}
	for pid, winIdx := range winningPinByProblem {
		win := prefs[winIdx]
		for otherKey, existing := range s.prefs {
			if existing.ProblemID == pid &&
				existing.SceneID != win.SceneID &&
				existing.IsDefault {
				existing.IsDefault = false
				if win.UpdatedAt.After(existing.UpdatedAt) {
					existing.UpdatedAt = win.UpdatedAt
				}
				s.prefs[otherKey] = existing
			}
		}
	}
	out := make([]MemoryScenePreferenceDTO, 0, len(prefs))
	for i, incoming := range prefs {
		k := s.key(incoming.ProblemID, incoming.SceneID)
		current, exists := s.prefs[k]
		applies := !exists || !incoming.UpdatedAt.Before(current.UpdatedAt)
		if !applies {
			out = append(out, current)
			continue
		}
		winIdx, hasWin := winningPinByProblem[incoming.ProblemID]
		incoming.IsDefault = hasWin && winIdx == i
		s.prefs[k] = incoming
		out = append(out, s.prefs[k])
	}
	return out, nil
}

func newMemoryScenePreferenceTestMux(
	store *memoryScenePreferenceTestStore,
	anonymous bool,
) http.Handler {
	h := NewHandler(store, coachingTestAuth{
		profile: &identitykit.Profile{
			ID:          "11111111-1111-4111-8111-111111111111",
			IsAnonymous: anonymous,
		},
	})
	h.SetFeatureGate(featureflags.StaticGate{featureflags.Scenes: true})
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

func TestMemoryScenePreferencesRoundTripAndSingleDefault(t *testing.T) {
	store := &memoryScenePreferenceTestStore{}
	mux := newMemoryScenePreferenceTestMux(store, false)

	putBody := `{
		"preferences": [
			{
				"problemId": "subsets",
				"sceneId": "subsets-three-doors",
				"reaction": "locks-in",
				"isDefault": true,
				"updatedAt": "2026-01-01T00:00:01Z"
			},
			{
				"problemId": "subsets",
				"sceneId": "subsets-eight-landings",
				"reaction": "over-the-top",
				"isDefault": true,
				"updatedAt": "2026-01-01T00:00:05Z"
			},
			{
				"problemId": "subsets",
				"sceneId": "bad-reaction-row",
				"reaction": "not-valid",
				"isDefault": false,
				"updatedAt": "2026-01-01T00:00:05Z"
			}
		]
	}`
	putReq := httptest.NewRequest(
		http.MethodPut,
		"/api/memory-scene-preferences",
		strings.NewReader(putBody),
	)
	putReq.Header.Set("Content-Type", "application/json")
	putRec := httptest.NewRecorder()
	mux.ServeHTTP(putRec, putReq)
	if putRec.Code != http.StatusOK {
		t.Fatalf("PUT status=%d body=%s", putRec.Code, putRec.Body.String())
	}

	var putRes struct {
		Preferences []MemoryScenePreferenceDTO `json:"preferences"`
		Rejected    []map[string]string        `json:"rejected"`
	}
	if err := json.Unmarshal(putRec.Body.Bytes(), &putRes); err != nil {
		t.Fatal(err)
	}
	if len(putRes.Preferences) != 2 {
		t.Fatalf("saved preferences=%d, want 2", len(putRes.Preferences))
	}
	if len(putRes.Rejected) != 1 {
		t.Fatalf("rejected=%v, want 1 invalid reaction row", putRes.Rejected)
	}

	getReq := httptest.NewRequest(http.MethodGet, "/api/memory-scene-preferences", nil)
	getRec := httptest.NewRecorder()
	mux.ServeHTTP(getRec, getReq)
	if getRec.Code != http.StatusOK {
		t.Fatalf("GET status=%d body=%s", getRec.Code, getRec.Body.String())
	}
	if store.lastLimit != maxMemoryScenePreferencesPush {
		t.Fatalf("GET omitted limit = %d, want full push cap %d", store.lastLimit, maxMemoryScenePreferencesPush)
	}

	var getRes struct {
		Preferences []MemoryScenePreferenceDTO `json:"preferences"`
	}
	if err := json.Unmarshal(getRec.Body.Bytes(), &getRes); err != nil {
		t.Fatal(err)
	}
	defaults := 0
	for _, pref := range getRes.Preferences {
		if pref.IsDefault {
			defaults++
			if pref.SceneID != "subsets-eight-landings" {
				t.Fatalf("default scene=%q, want subsets-eight-landings", pref.SceneID)
			}
		}
	}
	if defaults != 1 {
		t.Fatalf("default count=%d, want 1", defaults)
	}
}

func TestMemoryScenePreferencesStalePinDoesNotClearExistingDefault(t *testing.T) {
	store := &memoryScenePreferenceTestStore{}
	mux := newMemoryScenePreferenceTestMux(store, false)

	// Scene A is pinned at t=100; Scene B has a newer non-default reaction at t=500.
	seedBody := `{
		"preferences": [
			{
				"problemId": "subsets",
				"sceneId": "scene-a",
				"reaction": "locks-in",
				"isDefault": true,
				"updatedAt": "2026-01-01T00:01:40Z"
			},
			{
				"problemId": "subsets",
				"sceneId": "scene-b",
				"reaction": "over-the-top",
				"isDefault": false,
				"updatedAt": "2026-01-01T00:08:20Z"
			}
		]
	}`
	seedReq := httptest.NewRequest(http.MethodPut, "/api/memory-scene-preferences", strings.NewReader(seedBody))
	seedRec := httptest.NewRecorder()
	mux.ServeHTTP(seedRec, seedReq)
	if seedRec.Code != http.StatusOK {
		t.Fatalf("seed PUT status=%d body=%s", seedRec.Code, seedRec.Body.String())
	}

	// Delayed replay pins Scene B at t=200 (older than Scene B's stored t=500).
	staleBody := `{
		"preferences": [
			{
				"problemId": "subsets",
				"sceneId": "scene-b",
				"reaction": "locks-in",
				"isDefault": true,
				"updatedAt": "2026-01-01T00:03:20Z"
			}
		]
	}`
	staleReq := httptest.NewRequest(http.MethodPut, "/api/memory-scene-preferences", strings.NewReader(staleBody))
	staleRec := httptest.NewRecorder()
	mux.ServeHTTP(staleRec, staleReq)
	if staleRec.Code != http.StatusOK {
		t.Fatalf("stale PUT status=%d body=%s", staleRec.Code, staleRec.Body.String())
	}

	getReq := httptest.NewRequest(http.MethodGet, "/api/memory-scene-preferences", nil)
	getRec := httptest.NewRecorder()
	mux.ServeHTTP(getRec, getReq)
	var getRes struct {
		Preferences []MemoryScenePreferenceDTO `json:"preferences"`
	}
	if err := json.Unmarshal(getRec.Body.Bytes(), &getRes); err != nil {
		t.Fatal(err)
	}
	byScene := map[string]MemoryScenePreferenceDTO{}
	for _, p := range getRes.Preferences {
		byScene[p.SceneID] = p
	}
	if !byScene["scene-a"].IsDefault {
		t.Fatalf("scene-a IsDefault=false after stale pin on scene-b; want true (%+v)", byScene)
	}
	if byScene["scene-b"].IsDefault || byScene["scene-b"].Reaction != "over-the-top" {
		t.Fatalf("scene-b mutated by stale pin: %+v", byScene["scene-b"])
	}
}

func TestMemoryScenePreferencesEmptyPushUnknownFieldsAndGuests(t *testing.T) {
	store := &memoryScenePreferenceTestStore{}
	mux := newMemoryScenePreferenceTestMux(store, false)
	now := time.Now().UTC().Format(time.RFC3339)

	// Empty push is a no-op.
	emptyReq := httptest.NewRequest(http.MethodPut, "/api/memory-scene-preferences", strings.NewReader(`{"preferences":[]}`))
	emptyRec := httptest.NewRecorder()
	mux.ServeHTTP(emptyRec, emptyReq)
	if emptyRec.Code != http.StatusOK {
		t.Fatalf("empty PUT status=%d body=%s", emptyRec.Code, emptyRec.Body.String())
	}
	if len(store.prefs) != 0 {
		t.Fatalf("store wrote %d rows for empty push", len(store.prefs))
	}

	// Unknown JSON fields are rejected.
	unknownReq := httptest.NewRequest(
		http.MethodPut,
		"/api/memory-scene-preferences",
		strings.NewReader(`{"preferences":[{"problemId":"subsets","sceneId":"scene-a","reaction":"locks-in","isDefault":false,"updatedAt":"`+now+`","extra":1}]}`),
	)
	unknownRec := httptest.NewRecorder()
	mux.ServeHTTP(unknownRec, unknownReq)
	if unknownRec.Code != http.StatusBadRequest {
		t.Fatalf("unknown field PUT status=%d, want 400", unknownRec.Code)
	}

	// Guests / anonymous callers are rejected with 401.
	guestMux := newMemoryScenePreferenceTestMux(&memoryScenePreferenceTestStore{}, true)
	guestGet := httptest.NewRequest(http.MethodGet, "/api/memory-scene-preferences", nil)
	guestGetRec := httptest.NewRecorder()
	guestMux.ServeHTTP(guestGetRec, guestGet)
	if guestGetRec.Code != http.StatusUnauthorized {
		t.Fatalf("guest GET status=%d, want 401", guestGetRec.Code)
	}
	guestPut := httptest.NewRequest(
		http.MethodPut,
		"/api/memory-scene-preferences",
		strings.NewReader(`{"preferences":[{"problemId":"subsets","sceneId":"scene-a","reaction":"locks-in","isDefault":false,"updatedAt":"`+now+`"}]}`),
	)
	guestPutRec := httptest.NewRecorder()
	guestMux.ServeHTTP(guestPutRec, guestPut)
	if guestPutRec.Code != http.StatusUnauthorized {
		t.Fatalf("guest PUT status=%d, want 401", guestPutRec.Code)
	}
}

func TestActiveSceneEntriesSortsByCommunityReactionScore(t *testing.T) {
	entries := []json.RawMessage{
		rawSceneEntry("demo-problem", "scene-a", "scene-b", "scene-c"),
	}
	state := memorySceneState{
		Reactions: map[string]map[string]memorySceneReactionSummary{
			"demo-problem": {
				"scene-a": {Score: -1, Counts: map[string]int{SceneReactionOverTheTop: 1}},
				"scene-b": {Score: 6, Counts: map[string]int{SceneReactionLocksIn: 3}},
				"scene-c": {Score: 2, Counts: map[string]int{SceneReactionLocksIn: 1}},
			},
		},
	}
	got, err := activeSceneEntries(entries, state)
	if err != nil {
		t.Fatal(err)
	}
	ids := sceneIDsOf(t, got, "demo-problem")
	want := []string{"scene-b", "scene-c", "scene-a"}
	for i := range want {
		if ids[i] != want[i] {
			t.Fatalf("reaction-sorted scenes = %v, want %v", ids, want)
		}
	}

	// Verify reactionScore and reactionCounts are serialized onto the samples.
	var decoded struct {
		Samples []struct {
			ID             string         `json:"id"`
			ReactionScore  int            `json:"reactionScore"`
			ReactionCounts map[string]int `json:"reactionCounts"`
		} `json:"samples"`
	}
	if err := json.Unmarshal(got[0], &decoded); err != nil {
		t.Fatal(err)
	}
	if decoded.Samples[0].ID != "scene-b" || decoded.Samples[0].ReactionScore != 6 {
		t.Fatalf("first sample = %+v, want scene-b with reactionScore=6", decoded.Samples[0])
	}
	if decoded.Samples[0].ReactionCounts[SceneReactionLocksIn] != 3 {
		t.Fatalf("reactionCounts = %+v", decoded.Samples[0].ReactionCounts)
	}
}

func TestMemoryScenePreferencesRepositoryPostgresLWWAndSingleDefault(t *testing.T) {
	pool := memoryRoomTestPool(t)
	ctx := context.Background()
	owner := memoryRoomTestOwner(t, pool, "Memory scene preferences LWW test")
	repo := NewRepository(database.NewDB(pool))

	t100 := time.Date(2026, 1, 1, 0, 1, 40, 0, time.UTC)
	t200 := time.Date(2026, 1, 1, 0, 3, 20, 0, time.UTC)
	t500 := time.Date(2026, 1, 1, 0, 8, 20, 0, time.UTC)

	// 1. Seed scene-a as default at t=100 and scene-b as non-default at t=500.
	if _, err := repo.UpsertMemoryScenePreferences(ctx, owner, []MemoryScenePreferenceDTO{
		{ProblemID: "subsets", SceneID: "scene-a", Reaction: SceneReactionLocksIn, IsDefault: true, UpdatedAt: t100},
		{ProblemID: "subsets", SceneID: "scene-b", Reaction: SceneReactionOverTheTop, IsDefault: false, UpdatedAt: t500},
	}); err != nil {
		t.Fatal(err)
	}

	// 2. Stale pin on scene-b at t=200 (< t=500) must NOT apply and must NOT clear scene-a's default.
	staleOut, err := repo.UpsertMemoryScenePreferences(ctx, owner, []MemoryScenePreferenceDTO{
		{ProblemID: "subsets", SceneID: "scene-b", Reaction: SceneReactionLocksIn, IsDefault: true, UpdatedAt: t200},
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(staleOut) != 1 || staleOut[0].IsDefault || staleOut[0].Reaction != SceneReactionOverTheTop {
		t.Fatalf("stale pin returned %+v, want scene-b unchanged", staleOut)
	}

	listed, err := repo.ListMemoryScenePreferences(ctx, owner, 100)
	if err != nil {
		t.Fatal(err)
	}
	byScene := map[string]MemoryScenePreferenceDTO{}
	for _, row := range listed {
		byScene[row.SceneID] = row
	}
	if !byScene["scene-a"].IsDefault {
		t.Fatalf("scene-a lost default after stale pin on scene-b: %+v", byScene)
	}
	if byScene["scene-b"].IsDefault {
		t.Fatalf("scene-b became default from stale pin: %+v", byScene["scene-b"])
	}

	// 3. A newer pin on scene-c at t=200 (> scene-a's t=100) moves the default to scene-c
	// and bumps scene-a's updated_at to t=200 so a replay of scene-a@t=100 cannot re-pin it.
	if _, err := repo.UpsertMemoryScenePreferences(ctx, owner, []MemoryScenePreferenceDTO{
		{ProblemID: "subsets", SceneID: "scene-c", Reaction: SceneReactionLocksIn, IsDefault: true, UpdatedAt: t200},
	}); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.UpsertMemoryScenePreferences(ctx, owner, []MemoryScenePreferenceDTO{
		{ProblemID: "subsets", SceneID: "scene-a", Reaction: SceneReactionLocksIn, IsDefault: true, UpdatedAt: t100},
	}); err != nil {
		t.Fatal(err)
	}

	// 4. Both the old default (scene-c, now unpinned or older in the same batch) and
	// a new default (scene-d at t=500) arriving in the same batch must transition cleanly.
	if _, err := repo.UpsertMemoryScenePreferences(ctx, owner, []MemoryScenePreferenceDTO{
		{ProblemID: "subsets", SceneID: "scene-c", Reaction: SceneReactionHardToPicture, IsDefault: false, UpdatedAt: t500},
		{ProblemID: "subsets", SceneID: "scene-d", Reaction: SceneReactionLocksIn, IsDefault: true, UpdatedAt: t500},
	}); err != nil {
		t.Fatal(err)
	}
	// 5. A new scene claiming default at an older timestamp than the current default (t=200 < t=500)
	// inserts its reaction row with is_default=false and leaves scene-d as default.
	if _, err := repo.UpsertMemoryScenePreferences(ctx, owner, []MemoryScenePreferenceDTO{
		{ProblemID: "subsets", SceneID: "scene-e", Reaction: SceneReactionLocksIn, IsDefault: true, UpdatedAt: t200},
	}); err != nil {
		t.Fatal(err)
	}

	listed, err = repo.ListMemoryScenePreferences(ctx, owner, 100)
	if err != nil {
		t.Fatal(err)
	}
	byScene = map[string]MemoryScenePreferenceDTO{}
	for _, row := range listed {
		byScene[row.SceneID] = row
	}
	if !byScene["scene-d"].IsDefault || byScene["scene-c"].IsDefault || byScene["scene-e"].IsDefault {
		t.Fatalf("after same-batch transition to scene-d and older scene-e pin: %+v", byScene)
	}
	// Preference payloads seed a scene vote once. scene-c was copied as locks-in
	// and the later hard-to-picture push does not replace that vote. The pin
	// row itself stores no reaction.
	if byScene["scene-c"].Reaction != SceneReactionLocksIn || byScene["scene-e"].Reaction != SceneReactionLocksIn {
		t.Fatalf("seeded reactions = scene-c:%+v scene-e:%+v, want locks-in", byScene["scene-c"], byScene["scene-e"])
	}
	var storedReaction string
	if err := pool.QueryRow(ctx, `
select reaction from public.memory_scene_preferences
where profile_id = $1::uuid and scene_id = 'scene-c'`, owner).Scan(&storedReaction); err != nil {
		t.Fatal(err)
	}
	if storedReaction != "" {
		t.Fatalf("preference row stored reaction %q, want empty", storedReaction)
	}
	var seeded string
	if err := pool.QueryRow(ctx, `
select reaction from public.content_reactions
where profile_id = $1::uuid and entity_type = 'scene' and entity_id = 'subsets:scene-c'`, owner).Scan(&seeded); err != nil {
		t.Fatal(err)
	}
	if seeded != SceneReactionLocksIn {
		t.Fatalf("content reaction = %q, want locks-in", seeded)
	}
}

type lookupBackedScenePrefStore struct {
	*memoryScenePreferenceTestStore
}

func (s *lookupBackedScenePrefStore) MemorySceneReactionTarget(_ context.Context, _, sceneID string) (bool, bool, error) {
	return sceneID == "admin-created-scene", false, nil
}

func (s *lookupBackedScenePrefStore) KnownProblemPlugin(_ context.Context, id string) (bool, error) {
	return id == "subsets", nil
}

func TestMemoryScenePreferencesRejectsColonProblemIDAndUnknownSceneTargets(t *testing.T) {
	base := &memoryScenePreferenceTestStore{}
	store := &lookupBackedScenePrefStore{memoryScenePreferenceTestStore: base}
	h := NewHandler(store, coachingTestAuth{
		profile: &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111"},
	})
	h.SetFeatureGate(featureflags.StaticGate{featureflags.Scenes: true})
	mux := http.NewServeMux()
	h.Register(mux)

	body := `{
		"preferences": [
			{"problemId":"bad:colon","sceneId":"front-scene","reaction":"locks-in","isDefault":false,"updatedAt":"2026-01-01T00:00:05Z"},
			{"problemId":"subsets","sceneId":"nonexistent-ghost-scene","reaction":"locks-in","isDefault":false,"updatedAt":"2026-01-01T00:00:05Z"},
			{"problemId":"subsets","sceneId":"admin-created-scene","reaction":"locks-in","isDefault":true,"updatedAt":"2026-01-01T00:00:05Z"}
		]
	}`
	req := httptest.NewRequest(http.MethodPut, "/api/memory-scene-preferences", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var out struct {
		Preferences []MemoryScenePreferenceDTO `json:"preferences"`
		Rejected    []map[string]string        `json:"rejected"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatal(err)
	}
	if len(out.Preferences) != 1 || out.Preferences[0].SceneID != "admin-created-scene" {
		t.Fatalf("preferences=%+v, want only admin-created-scene", out.Preferences)
	}
	if len(out.Rejected) != 2 {
		t.Fatalf("rejected=%+v, want 2 rejected rows", out.Rejected)
	}
}

type batchLookupScenePrefStore struct {
	lookupBackedScenePrefStore
	singleCalls int
	batchCalls  int
	batchKeys   int
}

func (s *batchLookupScenePrefStore) MemorySceneReactionTarget(ctx context.Context, problemID, sceneID string) (bool, bool, error) {
	s.singleCalls++
	return s.lookupBackedScenePrefStore.MemorySceneReactionTarget(ctx, problemID, sceneID)
}

func (s *batchLookupScenePrefStore) MemorySceneReactionTargets(
	_ context.Context, keys []sceneReactionTargetKey,
) (map[sceneReactionTargetKey]sceneReactionTargetVerdict, error) {
	s.batchCalls++
	s.batchKeys += len(keys)
	out := make(map[sceneReactionTargetKey]sceneReactionTargetVerdict, len(keys))
	for _, k := range keys {
		out[k] = sceneReactionTargetVerdict{created: k.sceneID == "admin-created-scene"}
	}
	return out, nil
}

func TestMemoryScenePreferencesBatchesSceneTargetLookups(t *testing.T) {
	store := &batchLookupScenePrefStore{
		lookupBackedScenePrefStore: lookupBackedScenePrefStore{memoryScenePreferenceTestStore: &memoryScenePreferenceTestStore{}},
	}
	h := NewHandler(store, coachingTestAuth{
		profile: &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111"},
	})
	h.SetFeatureGate(featureflags.StaticGate{featureflags.Scenes: true})
	mux := http.NewServeMux()
	h.Register(mux)

	prefs := make([]string, 0, 60)
	for i := 0; i < 50; i++ {
		prefs = append(prefs, fmt.Sprintf(`{"problemId":"subsets","sceneId":"ghost-%d","reaction":"","isDefault":false,"updatedAt":"2026-01-01T00:00:05Z"}`, i))
	}
	prefs = append(prefs,
		`{"problemId":"subsets","sceneId":"admin-created-scene","reaction":"","isDefault":true,"updatedAt":"2026-01-01T00:00:05Z"}`,
		`{"problemId":"subsets","sceneId":"admin-created-scene","reaction":"","isDefault":true,"updatedAt":"2026-01-01T00:00:05Z"}`,
	)
	req := httptest.NewRequest(http.MethodPut, "/api/memory-scene-preferences",
		strings.NewReader(`{"preferences":[`+strings.Join(prefs, ",")+`]}`))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var out struct {
		Preferences []MemoryScenePreferenceDTO `json:"preferences"`
		Rejected    []map[string]string        `json:"rejected"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatal(err)
	}
	if len(out.Preferences) != 1 || out.Preferences[0].SceneID != "admin-created-scene" || len(out.Rejected) != 51 {
		t.Fatalf("preferences=%+v rejected=%d", out.Preferences, len(out.Rejected))
	}
	if store.singleCalls != 0 || store.batchCalls != 1 || store.batchKeys != 51 {
		t.Fatalf("single=%d batch=%d keys=%d, want one batch of 51 distinct pairs and no per-pair queries",
			store.singleCalls, store.batchCalls, store.batchKeys)
	}
}

type pluginBatchScenePrefStore struct {
	batchLookupScenePrefStore
	pluginSingleCalls int
	pluginBatchIDs    []string
}

func (s *pluginBatchScenePrefStore) KnownProblemPlugin(ctx context.Context, id string) (bool, error) {
	s.pluginSingleCalls++
	return s.batchLookupScenePrefStore.KnownProblemPlugin(ctx, id)
}

func (s *pluginBatchScenePrefStore) KnownProblemPlugins(_ context.Context, ids []string) (map[string]bool, error) {
	s.pluginBatchIDs = append(s.pluginBatchIDs, ids...)
	out := make(map[string]bool, len(ids))
	for _, id := range ids {
		out[id] = id == "subsets" || id == "made-up-0"
	}
	return out, nil
}

// Front illustrations of problems outside the scene book are checked in one
// batch: one KnownProblemPlugin query per made-up problem id was a run of
// sequential round trips any signed-in caller could ask for.
func TestMemoryScenePreferencesBatchesFrontScenePluginLookups(t *testing.T) {
	store := &pluginBatchScenePrefStore{batchLookupScenePrefStore: batchLookupScenePrefStore{
		lookupBackedScenePrefStore: lookupBackedScenePrefStore{memoryScenePreferenceTestStore: &memoryScenePreferenceTestStore{}},
	}}
	h := NewHandler(store, coachingTestAuth{
		profile: &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111"},
	})
	h.SetFeatureGate(featureflags.StaticGate{featureflags.Scenes: true})
	mux := http.NewServeMux()
	h.Register(mux)

	prefs := make([]string, 0, 40)
	for i := 0; i < 40; i++ {
		prefs = append(prefs, fmt.Sprintf(`{"problemId":"made-up-%d","sceneId":"front-scene","reaction":"","isDefault":false,"updatedAt":"2026-01-01T00:00:05Z"}`, i))
	}
	req := httptest.NewRequest(http.MethodPut, "/api/memory-scene-preferences",
		strings.NewReader(`{"preferences":[`+strings.Join(prefs, ",")+`]}`))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var out struct {
		Preferences []MemoryScenePreferenceDTO `json:"preferences"`
		Rejected    []map[string]string        `json:"rejected"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatal(err)
	}
	if len(out.Preferences) != 1 || out.Preferences[0].ProblemID != "made-up-0" || len(out.Rejected) != 39 {
		t.Fatalf("preferences=%+v rejected=%d", out.Preferences, len(out.Rejected))
	}
	if store.pluginSingleCalls != 0 || len(store.pluginBatchIDs) != 40 {
		t.Fatalf("single=%d batched=%d, want all 40 ids in one batch", store.pluginSingleCalls, len(store.pluginBatchIDs))
	}
}
