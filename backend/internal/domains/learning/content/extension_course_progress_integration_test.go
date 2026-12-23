//go:build integration

package content

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/itemalias"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestMathPackMovesArchivedCourseProgress(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	t.Setenv("PLATFORM_ADMIN_EMAIL", "math-pack-test@localhost.example")
	t.Setenv("PLATFORM_ADMIN_DOMAIN", "localhost.example")
	config, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		t.Fatal(err)
	}
	admin, err := pgx.ConnectConfig(ctx, config.ConnConfig)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = admin.Close(ctx) })
	name := fmt.Sprintf("linear_learn_course_test_%d", time.Now().UnixNano())
	quotedName := pgx.Identifier{name}.Sanitize()
	if _, err := admin.Exec(ctx, "create database "+quotedName); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if _, err := admin.Exec(ctx, "drop database "+quotedName); err != nil {
			t.Errorf("remove disposable course database: %v", err)
		}
	})
	config.ConnConfig.Database = name
	pool, err := pgxpool.NewWithConfig(ctx, config)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	var profileID string
	if err := pool.QueryRow(ctx, `insert into public.profiles (id, display_name, avatar_seed, is_test)
		values (gen_random_uuid(), 'Calculus transfer', 'calculus', true) returning id::text`).Scan(&profileID); err != nil {
		t.Fatal(err)
	}
	for _, sql := range []string{
		`insert into public.courses (id, title, archived_at) values ('mathematics', 'Calculus', now())`,
		`insert into public.topics (id, course_id, title, archived_at) values ('math-limits', 'mathematics', 'Limits', now())`,
		`insert into public.items (id, course_id, topic_id, kind, title, archived_at, content_version, pass_pct)
			values ('math-limits-intuition', 'mathematics', 'math-limits', 'reading', 'Limits', now(), '1.0.0', null),
			('math-limits-continuity', 'mathematics', 'math-limits', 'reading', 'Continuity', now(), '1.0.0', null),
			('math-limits-checkpoint', 'mathematics', 'math-limits', 'quiz', 'Limits quiz', now(), '1.0.0', 100)`,
	} {
		if _, err := pool.Exec(ctx, sql); err != nil {
			t.Fatal(err)
		}
	}
	for _, sql := range []string{
		`insert into public.lesson_reads (profile_id, item_id, read_at)
			values ($1, 'math-limits-intuition', '2026-01-01'), ($1, 'ext-math-limits-intuition', '2026-02-01'),
			($1, 'math-limits-continuity', '2026-01-01')`,
		`insert into public.assessment_results (profile_id, checkpoint_id, best_pct, attempts, passed_at, correct_question_ids, updated_at)
			values ($1, 'math-limits-checkpoint', 100, 3, '2026-01-01', array['math-limits-q1'], '2026-01-01'),
			($1, 'ext-math-limits-checkpoint', 75, 1, null, array['math-limits-q2'], '2026-02-01')`,
		`insert into public.bookmarks (profile_id, item_id) values ($1, 'math-limits-intuition')`,
		`insert into public.learning_notes (profile_id, item_id, kind, body, archived_at)
			values ($1, 'math-limits-intuition', 'note', 'Old calculus explanation', '2026-01-02')`,
		`insert into public.code_drafts (profile_id, item_id, language, code)
			values ($1, 'lesson-math-limits-intuition-lab', 'python', 'print(2)')`,
		`insert into public.course_enrollments (profile_id, course_id, last_item_id, progress, enrolled_at, updated_at)
			values ($1, 'mathematics', 'math-limits-intuition', 0.5, '2026-01-01', '2026-01-01')`,
		`insert into public.learning_sync_tombstones (profile_id, collection, item_id, deleted_at)
			values ($1, 'read', 'ext-math-limits-continuity', '2026-01-02')`,
	} {
		if _, err := pool.Exec(ctx, sql, profileID); err != nil {
			t.Fatal(err)
		}
	}
	repo := TestRepository(database.NewDB(pool))
	catalogPath := filepath.Join("..", "..", "..", "..", "packs", "catalog.json")
	if err := repo.ApplyExtensionCatalog(ctx, catalogPath); err != nil {
		t.Fatal(err)
	}
	if err := repo.ConfigureExtensionCourseAliases(ctx, catalogPath); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { itemalias.SetCourseAliases(nil, nil) })
	if itemalias.CanonicalCourse("mathematics") != "ext-math-calculus" ||
		itemalias.Canonical("math-limits-intuition") != "ext-math-limits-intuition" ||
		itemalias.Canonical("lesson-math-limits-intuition-lab") != "lesson-ext-math-limits-intuition-lab" {
		t.Fatal("the retired course does not resolve through its pack aliases")
	}

	checks := map[string]string{
		"earliest lesson read": `exists (select 1 from public.lesson_reads where profile_id = $1
			and item_id = 'ext-math-limits-intuition' and read_at = '2026-01-01')`,
		"deleted lesson read stays deleted": `not exists (select 1 from public.lesson_reads where profile_id = $1
			and item_id in ('math-limits-continuity', 'ext-math-limits-continuity'))`,
		"assessment keeps pass and newer answer state": `exists (select 1 from public.assessment_results where profile_id = $1
			and checkpoint_id = 'ext-math-limits-checkpoint' and best_pct = 100 and attempts = 3
			and passed_at = '2026-01-01' and correct_question_ids = array['math-limits-q2'])`,
		"bookmarked lesson": `exists (select 1 from public.bookmarks where profile_id = $1 and item_id = 'ext-math-limits-intuition')`,
		"archived note": `exists (select 1 from public.learning_notes where profile_id = $1
			and item_id = 'ext-math-limits-intuition' and body = 'Old calculus explanation' and archived_at is not null)`,
		"lab draft": `exists (select 1 from public.code_drafts where profile_id = $1
			and item_id = 'lesson-ext-math-limits-intuition-lab' and code = 'print(2)')`,
		"course resume": `exists (select 1 from public.course_enrollments where profile_id = $1
			and course_id = 'ext-math-calculus' and last_item_id = 'ext-math-limits-intuition' and progress = 0.5)`,
		"course family and icon": `exists (select 1 from public.courses where id = 'ext-math-calculus'
			and family = 'Mathematics' and icon = 'Sigma' and $1::text is not null)`,
	}
	for name, expression := range checks {
		var ok bool
		if err := pool.QueryRow(ctx, "select "+expression, profileID).Scan(&ok); err != nil || !ok {
			t.Fatalf("%s was not migrated: %v", name, err)
		}
	}

	catalog, _, err := readExtensionCatalog(catalogPath)
	if err != nil {
		t.Fatal(err)
	}
	for index := range catalog.Packs {
		if catalog.Packs[index].ID == "math" {
			catalog.Packs[index].Version = "test-upgrade"
		}
	}
	apply := func(catalog extensionCatalog) error {
		t.Helper()
		body, err := json.Marshal(catalog)
		if err != nil {
			t.Fatal(err)
		}
		path := filepath.Join(t.TempDir(), "catalog.json")
		blob := fmt.Sprintf(`{"digest":"%x","catalog":%s}`, sha256.Sum256(body), body)
		if err := os.WriteFile(path, []byte(blob), 0o600); err != nil {
			t.Fatal(err)
		}
		return repo.ApplyExtensionCatalog(ctx, path)
	}
	if err := apply(catalog); err != nil {
		t.Fatal(err)
	}
	var applied int
	if err := pool.QueryRow(ctx, `select count(*) from public.extension_course_migrations`).Scan(&applied); err != nil || applied != 4 {
		t.Fatalf("expected one recorded migration per pack, got %d: %v", applied, err)
	}
	for _, pack := range catalog.Packs {
		if pack.ID == "math" {
			items := pack.Migrations[0].Items
			items[0], items[1] = items[1], items[0]
		}
	}
	if err := apply(catalog); err == nil || !strings.Contains(err.Error(), "already applied with different content") {
		t.Fatalf("editing an applied migration should fail: %v", err)
	}
}
