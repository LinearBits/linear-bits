package learning

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func TestMemorySceneRetirementConcurrentDeletesAllowEmptyAndAuditAtomically(t *testing.T) {
	pool := memoryRoomTestPool(t)
	ctx := context.Background()
	actorID := memoryRoomTestOwner(t, pool, "Memory scene admin")
	repo := TestRepository(database.NewDB(pool))
	problemID := fmt.Sprintf("memory-scene-concurrency-%d", time.Now().UnixNano())
	sceneIDs := []string{"scene-a", "scene-b"}
	audit := memorySceneAuditContext{
		ActorProfileID: actorID,
		ActorEmail:     "memory-scene-admin@example.com",
		ActorRole:      "admin",
		IP:             "127.0.0.1",
		UserAgent:      "repository-test",
		RequestID:      "scene-retirement-test",
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(ctx, `delete from learn.memory_scene_retirements where problem_id = $1`, problemID)
		_, _ = pool.Exec(ctx, `
delete from platform.audit_logs
where resource = 'memory_scenes' and record_id like $1`, problemID+"/%")
	})

	type result struct {
		changed bool
		err     error
	}
	start := make(chan struct{})
	results := make(chan result, len(sceneIDs))
	for _, sceneID := range sceneIDs {
		go func() {
			<-start
			changed, err := repo.RetireMemoryScene(
				ctx, "test-topic", problemID, sceneID, audit,
			)
			results <- result{changed: changed, err: err}
		}()
	}
	close(start)
	succeeded := 0
	for range sceneIDs {
		got := <-results
		if got.err != nil || !got.changed {
			t.Fatalf("unexpected retire result: changed=%v err=%v", got.changed, got.err)
		}
		succeeded++
	}
	if succeeded != len(sceneIDs) {
		t.Fatalf("succeeded=%d want=%d", succeeded, len(sceneIDs))
	}

	rows, err := repo.ListMemorySceneRetirements(ctx)
	if err != nil {
		t.Fatal(err)
	}
	var retired *memorySceneRetirement
	retiredCount := 0
	for i := range rows {
		if rows[i].ProblemID == problemID {
			retiredCount++
			if retired == nil {
				retired = &rows[i]
			}
			if rows[i].DeletedByEmail == nil || *rows[i].DeletedByEmail != audit.ActorEmail {
				t.Fatalf("retirement actor=%+v", rows[i])
			}
		}
	}
	if retired == nil || retiredCount != len(sceneIDs) {
		t.Fatalf("persisted retirements=%d want=%d", retiredCount, len(sceneIDs))
	}

	var deleteAudits int
	var requestID string
	if err := pool.QueryRow(ctx, `
select count(*), coalesce(max(metadata ->> 'request_id'), '') from platform.audit_logs
where resource = 'memory_scenes' and record_id like $1 and action = 'delete'`,
		problemID+"/%",
	).Scan(&deleteAudits, &requestID); err != nil {
		t.Fatal(err)
	}
	if deleteAudits != len(sceneIDs) || requestID != audit.RequestID {
		t.Fatalf("delete audits=%d request_id=%q", deleteAudits, requestID)
	}

	changed, err := repo.RestoreMemoryScene(
		ctx, "test-topic", problemID, retired.SceneID, audit,
	)
	if err != nil || !changed {
		t.Fatalf("restore changed=%v err=%v", changed, err)
	}
	var restoreAudits int
	if err := pool.QueryRow(ctx, `
select count(*) from platform.audit_logs
where resource = 'memory_scenes' and record_id = $1 and action = 'restore'`,
		problemID+"/"+retired.SceneID,
	).Scan(&restoreAudits); err != nil {
		t.Fatal(err)
	}
	if restoreAudits != 1 {
		t.Fatalf("restore audits=%d, want 1", restoreAudits)
	}
}

func TestMemorySceneAuthoringPersistsVersionsAndTransactionalAudit(t *testing.T) {
	pool := memoryRoomTestPool(t)
	ctx := context.Background()
	actorID := memoryRoomTestOwner(t, pool, "Memory scene editor")
	repo := TestRepository(database.NewDB(pool))
	problemID := fmt.Sprintf("memory-scene-authoring-%d", time.Now().UnixNano())
	sceneID := "operator-scene"
	asset := "https://assets.linearbits.com/catalog/learn-scenes/hash-brown-cafe.9dd7a4e1cb9c.webp"
	audit := memorySceneAuditContext{
		ActorProfileID: actorID, ActorEmail: "scene-editor@example.com", ActorRole: "editor",
		IP: "127.0.0.1", UserAgent: "repository-test", RequestID: "scene-authoring-test",
		Reason: "Initial operator scene",
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(ctx, `delete from learn.memory_scene_retirements where problem_id = $1`, problemID)
		_, _ = pool.Exec(ctx, `delete from learn.memory_scene_overrides where problem_id = $1`, problemID)
		_, _ = pool.Exec(ctx, `
delete from platform.audit_logs
where resource = 'memory_scenes' and record_id like $1`, problemID+"/%")
	})

	created, err := repo.CreateMemoryScene(ctx, memorySceneOverride{
		TopicID: "test-topic", ProblemID: problemID, SceneID: sceneID,
		Source: memorySceneSourceCreated, Title: "Operator scene", Trigger: "Need then look",
		Story:  "An operator-authored scene used to verify persistence and audit history.",
		ArtSrc: &asset, MotifIDs: []string{"lookup-gate"},
	}, true, audit)
	if err != nil || created.Version != 1 {
		t.Fatalf("create version=%d err=%v", created.Version, err)
	}
	before := created
	after := created
	after.Title = "Operator scene revised"
	audit.Reason = "Clarify the title"
	updated, err := repo.UpdateMemoryScene(ctx, before, after, created.Version, audit)
	if err != nil || updated.Version != 2 {
		t.Fatalf("update version=%d err=%v", updated.Version, err)
	}
	if _, err := repo.UpdateMemoryScene(ctx, before, after, created.Version, audit); !errors.Is(err, errMemorySceneConflict) {
		t.Fatalf("stale update error=%v", err)
	}

	state, err := repo.ListMemorySceneState(ctx)
	if err != nil {
		t.Fatal(err)
	}
	var found *memorySceneOverride
	for i := range state.Overrides {
		if state.Overrides[i].ProblemID == problemID && state.Overrides[i].SceneID == sceneID {
			found = &state.Overrides[i]
			break
		}
	}
	if found == nil || found.Version != 2 || found.Title != after.Title {
		t.Fatalf("persisted override=%+v", found)
	}
	var audits int
	var updateBefore, updateAfter string
	if err := pool.QueryRow(ctx, `
select count(*),
       coalesce(max(before_json::text) filter (where action = 'update'), ''),
       coalesce(max(after_json::text) filter (where action = 'update'), '')
from platform.audit_logs
where resource = 'memory_scenes' and record_id = $1`, problemID+"/"+sceneID,
	).Scan(&audits, &updateBefore, &updateAfter); err != nil {
		t.Fatal(err)
	}
	if audits != 2 || updateBefore == "" || updateAfter == "" {
		t.Fatalf("audits=%d before=%q after=%q", audits, updateBefore, updateAfter)
	}
}

func TestMemorySceneImagesAreContentAddressedAndAuditedOnce(t *testing.T) {
	pool := memoryRoomTestPool(t)
	ctx := context.Background()
	actorID := memoryRoomTestOwner(t, pool, "Memory scene uploader")
	repo := TestRepository(database.NewDB(pool))
	data := append([]byte(nil), webpLossy120x80...)
	// A per-run trailer keeps the hash unique, so reruns never collide with
	// an earlier row; the trailer sits past the RIFF size, where readers stop.
	data = append(data, []byte(fmt.Sprintf("run-%d", time.Now().UnixNano()))...)
	sum := sha256.Sum256(data)
	hash := hex.EncodeToString(sum[:])
	name := "two-sum plate.webp"
	audit := memorySceneAuditContext{
		ActorProfileID: actorID, ActorEmail: "scene-uploader@example.com", ActorRole: "editor",
		IP: "127.0.0.1", UserAgent: "repository-test", RequestID: "scene-image-test",
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(ctx, `delete from learn.memory_scene_images where sha256 = $1`, hash)
		_, _ = pool.Exec(ctx, `
delete from platform.audit_logs where resource = 'memory_scene_images' and record_id = $1`, hash)
	})

	img := memorySceneImage{
		SHA256: hash, Mime: "image/webp", Width: 120, Height: 80,
		ByteSize: len(data), Data: data, OriginalName: &name,
	}
	saved, created, err := repo.SaveMemorySceneImage(ctx, img, audit)
	if err != nil || !created {
		t.Fatalf("save created=%v err=%v", created, err)
	}
	if saved.src() != memorySceneImageRoutePrefix+hash+".webp" || saved.CreatedByEmail == nil ||
		*saved.CreatedByEmail != audit.ActorEmail || len(saved.Data) != 0 {
		t.Fatalf("saved=%+v", saved)
	}
	again, created, err := repo.SaveMemorySceneImage(ctx, img, audit)
	if err != nil || created || again.SHA256 != hash {
		t.Fatalf("re-save created=%v err=%v row=%+v", created, err, again)
	}
	var audits int
	if err := pool.QueryRow(ctx, `
select count(*) from platform.audit_logs
where resource = 'memory_scene_images' and record_id = $1 and action = 'upload'`, hash,
	).Scan(&audits); err != nil {
		t.Fatal(err)
	}
	if audits != 1 {
		t.Fatalf("upload audits=%d, want exactly 1", audits)
	}

	stored, err := repo.GetMemorySceneImage(ctx, hash)
	if err != nil || !bytes.Equal(stored.Data, data) || stored.Width != 120 {
		t.Fatalf("get err=%v len=%d width=%d", err, len(stored.Data), stored.Width)
	}
	meta, err := repo.MemorySceneImageMeta(ctx, hash)
	if err != nil || len(meta.Data) != 0 || meta.Mime != "image/webp" {
		t.Fatalf("meta err=%v row=%+v", err, meta)
	}
	if _, err := repo.GetMemorySceneImage(ctx, strings.Repeat("0", 64)); !errors.Is(err, errMemorySceneImageNotFound) {
		t.Fatalf("missing image err=%v", err)
	}
	listed, err := repo.ListMemorySceneImages(ctx, memorySceneImageListLimit)
	if err != nil {
		t.Fatal(err)
	}
	found := false
	for _, row := range listed {
		if len(row.Data) != 0 {
			t.Fatal("the list read pulled image bytes")
		}
		found = found || row.SHA256 == hash
	}
	if !found {
		t.Fatalf("uploaded image missing from list of %d", len(listed))
	}

	bad := img
	bad.SHA256 = strings.Repeat("f", 64)
	bad.ByteSize = len(data) + 1
	if _, _, err := repo.SaveMemorySceneImage(ctx, bad, audit); err == nil {
		t.Fatal("a byte_size that disagrees with the data was accepted")
	}
}

func TestMemorySceneDraftCreationLandsUnpublishedAtomically(t *testing.T) {
	pool := memoryRoomTestPool(t)
	ctx := context.Background()
	actorID := memoryRoomTestOwner(t, pool, "Memory scene drafter")
	repo := TestRepository(database.NewDB(pool))
	problemID := fmt.Sprintf("memory-scene-draft-%d", time.Now().UnixNano())
	asset := "https://assets.linearbits.com/catalog/learn-scenes/hash-brown-cafe.9dd7a4e1cb9c.webp"
	audit := memorySceneAuditContext{
		ActorProfileID: actorID, ActorEmail: "scene-drafter@example.com", ActorRole: "owner",
		IP: "127.0.0.1", UserAgent: "repository-test", RequestID: "scene-draft-test",
		Reason: "Stage for review",
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(ctx, `delete from learn.memory_scene_retirements where problem_id = $1`, problemID)
		_, _ = pool.Exec(ctx, `delete from learn.memory_scene_overrides where problem_id = $1`, problemID)
		_, _ = pool.Exec(ctx, `
delete from platform.audit_logs
where resource = 'memory_scenes' and record_id like $1`, problemID+"/%")
	})

	if _, err := repo.CreateMemoryScene(ctx, memorySceneOverride{
		TopicID: "test-topic", ProblemID: problemID, SceneID: "draft-scene",
		Source: memorySceneSourceCreated, Title: "Draft scene", Trigger: "Need then look",
		Story:  "An operator-authored draft that must not reach learners yet.",
		ArtSrc: &asset, MotifIDs: []string{"lookup-gate"},
	}, false, audit); err != nil {
		t.Fatal(err)
	}
	var retired bool
	var createAfter string
	if err := pool.QueryRow(ctx, `
select exists(select 1 from learn.memory_scene_retirements where problem_id = $1 and scene_id = 'draft-scene'),
       coalesce((select after_json::text from platform.audit_logs
                 where resource = 'memory_scenes' and record_id = $2 and action = 'create'), '')`,
		problemID, problemID+"/draft-scene",
	).Scan(&retired, &createAfter); err != nil {
		t.Fatal(err)
	}
	if !retired || !strings.Contains(createAfter, `"published": false`) {
		t.Fatalf("draft retired=%v create audit=%s", retired, createAfter)
	}

	audit.Action = "publish"
	audit.Reason = "Approved"
	changed, err := repo.RestoreMemoryScene(ctx, "test-topic", problemID, "draft-scene", audit)
	if err != nil || !changed {
		t.Fatalf("publish changed=%v err=%v", changed, err)
	}
	var summary string
	if err := pool.QueryRow(ctx, `
select summary from platform.audit_logs
where resource = 'memory_scenes' and record_id = $1 and action = 'publish'`, problemID+"/draft-scene",
	).Scan(&summary); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(summary, "Published memory scene draft-scene") || !strings.Contains(summary, "Approved") {
		t.Fatalf("publish audit summary=%q", summary)
	}
}
