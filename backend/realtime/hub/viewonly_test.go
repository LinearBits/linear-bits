package hub

import (
	"encoding/json"
	"strings"
	"testing"
)

const (
	lockedBoard   = `{"v":1,"session":{"kind":"collab","interviewRuntime":{"locked":true}}}`
	unlockedBoard = `{"v":1,"session":{"kind":"collab","interviewRuntime":{"locked":false}}}`
)

// relaysOf returns the relay payloads r received, in order.
func relaysOf(t *testing.T, r *rec) []string {
	t.Helper()
	var out []string
	for _, m := range r.decoded() {
		if m["t"] != typeRelay {
			continue
		}
		d, err := json.Marshal(m["d"])
		if err != nil {
			t.Fatal(err)
		}
		out = append(out, string(d))
	}
	return out
}

func boardRoom(t *testing.T) (*Hub, *rec, *rec, *rec) {
	t.Helper()
	h := New()
	host := &rec{id: "h", name: "Host"}
	guest := &rec{id: "g", name: "Guest"}
	watcher := &rec{id: "s", name: "Watcher"}
	for _, join := range []struct {
		c   *rec
		pid string
		opt JoinOptions
	}{
		{host, "host-pid", JoinOptions{Capacity: 4}},
		{guest, "guest-pid", JoinOptions{}},
		{watcher, "watch-pid", JoinOptions{AsSpectator: true}},
	} {
		if _, ok := h.JoinWith("BOARD", join.c, join.pid, join.opt); !ok {
			t.Fatalf("join %s", join.c.id)
		}
	}
	return h, host, guest, watcher
}

// A spectator watches the board: its cursor, chat and reactions reach the
// room, its edits do not — on the broadcast relay and on the host-only one.
func TestSpectatorBoardEditsAreDroppedPresenceIsKept(t *testing.T) {
	h, host, guest, watcher := boardRoom(t)
	edits := []string{
		`{"__canvas":"comment-add","comment":{"id":"c1","text":"hi"}}`,
		`{"__canvas":"node-move","id":"n1","x":1,"y":2}`,
		`{"__canvas":"some-future-edit"}`,
		`{"__subdoc":"patch-notes","nodeId":"n1","text":"x","rev":1}`,
		`{"__subdoc":"snapshot","doc":{}}`,
	}
	for _, d := range edits {
		h.Relay("BOARD", watcher, json.RawMessage(d))
		h.RelayToHost("BOARD", watcher, json.RawMessage(d))
	}
	if got := relaysOf(t, host); len(got) != 0 {
		t.Fatalf("host received a spectator's edits: %v", got)
	}
	if got := relaysOf(t, guest); len(got) != 0 {
		t.Fatalf("guest received a spectator's edits: %v", got)
	}

	presence := []string{
		`{"__canvas":"cursor","x":1,"y":2}`,
		`{"__canvas":"chat","text":"hello"}`,
		`{"__canvas":"react","emoji":"👍","x":0,"y":0}`,
		`{"__canvas":"location","url":"/learn/problems/two-sum","title":"Two Sum","surface":"problem"}`,
		`{"__subdoc":"cursor","nodeId":"n1","kind":"notes","x":1,"y":1}`,
		`{"__arcade":"chat","text":"gg"}`,
		`{"move":3}`,
	}
	for _, d := range presence {
		h.Relay("BOARD", watcher, json.RawMessage(d))
	}
	if got := relaysOf(t, host); len(got) != len(presence) {
		t.Fatalf("host heard %d of %d presence frames: %v", len(got), len(presence), got)
	}
}

// A seated guest edits an unlocked board, is view-only while the host has it
// locked, and edits again after the unlock.
func TestLockedBoardDropsGuestEditsUntilUnlocked(t *testing.T) {
	h, host, guest, _ := boardRoom(t)
	edit := json.RawMessage(`{"__canvas":"comment-add","comment":{"id":"c1"}}`)
	cursor := json.RawMessage(`{"__canvas":"cursor","x":1,"y":2}`)

	h.SetState("BOARD", host, json.RawMessage(unlockedBoard))
	h.Relay("BOARD", guest, edit)
	if got := relaysOf(t, host); len(got) != 1 {
		t.Fatalf("unlocked board: host heard %v, want the comment", got)
	}

	h.SetState("BOARD", host, json.RawMessage(lockedBoard))
	h.Relay("BOARD", guest, edit)
	h.RelayToHost("BOARD", guest, json.RawMessage(`{"__subdoc":"patch-editor","nodeId":"n","text":"x","language":"go","rev":2}`))
	h.Relay("BOARD", guest, cursor)
	got := relaysOf(t, host)
	if len(got) != 2 || !strings.Contains(got[1], `"cursor"`) {
		t.Fatalf("locked board: host heard %v, want only the cursor after the comment", got)
	}

	// The host keeps editing its own locked board.
	h.Relay("BOARD", host, edit)
	if n := len(relaysOf(t, guest)); n != 1 {
		t.Fatalf("guest heard %d host frames, want the host's edit", n)
	}

	h.SetState("BOARD", host, json.RawMessage(unlockedBoard))
	h.Relay("BOARD", guest, edit)
	if got := relaysOf(t, host); len(got) != 3 {
		t.Fatalf("after unlock: host heard %v, want the guest's edit again", got)
	}
}

// A spectator who takes a seat on an unlocked board may edit; one who steps
// down to watch may not.
func TestSeatChangesMoveTheViewOnlyGate(t *testing.T) {
	h, host, guest, watcher := boardRoom(t)
	edit := json.RawMessage(`{"__subdoc":"patch-notes","nodeId":"n1","text":"x","rev":1}`)
	h.SetSeat("BOARD", watcher, true)
	h.Relay("BOARD", watcher, edit)
	if n := len(relaysOf(t, host)); n != 1 {
		t.Fatalf("seated former spectator: host heard %d edits, want 1", n)
	}
	h.SetSeat("BOARD", guest, false)
	h.Relay("BOARD", guest, edit)
	if n := len(relaysOf(t, host)); n != 1 {
		t.Fatalf("guest who stepped down to watch still edits (host heard %d)", n)
	}
}

func TestBoardMutationReadsTagsTheWayTheClientDoes(t *testing.T) {
	cases := []struct {
		d    string
		want bool
	}{
		{`{"__canvas":"node-add","node":{}}`, true},
		{`{"__canvas":"cursor","x":1}`, false},
		{`{"__canvas":"laser","points":[]}`, false},
		{`{"__canvas":"connect","wire":null}`, false},
		{`{"__subdoc":"patch-whiteboard","nodeId":"n","elements":[],"rev":1}`, true},
		{`{"__subdoc":"cursor"}`, false},
		// JSON.parse keeps the last of a repeated key, and is case-sensitive.
		{`{"__canvas":"cursor","__canvas":"node-remove","id":"n"}`, true},
		{`{"__canvas":"node-remove","__canvas":"cursor"}`, false},
		{`{"__CANVAS":"cursor","__canvas":"comment-remove","id":"c"}`, true},
		{`{"__CANVAS":"comment-remove"}`, false},
		// An escaped key is the same key once parsed.
		{`{"__canvas":"edge-add","edge":{}}`, true},
		// A tag that is not a string is no tag to the client.
		{`{"__canvas":1}`, false},
		{`{"__tk":"timer","a":{"type":"start"}}`, false},
		{`[1,2]`, false},
		{`null`, false},
		{`not json`, false},
	}
	for _, c := range cases {
		if got := boardMutation(json.RawMessage(c.d)); got != c.want {
			t.Errorf("boardMutation(%s) = %v, want %v", c.d, got, c.want)
		}
	}
}

func TestEnvelopeLockedMatchesTheCollabReading(t *testing.T) {
	big := `{"v":1,"session":{"kind":"interview","interviewRuntime":{"locked":true}},"canvas":` +
		`{"nodes":[` + strings.Repeat(`{"id":"n"},`, 1000) + `{"id":"last"}]}}`
	cases := []struct {
		state string
		want  bool
	}{
		{lockedBoard, true},
		{unlockedBoard, false},
		{big, true},
		{`{"session":{"kind":"collab","interviewRuntime":{"locked":true}},"v":1}`, true},
		{`{"v":1,"session":{"kind":"solo","interviewRuntime":{"locked":true}}}`, false},
		{`{"v":2,"session":{"kind":"collab","interviewRuntime":{"locked":true}}}`, false},
		{`{"v":1,"session":{"kind":"collab"}}`, false},
		{`{"v":1,"session":{"kind":"collab","interviewRuntime":{"locked":"yes"}}}`, false},
		{`{"v":1,"session":null}`, false},
		{`{"board":[1,2,3],"turn":"x"}`, false},
		{``, false},
		{`[]`, false},
	}
	for _, c := range cases {
		if got := envelopeLocked(json.RawMessage(c.state)); got != c.want {
			label := c.state
			if len(label) > 80 {
				label = label[:80] + "…"
			}
			t.Errorf("envelopeLocked(%s) = %v, want %v", label, got, c.want)
		}
	}
}

// Welcome and state frames carry the server clock, so clients can measure
// theirs against it; a relay frame does not need it.
func TestWelcomeAndStateCarryTheServerClock(t *testing.T) {
	prev := serverNowMs
	serverNowMs = func() int64 { return 1_700_000_000_123 }
	t.Cleanup(func() { serverNowMs = prev })

	h := New()
	host := &rec{id: "h", name: "Host"}
	guest := &rec{id: "g", name: "Guest"}
	h.Join("CLOCK", host, "")
	h.Join("CLOCK", guest, "")
	h.SetState("CLOCK", host, json.RawMessage(`{"timer":{"endsAt":1}}`))

	for _, frame := range []map[string]any{guest.lastOfType(typeWelcome), guest.lastOfType(typeState), host.lastOfType(typeState)} {
		if frame == nil {
			t.Fatal("missing frame")
		}
		if now, _ := frame["now"].(float64); now != 1_700_000_000_123 {
			t.Fatalf("%v frame now = %v, want the server clock", frame["t"], frame["now"])
		}
	}
	if d, _ := json.Marshal(guest.lastOfType(typeState)["d"]); string(d) != `{"timer":{"endsAt":1}}` {
		t.Fatalf("state payload changed: %s", d)
	}
}

// A peer's in-progress wire streams like a cursor: charged to the presence
// budget (never the edit one, where a long drag would throttle real edits).
func TestRelayPresenceCountsLiveWiresAsPresence(t *testing.T) {
	for _, d := range []string{
		`{"__canvas":"connect","wire":{"fx":1,"fy":2,"tx":3,"ty":4,"valid":null}}`,
		`{"__canvas":"connect","wire":null}`,
	} {
		if !relayPresence(json.RawMessage(d)) {
			t.Errorf("relayPresence(%s) = false, want true", d)
		}
	}
	if relayPresence(json.RawMessage(`{"__canvas":"edge-add","edge":{}}`)) {
		t.Error("an edge edit was charged as presence")
	}
}

func TestInspectRelayTagsAndPrevalidatedFrames(t *testing.T) {
	cases := []struct {
		name     string
		payload  string
		presence bool
		mutation bool
		summon   bool
	}{
		{"plain game frame", `{"move":"e4"}`, false, false, false},
		{"canvas cursor", `{"__canvas":"cursor","x":1}`, true, false, false},
		{"canvas edit", `{"__canvas":"node-add","id":"n1"}`, false, true, false},
		{"canvas summon escaped", `{"__canvas":"summ\u006fn"}`, true, false, true},
		{"subdoc cursor", `{"__subdoc":"cursor"}`, true, false, false},
		{"subdoc patch", `{"__subdoc":"patch"}`, false, true, false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got := inspectRelayTags(json.RawMessage(tc.payload))
			if got.isPresence != tc.presence || got.isMutation != tc.mutation || got.isSummon != tc.summon {
				t.Fatalf("inspectRelayTags(%s) = %+v, want presence=%v mutation=%v summon=%v",
					tc.payload, got, tc.presence, tc.mutation, tc.summon)
			}
		})
	}
	raw := json.RawMessage(`{"__canvas":"cursor","x":1}`)
	if got, want := msgRelayPrevalidated("c1", raw), msgRelay("c1", raw); string(got) != string(want) {
		t.Fatalf("msgRelayPrevalidated = %s, want %s", got, want)
	}
	if got, want := msgRelayPrevalidated(`c<1>"x`, raw), msgRelay(`c<1>"x`, raw); string(got) != string(want) {
		t.Fatalf("msgRelayPrevalidated escaped = %s, want %s", got, want)
	}
	prev := serverNowMs
	serverNowMs = func() int64 { return 1_700_000_000_999 }
	t.Cleanup(func() { serverNowMs = prev })
	if got, want := msgStatePrevalidated(raw), msgState(raw); string(got) != string(want) {
		t.Fatalf("msgStatePrevalidated = %s, want %s", got, want)
	}

	// Invalid UTF-8 bytes inside JSON strings must fall back to encoding/json
	// so browsers never close with WS 1007.
	badUTF8 := json.RawMessage(`{"msg":"bad` + string([]byte{0xff}) + `"}`)
	if got, want := msgRelayPrevalidated("c1", badUTF8), msgRelay("c1", badUTF8); string(got) != string(want) {
		t.Fatalf("msgRelayPrevalidated(badUTF8) = %q, want %q", got, want)
	}
	if got, want := msgStatePrevalidated(badUTF8), msgState(badUTF8); string(got) != string(want) {
		t.Fatalf("msgStatePrevalidated(badUTF8) = %q, want %q", got, want)
	}
	// Escaped top-level key names must still be decoded, while escapes in values skip decode.
	if got := inspectRelayTags(json.RawMessage(`{"__\u0063anvas":"node-add"}`)); !got.isMutation {
		t.Fatalf("expected escaped __canvas key to classify as mutation, got %+v", got)
	}
	if topLevelKeyHasUnicodeEscape([]byte(`{"msg":"hello \u2764"}`)) {
		t.Fatal("expected value-only unicode escape to skip decode")
	}
	if !topLevelKeyHasUnicodeEscape([]byte(`{"\u005f\u005fcanvas":"cursor"}`)) {
		t.Fatal("expected top-level key unicode escape to trigger decode")
	}
	// JSON null tag is ignored (not a string).
	if got := inspectRelayTags(json.RawMessage(`{"__canvas":null}`)); got.isMutation || got.isPresence {
		t.Fatalf("expected null __canvas tag to be ignored, got %+v", got)
	}
}

func TestEnvelopePolicyLastKeyWinsAndMinimalCache(t *testing.T) {
	// Duplicate "session" key must use last-key-wins (matching JSON.parse).
	dup := json.RawMessage(`{"v":1,"session":{"kind":"collab","interviewRuntime":{"locked":false}},"session":{"kind":"collab","interviewRuntime":{"locked":true},"interview":{"guestCanMoveNodes":true}}}`)
	isEnv, isSolo, locked, move := ParseRoomStatePolicy(dup)
	if !isEnv || isSolo || !locked || !move {
		t.Fatalf("ParseRoomStatePolicy(dup) = (%v,%v,%v,%v), want (true,false,true,true)", isEnv, isSolo, locked, move)
	}
	if !envelopeLocked(dup) {
		t.Fatal("envelopeLocked(dup) = false, want true")
	}
	// Minimal cached policy envelope excludes arbitrary large session blobs.
	h := New()
	host := &rec{id: "h", name: "Host"}
	h.JoinWith("POL", host, "host-pid", JoinOptions{Owner: "host-pid"})
	big := json.RawMessage(`{"v":1,"session":{"kind":"collab","pad":"` + strings.Repeat("a", 50000) + `","interviewRuntime":{"locked":true}}}`)
	h.SetState("POL", host, big)
	_, _, cached, live := h.RoomAccess("POL", "guest-pid")
	if !live || len(cached) > 256 {
		t.Fatalf("RoomAccess cached envelope len=%d live=%v, want tiny canonical envelope", len(cached), live)
	}
	// Replacing a locked v1 envelope with a non-envelope clears lock and notifies policy hook.
	var lastLocked bool
	var notified int
	h.OnBoardPolicy(func(_ string, _ string, l bool) {
		notified++
		lastLocked = l
	})
	h.SetState("POL", host, json.RawMessage(`{"game":"reset"}`))
	if notified != 1 || lastLocked {
		t.Fatalf("OnBoardPolicy after non-envelope overwrite: notified=%d locked=%v, want 1,false", notified, lastLocked)
	}
}

func TestPidlessGuestSeatZeroAndFanOutBudget(t *testing.T) {
	t.Parallel()
	h := New()
	anon := &rec{id: "a", name: "Anon"}
	h.JoinWith("BIND", anon, "", JoinOptions{})
	if _, occupied, live := h.SeatZeroOccupied("BIND"); !live || !occupied {
		t.Fatalf("SeatZeroOccupied = occupied:%v live:%v, want true,true", occupied, live)
	}
	owner := &rec{id: "o", name: "Owner"}
	h.JoinWith("BIND", owner, "owner-pid", JoinOptions{Owner: "owner-pid"})
	// Room with an already-seated pid-less guest must not silently hand owner status while leaving anon at seat 0.
	if h.rooms["BIND"].owner != "" {
		t.Fatalf("owner adopted while pid-less guest held seat 0: %q", h.rooms["BIND"].owner)
	}
	// Fan-out budget multiplies by recipient count.
	r := newRoom(4, &h.retained, h.retainedLimit)
	s1, s2, s3 := &rec{id: "1"}, &rec{id: "2"}, &rec{id: "3"}
	r.join(s1, "p1", JoinOptions{})
	r.join(s2, "p2", JoinOptions{})
	r.join(s3, "p3", JoinOptions{})
	chunk := json.RawMessage(`{"b":"` + strings.Repeat("z", maxRelayBytes-16) + `"}`)
	throttled := false
	// With 2 recipients, cost is ~512 KiB per call -> should throttle within 5 calls (burst 2 MiB).
	for i := 0; i < 5; i++ {
		if r.relay(s1, chunk) {
			throttled = true
			break
		}
	}
	if !throttled {
		t.Fatal("expected fan-out relay budget to throttle with 2 recipients")
	}
}

func TestPromotedHostRoleChangePreservesPID(t *testing.T) {
	t.Parallel()
	h := New()
	host := &rec{id: "h", name: "Host"}
	guest := &rec{id: "g", name: "Guest"}
	h.Join("PROMO", host, "host-pid")
	h.Join("PROMO", guest, "guest-pid")
	h.Leave("PROMO", host)
	rc := guest.lastOfType(typeRoleChange)
	if rc == nil {
		t.Fatal("expected role-change frame")
	}
	peer, _ := rc["peer"].(map[string]any)
	if peer["pid"] != "guest-pid" {
		t.Fatalf("role-change peer.pid = %v, want guest-pid", peer["pid"])
	}
}
