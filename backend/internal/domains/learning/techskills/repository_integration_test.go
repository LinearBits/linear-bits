//go:build integration

package techskills

import (
	"context"
	"errors"
	"os"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func TestEditedCatalogStaysEmptyAfterDeletingEverySkill(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}

	var existingSkills, existingCategories, existingSeed int
	if err := pool.QueryRow(ctx, `
		select (select count(*) from learn.tech_skills),
		       (select count(*) from learn.tech_skill_categories),
		       (select count(*) from platform.seed_runs where name = 'tech_skills')`).Scan(
		&existingSkills, &existingCategories, &existingSeed,
	); err != nil {
		t.Fatal(err)
	}
	if existingSkills != 0 || existingCategories != 0 || existingSeed != 0 {
		t.Skip("tech skills test requires an untouched catalog")
	}

	catalog, err := parseEmbeddedCatalog(techSkillsJSON)
	if err != nil {
		t.Fatal(err)
	}
	ids := make([]string, len(catalog.Skills))
	for i, skill := range catalog.Skills {
		ids[i] = skill.ID
	}
	categoryIDs := make([]string, len(catalog.Categories))
	for i, category := range catalog.Categories {
		categoryIDs[i] = category.ID
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(ctx, `delete from learn.tech_skills where id = any($1)`, ids)
		_, _ = pool.Exec(ctx, `delete from learn.tech_skill_categories where id = any($1)`, categoryIDs)
		_, _ = pool.Exec(ctx, `delete from platform.seed_runs where name = 'tech_skills'`)
	})

	repo := NewRepository(database.NewDB(pool))
	if err := repo.SeedCatalogIfEmpty(ctx, &catalog); err != nil {
		t.Fatal(err)
	}
	seeded, err := repo.Catalog(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if seeded == nil {
		t.Fatal("seeded catalog is nil")
	}
	if len(seeded.Skills) != len(catalog.Skills) {
		t.Fatalf("seeded skills = %d, want %d", len(seeded.Skills), len(catalog.Skills))
	}
	var seedStatus string
	if err := pool.QueryRow(ctx, `select status from platform.seed_runs where name = 'tech_skills'`).Scan(&seedStatus); err != nil {
		t.Fatal(err)
	}
	if seedStatus != "applied" {
		t.Fatalf("seed status = %q, want applied", seedStatus)
	}

	if _, err := pool.Exec(ctx, `delete from learn.tech_skills where id = any($1)`, ids); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `delete from learn.tech_skill_categories where id = any($1)`, categoryIDs); err != nil {
		t.Fatal(err)
	}
	if err := repo.SeedCatalogIfEmpty(ctx, &catalog); err != nil {
		t.Fatal(err)
	}
	empty, err := repo.Catalog(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if empty == nil || len(empty.Skills) != 0 || len(empty.Categories) != 0 {
		t.Fatalf("edited catalog was reseeded: %+v", empty)
	}

	if _, err := pool.Exec(ctx, `delete from platform.seed_runs where name = 'tech_skills'`); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.UpsertCategory(ctx, CategoryInput{ID: categoryIDs[0], Title: "Edited category"}); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.CreateCategory(ctx, CategoryInput{ID: categoryIDs[0], Title: "Overwrite"}); !errors.Is(err, ErrCategoryAlreadyExists) {
		t.Fatalf("create over an existing category err = %v, want ErrCategoryAlreadyExists", err)
	}
	var keptTitle string
	if err := pool.QueryRow(ctx, `select title from learn.tech_skill_categories where id = $1`, categoryIDs[0]).Scan(&keptTitle); err != nil || keptTitle != "Edited category" {
		t.Fatalf("refused create changed the category: title=%q err=%v", keptTitle, err)
	}
	if err := repo.SeedCatalogIfEmpty(ctx, &catalog); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `select status from platform.seed_runs where name = 'tech_skills'`).Scan(&seedStatus); err != nil {
		t.Fatal(err)
	}
	if seedStatus != "skipped" {
		t.Fatalf("existing catalog seed status = %q, want skipped", seedStatus)
	}
	if edited, err := repo.Catalog(ctx); err != nil || edited == nil || len(edited.Skills) != 0 {
		t.Fatalf("existing catalog was overwritten: catalog=%+v err=%v", edited, err)
	}
}

func TestDeleteCategoryRefusesWhileSkillsBelongToIt(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	const usedID, emptyID, skillID = "zz-test-used-cat", "zz-test-empty-cat", "zz-test-skill"
	t.Cleanup(func() {
		_, _ = pool.Exec(ctx, `delete from learn.tech_skills where id = $1`, skillID)
		_, _ = pool.Exec(ctx, `delete from learn.tech_skill_categories where id = any($1)`, []string{usedID, emptyID})
	})
	repo := NewRepository(database.NewDB(pool))
	for _, id := range []string{usedID, emptyID} {
		if _, err := repo.CreateCategory(ctx, CategoryInput{ID: id, Title: id}); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := repo.CreateSkill(ctx, SkillInput{
		ID: skillID, Name: "Test", Summary: "Test", CategoryIDs: []string{usedID},
	}); err != nil {
		t.Fatal(err)
	}

	if deleted, err := repo.DeleteCategory(ctx, usedID); !errors.Is(err, ErrCategoryInUse) || deleted {
		t.Fatalf("delete of a used category = %v, %v; want ErrCategoryInUse", deleted, err)
	}
	var links int
	if err := pool.QueryRow(ctx, `select count(*) from learn.tech_skill_category_map where category_id = $1`, usedID).Scan(&links); err != nil || links != 1 {
		t.Fatalf("refused delete changed the skill's link: links=%d err=%v", links, err)
	}
	if deleted, err := repo.DeleteCategory(ctx, emptyID); err != nil || !deleted {
		t.Fatalf("delete of an empty category = %v, %v; want deleted", deleted, err)
	}
	if deleted, err := repo.DeleteCategory(ctx, emptyID); err != nil || deleted {
		t.Fatalf("delete of a missing category = %v, %v; want not found", deleted, err)
	}
}
