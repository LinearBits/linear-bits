package hub

import (
	"encoding/json"
	"fmt"
	"strings"
	"testing"

	"golang.org/x/time/rate"
)

func errorsOf(c *rec) []string {
	var out []string
	for _, m := range c.decoded() {
		if m["t"] == typeError {
			out = append(out, fmt.Sprint(m["msg"]))
		}
	}
	return out
}

func relaysTo(c *rec) int {
	n := 0
	for _, m := range c.decoded() {
		if m["t"] == typeRelay {
			n++
		}
	}
	return n
}

// A peer's connection id restarts at c1 with the process, so clients key
// authorship on the stable pid; a guest's reconnect token is its seat
// credential and must never reach anyone.
func TestRosterShowsProfilePidsButNeverAGuestToken(t *testing.T) {
	h := New()
	host := &rec{id: "c1", name: "Host"}
	guest := &rec{id: "c2", name: "Guest"}
	h.Join("ROOM", host, "profile-host")
	h.Join("ROOM", guest, GuestPID("secret-token"))

	welcome := guest.lastOfType(typeWelcome)
	if self := welcome["self"].(map[string]any); self["pid"] != nil {
		t.Fatalf("a guest's own token was echoed in its welcome: %v", self)
	}
	players := welcome["players"].([]any)
	if pid := players[0].(map[string]any)["pid"]; pid != "profile-host" {
		t.Fatalf("host pid in roster = %v, want profile-host", pid)
	}
	join := host.lastOfType(typePeerJoin)["peer"].(map[string]any)
	if _, shown := join["pid"]; shown {
		t.Fatalf("a guest's token reached the host: %v", join)
	}
	for _, m := range host.decoded() {
		if raw, _ := json.Marshal(m); strings.Contains(string(raw), "secret-token") {
			t.Fatalf("guest token leaked: %s", raw)
		}
	}
}

// The host's client only knows connection ids. A kick by id closes that peer,
// keeps its pid out of the room while it lives, and reports the pid so the
// transport can keep it out for good.
func TestKickByIDBansThePidAndReportsIt(t *testing.T) {
	h := New()
	var kicked []string
	h.OnKick(func(code, pid string) { kicked = append(kicked, code+"/"+pid) })
	host := &rec{id: "c1"}
	guest := &rec{id: "c2"}
	h.JoinWith("BOARD", host, "profile-host", boardMember)
	h.JoinWith("BOARD", guest, "profile-guest", boardMember)

	if h.KickID("BOARD", guest, "c1") {
		t.Fatal("a guest kicked the host")
	}
	if !h.KickID("BOARD", host, "c2") || !guest.isClosed() {
		t.Fatal("host could not remove the guest by connection id")
	}
	h.Leave("BOARD", guest)
	if len(kicked) != 1 || kicked[0] != "BOARD/profile-guest" {
		t.Fatalf("OnKick heard %v", kicked)
	}

	back := &rec{id: "c3"}
	if _, ok := h.JoinWith("BOARD", back, "profile-guest", boardMember); ok {
		t.Fatal("a removed member rejoined the live room")
	}
	if got := errorsOf(back); len(got) != 1 || got[0] != errKicked {
		t.Fatalf("rejoin refusal = %v, want %q", got, errKicked)
	}
	if h.KickID("BOARD", host, "c1") {
		t.Fatal("host kicked itself")
	}
}

// Summon pins every viewer's canvas to the sender's viewport: only the host's
// reaches anyone, whatever seat the sender holds.
func TestOnlyTheHostsSummonIsRelayed(t *testing.T) {
	h := New()
	host := &rec{id: "h"}
	guest := &rec{id: "g"}
	watcher := &rec{id: "w"}
	h.Join("ROOM", host, "profile-host")
	h.Join("ROOM", guest, "profile-guest")
	h.JoinWith("ROOM", watcher, "profile-watcher", JoinOptions{AsSpectator: true})

	summon := json.RawMessage(`{"__canvas":"summon","on":true}`)
	h.Relay("ROOM", guest, summon)
	h.Relay("ROOM", watcher, summon)
	if relaysTo(host) != 0 {
		t.Fatalf("a non-host summon reached the host: %v", host.decoded())
	}
	// A different spelling is not a summon to the client, so it passes as-is.
	h.Relay("ROOM", guest, json.RawMessage(`{"__Canvas":"summon","on":true}`))
	if relaysTo(host) != 1 {
		t.Fatal("an ordinary frame mentioning summon was dropped")
	}
	h.Relay("ROOM", host, summon)
	if relaysTo(guest) != 1 || relaysTo(watcher) != 2 {
		t.Fatal("the host's summon did not reach the room")
	}
	// The client's JSON.parse unescapes the kind and the tag, so an escaped
	// spelling is the same summon and must not slip past the hub.
	for _, escaped := range []string{
		`{"__canvas":"summ\u006fn","on":true}`,
		`{"\u005f_canvas":"summ\u006fn","on":true}`,
	} {
		h.Relay("ROOM", guest, json.RawMessage(escaped))
	}
	if relaysTo(host) != 1 {
		t.Fatalf("an escaped non-host summon reached the host: %v", host.decoded())
	}
}

// A room's relay fan-out is metered across all its senders; the sender of a
// frame over budget hears so, and nothing else is cut off.
func TestRoomRelayBudgetDropsForTheSenderOnly(t *testing.T) {
	h := New()
	host := &rec{id: "h"}
	guest := &rec{id: "g"}
	h.Join("ROOM", host, "")
	h.Join("ROOM", guest, "")
	big := json.RawMessage(`{"blob":"` + strings.Repeat("x", maxRelayBytes-16) + `"}`)
	throttled := false
	for i := 0; i < roomRelayBurstBytes/maxRelayBytes+2 && !throttled; i++ {
		throttled = h.Relay("ROOM", guest, big)
	}
	if !throttled {
		t.Fatal("a room relayed past its byte budget")
	}
	if host.isClosed() || guest.isClosed() {
		t.Fatal("the budget closed a connection")
	}
}

func TestStateIsCappedPerRoomAndAcrossTheHub(t *testing.T) {
	h := New()
	host := &rec{id: "h"}
	h.Join("OPEN", host, "")
	tooBig := json.RawMessage(`"` + strings.Repeat("s", maxStateBytes) + `"`)
	h.SetState("OPEN", host, tooBig)
	if got := errorsOf(host); len(got) != 1 || got[0] != errStateTooLarge {
		t.Fatalf("oversized state in an open room: errors %v", got)
	}
	if host.lastOfType(typeState) != nil {
		t.Fatal("oversized state was retained and broadcast")
	}

	// A members-only board's host is an account: its relay-transport mirror may
	// use the full frame.
	member := &rec{id: "m"}
	h.JoinWith("BOARD", member, "profile-m", boardMember)
	h.SetState("BOARD", member, tooBig)
	if member.lastOfType(typeState) == nil {
		t.Fatal("a members-only board could not retain a large mirror")
	}

	// The hub-wide budget refuses what would take it past its ceiling, and a
	// room's state is released when the room goes.
	h.retainedLimit = h.retained.Load() + 64
	other := &rec{id: "o"}
	h.Join("OTHER", other, "")
	h.SetState("OTHER", other, json.RawMessage(`"`+strings.Repeat("o", 128)+`"`))
	if got := errorsOf(other); len(got) != 1 || got[0] != errStateNoRoom {
		t.Fatalf("state past the hub budget: errors %v", got)
	}
	h.Leave("BOARD", member)
	h.SetState("OTHER", other, json.RawMessage(`"`+strings.Repeat("o", 128)+`"`))
	if other.lastOfType(typeState) == nil {
		t.Fatal("the budget was not released when a room closed")
	}
}

// A handful of addresses keeping idle sockets on fresh codes could fill the
// global room cap; each address and account may only hold so many rooms.
func TestRoomsPerAddressAndAccountAreCapped(t *testing.T) {
	h := New()
	var open []*rec
	for i := 0; i < maxRoomsPerIP; i++ {
		c := &rec{id: fmt.Sprintf("c%d", i)}
		if _, ok := h.JoinWith(fmt.Sprintf("ROOM%d", i), c, "", JoinOptions{ClientIP: "203.0.113.9"}); !ok {
			t.Fatalf("room %d refused under the cap", i)
		}
		open = append(open, c)
	}
	extra := &rec{id: "extra"}
	if _, ok := h.JoinWith("ONEMORE", extra, "", JoinOptions{ClientIP: "203.0.113.9"}); ok {
		t.Fatal("an address opened a room past its cap")
	}
	if got := errorsOf(extra); len(got) != 1 || got[0] != errTooManyRooms {
		t.Fatalf("refusal = %v, want %q", got, errTooManyRooms)
	}
	// Joining a room that is already open is not opening one.
	if _, ok := h.JoinWith("ROOM0", &rec{id: "joiner"}, "", JoinOptions{ClientIP: "203.0.113.9"}); !ok {
		t.Fatal("joining an existing room counted against the cap")
	}
	h.Leave("ROOM1", open[1])
	if _, ok := h.JoinWith("ONEMORE", &rec{id: "after"}, "", JoinOptions{ClientIP: "203.0.113.9"}); !ok {
		t.Fatal("closing a room did not free its slot")
	}

	acct := JoinOptions{ClientIP: "198.51.100.1", Member: true}
	for i := 0; i < maxRoomsPerAccount; i++ {
		acct.ClientIP = fmt.Sprintf("198.51.100.%d", i+1)
		if _, ok := h.JoinWith(fmt.Sprintf("ACCT%d", i), &rec{id: fmt.Sprintf("a%d", i)}, "profile-a", acct); !ok {
			t.Fatalf("account room %d refused under the cap", i)
		}
	}
	acct.ClientIP = "198.51.100.200"
	if _, ok := h.JoinWith("ACCTMORE", &rec{id: "amore"}, "profile-a", acct); ok {
		t.Fatal("an account opened a room past its cap from a fresh address")
	}
}

func TestOnBoardPolicyHearsTheLockAndMoveRightsChange(t *testing.T) {
	h := New()
	type event struct {
		code, host string
		locked     bool
	}
	var heard []event
	h.OnBoardPolicy(func(code, host string, locked bool) { heard = append(heard, event{code, host, locked}) })
	host := &rec{id: "h"}
	h.JoinWith("BOARD", host, "profile-host", boardMember)

	h.SetState("BOARD", host, json.RawMessage(envelopeJSON(true)))
	h.SetState("BOARD", host, json.RawMessage(envelopeJSON(true)))
	h.SetState("BOARD", host, json.RawMessage(`{"game":1}`))
	h.SetState("BOARD", host, json.RawMessage(envelopeJSON(false)))
	h.SetState("BOARD", host, json.RawMessage(`{"v":1,"session":{"kind":"collab","interview":{"guestCanMoveNodes":true}}}`))
	want := []event{{"BOARD", "profile-host", true}, {"BOARD", "profile-host", false}, {"BOARD", "profile-host", false}}
	if fmt.Sprint(heard) != fmt.Sprint(want) {
		t.Fatalf("heard %v, want %v", heard, want)
	}
}

func envelopeJSON(locked bool) string {
	return fmt.Sprintf(`{"v":1,"session":{"kind":"collab","interviewRuntime":{"locked":%t}}}`, locked)
}

func TestEjectOthersKeepsOnlyTheOwner(t *testing.T) {
	h := New()
	owner := &rec{id: "o"}
	guest := &rec{id: "g"}
	watcher := &rec{id: "w"}
	h.JoinWith("BOARD", owner, "profile-owner", JoinOptions{Capacity: 4, Owner: "profile-owner"})
	h.JoinWith("BOARD", guest, "profile-guest", JoinOptions{Capacity: 4})
	h.JoinWith("BOARD", watcher, "profile-watcher", JoinOptions{Capacity: 4, AsSpectator: true})
	if n := h.EjectOthers("BOARD", "profile-owner"); n != 2 {
		t.Fatalf("ejected %d, want 2", n)
	}
	if owner.isClosed() || !guest.isClosed() || !watcher.isClosed() {
		t.Fatal("closing the board did not empty it of everyone but the owner")
	}
}

func TestARefusedJoinerNeverEntersTheRoom(t *testing.T) {
	h := New()
	c := &rec{id: "c"}
	if _, ok := h.JoinWith("BOARD", c, "profile-x", JoinOptions{Refusal: "room-closed"}); ok {
		t.Fatal("a refused joiner was admitted")
	}
	if got := errorsOf(c); len(got) != 1 || got[0] != "room-closed" {
		t.Fatalf("refusal = %v", got)
	}
	if h.RoomCount() != 0 {
		t.Fatal("a refused join opened a room")
	}
}

// Presence has its own budget: a guest streaming cursors while it edits must
// not have its edits dropped, and an edit that is dropped is said out loud.
func TestReadPumpSplitsPresenceFromEditsAndReportsADroppedEdit(t *testing.T) {
	conn, raw := upgradeTestConn(t)
	c := newClient(conn, "Sender")
	c.limiter = rate.NewLimiter(0, 0)
	peer := &rec{id: "peer", name: "Peer"}
	h := New()
	h.Join("ROOM", peer, "")
	h.Join("ROOM", c, "")

	done := make(chan struct{})
	go func() {
		c.readPump(h, "ROOM")
		close(done)
	}()
	writeClientTextFrame(t, raw, `{"t":"relay","d":{"__canvas":"cursor","x":1,"y":2}}`)
	writeClientTextFrame(t, raw, `{"t":"relay","d":{"__canvas":"node-move","id":"a"}}`)
	_ = raw.Close()
	waitForReadPump(t, done)

	if relaysTo(peer) != 1 {
		t.Fatalf("peer got %d relays, want only the cursor: %v", relaysTo(peer), peer.decoded())
	}
	told := ""
	for drained := false; !drained; {
		select {
		case msg := <-c.out:
			var m map[string]any
			_ = json.Unmarshal(msg, &m)
			if m["t"] == typeError {
				told = fmt.Sprint(m["msg"])
			}
		default:
			drained = true
		}
	}
	if told != errThrottled {
		t.Fatalf("sender was told %q, want %q: the dropped edit was dropped silently", told, errThrottled)
	}
	c.close()
}

func TestReadPumpRefusesAnOversizedRelayForItsSender(t *testing.T) {
	conn, _ := upgradeTestConn(t)
	c := newClient(conn, "Sender")
	if _, ok := c.admitRelayTags(json.RawMessage(`"` + strings.Repeat("x", maxRelayBytes) + `"`)); ok {
		t.Fatal("an oversized relay payload was admitted")
	}
	msg := <-c.out
	if !strings.Contains(string(msg), errFrameTooLarge) {
		t.Fatalf("sender was told %s", msg)
	}
	c.close()
}

func TestEjectByPIDBansGuestPrefixWhenNotYetJoined(t *testing.T) {
	h := New()
	host := &rec{id: "h1", name: "Host"}
	if _, ok := h.Join("ROOM1", host, "host-id"); !ok {
		t.Fatal("host failed to join")
	}
	if h.EjectByPID("ROOM1", "guest-tok") {
		t.Fatal("expected false for absent pid")
	}
	guest := &rec{id: "g1", name: "Guest"}
	if _, ok := h.Join("ROOM1", guest, GuestPID("guest-tok")); ok {
		t.Fatal("guest joined using GuestPID after EjectByPID on bare token")
	}
}
