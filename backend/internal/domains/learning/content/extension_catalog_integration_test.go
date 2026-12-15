//go:build integration

package content

import (
	"context"
	"crypto/sha256"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestExtensionCatalogLifecycle(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	t.Setenv("PLATFORM_ADMIN_EMAIL", "pack-test@localhost.example")
	t.Setenv("PLATFORM_ADMIN_DOMAIN", "localhost.example")
	config, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		t.Fatal(err)
	}
	config.MaxConns = 1
	pool, err := pgxpool.NewWithConfig(ctx, config)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	repo := NewRepository(database.NewDB(pool))
	payload := `{"schema":1,"packs":[{"id":"orientation","version":"1.0.0","title":"Orientation","courses":[
	  {"id":"ext-orientation-course","title":"Geometry","topics":[
	    {"id":"ext-orientation-topic","title":"Turns","lessons":[
	      {"id":"ext-orientation-read","title":"Reading turns","estimatedMinutes":5,"contentVersion":"1.0.0",
	       "learningObjectives":["Name a turn"],"blocks":[{"kind":"prose","text":"Turn left."}]}
	    ],"problems":[
	      {"id":"ext-orientation-turn","title":"Find a turn","difficulty":"Easy","tags":["geometry"],
	       "animations":[{"id":"ext-orientation-turn","label":"Grid","default":true},
	                     {"id":"ext-orientation-replay","label":"Vectors","default":false}]}
	    ],"checkpoints":[{"id":"ext-orientation-check","title":"Quiz","contentVersion":"1.0.0",
	     "prereqs":["ext-orientation-read","ext-orientation-turn"],"questions":[
	      {"id":"direction","prompt":"Which way?","choices":[
	        {"id":"left","label":"Left","correct":true},{"id":"right","label":"Right","correct":false}]}
	    ]}]}
	  ]}
	]}]}`
	apply := func(raw string) error {
		t.Helper()
		path := filepath.Join(t.TempDir(), "catalog.json")
		wrapped := fmt.Sprintf(`{"digest":"%x","catalog":%s}`, sha256.Sum256([]byte(raw)), raw)
		if err := os.WriteFile(path, []byte(wrapped), 0o600); err != nil {
			t.Fatal(err)
		}
		return repo.ApplyExtensionCatalog(ctx, path)
	}
	requireApply := func(raw string) {
		t.Helper()
		if err := apply(raw); err != nil {
			t.Fatal(err)
		}
	}
	requireTrack := func(want bool) {
		t.Helper()
		taxonomy, err := repo.loadBrowseTaxonomy(ctx, false)
		if err != nil {
			t.Fatal(err)
		}
		for _, track := range taxonomy.Tracks {
			if track.ID == "ext-orientation" {
				if !want {
					t.Fatal("disabled pack still appears in Browse")
				}
				return
			}
		}
		if want {
			t.Fatal("published pack missing from Browse")
		}
	}
	requireApply(payload)
	requireApply(payload)
	requireTrack(true)
	problem, err := repo.ContentProblemByCanonicalIDWithSecrets(ctx, "ext-orientation-turn", true)
	if err != nil || problem == nil || len(problem.Animations) != 2 {
		t.Fatalf("pack variants unavailable: %v, %v", problem, err)
	}
	reading, err := repo.PublicContentItemByID(ctx, "ext-orientation-read")
	if err != nil || reading == nil || reading.Kind != "reading" || reading.SortOrder != 0 ||
		!strings.Contains(string(reading.LessonBody), "Turn left.") || len(reading.LearningObjectives) != 1 {
		t.Fatalf("pack lesson unavailable: %+v, %v", reading, err)
	}
	if owner, err := repo.ExtensionPackOwner(ctx, "items", "ext-orientation-read"); err != nil || owner != "orientation" {
		t.Fatalf("pack owner = %q, %v", owner, err)
	}
	if owner, err := repo.ExtensionPackOwner(ctx, "courses", "missing-course"); err != nil || owner != "" {
		t.Fatalf("missing row owner = %q, %v", owner, err)
	}
	const checkpointID = "ext-orientation-check"
	item, err := repo.PublicContentItemByID(ctx, checkpointID)
	if err != nil {
		t.Fatal(err)
	}
	key, ok := GradeKeyFromItem(item)
	if !ok || key == nil {
		t.Fatal("published pack checkpoint has no grade key")
	}
	if item.SortOrder != 2 || strings.Join(item.Prereqs, ",") != "ext-orientation-read,ext-orientation-turn" {
		t.Fatalf("checkpoint order %d, prereqs %v", item.SortOrder, item.Prereqs)
	}
	sources, err := repo.AdminCourseSources(ctx)
	if err != nil || sources.CatalogDigest == "" {
		t.Fatalf("course sources: %+v, %v", sources, err)
	}
	var packCourse *AdminCourseSource
	for index := range sources.Courses {
		if sources.Courses[index].ID == "ext-orientation-course" {
			packCourse = &sources.Courses[index]
		}
	}
	if packCourse == nil || packCourse.PackID == nil || *packCourse.PackID != "orientation" ||
		packCourse.Topics != 1 || packCourse.Lessons != 1 || packCourse.Problems != 1 || packCourse.Checkpoints != 1 {
		t.Fatalf("pack course source = %+v", packCourse)
	}
	var firstRevision int64
	const firstRevisionQuery = `select min(id) from public.content_item_revisions where item_id = $1`
	if err := pool.QueryRow(ctx, firstRevisionQuery, checkpointID).Scan(&firstRevision); err != nil {
		t.Fatal(err)
	}

	invalid := strings.Replace(payload, "ext-orientation-topic", "foreign-topic", 1)
	if err := apply(invalid); err == nil {
		t.Fatal("expected namespace error")
	}
	sameVersion := strings.Replace(payload, `"prompt":"Which way?"`, `"prompt":"Which way now?"`, 1)
	if err := apply(sameVersion); err == nil || !strings.Contains(err.Error(), "bump contentVersion") {
		t.Fatalf("expected a contentVersion error, got %v", err)
	}
	foreignPrereq := strings.Replace(payload, `"prereqs":["ext-orientation-read"`, `"prereqs":["two-sum"`, 1)
	if err := apply(foreignPrereq); err == nil || !strings.Contains(err.Error(), "not another item in this pack") {
		t.Fatalf("expected prerequisite error, got %v", err)
	}
	requireTrack(true)
	requireApply(`{"schema":1,"packs":[]}`)
	requireTrack(false)
	item, err = repo.PublicContentItemByID(ctx, checkpointID)
	if err != nil || item != nil {
		t.Fatalf("disabled checkpoint still public: %v, %v", item, err)
	}
	upgraded := strings.Replace(payload, "Find a turn", "Find a signed turn", 1)
	requireApply(upgraded)
	requireTrack(true)
	item, err = repo.PublicContentItemByID(ctx, checkpointID)
	if err != nil || item == nil {
		t.Fatalf("re-enabled checkpoint unavailable: %v, %v", item, err)
	}
	var retainedRevision int64
	if err := pool.QueryRow(ctx, firstRevisionQuery, checkpointID).Scan(&retainedRevision); err != nil || retainedRevision != firstRevision {
		t.Fatalf("stable item identity lost: %d, %v", retainedRevision, err)
	}
}

func TestExtensionCatalogDifficultyPaywallSync(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	t.Setenv("PLATFORM_ADMIN_EMAIL", "admin@linearbits.com")
	t.Setenv("PLATFORM_ADMIN_DOMAIN", "linearbits.com")
	config, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		t.Fatal(err)
	}
	config.MaxConns = 1
	pool, err := pgxpool.NewWithConfig(ctx, config)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}

	const (
		courseID = "ext-diffsync-course"
		topicID  = "ext-diffsync-topic"
		easyID   = "ext-diffsync-easy"
		medID    = "ext-diffsync-med"
	)
	ids := []string{easyID, medID}
	cleanup := func() {
		bg := context.Background()
		_, _ = pool.Exec(bg, `delete from billing.paywalls where ref_type = 'problem' and ref_id = any($1)`, ids)
		_, _ = pool.Exec(bg, `delete from public.courses where id = $1`, courseID)
		_, _ = pool.Exec(bg, `delete from public.problems where id = any($1)`, ids)
	}
	cleanup()
	t.Cleanup(cleanup)

	repo := NewRepository(database.NewDB(pool))
	apply := func(easyDiff, medDiff, ver string) {
		t.Helper()
		raw := fmt.Sprintf(`{"schema":1,"packs":[{"id":"diffsync","version":"%s","title":"Diff Sync","courses":[
		  {"id":"%s","title":"Diff Sync Course","topics":[
		    {"id":"%s","title":"Topic","problems":[
		      {"id":"%s","title":"Easy One %s","difficulty":"%s","tags":["arrays"],"animations":[{"id":"%s","label":"Grid","default":true}]},
		      {"id":"%s","title":"Medium One %s","difficulty":"%s","tags":["arrays"],"animations":[{"id":"%s","label":"Grid","default":true}]}
		    ]}
		  ]}
		]}]}`, ver, courseID, topicID, easyID, ver, easyDiff, easyID, medID, ver, medDiff, medID)
		path := filepath.Join(t.TempDir(), "catalog.json")
		wrapped := fmt.Sprintf(`{"digest":"%x","catalog":%s}`, sha256.Sum256([]byte(raw)), raw)
		if err := os.WriteFile(path, []byte(wrapped), 0o600); err != nil {
			t.Fatal(err)
		}
		if err := repo.ApplyExtensionCatalog(ctx, path); err != nil {
			t.Fatalf("ApplyExtensionCatalog(%s): %v", ver, err)
		}
	}
	hasPaywall := func(id string) bool {
		t.Helper()
		var preview bool
		err := pool.QueryRow(ctx, `
select preview from billing.paywalls
where ref_type = 'problem' and ref_id = $1
  and required_entitlement = 'premium_content'
  and coalesce(btrim(required_offer_id), '') = ''`, id).Scan(&preview)
		return err == nil && preview
	}

	apply("Easy", "Medium", "1.0.0")
	if hasPaywall(easyID) {
		t.Fatalf("%s Easy pack problem unexpectedly received premium_content paywall", easyID)
	}
	if !hasPaywall(medID) {
		t.Fatalf("%s Medium pack problem missing premium_content paywall", medID)
	}

	// Simulate manual admin Free override on medID; re-applying same difficulty preserves it.
	if _, err := pool.Exec(ctx, `delete from billing.paywalls where ref_type = 'problem' and ref_id = $1`, medID); err != nil {
		t.Fatal(err)
	}
	apply("Easy", "Medium", "1.0.1")
	if hasPaywall(medID) {
		t.Fatalf("%s unchanged pack difficulty clobbered manual Free override", medID)
	}

	// Swapping difficulties across a pack update syncs paywalls automatically.
	apply("Hard", "Easy", "1.0.2")
	if !hasPaywall(easyID) {
		t.Fatalf("%s Easy->Hard pack update did not add paywall", easyID)
	}
	if hasPaywall(medID) {
		t.Fatalf("%s Medium->Easy pack update did not remove paywall", medID)
	}
}
