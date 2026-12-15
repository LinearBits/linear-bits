package hub

import (
	"encoding/json"
	"fmt"
	"testing"
)

var (
	boardMember = JoinOptions{Capacity: 10, MembersOnly: true, Member: true}
	boardGuest  = JoinOptions{Capacity: 10, MembersOnly: true}
)

func TestMembersOnlyBoardSeatsTenEditors(t *testing.T) {
	h := New()
	for i := 0; i < 10; i++ {
		c := &rec{id: fmt.Sprintf("editor-%d", i)}
		role, ok := h.JoinWith("BOARD", c, fmt.Sprintf("profile-%d", i), boardMember)
		want := RolePlayer
		if i == 0 {
			want = RoleHost
		} else if i == 1 {
			want = RoleGuest
		}
		if !ok || role != want {
			t.Fatalf("editor %d join = (%q, %v), want (%q, true)", i, role, ok, want)
		}
		if players := c.lastOfType("welcome")["players"].([]any); len(players) != i+1 {
			t.Fatalf("editor %d sees %d active seats, want %d", i, len(players), i+1)
		}
	}
	watcher := &rec{id: "watcher"}
	if role, ok := h.JoinWith("BOARD", watcher, "profile-watcher", boardMember); !ok || role != RoleSpectator {
		t.Fatalf("eleventh member join = (%q, %v), want spectator", role, ok)
	}
}

func refusedSignIn(t *testing.T, c *rec) {
	t.Helper()
	msg := c.lastOfType("error")
	if msg == nil || msg["msg"] != errSignInRequired {
		t.Fatalf("got %v, want a %q refusal", c.decoded(), errSignInRequired)
	}
	if c.lastOfType("welcome") != nil {
		t.Fatal("a refused joiner was welcomed into the room")
	}
}

func TestMembersOnlyRoomRefusesJoinersWithoutAnAccount(t *testing.T) {
	h := New()
	host := &rec{id: "host"}
	if role, ok := h.JoinWith("BOARD", host, "profile-host", boardMember); !ok || role != RoleHost {
		t.Fatalf("member opening the board: role=%q ok=%v", role, ok)
	}
	h.SetState("BOARD", host, json.RawMessage(`{"board":"secret"}`))

	for _, opts := range []JoinOptions{
		{},                  // a client that leaves the flag off
		{AsSpectator: true}, // ...or only asks to watch
		boardGuest,          // ...or asks for the board without an account
	} {
		anon := &rec{id: "anon"}
		if _, ok := h.JoinWith("BOARD", anon, GuestPID("anon"), opts); ok {
			t.Fatalf("a joiner without an account got in with %+v", opts)
		}
		refusedSignIn(t, anon)
	}
	if n := len(host.decoded()); host.lastOfType("peer-join") != nil {
		t.Fatalf("the host heard a refused joiner arrive (%d frames)", n)
	}

	teammate := &rec{id: "teammate"}
	if role, ok := h.JoinWith("BOARD", teammate, "profile-teammate", JoinOptions{Member: true}); !ok || role != RoleGuest {
		t.Fatalf("a signed-in teammate: role=%q ok=%v", role, ok)
	}
}

func TestMembersOnlyRoomCannotBeOpenedWithoutAnAccount(t *testing.T) {
	h := New()
	anon := &rec{id: "anon"}
	if _, ok := h.JoinWith("BOARD", anon, GuestPID("anon"), boardGuest); ok {
		t.Fatal("a members-only room opened for a joiner without an account")
	}
	refusedSignIn(t, anon)
	if n := h.RoomCount(); n != 0 {
		t.Fatalf("RoomCount = %d: a refused opener left an empty room behind", n)
	}
	host := &rec{id: "host"}
	if role, ok := h.JoinWith("BOARD", host, "profile-host", boardMember); !ok || role != RoleHost {
		t.Fatalf("the member who opens it after: role=%q ok=%v", role, ok)
	}
}

// Someone without an account who knows a board's code opens it first, as a
// seat and as a watcher. The board's people arriving turns the room
// members-only and drops both before they hear anything more.
func TestMembersOnlyJoinDropsWhoeverOpenedTheCodeWithoutAnAccount(t *testing.T) {
	h := New()
	squatter := &rec{id: "squatter"}
	watcher := &rec{id: "watcher"}
	if role, _ := h.JoinWith("BOARD", squatter, GuestPID("squat"), JoinOptions{Capacity: 8}); role != RoleHost {
		t.Fatalf("squatter role = %q", role)
	}
	h.JoinWith("BOARD", watcher, GuestPID("watch"), JoinOptions{AsSpectator: true})

	host := &rec{id: "host"}
	role, ok := h.JoinWith("BOARD", host, "profile-host", boardMember)
	if !ok || role != RoleHost {
		t.Fatalf("the board's host: role=%q ok=%v, want the host seat", role, ok)
	}
	for _, c := range []*rec{squatter, watcher} {
		if !c.isClosed() {
			t.Fatalf("%s is still connected to a members-only room", c.id)
		}
		if msg := c.lastOfType("error"); msg == nil || msg["msg"] != errSignInRequired {
			t.Fatalf("%s got %v, want %q", c.id, c.decoded(), errSignInRequired)
		}
	}
	welcome := host.lastOfType("welcome")
	if players := welcome["players"].([]any); len(players) != 1 {
		t.Fatalf("welcome lists %d players, want only the host", len(players))
	}
	if spectators := welcome["spectators"].([]any); len(spectators) != 0 {
		t.Fatalf("welcome lists %d spectators, want none", len(spectators))
	}

	before := len(squatter.decoded()) + len(watcher.decoded())
	h.SetState("BOARD", host, json.RawMessage(`{"board":"secret"}`))
	h.Relay("BOARD", host, json.RawMessage(`{"cursor":[1,2]}`))
	if after := len(squatter.decoded()) + len(watcher.decoded()); after != before {
		t.Fatal("a dropped connection still received the board's state or presence")
	}

	// Their socket teardown runs Leave later; it must not disturb the room.
	h.Leave("BOARD", squatter)
	h.Leave("BOARD", watcher)
	if host.Role() != RoleHost {
		t.Fatalf("host role after the late leaves = %q", host.Role())
	}

	back := &rec{id: "squatter-2"}
	if _, ok := h.JoinWith("BOARD", back, GuestPID("squat"), JoinOptions{}); ok {
		t.Fatal("the dropped squatter reclaimed its seat by pid")
	}
}

func TestMembersOnlyUpgradeKeepsSignedInPeopleAndPromotesOne(t *testing.T) {
	h := New()
	anonHost := &rec{id: "anon-host"}
	member := &rec{id: "member"}
	h.JoinWith("BOARD", anonHost, GuestPID("anon"), JoinOptions{Capacity: 8})
	// A signed-in teammate on an older client, without the flag.
	h.JoinWith("BOARD", member, "profile-member", JoinOptions{Capacity: 8, Member: true})

	arriving := &rec{id: "arriving"}
	if role, ok := h.JoinWith("BOARD", arriving, "profile-arriving", boardMember); !ok || role != RoleGuest {
		t.Fatalf("arriving member role=%q ok=%v, want a guest seat", role, ok)
	}
	if !anonHost.isClosed() {
		t.Fatal("the host without an account was not dropped")
	}
	if member.isClosed() || member.Role() != RoleHost {
		t.Fatalf("the signed-in teammate: closed=%v role=%q, want promoted to host", member.isClosed(), member.Role())
	}
}

func TestOpenRoomsAreUnchanged(t *testing.T) {
	h := New()
	a, b, w := &rec{id: "a"}, &rec{id: "b"}, &rec{id: "w"}
	if role, ok := h.Join("GAME", a, GuestPID("a")); !ok || role != RoleHost {
		t.Fatalf("a: role=%q ok=%v", role, ok)
	}
	if role, ok := h.Join("GAME", b, GuestPID("b")); !ok || role != RoleGuest {
		t.Fatalf("b: role=%q ok=%v", role, ok)
	}
	if role, ok := h.JoinWith("GAME", w, "", JoinOptions{AsSpectator: true}); !ok || role != RoleSpectator {
		t.Fatalf("w: role=%q ok=%v", role, ok)
	}
}

func TestSeatSwapsKeepTheAccountMark(t *testing.T) {
	h := New()
	host := &rec{id: "host"}
	member := &rec{id: "member"}
	h.JoinWith("BOARD", host, "profile-host", boardMember)
	h.JoinWith("BOARD", member, "profile-member", JoinOptions{Member: true, AsSpectator: true})
	h.SetSeat("BOARD", member, true)
	h.SetSeat("BOARD", member, false)
	h.SetSeat("BOARD", member, true)
	h.Leave("BOARD", host)
	if member.Role() != RoleHost || member.isClosed() {
		t.Fatalf("member after swaps and the host leaving: role=%q closed=%v", member.Role(), member.isClosed())
	}
	r := h.getRoom("BOARD")
	r.mu.Lock()
	defer r.mu.Unlock()
	if !r.accounts[0] {
		t.Fatal("the promoted host lost its account mark")
	}
}

// A dropped connection's socket takes a while to finish closing, and its read
// pump keeps delivering frames until then. It still carries the host role it
// had, but it is no longer in the room: it must not publish state, relay, or
// kick the board's people, and the state it published before the board turned
// members-only must not be handed to them.
func TestDroppedSquatterKeepsNoAuthorityOverTheBoard(t *testing.T) {
	h := New()
	squatter := &rec{id: "squatter"}
	h.JoinWith("BOARD", squatter, GuestPID("squat"), JoinOptions{Capacity: 8})
	h.SetState("BOARD", squatter, json.RawMessage(`{"planted":true}`))

	host := &rec{id: "host"}
	if role, ok := h.JoinWith("BOARD", host, "profile-host", boardMember); !ok || role != RoleHost {
		t.Fatalf("the board's host: role=%q ok=%v", role, ok)
	}
	if welcome := host.lastOfType("welcome"); welcome["state"] != nil {
		t.Fatalf("the board's host was welcomed with the squatter's state %v", welcome["state"])
	}
	before := len(host.decoded())
	h.SetState("BOARD", squatter, json.RawMessage(`{"planted":"again"}`))
	h.Relay("BOARD", squatter, json.RawMessage(`{"spam":1}`))
	h.RelayToHost("BOARD", squatter, json.RawMessage(`{"spam":2}`))
	if h.Kick("BOARD", squatter, "profile-host") {
		t.Fatal("the dropped squatter kicked the board's host")
	}
	if host.isClosed() {
		t.Fatal("the board's host was disconnected by the dropped squatter")
	}
	if after := len(host.decoded()); after != before {
		t.Fatalf("the board's host received %d frames from a dropped connection", after-before)
	}

	late := &rec{id: "late"}
	h.JoinWith("BOARD", late, "profile-late", boardMember)
	if welcome := late.lastOfType("welcome"); welcome["state"] != nil {
		t.Fatalf("a later member was welcomed with state %v", welcome["state"])
	}
}
