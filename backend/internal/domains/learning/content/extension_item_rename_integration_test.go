//go:build integration

package content

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/itemalias"
)

// TestPackItemRenameMovesProgress releases a pack lesson and checkpoint, records
// learner rows on them, then releases the pack with both renamed by a
// rename-items migration: the rows follow the new IDs and the old ones resolve.
func TestPackItemRenameMovesProgress(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	config, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		t.Fatal(err)
	}
	admin, err := pgx.ConnectConfig(ctx, config.ConnConfig)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = admin.Close(ctx) })
	name := fmt.Sprintf("linear_learn_rename_test_%d", time.Now().UnixNano())
	quotedName := pgx.Identifier{name}.Sanitize()
	if _, err := admin.Exec(ctx, "create database "+quotedName); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if _, err := admin.Exec(ctx, "drop database "+quotedName); err != nil {
			t.Errorf("remove disposable rename database: %v", err)
		}
	})
	config.ConnConfig.Database = name
	pool, err := pgxpool.NewWithConfig(ctx, config)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if os.Getenv("PLATFORM_ADMIN_EMAIL") == "" {
		t.Setenv("PLATFORM_ADMIN_EMAIL", "owner@linearbits.com")
	}
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	repo := TestRepository(database.NewDB(pool))

	lesson := func(id string) extensionLesson {
		return extensionLesson{
			ID: id, Title: "Slices", ContentVersion: "1",
			Blocks: []json.RawMessage{json.RawMessage(`{"kind":"prose","text":"Slices share arrays."}`)},
		}
	}
	checkpoint := func(id string) extensionCheckpoint {
		return extensionCheckpoint{ID: id, Title: "Slices quiz", ContentVersion: "1", Questions: json.RawMessage(
			`[{"id":"q1","prompt":"Len?","choices":[{"id":"a","label":"3","correct":true},{"id":"b","label":"4","correct":false}]}]`,
		)}
	}
	release := func(version string, lessonID, checkpointID string, migrations ...extensionCourseMigration) string {
		t.Helper()
		catalog := extensionCatalog{Schema: 1, Packs: []extensionPack{{
			ID: "demo", Version: version, Title: "Demo",
			Courses: []extensionCourse{{ID: "ext-demo-course", Title: "Demo", Topics: []extensionTopic{{
				ID: "ext-demo-topic", Title: "Slices",
				Lessons:     []extensionLesson{lesson(lessonID)},
				Checkpoints: []extensionCheckpoint{checkpoint(checkpointID)},
			}}}},
			Migrations: migrations,
		}}}
		body, err := json.Marshal(catalog)
		if err != nil {
			t.Fatal(err)
		}
		path := filepath.Join(t.TempDir(), "catalog.json")
		blob := fmt.Sprintf(`{"digest":"%x","catalog":%s}`, sha256.Sum256(body), body)
		if err := os.WriteFile(path, []byte(blob), 0o600); err != nil {
			t.Fatal(err)
		}
		if err := repo.ApplyExtensionCatalog(ctx, path); err != nil {
			t.Fatal(err)
		}
		return path
	}

	release("1.0.0", "ext-demo-slices-basics", "ext-demo-slices-quiz")
	var profileID string
	if err := pool.QueryRow(ctx, `insert into identity.users (id, display_name, avatar_seed, is_test)
		values (gen_random_uuid(), 'Rename', 'rename', true) returning id::text`).Scan(&profileID); err != nil {
		t.Fatal(err)
	}
	for _, sql := range []string{
		`insert into learn.lesson_reads (profile_id, item_id, read_at) values ($1, 'ext-demo-slices-basics', '2026-01-01')`,
		`insert into learn.assessment_results (profile_id, checkpoint_id, best_pct, attempts, passed_at, correct_question_ids, updated_at)
			values ($1, 'ext-demo-slices-quiz', 100, 2, '2026-01-02', array['q1'], '2026-01-02')`,
		`insert into learn.bookmarks (profile_id, item_id) values ($1, 'ext-demo-slices-basics')`,
		`insert into learn.course_enrollments (profile_id, course_id, last_item_id, progress, enrolled_at, updated_at)
			values ($1, 'ext-demo-course', 'ext-demo-slices-basics', 0.5, '2026-01-01', '2026-01-01')`,
	} {
		if _, err := pool.Exec(ctx, sql, profileID); err != nil {
			t.Fatal(err)
		}
	}

	path := release("1.1.0", "ext-demo-slices", "ext-demo-slices-checkpoint", extensionCourseMigration{
		ID: "rename-slices", Kind: "rename-items", CourseID: "ext-demo-course",
		Items: []extensionItemMove{
			{From: "ext-demo-slices-basics", To: "ext-demo-slices"},
			{From: "ext-demo-slices-quiz", To: "ext-demo-slices-checkpoint"},
		},
	})
	if err := repo.ConfigureExtensionCourseAliases(ctx, path); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { itemalias.SetCourseAliases(nil, nil) })
	if itemalias.Canonical("ext-demo-slices-basics") != "ext-demo-slices" {
		t.Fatal("the renamed lesson does not resolve to its new ID")
	}
	for name, expression := range map[string]string{
		"lesson read": `exists (select 1 from learn.lesson_reads where profile_id = $1
			and item_id = 'ext-demo-slices' and read_at = '2026-01-01')`,
		"checkpoint pass": `exists (select 1 from learn.assessment_results where profile_id = $1
			and checkpoint_id = 'ext-demo-slices-checkpoint' and best_pct = 100 and passed_at = '2026-01-02')`,
		"bookmark":    `exists (select 1 from learn.bookmarks where profile_id = $1 and item_id = 'ext-demo-slices')`,
		"resume item": `exists (select 1 from learn.course_enrollments where profile_id = $1 and last_item_id = 'ext-demo-slices')`,
		"no rows left on the old IDs": `not exists (select 1 from learn.lesson_reads where profile_id = $1
			and item_id = 'ext-demo-slices-basics')`,
		"old lesson archived": `exists (select 1 from learn.items where id = 'ext-demo-slices-basics'
			and archived_at is not null and $1::text is not null)`,
	} {
		var ok bool
		if err := pool.QueryRow(ctx, "select "+expression, profileID).Scan(&ok); err != nil || !ok {
			t.Fatalf("%s did not follow the rename: %v", name, err)
		}
	}
}
