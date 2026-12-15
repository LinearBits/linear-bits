package learning

import (
	"context"
	"errors"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// These run the real repository against Postgres, mirroring
// scene_retirements_repository_test.go and memory_room_admin_repository_test.go:
// the CAS version check, the reorder exhaustiveness check, and the
// memory_scene_display_one_default_per_problem atomic clear-then-set all live
// in SQL/transaction semantics that a fake store test cannot exercise. The
// "no display rows -> unchanged order, with rows -> is_default then
// sort_order" ordering requirement from point 4 is covered separately by
// TestActiveSceneEntriesDisplayOrderIsAdditive in scenes_display_test.go,
// which needs no database at all (activeSceneEntries is pure).

func memorySceneDisplayTestAudit(actorID, email string) memorySceneAuditContext {
	return memorySceneAuditContext{
		ActorProfileID: actorID, ActorEmail: email, ActorRole: "editor",
		IP: "127.0.0.1", UserAgent: "repository-test", RequestID: "memory-scene-display-test",
	}
}

func memorySceneDisplayTestProblem(t *testing.T) sceneCatalogProblem {
	t.Helper()
	if err := loadSceneBook(); err != nil {
		t.Fatal(err)
	}
	for _, problem := range sceneProblems {
		if len(problem.Samples) >= 2 {
			return problem
		}
	}
	t.Fatal("no scene problem with at least 2 samples found in the embedded scene book")
	return sceneCatalogProblem{}
}

func memorySceneDisplayRowsFor(rows []memorySceneDisplayRow, problemID string) []memorySceneDisplayRow {
	out := make([]memorySceneDisplayRow, 0)
	for _, row := range rows {
		if row.ProblemID == problemID {
			out = append(out, row)
		}
	}
	return out
}

func TestMemorySceneDisplayReorderCreatesRowsAndEnforcesCAS(t *testing.T) {
	pool := memoryRoomTestPool(t)
	ctx := context.Background()
	actorID := memoryRoomTestOwner(t, pool, "Memory scene display editor")
	repo := NewRepository(database.NewDB(pool))
	problem := memorySceneDisplayTestProblem(t)
	sceneA, sceneB := problem.Samples[0].ID, problem.Samples[1].ID
	audit := memorySceneDisplayTestAudit(actorID, "scene-display-editor@example.com")
	t.Cleanup(func() {
		_, _ = pool.Exec(ctx, `delete from public.memory_scene_display where problem_id = $1`, problem.ProblemID)
		_, _ = pool.Exec(ctx, `
delete from kernel.audit_logs where resource = 'memory_scene_display' and record_id like $1`, problem.ProblemID+"%")
	})

	if err := repo.ReorderMemorySceneDisplay(ctx, problem.TopicID, problem.ProblemID, []memorySceneDisplayOrderItem{
		{SceneID: sceneA, ExpectedVersion: 0},
		{SceneID: sceneB, ExpectedVersion: 0},
	}, audit); err != nil {
		t.Fatal(err)
	}

	state, err := repo.ListMemorySceneState(ctx)
	if err != nil {
		t.Fatal(err)
	}
	byScene := map[string]memorySceneDisplayRow{}
	for _, row := range memorySceneDisplayRowsFor(state.Display, problem.ProblemID) {
		byScene[row.SceneID] = row
	}
	if len(byScene) != 2 {
		t.Fatalf("display rows=%+v, want 2", byScene)
	}
	if byScene[sceneA].Version != 1 || byScene[sceneA].SortOrder == nil || *byScene[sceneA].SortOrder != 0 {
		t.Fatalf("sceneA row=%+v", byScene[sceneA])
	}
	if byScene[sceneB].Version != 1 || byScene[sceneB].SortOrder == nil || *byScene[sceneB].SortOrder != 10 {
		t.Fatalf("sceneB row=%+v", byScene[sceneB])
	}

	// Stale expectedVersion=0 now that both rows exist at version 1.
	if err := repo.ReorderMemorySceneDisplay(ctx, problem.TopicID, problem.ProblemID, []memorySceneDisplayOrderItem{
		{SceneID: sceneA, ExpectedVersion: 0},
		{SceneID: sceneB, ExpectedVersion: 1},
	}, audit); !errors.Is(err, errMemorySceneDisplayConflict) {
		t.Fatalf("stale reorder error=%v, want conflict", err)
	}

	// A submission that drops an existing row (sceneB here) must also
	// conflict: like handleReorderAdminPlanTemplates, the client is expected
	// to send the full desired order, not a partial patch.
	if err := repo.ReorderMemorySceneDisplay(ctx, problem.TopicID, problem.ProblemID, []memorySceneDisplayOrderItem{
		{SceneID: sceneA, ExpectedVersion: 1},
	}, audit); !errors.Is(err, errMemorySceneDisplayConflict) {
		t.Fatalf("partial reorder error=%v, want conflict", err)
	}

	// Correct versions, swapped order.
	if err := repo.ReorderMemorySceneDisplay(ctx, problem.TopicID, problem.ProblemID, []memorySceneDisplayOrderItem{
		{SceneID: sceneB, ExpectedVersion: 1},
		{SceneID: sceneA, ExpectedVersion: 1},
	}, audit); err != nil {
		t.Fatal(err)
	}
	state, err = repo.ListMemorySceneState(ctx)
	if err != nil {
		t.Fatal(err)
	}
	byScene = map[string]memorySceneDisplayRow{}
	for _, row := range memorySceneDisplayRowsFor(state.Display, problem.ProblemID) {
		byScene[row.SceneID] = row
	}
	if byScene[sceneB].Version != 2 || byScene[sceneB].SortOrder == nil || *byScene[sceneB].SortOrder != 0 {
		t.Fatalf("sceneB after swap=%+v", byScene[sceneB])
	}
	if byScene[sceneA].Version != 2 || byScene[sceneA].SortOrder == nil || *byScene[sceneA].SortOrder != 10 {
		t.Fatalf("sceneA after swap=%+v", byScene[sceneA])
	}

	var reorderAudits int
	if err := pool.QueryRow(ctx, `
select count(*) from kernel.audit_logs
where resource = 'memory_scene_display' and record_id = $1 and action = 'reorder'`, problem.ProblemID,
	).Scan(&reorderAudits); err != nil {
		t.Fatal(err)
	}
	if reorderAudits != 2 {
		t.Fatalf("reorder audits=%d, want 2 (the two successful calls)", reorderAudits)
	}
}

func TestMemorySceneSetDefaultClearsPreviousDefaultAtomically(t *testing.T) {
	pool := memoryRoomTestPool(t)
	ctx := context.Background()
	actorID := memoryRoomTestOwner(t, pool, "Memory scene display default")
	repo := NewRepository(database.NewDB(pool))
	problem := memorySceneDisplayTestProblem(t)
	sceneA, sceneB := problem.Samples[0].ID, problem.Samples[1].ID
	audit := memorySceneDisplayTestAudit(actorID, "scene-display-default@example.com")
	t.Cleanup(func() {
		_, _ = pool.Exec(ctx, `delete from public.memory_scene_display where problem_id = $1`, problem.ProblemID)
		_, _ = pool.Exec(ctx, `
delete from kernel.audit_logs where resource = 'memory_scene_display' and record_id like $1`, problem.ProblemID+"%")
	})

	if err := repo.SetDefaultMemoryScene(ctx, problem.TopicID, problem.ProblemID, sceneA, 0, audit); err != nil {
		t.Fatal(err)
	}
	state, err := repo.ListMemorySceneState(ctx)
	if err != nil {
		t.Fatal(err)
	}
	rows := memorySceneDisplayRowsFor(state.Display, problem.ProblemID)
	if len(rows) != 1 || !rows[0].IsDefault || rows[0].SceneID != sceneA {
		t.Fatalf("first default rows=%+v", rows)
	}

	// Two rapid concurrent set-default calls for two different scenes of the
	// same problem. sceneB's call has an uncontended precondition (no row of
	// its own yet exists) so it must always succeed and always ends up the
	// final default, since it unconditionally clears every other default
	// before upserting itself — regardless of which goroutine the per-problem
	// advisory lock lets through first. sceneA's call targets the row sceneB's
	// clear step may or may not have already bumped, so it may legitimately
	// lose the race with a CAS conflict; both outcomes are correct.
	sceneAErrCh := make(chan error, 1)
	sceneBErrCh := make(chan error, 1)
	start := make(chan struct{})
	go func() {
		<-start
		sceneAErrCh <- repo.SetDefaultMemoryScene(ctx, problem.TopicID, problem.ProblemID, sceneA, 1, audit)
	}()
	go func() {
		<-start
		sceneBErrCh <- repo.SetDefaultMemoryScene(ctx, problem.TopicID, problem.ProblemID, sceneB, 0, audit)
	}()
	close(start)
	sceneAErr := <-sceneAErrCh
	sceneBErr := <-sceneBErrCh

	if sceneBErr != nil {
		t.Fatalf("sceneB set-default error=%v, want nil", sceneBErr)
	}
	if sceneAErr != nil && !errors.Is(sceneAErr, errMemorySceneDisplayConflict) {
		t.Fatalf("sceneA set-default error=%v, want nil or conflict", sceneAErr)
	}

	state, err = repo.ListMemorySceneState(ctx)
	if err != nil {
		t.Fatal(err)
	}
	rows = memorySceneDisplayRowsFor(state.Display, problem.ProblemID)
	defaults, defaultScene := 0, ""
	for _, row := range rows {
		if row.IsDefault {
			defaults++
			defaultScene = row.SceneID
		}
	}
	if defaults != 1 || defaultScene != sceneB {
		t.Fatalf("defaults=%d scene=%q rows=%+v, want exactly 1 default = %q", defaults, defaultScene, rows, sceneB)
	}

	var setDefaultAudits int
	if err := pool.QueryRow(ctx, `
select count(*) from kernel.audit_logs
where resource = 'memory_scene_display' and action = 'set_default' and record_id like $1`,
		problem.ProblemID+"/%",
	).Scan(&setDefaultAudits); err != nil {
		t.Fatal(err)
	}
	if setDefaultAudits < 1 {
		t.Fatalf("set_default audits=%d, want at least 1", setDefaultAudits)
	}
}

func TestMemorySceneReorderSurvivesAFrontIllustrationDefault(t *testing.T) {
	pool := memoryRoomTestPool(t)
	ctx := context.Background()
	actorID := memoryRoomTestOwner(t, pool, "Memory scene front default editor")
	repo := NewRepository(database.NewDB(pool))
	problem := memorySceneDisplayTestProblem(t)
	sceneA, sceneB := problem.Samples[0].ID, problem.Samples[1].ID
	audit := memorySceneDisplayTestAudit(actorID, "scene-display-editor@example.com")
	t.Cleanup(func() {
		_, _ = pool.Exec(ctx, `delete from public.memory_scene_display where problem_id = $1`, problem.ProblemID)
		_, _ = pool.Exec(ctx, `
delete from kernel.audit_logs where resource = 'memory_scene_display' and record_id like $1`, problem.ProblemID+"%")
	})

	if err := repo.SetDefaultMemoryScene(ctx, problem.TopicID, problem.ProblemID, platformFrontSceneID, 0, audit); err != nil {
		t.Fatal(err)
	}
	// The order a Content Studio reorder sends never names the front row.
	if err := repo.ReorderMemorySceneDisplay(ctx, problem.TopicID, problem.ProblemID, []memorySceneDisplayOrderItem{
		{SceneID: sceneB, ExpectedVersion: 0},
		{SceneID: sceneA, ExpectedVersion: 0},
	}, audit); err != nil {
		t.Fatalf("reorder after a front default: %v", err)
	}
	state, err := repo.ListMemorySceneState(ctx)
	if err != nil {
		t.Fatal(err)
	}
	byScene := map[string]memorySceneDisplayRow{}
	for _, row := range memorySceneDisplayRowsFor(state.Display, problem.ProblemID) {
		byScene[row.SceneID] = row
	}
	if front := byScene[platformFrontSceneID]; !front.IsDefault || front.Version != 1 {
		t.Fatalf("front row after reorder=%+v, want the untouched default", front)
	}
	if byScene[sceneB].SortOrder == nil || *byScene[sceneB].SortOrder != 0 {
		t.Fatalf("sceneB after reorder=%+v", byScene[sceneB])
	}
}
