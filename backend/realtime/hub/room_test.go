package hub

import (
	"encoding/json"
	"fmt"
	"testing"
)

func TestSpectatorGalleryCapRejectsOverflow(t *testing.T) {
	h := New() // capacity 2
	h.Join("R", &rec{id: "p1"}, "")
	h.Join("R", &rec{id: "p2"}, "")

	// Fill the spectator gallery exactly to its cap; every one should get in.
	for i := 0; i < maxSpectators; i++ {
		s := &rec{id: fmt.Sprintf("s%d", i)}
		if role, ok := h.Join("R", s, ""); !ok || role != RoleSpectator {
			t.Fatalf("spectator %d join = (%v,%v), want (spectator,true)", i, role, ok)
		}
	}

	// One more spectator past the cap is rejected with room-full.
	over := &rec{id: "over"}
	if _, ok := h.Join("R", over, ""); ok {
		t.Fatal("a spectator past the gallery cap should be rejected")
	}
	if over.lastOfType("error") == nil {
		t.Fatal("the rejected spectator should receive an error message")
	}
}

func TestCapacityAllowsMorePlayersThenSpectators(t *testing.T) {
	h := New()
	opts := JoinOptions{Capacity: 4}

	wantRoles := []Role{RoleHost, RoleGuest, RolePlayer, RolePlayer}
	for i, want := range wantRoles {
		c := &rec{id: string(rune('a' + i))}
		role, ok := h.JoinWith("R", c, "", opts)
		if !ok || role != want {
			t.Fatalf("player %d join = (%v,%v), want (%v,true)", i, role, ok, want)
		}
	}

	// The fifth joiner overflows the four seats and becomes a spectator.
	fifth := &rec{id: "e"}
	role, ok := h.JoinWith("R", fifth, "", opts)
	if !ok || role != RoleSpectator {
		t.Fatalf("fifth join = (%v,%v), want (spectator,true)", role, ok)
	}
	w := fifth.lastOfType("welcome")
	if players, _ := w["players"].([]any); len(players) != 4 {
		t.Fatalf("welcome players = %v, want 4", w["players"])
	}
	if capVal, _ := w["capacity"].(float64); int(capVal) != 4 {
		t.Fatalf("welcome capacity = %v, want 4", w["capacity"])
	}
}

func TestCapacityIsClampedToBounds(t *testing.T) {
	h := New()
	// A wildly large request is clamped to maxCapacity; a 100th joiner still
	// can't take a seat beyond it.
	big := &rec{id: "big"}
	h.JoinWith("R", big, "", JoinOptions{Capacity: 999})
	w := big.lastOfType("welcome")
	if capVal, _ := w["capacity"].(float64); int(capVal) != maxCapacity {
		t.Fatalf("welcome capacity = %v, want %d (clamped)", w["capacity"], maxCapacity)
	}
}

func TestExplicitSpectatorDoesNotTakeAFreeSeat(t *testing.T) {
	h := New()
	host := &rec{id: "h"}
	if _, ok := h.Join("R", host, ""); !ok {
		t.Fatal("host join failed")
	}
	watcher := &rec{id: "w"}
	role, ok := h.JoinWith("R", watcher, "", JoinOptions{AsSpectator: true})
	if !ok || role != RoleSpectator {
		t.Fatalf("explicit spectator = (%v,%v), want (spectator,true) despite a free seat", role, ok)
	}
	// The free guest seat is still free: a later player takes it as guest.
	guest := &rec{id: "g"}
	if role, _ := h.Join("R", guest, ""); role != RoleGuest {
		t.Fatalf("next player role = %v, want guest (seat 1 still free)", role)
	}
}

func TestRelayAndStateReachSpectators(t *testing.T) {
	h := New()
	host := &rec{id: "h"}
	watcher := &rec{id: "w"}
	h.Join("R", host, "")
	h.JoinWith("R", watcher, "", JoinOptions{AsSpectator: true})

	h.Relay("R", host, json.RawMessage(`{"move":1}`))
	if watcher.lastOfType("relay") == nil {
		t.Fatal("spectator did not receive the relayed move")
	}

	h.SetState("R", host, json.RawMessage(`{"game":"tic-tac-toe"}`))
	st := watcher.lastOfType("state")
	if st == nil {
		t.Fatal("spectator did not receive the shared state broadcast")
	}
}

func TestIdenticalStateAcknowledgesHostWithoutBroadcastingAgain(t *testing.T) {
	h := New()
	host := &rec{id: "host"}
	guest := &rec{id: "guest"}
	h.Join("R", host, "")
	h.Join("R", guest, "")
	state := json.RawMessage(`{"game":"tic-tac-toe"}`)
	h.SetState("R", host, state)
	hostBefore, guestBefore := len(host.msgs), len(guest.msgs)

	h.SetState("R", host, state)

	if len(host.msgs) != hostBefore+1 || host.lastOfType("state") == nil {
		t.Fatal("the duplicate publish must still acknowledge the host")
	}
	if len(guest.msgs) != guestBefore {
		t.Fatal("the peer received a redundant whole-state broadcast")
	}
}

func TestSpectatorSeesStateOnJoin(t *testing.T) {
	h := New()
	host := &rec{id: "h"}
	h.Join("R", host, "")
	h.SetState("R", host, json.RawMessage(`{"game":"mind-meld"}`))

	watcher := &rec{id: "w"}
	h.JoinWith("R", watcher, "", JoinOptions{AsSpectator: true})
	w := watcher.lastOfType("welcome")
	state, _ := w["state"].(map[string]any)
	if state == nil || state["game"] != "mind-meld" {
		t.Fatalf("spectator welcome state = %v, want game=mind-meld", w["state"])
	}
}

func TestSpectatorClaimsFreeSeat(t *testing.T) {
	h := New()
	host := &rec{id: "h"}
	watcher := &rec{id: "w"}
	h.Join("R", host, "")
	h.JoinWith("R", watcher, "", JoinOptions{AsSpectator: true})

	h.SetSeat("R", watcher, true) // become a player
	if watcher.Role() != RoleGuest {
		t.Fatalf("watcher role after claiming seat = %v, want guest", watcher.Role())
	}
	// Everyone hears the role-change.
	if host.lastOfType("role-change") == nil {
		t.Fatal("host was not told the spectator claimed a seat")
	}
	rc := watcher.lastOfType("role-change")
	if rc == nil {
		t.Fatal("new player got no role-change for itself")
	}
	if peer, _ := rc["peer"].(map[string]any); peer["role"] != "guest" {
		t.Fatalf("role-change peer role = %v, want guest", rc["peer"])
	}
}

func TestSeatClaimRejectedWhenFull(t *testing.T) {
	h := New() // capacity 2
	h.Join("R", &rec{id: "h"}, "")
	h.Join("R", &rec{id: "g"}, "")
	watcher := &rec{id: "w"}
	h.Join("R", watcher, "") // overflow -> spectator

	h.SetSeat("R", watcher, true) // no free seat
	if watcher.Role() != RoleSpectator {
		t.Fatalf("watcher role = %v, want spectator (seats full)", watcher.Role())
	}
	if watcher.lastOfType("error") == nil {
		t.Fatal("claiming a full seat should surface an error")
	}
}

func TestPlayerStepsDownToSpectator(t *testing.T) {
	h := New()
	host := &rec{id: "h"}
	guest := &rec{id: "g"}
	h.Join("R", host, "")
	h.Join("R", guest, "")

	h.SetSeat("R", guest, false) // step down
	if guest.Role() != RoleSpectator {
		t.Fatalf("guest role after stepping down = %v, want spectator", guest.Role())
	}
	// The vacated seat is available again to a newcomer.
	newcomer := &rec{id: "n"}
	if role, _ := h.Join("R", newcomer, ""); role != RoleGuest {
		t.Fatalf("newcomer role = %v, want guest (vacated seat reused)", role)
	}
}

func TestHostLeavePromotesRemainingPlayer(t *testing.T) {
	h := New()
	host := &rec{id: "h"}
	guest := &rec{id: "g"}
	h.Join("R", host, "pid-host")
	h.Join("R", guest, "pid-guest")

	h.Leave("R", host)

	if guest.Role() != RoleHost {
		t.Fatalf("guest role after host leave = %v, want host", guest.Role())
	}
	if guest.lastOfType("role-change") == nil {
		t.Fatal("promoted guest should receive a role-change")
	}

	// Promoted host can publish shared state.
	h.SetState("R", guest, json.RawMessage(`{"game":"rps"}`))
	if guest.lastOfType("state") == nil {
		t.Fatal("promoted host should be able to publish state")
	}

	// Former host reconnecting with the old pid joins as a new player (guest),
	// not reclaiming host — the handoff already happened.
	hostAgain := &rec{id: "h2"}
	role, ok := h.Join("R", hostAgain, "pid-host")
	if !ok || role != RoleGuest {
		t.Fatalf("returning former host = (%v,%v), want (guest,true)", role, ok)
	}
	if guest.Role() != RoleHost {
		t.Fatalf("promoted host role = %v, want host (unchanged)", guest.Role())
	}
}

func TestReconnectingGuestStaysGuestWhileHostPresent(t *testing.T) {
	h := New()
	host := &rec{id: "h"}
	guest := &rec{id: "g"}
	h.Join("R", host, "pid-host")
	h.Join("R", guest, "pid-guest")

	// Guest blips: seat tombstoned with pid retained; host stays host.
	h.Leave("R", guest)

	guestAgain := &rec{id: "g2"}
	role, ok := h.Join("R", guestAgain, "pid-guest")
	if !ok || role != RoleGuest {
		t.Fatalf("reconnecting guest = (%v,%v), want (guest,true)", role, ok)
	}
	if host.Role() != RoleHost {
		t.Fatalf("host role = %v, want host (unchanged by guest's blip)", host.Role())
	}
}

func TestExplicitSpectatorOverridesPriorPlayerSeat(t *testing.T) {
	for _, disconnected := range []bool{false, true} {
		t.Run(fmt.Sprintf("disconnected=%v", disconnected), func(t *testing.T) {
			h := New()
			host := &rec{id: "host"}
			guest := &rec{id: "guest"}
			h.Join("R", host, "host-pid")
			h.Join("R", guest, "guest-pid")
			if disconnected {
				h.Leave("R", guest)
			}
			watcher := &rec{id: "watcher"}
			role, ok := h.JoinWith("R", watcher, "guest-pid", JoinOptions{AsSpectator: true})
			if !ok || role != RoleSpectator {
				t.Fatalf("explicit watcher = (%v, %v), want (spectator, true)", role, ok)
			}
			h.Leave("R", guest)
			reconnected := &rec{id: "watcher-reconnected"}
			if role, ok := h.Join("R", reconnected, "guest-pid"); !ok || role != RoleSpectator {
				t.Fatalf("watcher reconnect = (%v, %v), want (spectator, true)", role, ok)
			}
			newcomer := &rec{id: "newcomer"}
			if role, ok := h.Join("R", newcomer, "new-pid"); !ok || role != RoleGuest {
				t.Fatalf("released seat = (%v, %v), want (guest, true)", role, ok)
			}
		})
	}
}

func TestExplicitSpectatorFromHostPromotesRemainingPlayer(t *testing.T) {
	h := New()
	host := &rec{id: "host"}
	guest := &rec{id: "guest"}
	h.Join("R", host, "host-pid")
	h.Join("R", guest, "guest-pid")
	watcher := &rec{id: "watcher"}
	if role, ok := h.JoinWith("R", watcher, "host-pid", JoinOptions{AsSpectator: true}); !ok || role != RoleSpectator {
		t.Fatalf("former host watcher = (%v, %v), want (spectator, true)", role, ok)
	}
	if guest.Role() != RoleHost || guest.lastOfType("role-change") == nil {
		t.Fatal("remaining player was not promoted and notified")
	}
	h.Leave("R", host)
	h.SetState("R", guest, json.RawMessage(`{"game":"rps"}`))
	if watcher.lastOfType("state") == nil {
		t.Fatal("promoted host cannot publish state to the watcher")
	}
}

func TestHostSteppingDownPromotesRemainingPlayer(t *testing.T) {
	h := New()
	host := &rec{id: "host"}
	guest := &rec{id: "guest"}
	h.Join("R", host, "host-pid")
	h.Join("R", guest, "guest-pid")

	h.SetSeat("R", host, false)
	if host.Role() != RoleSpectator {
		t.Fatalf("host role after stepping down = %v, want spectator", host.Role())
	}
	if guest.Role() != RoleHost || guest.lastOfType("role-change") == nil {
		t.Fatal("remaining player was not promoted and notified")
	}
	h.SetState("R", guest, json.RawMessage(`{"game":"rps"}`))
	if host.lastOfType("state") == nil {
		t.Fatal("promoted host cannot publish state to the former host")
	}
}

func TestExplicitSpectatorRejectsFullGalleryWithoutEvictingPlayer(t *testing.T) {
	h := New()
	host := &rec{id: "host"}
	guest := &rec{id: "guest"}
	h.Join("R", host, "host-pid")
	h.Join("R", guest, "guest-pid")
	for i := 0; i < maxSpectators; i++ {
		h.Join("R", &rec{id: fmt.Sprintf("spectator-%d", i)}, "")
	}
	watcher := &rec{id: "watcher"}
	if _, ok := h.JoinWith("R", watcher, "guest-pid", JoinOptions{AsSpectator: true}); ok {
		t.Fatal("explicit watcher joined a full spectator gallery")
	}
	if guest.Role() != RoleGuest || guest.lastOfType("error") != nil {
		t.Fatal("rejected spectator join changed the existing player")
	}
}

func TestNormalizeRoomCode(t *testing.T) {
	cases := []struct {
		in, want string
	}{
		{"abcd", "ABCD"},
		{"AB-CD", "ABCD"},
		{"ab1o", "AB"}, // 1 and O stripped
		{"  xy-z! ", "XYZ"},
		{"", ""},
	}
	for _, tt := range cases {
		if got := NormalizeRoomCode(tt.in); got != tt.want {
			t.Errorf("NormalizeRoomCode(%q) = %q, want %q", tt.in, got, tt.want)
		}
	}
}

func TestRelayToHostReachesOnlyTheHost(t *testing.T) {
	h := New()
	host := &rec{id: "h"}
	guest := &rec{id: "g"}
	other := &rec{id: "o"}
	watcher := &rec{id: "w"}
	h.JoinWith("R", host, "", JoinOptions{Capacity: 4})
	h.JoinWith("R", guest, "", JoinOptions{Capacity: 4})
	h.JoinWith("R", other, "", JoinOptions{Capacity: 4})
	h.JoinWith("R", watcher, "", JoinOptions{AsSpectator: true})

	h.RelayToHost("R", guest, json.RawMessage(`{"ballot":3}`))
	got := host.lastOfType("relay")
	if got == nil || got["from"] != "g" {
		t.Fatalf("host relay = %v, want the guest's ballot", got)
	}
	if other.lastOfType("relay") != nil || watcher.lastOfType("relay") != nil {
		t.Fatal("a host-only relay reached another member")
	}

	// The host's own host-only frame goes nowhere.
	h.RelayToHost("R", host, json.RawMessage(`{"echo":1}`))
	if guest.lastOfType("relay") != nil {
		t.Fatal("the host's host-only frame was broadcast")
	}
}

func TestNewcomerDoesNotTakeADroppedPlayersSeatWhileAnotherIsFree(t *testing.T) {
	h := New()
	opts := JoinOptions{Capacity: 4}
	h.JoinWith("R", &rec{id: "h"}, "pid-host", opts)
	p := &rec{id: "p"}
	if role, _ := h.JoinWith("R", p, "pid-p", opts); role != RoleGuest {
		t.Fatalf("second joiner role = %v, want guest", role)
	}
	h.JoinWith("R", &rec{id: "r"}, "pid-r", opts)

	// p blips; a newcomer arrives before p reconnects.
	h.Leave("R", p)
	if role, ok := h.JoinWith("R", &rec{id: "q"}, "pid-q", opts); !ok || role != RolePlayer {
		t.Fatalf("newcomer role = (%v,%v), want (player,true): it took the dropped player's seat", role, ok)
	}
	if role, ok := h.JoinWith("R", &rec{id: "p2"}, "pid-p", opts); !ok || role != RoleGuest {
		t.Fatalf("reconnecting player role = (%v,%v), want (guest,true)", role, ok)
	}

	// With every other seat taken, a remembered seat still admits a newcomer.
	h.Leave("R", &rec{id: "p2"})
	full := &rec{id: "s"}
	if role, ok := h.JoinWith("R", full, "pid-s", opts); !ok || role != RoleGuest {
		t.Fatalf("newcomer into the last seat = (%v,%v), want (guest,true)", role, ok)
	}
}
