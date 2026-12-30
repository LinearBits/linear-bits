package learning

import (
	"context"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/privacy"
)

// The API tests run against a fake store, so nothing there exercises the SQL.
// These run the real repository against Postgres: the ON CONFLICT merge is the
// half of last-write-wins that lives in the database, and a client that trusts
// it is the only thing keeping two devices from overwriting each other.

func memoryRoomTestPool(t *testing.T) *pgxpool.Pool {
	t.Helper()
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
	return pool
}

func eraseLearningTestAccount(ctx context.Context, pool *pgxpool.Pool, ownerID string) error {
	reg := privacy.NewRegistry()
	if err := reg.Register(PrivacyPlan()); err != nil {
		return err
	}
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return err
	}
	if err := reg.Erase(ctx, pool, uid); err != nil {
		return err
	}
	_, err = pool.Exec(ctx, `delete from identity.users where id = $1::uuid`, ownerID)
	return err
}

func memoryRoomTestOwner(t *testing.T, pool *pgxpool.Pool, name string) string {
	t.Helper()
	var ownerID string
	if err := pool.QueryRow(context.Background(), `
insert into identity.users (display_name, is_anonymous)
values ($1, false)
returning id::text`, name).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_ = eraseLearningTestAccount(context.Background(), pool, ownerID)
	})
	return ownerID
}

func TestMemoryRoomChoicesUpsertKeepsTheNewestPick(t *testing.T) {
	pool := memoryRoomTestPool(t)
	ctx := context.Background()
	owner := memoryRoomTestOwner(t, pool, "Memory room LWW test")
	repo := TestRepository(database.NewDB(pool))

	early := time.Now().UTC().Add(-time.Hour).Truncate(time.Millisecond)
	late := early.Add(30 * time.Minute)

	if _, err := repo.UpsertMemoryRoomChoices(ctx, owner, []MemoryRoomChoiceDTO{
		{ItemID: "two-sum-sorted", RoomID: "problem", ChosenAt: early},
		{ItemID: "pattern-two-pointers", RoomID: "two-pointers", ChosenAt: early},
	}); err != nil {
		t.Fatal(err)
	}

	// A newer pick from another device wins…
	if _, err := repo.UpsertMemoryRoomChoices(ctx, owner, []MemoryRoomChoiceDTO{
		{ItemID: "two-sum-sorted", RoomID: "problem-lighthouse", ChosenAt: late},
	}); err != nil {
		t.Fatal(err)
	}
	// …and a stale device replaying an older pick must not undo it.
	stale, err := repo.UpsertMemoryRoomChoices(ctx, owner, []MemoryRoomChoiceDTO{
		{ItemID: "two-sum-sorted", RoomID: "problem", ChosenAt: early.Add(-time.Hour)},
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(stale) != 1 || stale[0].RoomID != "problem-lighthouse" {
		t.Fatalf("stale push returned %+v, want the newer pick to survive", stale)
	}
	// The row's chosen_at must not walk backwards either, or the next stale
	// replay would win.
	if !stale[0].ChosenAt.Equal(late) {
		t.Fatalf("chosen_at = %s, want the newest pick time %s", stale[0].ChosenAt, late)
	}

	listed, err := repo.ListMemoryRoomChoices(ctx, owner, 100)
	if err != nil {
		t.Fatal(err)
	}
	rooms := map[string]string{}
	for _, choice := range listed {
		rooms[choice.ItemID] = choice.RoomID
	}
	if rooms["two-sum-sorted"] != "problem-lighthouse" {
		t.Fatalf("two-sum-sorted = %q, want problem-lighthouse", rooms["two-sum-sorted"])
	}
	if rooms["pattern-two-pointers"] != "two-pointers" {
		t.Fatalf("pattern-two-pointers = %q, want two-pointers", rooms["pattern-two-pointers"])
	}
}

func TestMemoryRoomChoicesAreOwnerScopedAndCascade(t *testing.T) {
	pool := memoryRoomTestPool(t)
	ctx := context.Background()
	mine := memoryRoomTestOwner(t, pool, "Memory room owner A")
	theirs := memoryRoomTestOwner(t, pool, "Memory room owner B")
	repo := TestRepository(database.NewDB(pool))
	now := time.Now().UTC().Truncate(time.Millisecond)

	if _, err := repo.UpsertMemoryRoomChoices(ctx, mine, []MemoryRoomChoiceDTO{
		{ItemID: "two-sum-sorted", RoomID: "problem", ChosenAt: now},
	}); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.UpsertMemoryRoomChoices(ctx, theirs, []MemoryRoomChoiceDTO{
		{ItemID: "two-sum-sorted", RoomID: "array", ChosenAt: now},
	}); err != nil {
		t.Fatal(err)
	}

	// Same item, two learners, two independent picks.
	listed, err := repo.ListMemoryRoomChoices(ctx, mine, 100)
	if err != nil {
		t.Fatal(err)
	}
	if len(listed) != 1 || listed[0].RoomID != "problem" {
		t.Fatalf("owner A sees %+v, want only its own pick", listed)
	}

	// Deleting the profile takes its picks with it via the account erasure plan.
	if err := eraseLearningTestAccount(ctx, pool, theirs); err != nil {
		t.Fatal(err)
	}
	var orphans int
	if err := pool.QueryRow(ctx, `
select count(*) from learn.memory_room_choices where profile_id = $1`, theirs).Scan(&orphans); err != nil {
		t.Fatal(err)
	}
	if orphans != 0 {
		t.Fatalf("%d rows survived the profile delete", orphans)
	}
}

func TestMemoryRoomChoicesRejectUnsluggedRoomIDsInTheDatabase(t *testing.T) {
	pool := memoryRoomTestPool(t)
	ctx := context.Background()
	owner := memoryRoomTestOwner(t, pool, "Memory room CHECK test")
	repo := TestRepository(database.NewDB(pool))
	now := time.Now().UTC()

	// The handler validates too; this proves the table is not merely trusting it,
	// so a future caller (backfill, admin tool) cannot write junk either.
	_, err := repo.UpsertMemoryRoomChoices(ctx, owner, []MemoryRoomChoiceDTO{
		{ItemID: "two-sum-sorted", RoomID: "Not A Slug", ChosenAt: now},
	})
	if err == nil {
		t.Fatal("expected the room_id CHECK to reject an unslugged id")
	}
	if !strings.Contains(err.Error(), "memory_room_choices_room_id_check") {
		t.Fatalf("error = %v, want the room_id check constraint", err)
	}

	if _, err := repo.UpsertMemoryRoomChoices(ctx, owner, []MemoryRoomChoiceDTO{
		{ItemID: "   ", RoomID: "problem", ChosenAt: now},
	}); err == nil {
		t.Fatal("expected the item_id CHECK to reject a blank id")
	}
}
