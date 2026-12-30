//go:build integration

package content

import (
	"context"
	"net/http/httptest"
	"os"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// The enrichment seed rewrites pattern cards from the TypeScript content each
// time it changes. A card an admin created or edited must survive it.
func TestEnrichmentSeedLeavesAdminEditedPatternCardsAlonePostgres(t *testing.T) {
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
	seed, err := os.ReadFile("../../../../db/seeds/enrichment_seed.sql")
	if err != nil {
		t.Fatal(err)
	}
	apply := func() {
		t.Helper()
		if _, err := pool.Exec(ctx, string(seed)); err != nil {
			t.Fatalf("apply enrichment seed: %v", err)
		}
	}
	title := func(id string) string {
		t.Helper()
		var s string
		if err := pool.QueryRow(ctx, `select title from learn.pattern_cards where id=$1`, id).Scan(&s); err != nil {
			t.Fatal(err)
		}
		return s
	}
	repo := TestRepository(database.NewDB(pool))
	t.Cleanup(func() { _, _ = pool.Exec(context.Background(), `delete from learn.pattern_cards where id='bfs'`) })

	apply()
	original := title("bfs")

	// An admin edits one seeded card; a plain seeded card is overwritten as before.
	if _, err := pool.Exec(ctx, `update learn.pattern_cards set title='Seed drift' where id='dfs'`); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.UpdatePatternCard(ctx, "bfs", PatternCardInput{ID: "bfs", Title: "Admin title"}); err != nil {
		t.Fatal(err)
	}

	apply()

	if got := title("bfs"); got != "Admin title" {
		t.Fatalf("the seed overwrote an admin edit: title = %q (seeded %q)", got, original)
	}
	if got := title("dfs"); got == "Seed drift" {
		t.Fatal("an unedited card should still follow the seed")
	}

	const actorID = "53000000-0000-4000-8000-000000000259"
	cleanActor := func() {
		_, _ = pool.Exec(context.Background(), `delete from platform.audit_logs where actor_profile_id=$1`, actorID)
		_, _ = pool.Exec(context.Background(), `delete from identity.user_roles where user_id=$1`, actorID)
		_, _ = pool.Exec(context.Background(), `delete from identity.users where id=$1`, actorID)
	}
	cleanActor()
	t.Cleanup(cleanActor)
	if _, err := pool.Exec(ctx, `
		insert into identity.users (id, email, display_name, is_anonymous)
		values ($1, 'pattern-admin-test@example.com', 'Pattern Admin', false)`, actorID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
		insert into identity.user_roles (user_id, role, granted_modules)
		values ($1, 'admin', '{"content":"manage"}'::jsonb)`, actorID); err != nil {
		t.Fatal(err)
	}
	actor := &identitykit.Profile{ID: actorID, Email: "pattern-admin-test@example.com", AdminRole: "admin", AdminModules: map[string]string{"content": "manage"}}
	publicListHas := func(id string) bool {
		t.Helper()
		cards, err := repo.ListPatternCards(ctx, false)
		if err != nil {
			t.Fatal(err)
		}
		for _, card := range cards {
			if card.ID == id {
				return true
			}
		}
		return false
	}
	if !publicListHas("bfs") {
		t.Fatal("bfs missing from the public pattern list before the delete")
	}
	deleted, err := repo.DeleteContentWithAudit(ctx, actor,
		httptest.NewRequest("DELETE", "/api/content/patterns/bfs", nil),
		"pattern_cards", "bfs", "Deleted pattern bfs")
	if err != nil || !deleted {
		t.Fatalf("audited delete=%v err=%v", deleted, err)
	}
	if publicListHas("bfs") {
		t.Fatal("the cached public pattern list still serves the deleted card")
	}
	apply()
	exists, err := repo.RowExists(ctx, "pattern", "bfs")
	if err != nil || exists {
		t.Fatalf("deleted card visible after reseed=%v err=%v", exists, err)
	}
	if card, err := repo.getPatternCard(ctx, "bfs"); err != nil || card != nil {
		t.Fatalf("deleted card read=%+v err=%v", card, err)
	}
	card, err := repo.UpsertPatternCard(ctx, PatternCardInput{ID: "bfs", Title: "Recreated BFS", Idea: "Admin authored"})
	if err != nil || card == nil || card.Title != "Recreated BFS" {
		t.Fatalf("recreated card=%+v err=%v", card, err)
	}
	apply()
	if got := title("bfs"); got != "Recreated BFS" {
		t.Fatalf("recreated card overwritten by seed: %q", got)
	}
}

func TestPatternDeletionMigrationRecoversAuditHistoryPostgres(t *testing.T) {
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
	const deletedID = "pattern-old-deleted-test"
	const recreatedID = "pattern-old-recreated-test"
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from platform.audit_logs where resource='pattern_cards' and record_id in ($1, $2)`, deletedID, recreatedID)
		_, _ = pool.Exec(context.Background(), `delete from learn.pattern_cards where id in ($1, $2)`, deletedID, recreatedID)
	})
	if _, err := pool.Exec(ctx, `
		insert into learn.pattern_cards (id, title, idea, deleted_at)
		values ($1, 'Deleted', 'Tombstoned card', now() - interval '2 minutes')`, deletedID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
		insert into learn.pattern_cards (id, title, idea, edited_by_admin_at)
		values ($1, 'Recreated', 'Keep this card', now())`, recreatedID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
		insert into platform.audit_logs (action, resource, record_id, created_at)
		values
		('delete', 'pattern_cards', $1, now() - interval '2 minutes'),
		('delete', 'pattern_cards', $2, now() - interval '2 minutes'),
		('create', 'pattern_cards', $2, now() - interval '1 minute')`, deletedID, recreatedID); err != nil {
		t.Fatal(err)
	}
	var deletedAt, recreatedAt bool
	if err := pool.QueryRow(ctx, `select deleted_at is not null from learn.pattern_cards where id=$1`, deletedID).Scan(&deletedAt); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `select deleted_at is not null from learn.pattern_cards where id=$1`, recreatedID).Scan(&recreatedAt); err != nil {
		t.Fatal(err)
	}
	if !deletedAt || recreatedAt {
		t.Fatalf("audit backfill deleted=%v recreated=%v", deletedAt, recreatedAt)
	}
	repo := TestRepository(database.NewDB(pool))
	if exists, err := repo.RowExists(ctx, "pattern", deletedID); err != nil || exists {
		t.Fatalf("tombstoned card visible: exists=%v err=%v", exists, err)
	}
	if exists, err := repo.RowExists(ctx, "pattern", recreatedID); err != nil || !exists {
		t.Fatalf("recreated card hidden: exists=%v err=%v", exists, err)
	}
}
