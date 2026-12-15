package hub

import "testing"

func assertSpectatorTailCleared(t *testing.T, r *room) {
	t.Helper()
	r.mu.Lock()
	defer r.mu.Unlock()
	for i, entry := range r.spectators[len(r.spectators):cap(r.spectators)] {
		if entry.sender != nil || entry.pid != "" {
			t.Fatalf("spectator backing slot %d still retains a member", len(r.spectators)+i)
		}
	}
}

func TestSpectatorLeaveReleasesBackingSlot(t *testing.T) {
	h := New()
	h.Join("R", &rec{id: "host"}, "host")
	watcher := &rec{id: "watcher"}
	h.JoinWith("R", watcher, "watcher", JoinOptions{AsSpectator: true})
	r := h.getRoom("R")

	h.Leave("R", watcher)
	assertSpectatorTailCleared(t, r)
}

func TestSpectatorSeatClaimReleasesBackingSlot(t *testing.T) {
	h := New()
	h.Join("R", &rec{id: "host"}, "host")
	watcher := &rec{id: "watcher"}
	h.JoinWith("R", watcher, "watcher", JoinOptions{AsSpectator: true})
	r := h.getRoom("R")

	h.SetSeat("R", watcher, true)
	assertSpectatorTailCleared(t, r)
}
