//go:build integration

package orbit

import (
	"context"
	"errors"
	"os"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

const (
	legacyAuthorID = "5b000000-0000-4000-8000-000000000001"
	legacyEntityID = "orbit-legacy-name-it"
)

// A profile written before display_name and avatar_seed were bounded can hold
// megabytes, and the orbit queries join it into a public read. The queries clip
// in SQL so such a row is never read into memory in full; this runs them against
// the real schema, which no handler test with a fake store can.
func TestRepositoryClipsLegacyAuthorNamesInSQL(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	// Registered first so it runs last: cleanups unwind in reverse, and the
	// fixture cleanup below still needs the pool.
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from learn.orbit_comments where entity_id = $1`, legacyEntityID)
		_, _ = pool.Exec(ctx, `delete from learn.orbit_reactions where entity_id = $1`, legacyEntityID)
		_, _ = pool.Exec(ctx, `delete from collab.collab_profiles where user_id = $1`, legacyAuthorID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id = $1`, legacyAuthorID)
	}
	cleanup()
	t.Cleanup(cleanup)

	// Written straight into the table, as a row from before the limit would be.
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, display_name, avatar_seed, is_anonymous)
values ($1, repeat('N', 200000), repeat('S', 100000), false)`, legacyAuthorID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into collab.collab_profiles (user_id, personal_room_code)
values ($1, 'ORB001')`, legacyAuthorID); err != nil {
		t.Fatal(err)
	}

	repo := TestRepository(database.NewDB(pool))
	if err := repo.UpsertReaction(ctx, EntityItem, legacyEntityID, legacyAuthorID, ReactionHardToPicture); err != nil {
		t.Fatal(err)
	}
	inserted, err := repo.InsertComment(ctx, EntityItem, legacyEntityID, legacyAuthorID, ReactionHardToPicture, "from before the limit")
	if err != nil {
		t.Fatal(err)
	}

	bounded := func(what, name, seed string) {
		t.Helper()
		if n := utf8.RuneCountInString(name); n != identitykit.MaxDisplayNameRunes || strings.Trim(name, "N") != "" {
			t.Errorf("%s: displayName has %d runes, want %d", what, n, identitykit.MaxDisplayNameRunes)
		}
		if n := utf8.RuneCountInString(seed); n != identitykit.MaxAvatarSeedRunes {
			t.Errorf("%s: avatarSeed has %d runes, want %d", what, n, identitykit.MaxAvatarSeedRunes)
		}
	}
	if inserted.Author == nil {
		t.Fatal("the inserted comment has no author")
	}
	bounded("InsertComment", inserted.Author.DisplayName, inserted.Author.AvatarSeed)

	listed, err := repo.ListComments(ctx, EntityItem, legacyEntityID, time.Time{}, "", 10)
	if err != nil || len(listed) != 1 || listed[0].Author == nil {
		t.Fatalf("ListComments = %+v, %v", listed, err)
	}
	bounded("ListComments", listed[0].Author.DisplayName, listed[0].Author.AvatarSeed)

	mine, err := repo.ListCommentsByAuthor(ctx, legacyAuthorID, time.Time{}, "", 10)
	if err != nil || len(mine) != 1 || mine[0].ID != inserted.ID || mine[0].Author == nil {
		t.Fatalf("ListCommentsByAuthor = %+v, %v", mine, err)
	}
	bounded("ListCommentsByAuthor", mine[0].Author.DisplayName, mine[0].Author.AvatarSeed)

	got, err := repo.GetComment(ctx, inserted.ID)
	if err != nil || got.Author == nil {
		t.Fatalf("GetComment = %+v, %v", got, err)
	}
	bounded("GetComment", got.Author.DisplayName, got.Author.AvatarSeed)

	edited, err := repo.UpdateComment(ctx, inserted.ID, legacyAuthorID, "edited")
	if err != nil || edited.Author == nil {
		t.Fatalf("UpdateComment = %+v, %v", edited, err)
	}
	bounded("UpdateComment", edited.Author.DisplayName, edited.Author.AvatarSeed)

	electrons, _, err := repo.Electrons(ctx, EntityItem, legacyEntityID, electronsPerShell)
	if err != nil || len(electrons) != 1 {
		t.Fatalf("Electrons = %+v, %v", electrons, err)
	}
	bounded("Electrons", electrons[0].DisplayName, electrons[0].AvatarSeed)

	// A deleted comment leaves the author's own list too.
	if ok, err := repo.SoftDeleteComment(ctx, inserted.ID, legacyAuthorID, true); err != nil || !ok {
		t.Fatalf("SoftDeleteComment = %v, %v", ok, err)
	}
	if mine, err = repo.ListCommentsByAuthor(ctx, legacyAuthorID, time.Time{}, "", 10); err != nil || len(mine) != 0 {
		t.Fatalf("ListCommentsByAuthor after delete = %+v, %v", mine, err)
	}
}

const budgetAuthorID = "5b000000-0000-4000-8000-000000000002"

// Checked and inserted apart, every concurrent post read the same count and
// got in. The count and the insert are one unit now, so a burst stops at the
// budget however it lands.
func TestConcurrentCommentsStopAtTheBudget(t *testing.T) {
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
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from learn.orbit_comments where profile_id = $1`, budgetAuthorID)
		_, _ = pool.Exec(ctx, `delete from collab.collab_profiles where user_id = $1`, budgetAuthorID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id = $1`, budgetAuthorID)
	}
	cleanup()
	t.Cleanup(cleanup)
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, display_name, avatar_seed, is_anonymous)
values ($1, 'Burst', 'b', false)`, budgetAuthorID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into collab.collab_profiles (user_id, personal_room_code)
values ($1, 'ORB002')`, budgetAuthorID); err != nil {
		t.Fatal(err)
	}

	repo := TestRepository(database.NewDB(pool))
	since := time.Now().Add(-commentBudgetWindow)
	var wg sync.WaitGroup
	var inserted, refused atomic.Int32
	errs := make(chan error, 2*commentBudget)
	for i := 0; i < 2*commentBudget; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, err := repo.InsertCommentWithinBudget(ctx, EntityItem, legacyEntityID, budgetAuthorID, "", "burst", false, since, commentBudget)
			switch {
			case err == nil:
				inserted.Add(1)
			case errors.Is(err, ErrCommentBudget):
				refused.Add(1)
			default:
				errs <- err
			}
		}()
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		t.Fatal(err)
	}
	if inserted.Load() != commentBudget || refused.Load() != commentBudget {
		t.Fatalf("inserted=%d refused=%d, want %d each", inserted.Load(), refused.Load(), commentBudget)
	}
}

// Every id space's visibility query runs against the real schema: a made-up id
// is invisible in each, and a scene never takes an orbit write.
func TestRepositoryEntityVisibleRefusesMadeUpIDs(t *testing.T) {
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
	repo := TestRepository(database.NewDB(pool))
	for _, entityType := range []string{EntityItem, EntityMemoryRoom, EntityCourse, EntityTopic, EntityPlanTemplate, EntityArticle, EntityScene} {
		visible, err := repo.EntityVisible(ctx, entityType, "orbit-made-up-entity-7f3a")
		if err != nil {
			t.Fatalf("%s: %v", entityType, err)
		}
		if visible {
			t.Fatalf("%s: a made-up id reads as visible", entityType)
		}
	}
}
