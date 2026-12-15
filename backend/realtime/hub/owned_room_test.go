package hub

import (
	"encoding/json"
	"testing"
	"time"
)

const ownerProfile = "9f1c2d3e-0000-4000-8000-000000000001"

// ownedRoom mints a code for ownerProfile the way /new does for a signed-in
// caller, so the room created under it is owned.
func ownedRoom(t *testing.T) (*Hub, string) {
	t.Helper()
	h := New()
	return h, h.FreshCodeFor(ownerProfile)
}

func roleChangesFor(c *rec, id string) int {
	n := 0
	for _, m := range c.decoded() {
		if m["t"] != "role-change" {
			continue
		}
		if peer, _ := m["peer"].(map[string]any); peer["id"] == id {
			n++
		}
	}
	return n
}

func TestOwnedRoomKeepsTheHostSeatWhenTheOwnerDrops(t *testing.T) {
	h, code := ownedRoom(t)
	owner := &rec{id: "o1"}
	guest := &rec{id: "g1"}
	second := &rec{id: "g2"}
	opts := JoinOptions{Capacity: 8}
	h.JoinWith(code, owner, ownerProfile, opts)
	h.JoinWith(code, guest, GuestPID("candidate"), opts)
	h.JoinWith(code, second, GuestPID("observer"), opts)

	// A reload or a network blip: the owner's socket closes.
	h.Leave(code, owner)

	if guest.Role() != RoleGuest {
		t.Fatalf("candidate role after the owner dropped = %v, want guest", guest.Role())
	}
	if second.Role() != RolePlayer {
		t.Fatalf("second guest role = %v, want player", second.Role())
	}
	if n := roleChangesFor(guest, "g1") + roleChangesFor(second, "g2"); n != 0 {
		t.Fatalf("%d role-change frames were sent; nobody may be promoted in an owned room", n)
	}
	if guest.lastOfType("peer-leave") == nil {
		t.Fatal("the room should still hear that the owner's connection left")
	}
	if pid, live := h.HostPID(code); !live || pid != ownerProfile {
		t.Fatalf("HostPID = %q, %v; the owner still holds the host seat", pid, live)
	}

	// With the seat empty nobody can publish over the room's state.
	before := len(guest.decoded())
	h.SetState(code, guest, json.RawMessage(`{"hijack":true}`))
	if len(guest.decoded()) != before {
		t.Fatal("a guest published shared state while the owner was away")
	}
}

func TestOwnedRoomOwnerReclaimsTheHostSeatWithTheRetainedState(t *testing.T) {
	h, code := ownedRoom(t)
	owner := &rec{id: "o1"}
	guest := &rec{id: "g1"}
	h.Join(code, owner, ownerProfile)
	h.Join(code, guest, GuestPID("candidate"))
	envelope := `{"v":1,"session":{"kind":"interview","sessionId":"sess-1","interviewRuntime":{"locked":true}}}`
	h.SetState(code, owner, json.RawMessage(envelope))

	h.Leave(code, owner)
	back := &rec{id: "o2"}
	role, ok := h.Join(code, back, ownerProfile)

	if !ok || role != RoleHost {
		t.Fatalf("returning owner = (%v,%v), want (host,true)", role, ok)
	}
	if guest.Role() != RoleGuest {
		t.Fatalf("candidate role after the owner returned = %v, want guest", guest.Role())
	}
	welcome := back.lastOfType("welcome")
	state, _ := json.Marshal(welcome["state"])
	var got, want any
	_ = json.Unmarshal(state, &got)
	_ = json.Unmarshal([]byte(envelope), &want)
	gotJSON, _ := json.Marshal(got)
	wantJSON, _ := json.Marshal(want)
	if string(gotJSON) != string(wantJSON) {
		t.Fatalf("welcome state = %s, want the retained envelope %s", gotJSON, wantJSON)
	}

	// And it is the host again in fact: it can publish.
	h.SetState(code, back, json.RawMessage(`{"v":1,"session":{"kind":"interview","sessionId":"sess-1"}}`))
	if guest.lastOfType("state") == nil {
		t.Fatal("the returning owner could not publish state")
	}
}

func TestOwnedRoomNeverSeatsAnyoneElseAsHost(t *testing.T) {
	h, code := ownedRoom(t)
	// The candidate reaches the room before the owner does.
	early := &rec{id: "g1"}
	if role, ok := h.Join(code, early, GuestPID("candidate")); !ok || role != RoleGuest {
		t.Fatalf("early guest = (%v,%v), want (guest,true)", role, ok)
	}
	// A guest cannot claim the owner's seat by choosing the owner's id as its
	// reconnect token: the transport namespaces every client-minted token.
	forged := &rec{id: "g2"}
	if role, _ := h.JoinWith(code, forged, GuestPID(ownerProfile), JoinOptions{}); role == RoleHost {
		t.Fatal("a guest token equal to the owner's profile id took the host seat")
	}
	// Another signed-in account is not the owner either.
	other := &rec{id: "u2"}
	if role, _ := h.Join(code, other, "another-profile"); role == RoleHost {
		t.Fatal("a different signed-in profile took the host seat")
	}
	// Nor can a spectator step into it.
	watcher := &rec{id: "w1"}
	h.JoinWith(code, watcher, GuestPID("watcher"), JoinOptions{AsSpectator: true})
	h.Leave(code, early)
	h.SetSeat(code, watcher, true)
	if watcher.Role() == RoleHost {
		t.Fatal("a spectator claimed the host seat of an owned room")
	}

	owner := &rec{id: "o1"}
	if role, ok := h.Join(code, owner, ownerProfile); !ok || role != RoleHost {
		t.Fatalf("owner = (%v,%v), want (host,true)", role, ok)
	}
}

func TestOwnedRoomIsReapedWhenTheOwnerNeverReturns(t *testing.T) {
	h, code := ownedRoom(t)
	owner := &rec{id: "o1"}
	guest := &rec{id: "g1"}
	h.Join(code, owner, ownerProfile)
	h.Join(code, guest, GuestPID("candidate"))

	h.Leave(code, owner)
	if h.RoomCount() != 1 {
		t.Fatalf("rooms = %d while a guest is still connected, want 1", h.RoomCount())
	}
	// The kept seat is a tombstone, not a connection: the room empties and is
	// deleted exactly as before once the last socket goes.
	h.Leave(code, guest)
	if h.RoomCount() != 0 {
		t.Fatalf("rooms = %d after everyone left, want 0 (owner tombstone leaked the room)", h.RoomCount())
	}
	if _, live := h.HostPID(code); live {
		t.Fatal("an emptied owned room still reads as live")
	}

	// Owner alone: the room goes with its only connection.
	h2, code2 := ownedRoom(t)
	solo := &rec{id: "o1"}
	h2.Join(code2, solo, ownerProfile)
	h2.Leave(code2, solo)
	if h2.RoomCount() != 0 {
		t.Fatalf("rooms = %d after a lone owner left, want 0", h2.RoomCount())
	}
}

func TestOwnershipIsFixedWhenTheRoomIsCreated(t *testing.T) {
	h := New()
	now := time.Unix(1_700_000_000, 0)
	h.issued.now = func() time.Time { return now }
	code := h.FreshCodeFor(ownerProfile)
	owner := &rec{id: "o1"}
	guest := &rec{id: "g1"}
	h.Join(code, owner, ownerProfile)
	h.Join(code, guest, GuestPID("candidate"))

	// The reservation lapses during a long interview; the live room stays owned.
	now = now.Add(IssuedCodeTTL + time.Minute)
	if _, ok := h.IssuedTo(code); ok {
		t.Fatal("test setup: the reservation should have lapsed")
	}
	h.Leave(code, owner)
	if guest.Role() != RoleGuest {
		t.Fatalf("guest role = %v after the reservation lapsed, want guest", guest.Role())
	}
	if role, _ := h.Join(code, &rec{id: "o2"}, ownerProfile); role != RoleHost {
		t.Fatalf("returning owner role = %v, want host", role)
	}
}

func TestUnownedRoomStillPromotesWhenTheHostLeaves(t *testing.T) {
	h := New()
	// A guest's /new call reserves nothing, so the room it opens is unowned.
	code := h.FreshCodeFor("")
	host := &rec{id: "h"}
	guest := &rec{id: "g"}
	h.Join(code, host, GuestPID("a"))
	h.Join(code, guest, GuestPID("b"))

	h.Leave(code, host)

	if guest.Role() != RoleHost {
		t.Fatalf("guest role after host leave = %v, want host (arcade promotion)", guest.Role())
	}
	if roleChangesFor(guest, "g") != 1 {
		t.Fatal("the promoted player should hear its role change")
	}
	if role, _ := h.Join(code, &rec{id: "h2"}, GuestPID("a")); role != RoleGuest {
		t.Fatalf("former host rejoined as %v, want guest: the handoff sticks", role)
	}
}

// The /new reservation lapses after IssuedCodeTTL, and a personal room's code
// never had one. The transport names the interview's owner on every join, so
// an approved candidate who opens the room first still does not take the host
// seat, and the interviewer gets it when they arrive.
func TestRoomOwnerNamedOnJoinOutlivesTheReservation(t *testing.T) {
	h, code := ownedRoom(t)
	h.issued.now = func() time.Time { return time.Now().Add(IssuedCodeTTL + time.Minute) }
	if issuer, ok := h.IssuedTo(code); ok {
		t.Fatalf("reservation for %q should have lapsed", issuer)
	}
	opts := JoinOptions{Capacity: 4, Owner: ownerProfile}
	candidate := &rec{id: "c1"}
	if role, ok := h.JoinWith(code, candidate, GuestPID("candidate"), opts); !ok || role == RoleHost {
		t.Fatalf("candidate who opened the room: role=%q ok=%v; the host seat is the interviewer's", role, ok)
	}
	owner := &rec{id: "o1"}
	if role, ok := h.JoinWith(code, owner, ownerProfile, opts); !ok || role != RoleHost {
		t.Fatalf("interviewer: role=%q ok=%v, want host", role, ok)
	}
}

func TestRoomLearnsItsOwnerFromAJoinWhileTheHostSeatIsTheirs(t *testing.T) {
	h := New()
	owner := &rec{id: "o1"}
	// The owner opened the code as a plain room, then bound it to an interview.
	h.JoinWith("PLAINROOM", owner, ownerProfile, JoinOptions{Capacity: 4})
	h.Leave("PLAINROOM", owner)
	h.JoinWith("PLAINROOM", &rec{id: "w1"}, GuestPID("watcher"), JoinOptions{Capacity: 4, AsSpectator: true})

	candidate := &rec{id: "c1"}
	if role, _ := h.JoinWith("PLAINROOM", candidate, GuestPID("candidate"), JoinOptions{Capacity: 4, Owner: ownerProfile}); role == RoleHost {
		t.Fatal("a candidate took the interviewer's host seat in a room that predates the binding")
	}
	back := &rec{id: "o2"}
	if role, _ := h.JoinWith("PLAINROOM", back, ownerProfile, JoinOptions{Capacity: 4, Owner: ownerProfile}); role != RoleHost {
		t.Fatalf("interviewer back in their room: role=%q, want host", role)
	}
}

// A guest who opens the owner's board first with a small ?cap= must not cap
// it: the owner's join raises the room to the owner's size, so the next
// joiner is seated rather than parked as a spectator.
func TestOwnedRoomOwnerRaisesACapacityAGuestSetFirst(t *testing.T) {
	h, code := ownedRoom(t)
	early := &rec{id: "g1"}
	owner := &rec{id: "o1"}
	third := &rec{id: "g2"}
	h.JoinWith(code, early, GuestPID("early"), JoinOptions{Capacity: 2})
	h.JoinWith(code, owner, ownerProfile, JoinOptions{Capacity: 10})
	role, ok := h.JoinWith(code, third, GuestPID("third"), JoinOptions{Capacity: 10})
	if !ok || role != RolePlayer {
		t.Fatalf("third joiner role = %v, %v; want a player seat in the owner's 10-seat room", role, ok)
	}
}

func TestKickDisconnectedSeatedPlayerBansTombstoneAndFiresOnKick(t *testing.T) {
	const memberProfile = "9f1c2d3e-0000-4000-8000-000000000002"
	h, code := ownedRoom(t)
	var kicked []string
	h.OnKick(func(c, pid string) { kicked = append(kicked, c+"/"+pid) })

	owner := &rec{id: "o1"}
	member := &rec{id: "m1"}
	livePeer := &rec{id: "m2"}
	opts := JoinOptions{Capacity: 4}
	h.JoinWith(code, owner, ownerProfile, opts)
	h.JoinWith(code, member, memberProfile, opts)
	h.JoinWith(code, livePeer, "9f1c2d3e-0000-4000-8000-000000000003", opts)

	// Member disconnects, leaving a reconnect tombstone in seat 1.
	h.Leave(code, member)

	// Host kicks the disconnected member by profile pid.
	if !h.Kick(code, owner, memberProfile) {
		t.Fatal("Kick returned false for disconnected seat tombstone")
	}
	if len(kicked) != 1 || kicked[0] != code+"/"+memberProfile {
		t.Fatalf("OnKick heard %v, want [%s/%s]", kicked, code, memberProfile)
	}

	rejoin := &rec{id: "m1-back"}
	if _, ok := h.JoinWith(code, rejoin, memberProfile, opts); ok {
		t.Fatal("banned disconnected member rejoined via tombstone")
	}

	// Live kick must immediately sever room membership before Leave runs so the
	// kicked socket cannot relay another frame to the owner.
	if !h.KickID(code, owner, "m2") {
		t.Fatal("KickID on live peer returned false")
	}
	before := len(owner.decoded())
	h.Relay(code, livePeer, json.RawMessage(`{"afterKick":true}`))
	if len(owner.decoded()) != before {
		t.Fatal("kicked peer relayed a frame before Leave ran")
	}
}
