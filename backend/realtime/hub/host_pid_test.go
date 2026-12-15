package hub

import (
	"encoding/json"
	"testing"
)

func TestHostPIDReportsTheHostSeatAcrossReconnects(t *testing.T) {
	h := New()
	if _, live := h.HostPID("ROOM"); live {
		t.Fatal("unknown room reported live")
	}
	host := &rec{id: "c1"}
	guest := &rec{id: "c2"}
	h.Join("ROOM", host, "host-pid")
	h.Join("ROOM", guest, "guest-pid")
	if pid, live := h.HostPID("ROOM"); !live || pid != "host-pid" {
		t.Fatalf("HostPID = %q, %v; want host-pid, true", pid, live)
	}
	h.Leave("ROOM", guest)
	h.Leave("ROOM", host)
	if _, live := h.HostPID("ROOM"); live {
		t.Fatal("emptied room still reported live")
	}
}

// RoomAccess is what decides whether a collab peer may write the room's
// document: the host seat, whether the caller only watches, and the envelope
// the host last published (which carries the board lock).
func TestRoomAccessReportsHostSpectatorsAndTheHostsState(t *testing.T) {
	h := New()
	if _, _, _, live := h.RoomAccess("ROOM", "host-pid"); live {
		t.Fatal("unknown room reported live")
	}
	host := &rec{id: "c1"}
	guest := &rec{id: "c2"}
	watcher := &rec{id: "c3"}
	h.Join("ROOM", host, "host-pid")
	h.Join("ROOM", guest, "guest-pid")
	h.JoinWith("ROOM", watcher, "watcher-pid", JoinOptions{AsSpectator: true})

	hostPID, spectator, state, live := h.RoomAccess("ROOM", "watcher-pid")
	if !live || hostPID != "host-pid" || !spectator || state != nil {
		t.Fatalf("watcher: host=%q spectator=%v state=%s live=%v", hostPID, spectator, state, live)
	}
	for _, pid := range []string{"guest-pid", "host-pid", "", "stranger"} {
		if _, spectator, _, _ := h.RoomAccess("ROOM", pid); spectator {
			t.Fatalf("%q reported as a spectator", pid)
		}
	}

	// Only the host's publish is retained, and the caller gets its own copy of
	// the envelope's v and session alone: the board mirrored after them is
	// not copied on every mint.
	const policy = `{"v":1,"session":{"kind":"collab","interviewRuntime":{"locked":true}}}`
	h.SetState("ROOM", guest, json.RawMessage(`{"forged":true}`))
	h.SetState("ROOM", host, json.RawMessage(`{"v":1,"session":{"kind":"collab","interviewRuntime":{"locked":true}},"canvas":{"nodes":["big"]}}`))
	_, _, state, _ = h.RoomAccess("ROOM", "guest-pid")
	if string(state) != policy {
		t.Fatalf("state = %s, want %s", state, policy)
	}
	state[0] = 'X'
	if _, _, again, _ := h.RoomAccess("ROOM", "guest-pid"); string(again) != policy {
		t.Fatalf("caller mutated the room's state: %s", again)
	}
	// A game's state is no envelope and says nothing about guests.
	h.SetState("ROOM", host, json.RawMessage(`{"v":1}`))
	if _, _, game, _ := h.RoomAccess("ROOM", "guest-pid"); game != nil {
		t.Fatalf("non-envelope state = %s, want nil", game)
	}

	// A watcher who takes a seat stops being a spectator.
	h.Leave("ROOM", guest)
	h.SetSeat("ROOM", watcher, true)
	if _, spectator, _, _ := h.RoomAccess("ROOM", "watcher-pid"); spectator {
		t.Fatal("seated watcher still reported as a spectator")
	}

	h.Leave("ROOM", watcher)
	h.Leave("ROOM", host)
	if _, _, _, live := h.RoomAccess("ROOM", "host-pid"); live {
		t.Fatal("emptied room still reported live")
	}
}
