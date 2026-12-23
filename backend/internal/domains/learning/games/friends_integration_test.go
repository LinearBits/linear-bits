//go:build integration

package games

import (
	"context"
	"errors"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// Integration test — skipped unless TEST_DATABASE_URL is set.
func TestListFriendsShowsTheAddresseeTheirPendingRequests(t *testing.T) {
	pool := gamesTestPool(t)
	ctx := context.Background()
	repo := TestRepository(database.NewDB(pool))
	me := gamesTestProfile(t, pool, "Friend list addressee")
	requester := gamesTestProfile(t, pool, "Friend list requester")
	if err := repo.AddFriend(ctx, requester, me, "pending"); err != nil {
		t.Fatal(err)
	}

	list, err := repo.ListFriends(ctx, me)
	if err != nil {
		t.Fatal(err)
	}
	if len(list) != 1 || list[0]["profile_id"] != requester || list[0]["direction"] != "incoming" || list[0]["status"] != "pending" {
		t.Fatalf("addressee list = %v, want the requester's pending request marked incoming", list)
	}
	sent, err := repo.ListFriends(ctx, requester)
	if err != nil {
		t.Fatal(err)
	}
	if len(sent) != 1 || sent[0]["direction"] != "outgoing" {
		t.Fatalf("requester list = %v, want one outgoing request", sent)
	}
}

// Integration test — skipped unless TEST_DATABASE_URL is set.
func TestAddFriendRefusesGuestsAndCapsDailyRequests(t *testing.T) {
	pool := gamesTestPool(t)
	ctx := context.Background()
	repo := TestRepository(database.NewDB(pool))
	requester := gamesTestProfile(t, pool, "Friend cap requester")

	var guest string
	if err := pool.QueryRow(ctx, `
insert into public.profiles (display_name, is_anonymous) values ('Friend cap guest', true)
returning id::text`).Scan(&guest); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where id = $1::uuid`, guest)
	})
	if err := repo.AddFriend(ctx, requester, guest, "pending"); !errors.Is(err, ErrFriendNotFound) {
		t.Fatalf("request to a guest err=%v, want ErrFriendNotFound", err)
	}

	if _, err := pool.Exec(ctx, `
with targets as (
  insert into public.profiles (display_name, is_anonymous)
  select 'Friend cap target ' || n, false from generate_series(1, $2::int) n
  returning id
)
insert into public.friends (profile_id, friend_profile_id, status)
select $1::uuid, id, 'pending' from targets`, requester, maxFriendRequestsPerDay); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where display_name like 'Friend cap target %'`)
	})
	one := gamesTestProfile(t, pool, "Friend cap one too many")
	if err := repo.AddFriend(ctx, requester, one, "pending"); !errors.Is(err, ErrFriendRequestLimit) {
		t.Fatalf("request past the daily cap err=%v, want ErrFriendRequestLimit", err)
	}
}

// Integration test — skipped unless TEST_DATABASE_URL is set.
// Each requester is capped per day, but not how many requesters there are: the
// addressee's list carries only the newest maxIncomingFriendRequests of them,
// and still every row the addressee owns.
func TestListFriendsBoundsIncomingRequests(t *testing.T) {
	pool := gamesTestPool(t)
	ctx := context.Background()
	repo := TestRepository(database.NewDB(pool))
	me := gamesTestProfile(t, pool, "Friend swarm addressee")
	mine := gamesTestProfile(t, pool, "Friend swarm own request")
	if err := repo.AddFriend(ctx, me, mine, "pending"); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
with swarm as (
  insert into public.profiles (display_name, is_anonymous)
  select 'Friend swarm requester ' || n, false from generate_series(1, $2::int) n
  returning id
)
insert into public.friends (profile_id, friend_profile_id, status)
select id, $1::uuid, 'pending' from swarm`, me, maxIncomingFriendRequests+25); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where display_name like 'Friend swarm requester %'`)
	})

	list, err := repo.ListFriends(ctx, me)
	if err != nil {
		t.Fatal(err)
	}
	incoming, outgoing := 0, 0
	for _, row := range list {
		if row["direction"] == "incoming" {
			incoming++
		} else {
			outgoing++
		}
	}
	if incoming != maxIncomingFriendRequests || outgoing != 1 {
		t.Fatalf("list = %d incoming, %d outgoing; want %d incoming and the one own request",
			incoming, outgoing, maxIncomingFriendRequests)
	}
}
