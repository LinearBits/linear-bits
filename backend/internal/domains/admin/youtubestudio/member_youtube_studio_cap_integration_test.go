//go:build integration

package youtubestudio

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"sync"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// The script cap was a count(*) inside the insert, so creates racing at 999
// each counted 999 and the account went past 1000 — after which List answered
// "limit exceeded" and the studio could not load a single script again.
// Creates are serialised per owner, and List caps instead of failing.
func TestMemberYouTubeScriptCapHoldsUnderConcurrentCreatesPostgres(t *testing.T) {
	dbURL := os.Getenv("TEST_DATABASE_URL")
	if dbURL == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	const owner = "54000000-0000-4000-8000-000000000015"
	clean := func() {
		_, _ = pool.Exec(ctx, `delete from video.member_youtube_scripts where owner_profile_id = $1`, owner)
		_, _ = pool.Exec(ctx, `delete from billing.accounts where user_id = $1`, owner)
		_, _ = pool.Exec(ctx, `delete from identity.users where id = $1`, owner)
	}
	clean()
	defer clean()
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous)
values ($1, 'studio-cap-015@example.com', 'Studio', false)`, owner); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into billing.accounts (user_id, plan_id, subscription_status)
values ($1, 'pro', 'active')`, owner); err != nil {
		t.Fatal(err)
	}
	seed := func(n int, prefix string) {
		t.Helper()
		if _, err := pool.Exec(ctx, `
insert into video.member_youtube_scripts (owner_profile_id, script_id, document)
select $1, $2 || g, '{}'::jsonb from generate_series(1, $3) g`, owner, prefix, n); err != nil {
			t.Fatal(err)
		}
	}
	count := func() (n int) {
		if err := pool.QueryRow(ctx, `select count(*) from video.member_youtube_scripts where owner_profile_id = $1`, owner).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}
	store := memberYouTubeDB{db: database.NewDB(pool)}

	seed(maxMemberScripts-1, "seed-")
	var wg sync.WaitGroup
	for i := 0; i < 8; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			id := fmt.Sprintf("race-%d", i)
			_, _ = store.Put(ctx, owner, id, json.RawMessage(`{"id":"`+id+`"}`), 0)
		}(i)
	}
	wg.Wait()
	if got := count(); got != maxMemberScripts {
		t.Fatalf("%d concurrent creates at the cap left %d scripts, want exactly %d", 8, got, maxMemberScripts)
	}
	// At the cap a new id is the limit, an existing id is a conflict.
	if _, err := store.Put(ctx, owner, "one-too-many", json.RawMessage(`{}`), 0); !errors.Is(err, errMemberScriptLimit) {
		t.Fatalf("create at the cap = %v, want errMemberScriptLimit", err)
	}
	if _, err := store.Put(ctx, owner, "seed-1", json.RawMessage(`{}`), 0); !errors.Is(err, errMemberScriptConflict) {
		t.Fatalf("re-create of an existing id = %v, want errMemberScriptConflict", err)
	}

	// An account already past the cap still lists its newest scripts.
	seed(5, "legacy-")
	items, err := store.List(ctx, owner)
	if err != nil || len(items) != maxMemberScripts {
		t.Fatalf("List over the cap = %d items, %v; want %d and no error", len(items), err, maxMemberScripts)
	}

	// A list response stays inside its byte budget, newest scripts first.
	if _, err := pool.Exec(ctx, `
update video.member_youtube_scripts
set document = jsonb_build_object('body', repeat('x', 900000)), updated_at = now()
where owner_profile_id = $1 and script_id like 'seed-%'`, owner); err != nil {
		t.Fatal(err)
	}
	items, err = store.List(ctx, owner)
	if err != nil {
		t.Fatal(err)
	}
	total := 0
	for _, item := range items {
		total += len(item.Script)
	}
	if total > maxMemberStudioListBytes || len(items) == 0 || len(items) >= maxMemberScripts {
		t.Fatalf("List of large scripts = %d items, %d bytes; want a non-empty list within %d bytes", len(items), total, maxMemberStudioListBytes)
	}
}
