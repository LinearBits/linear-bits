package hub

import (
	"encoding/json"
	"fmt"
	"math"
	"sync"
	"testing"
	"time"
)

// rec is a test Sender that records every message it is handed.
type rec struct {
	id, name string
	mu       sync.Mutex
	role     Role
	msgs     [][]byte
	closed   bool
}

func (r *rec) ID() string     { return r.id }
func (r *rec) Name() string   { return r.name }
func (r *rec) Role() Role     { r.mu.Lock(); defer r.mu.Unlock(); return r.role }
func (r *rec) SetRole(x Role) { r.mu.Lock(); r.role = x; r.mu.Unlock() }
func (r *rec) Send(p []byte) {
	r.mu.Lock()
	r.msgs = append(r.msgs, append([]byte(nil), p...))
	r.mu.Unlock()
}
func (r *rec) Close() {
	r.mu.Lock()
	r.closed = true
	r.mu.Unlock()
}
func (r *rec) isClosed() bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.closed
}

func (r *rec) decoded() []map[string]any {
	r.mu.Lock()
	defer r.mu.Unlock()
	out := make([]map[string]any, 0, len(r.msgs))
	for _, m := range r.msgs {
		var v map[string]any
		_ = json.Unmarshal(m, &v)
		out = append(out, v)
	}
	return out
}

func (r *rec) lastOfType(t string) map[string]any {
	msgs := r.decoded()
	for i := len(msgs) - 1; i >= 0; i-- {
		if msgs[i]["t"] == t {
			return msgs[i]
		}
	}
	return nil
}

func TestJoinAssignsHostThenGuest(t *testing.T) {
	h := New()
	host := &rec{id: "h", name: "Ahmed"}
	guest := &rec{id: "g", name: "Nour"}

	role, ok := h.Join("ROOM", host, "")
	if !ok || role != RoleHost {
		t.Fatalf("host join = (%v,%v), want (host,true)", role, ok)
	}
	role, ok = h.Join("ROOM", guest, "")
	if !ok || role != RoleGuest {
		t.Fatalf("guest join = (%v,%v), want (guest,true)", role, ok)
	}

	// Host's first welcome lists only itself in the players roster.
	w := host.decoded()[0]
	if w["t"] != "welcome" {
		t.Fatalf("host's first message = %v, want welcome", w["t"])
	}
	if players, _ := w["players"].([]any); len(players) != 1 {
		t.Fatalf("host welcome players = %v, want 1 (itself)", w["players"])
	}
	// Guest's welcome should include both players.
	gw := guest.lastOfType("welcome")
	if players, _ := gw["players"].([]any); len(players) != 2 {
		t.Fatalf("guest welcome players = %v, want 2", gw["players"])
	}
	if specs, _ := gw["spectators"].([]any); len(specs) != 0 {
		t.Fatalf("guest welcome spectators = %v, want empty", gw["spectators"])
	}
	// Host should have been told the guest joined.
	if host.lastOfType("peer-join") == nil {
		t.Fatal("host was not notified of peer-join")
	}
}

func TestRoomCleanupDoesNotBlockOtherRooms(t *testing.T) {
	h := New()
	h.Join("busy", &rec{id: "busy"}, "")
	room := h.getRoom("busy")
	room.mu.Lock()
	defer room.mu.Unlock()

	started := make(chan struct{})
	cleaned := make(chan struct{})
	go func() {
		close(started)
		h.deleteIfStillEmpty("busy", room)
		close(cleaned)
	}()
	<-started
	select {
	case <-cleaned:
		t.Fatal("cleanup did not wait for the room lock")
	case <-time.After(20 * time.Millisecond):
	}

	joined := make(chan bool, 1)
	go func() {
		_, ok := h.Join("available", &rec{id: "available"}, "")
		joined <- ok
	}()
	select {
	case ok := <-joined:
		if !ok {
			t.Fatal("join in an independent room failed")
		}
	case <-time.After(time.Second):
		t.Fatal("room cleanup blocked an independent join")
	}
}

func TestThirdJoinBecomesSpectator(t *testing.T) {
	h := New() // default capacity 2
	h.Join("R", &rec{id: "1"}, "")
	h.Join("R", &rec{id: "2"}, "")
	third := &rec{id: "3"}
	role, ok := h.Join("R", third, "")
	if !ok || role != RoleSpectator {
		t.Fatalf("third join = (%v,%v), want (spectator,true)", role, ok)
	}
	w := third.lastOfType("welcome")
	if players, _ := w["players"].([]any); len(players) != 2 {
		t.Fatalf("spectator welcome players = %v, want 2", w["players"])
	}
	if specs, _ := w["spectators"].([]any); len(specs) != 1 {
		t.Fatalf("spectator welcome spectators = %v, want 1 (itself)", w["spectators"])
	}
}

func TestRelayReachesOnlyThePeer(t *testing.T) {
	h := New()
	a := &rec{id: "a"}
	b := &rec{id: "b"}
	h.Join("R", a, "")
	h.Join("R", b, "")

	h.Relay("R", a, json.RawMessage(`{"guess":42}`))

	if b.lastOfType("relay") == nil {
		t.Fatal("peer b did not receive relay")
	}
	// a should not receive its own relay.
	for _, m := range a.decoded() {
		if m["t"] == "relay" {
			t.Fatal("sender a received its own relay")
		}
	}
	got := b.lastOfType("relay")
	if got["from"] != "a" {
		t.Fatalf("relay from = %v, want a", got["from"])
	}
}

func TestStateIsRememberedForLateJoiner(t *testing.T) {
	h := New()
	host := &rec{id: "h"}
	h.Join("R", host, "")
	h.SetState("R", host, json.RawMessage(`{"game":"number-duel"}`))

	late := &rec{id: "l"}
	h.Join("R", late, "")

	w := late.lastOfType("welcome")
	state, _ := w["state"].(map[string]any)
	if state == nil || state["game"] != "number-duel" {
		t.Fatalf("late joiner welcome state = %v, want game=number-duel", w["state"])
	}
}

func TestGuestSetStateIsIgnored(t *testing.T) {
	h := New()
	host := &rec{id: "h"}
	guest := &rec{id: "g"}
	h.Join("R", host, "")
	h.Join("R", guest, "")

	before := len(host.decoded())
	h.SetState("R", guest, json.RawMessage(`{"game":"tic-tac-toe"}`))
	if len(host.decoded()) != before {
		t.Fatal("guest setState should not broadcast to host")
	}
	if host.lastOfType("state") != nil {
		t.Fatal("guest setState should not change room state")
	}
}

func TestLeaveNotifiesPeerAndReclaimsRoom(t *testing.T) {
	h := New()
	a := &rec{id: "a"}
	b := &rec{id: "b"}
	h.Join("R", a, "")
	h.Join("R", b, "")

	h.Leave("R", a)
	if b.lastOfType("peer-leave") == nil {
		t.Fatal("remaining peer not told of leave")
	}
	if h.RoomCount() != 1 {
		t.Fatalf("room count = %d, want 1 (b still present)", h.RoomCount())
	}

	h.Leave("R", b)
	if h.RoomCount() != 0 {
		t.Fatalf("room count = %d, want 0 after empty", h.RoomCount())
	}
}

func TestHostLeavePromotesThenNewJoinerTakesGuest(t *testing.T) {
	h := New()
	a := &rec{id: "a"}
	b := &rec{id: "b"}
	h.Join("R", a, "") // host
	h.Join("R", b, "") // guest
	h.Leave("R", a)

	// Remaining player is promoted to host; seat 1 frees for the next joiner.
	if b.Role() != RoleHost {
		t.Fatalf("remaining player role = %v, want host after promotion", b.Role())
	}

	c := &rec{id: "c"}
	role, ok := h.Join("R", c, "")
	if !ok || role != RoleGuest {
		t.Fatalf("new joiner role = (%v,%v), want (guest,true)", role, ok)
	}
}

func TestReconnectReclaimsSameSlotByPid(t *testing.T) {
	h := New()
	host := &rec{id: "h"}
	guest := &rec{id: "g"}
	h.Join("R", host, "pid-host")   // slot 0 / host
	h.Join("R", guest, "pid-guest") // slot 1 / guest

	// Guest drops; its seat frees but the pid is remembered (non-host tombstone).
	h.Leave("R", guest)

	guestAgain := &rec{id: "g2"}
	role, ok := h.Join("R", guestAgain, "pid-guest")
	if !ok || role != RoleGuest {
		t.Fatalf("reconnecting guest role = (%v,%v), want (guest,true)", role, ok)
	}
	if host.Role() != RoleHost {
		t.Fatalf("host role = %v, want host", host.Role())
	}
}

func TestReconnectBeforeTimeoutEvictsStaleConnection(t *testing.T) {
	h := New()
	host := &rec{id: "h"}
	guest := &rec{id: "g"}
	if _, ok := h.Join("R", host, "pid-host"); !ok {
		t.Fatal("host join failed")
	}
	if _, ok := h.Join("R", guest, "pid-guest"); !ok {
		t.Fatal("guest join failed")
	}

	// Unlike TestReconnectReclaimsSameSlotByPid, the host's connection never
	// calls Leave: it just goes stale (e.g. a phone that lost network without a
	// clean close), so slot 0 is still occupied when the reconnect arrives.
	// Without active eviction this would wrongly report room-full even though
	// two live players are trying to occupy the two-player room.
	hostAgain := &rec{id: "h2"}
	role, ok := h.Join("R", hostAgain, "pid-host")
	if !ok || role != RoleHost {
		t.Fatalf("reconnecting host role = (%v,%v), want (host,true)", role, ok)
	}

	if !host.isClosed() {
		t.Fatal("stale host connection was not evicted (Close was never called)")
	}
	if host.lastOfType("error") == nil {
		t.Fatal("stale host connection was not notified it was replaced")
	}

	// The guest should not have been touched by the eviction.
	if guest.isClosed() {
		t.Fatal("unrelated guest connection should not be evicted")
	}

	// A third connection now finds both seats occupied (hostAgain + guest) and
	// so joins as a spectator, proving the stale slot was truly replaced rather
	// than just added on top of.
	third := &rec{id: "third"}
	role, ok = h.Join("R", third, "")
	if !ok || role != RoleSpectator {
		t.Fatalf("third join = (%v,%v), want (spectator,true) once both seats are full", role, ok)
	}
}

func TestReconnectSamePidSameConnectionIsNotSelfEvicted(t *testing.T) {
	h := New()
	host := &rec{id: "h"}
	if _, ok := h.Join("R", host, "pid-host"); !ok {
		t.Fatal("host join failed")
	}
	// Re-joining with the very same Sender and pid must not evict itself.
	if _, ok := h.Join("R", host, "pid-host"); !ok {
		t.Fatal("re-join with same sender+pid should succeed")
	}
	if host.isClosed() {
		t.Fatal("a client must never evict its own connection")
	}
}

func TestMaxRoomsCeilingRejectsNewRooms(t *testing.T) {
	h := NewWithMaxRooms(1)
	first := &rec{id: "1"}
	if _, ok := h.Join("A", first, ""); !ok {
		t.Fatal("first room should be allowed under the cap")
	}

	blocked := &rec{id: "2"}
	if _, ok := h.Join("B", blocked, ""); ok {
		t.Fatal("second distinct room should be rejected once at the cap")
	}
	if blocked.lastOfType("error") == nil {
		t.Fatal("rejected join should receive an error message")
	}
	if h.RoomCount() != 1 {
		t.Fatalf("room count = %d, want 1 (rejected room must not be created)", h.RoomCount())
	}

	// Joining (including reconnecting into) an existing room must still work
	// even at the cap.
	second := &rec{id: "3"}
	if _, ok := h.Join("A", second, ""); !ok {
		t.Fatal("joining an existing room at the cap should still succeed")
	}
}

func TestHubConcurrentAccessIsRaceSafe(t *testing.T) {
	h := New()
	const rooms = 8
	const playersPerRoom = 6 // several reconnect/evict cycles per room, plus a spectator or two

	var wg sync.WaitGroup
	for room := 0; room < rooms; room++ {
		code := string(rune('A' + room))
		for p := 0; p < playersPerRoom; p++ {
			wg.Add(1)
			go func(code string, p int) {
				defer wg.Done()
				c := &rec{id: code + string(rune('0'+p))}
				pid := "pid-" + code + "-" + string(rune('0'+p%2)) // some pid collisions to exercise eviction
				role, ok := h.Join(code, c, pid)
				if ok {
					h.Relay(code, c, json.RawMessage(`{"x":1}`))
					if role == RoleHost {
						h.SetState(code, c, json.RawMessage(`{"y":2}`))
					}
					h.Leave(code, c)
				}
			}(code, p)
		}
	}
	wg.Wait()

	// No assertion beyond "the race detector found nothing and this didn't
	// deadlock": the point of this test is concurrent-safety, not a specific
	// end state, per the Hub's "safe for concurrent use" doc comment.
	_ = h.RoomCount()
}

// TestConcurrentJoinLeaveSameCodeReclaimsRoomCleanly hammers Join/Leave for a
// single room code from many goroutines at once. It specifically exercises
// the per-room dead-flag/retry handshake between Hub.deleteIfStillEmpty and
// room.join: a room emptied by Leave and concurrently re-fetched by Join must
// never be resurrected once deleted, and Join must never resurrect a deleted
// room instead of creating a fresh one.
func TestConcurrentJoinLeaveSameCodeReclaimsRoomCleanly(t *testing.T) {
	h := New()
	const code = "R"
	const iterations = 200

	var wg sync.WaitGroup
	for i := 0; i < iterations; i++ {
		for _, prefix := range [2]string{"a", "b"} {
			wg.Add(1)
			go func(id string) {
				defer wg.Done()
				c := &rec{id: id}
				if _, ok := h.Join(code, c, ""); ok {
					h.Leave(code, c)
				}
			}(fmt.Sprintf("%s%d", prefix, i))
		}
	}
	wg.Wait()

	if got := h.RoomCount(); got != 0 {
		t.Fatalf("room count = %d, want 0 once every joiner has left", got)
	}
}

func TestJoinWithRetriesStaleDeadRoomPointer(t *testing.T) {
	h := New()
	code := "STALE"

	host := &rec{id: "host"}
	if _, ok := h.JoinWith(code, host, "", JoinOptions{}); !ok {
		t.Fatal("initial join failed")
	}

	stale := h.getRoom(code)
	h.Leave(code, host)
	if h.RoomCount() != 0 {
		t.Fatalf("room count = %d, want 0 after host left", h.RoomCount())
	}

	joiner := &rec{id: "joiner"}
	role, ok, retry := stale.join(joiner, "pid-joiner", JoinOptions{})
	if !retry {
		t.Fatal("stale.join should request retry when room is dead")
	}
	if ok {
		t.Fatal("stale.join should not succeed on a dead room")
	}
	if role != "" {
		t.Fatalf("stale.join role = %q, want empty", role)
	}

	role, ok = h.JoinWith(code, joiner, "pid-joiner", JoinOptions{})
	if !ok || role != RoleHost {
		t.Fatalf("JoinWith after stale retry = (%v,%v), want (host,true)", role, ok)
	}
	if joiner.lastOfType("welcome") == nil {
		t.Fatal("joiner should receive welcome on the fresh room")
	}
}

func TestFreshCodeIsUniqueAndClean(t *testing.T) {
	h := New()
	code := h.FreshCode()
	// A room's Yjs document is keyed by the code and outlives the room, so a
	// short code is both enumerable and recycled onto a stranger's saved canvas.
	if len(code) != freshCodeLength {
		t.Fatalf("code %q length = %d, want %d", code, len(code), freshCodeLength)
	}
	if got := NormalizeRoomCode(code); got != code {
		t.Fatalf("NormalizeRoomCode(%q) = %q — a minted code must survive normalization", code, got)
	}
	for _, ch := range code {
		if ch == 'I' || ch == 'O' || ch == '0' || ch == '1' {
			t.Fatalf("code %q contains an ambiguous character", code)
		}
	}
}

// 4-character codes are ~20 bits: enumerable outright, and recycled as soon as
// the room empties. Anything below this floor must not come back from /new.
func TestFreshCodeCarriesEnoughEntropyToBeACapability(t *testing.T) {
	h := New()
	const minEntropyBits = 55
	bits := float64(freshCodeLength) * math.Log2(float64(len(codeAlphabet)))
	if bits < minEntropyBits {
		t.Fatalf("fresh code carries %.0f bits, want at least %d", bits, minEntropyBits)
	}
	seen := make(map[string]bool, 64)
	for range 64 {
		code := h.FreshCode()
		if seen[code] {
			t.Fatalf("FreshCode repeated %q within 64 draws", code)
		}
		seen[code] = true
	}
}

func TestHostKickEjectsByPID(t *testing.T) {
	h := New()
	host := &rec{id: "h", name: "Host"}
	guest := &rec{id: "g", name: "Guest"}
	if _, ok := h.Join("KICK1", host, "host-pid"); !ok {
		t.Fatal("host join failed")
	}
	if _, ok := h.Join("KICK1", guest, "guest-pid"); !ok {
		t.Fatal("guest join failed")
	}
	if !h.Kick("KICK1", host, "guest-pid") {
		t.Fatal("kick returned false")
	}
	if !guest.isClosed() {
		t.Fatal("guest was not closed")
	}
	if host.isClosed() {
		t.Fatal("host should stay connected")
	}
}

func TestEjectByPIDClosesPeer(t *testing.T) {
	h := New()
	host := &rec{id: "h", name: "Host"}
	guest := &rec{id: "g", name: "Guest"}
	h.Join("KICK2", host, "host-pid")
	h.Join("KICK2", guest, "guest-pid")
	if !h.EjectByPID("KICK2", "guest-pid") {
		t.Fatal("eject returned false")
	}
	if !guest.isClosed() {
		t.Fatal("guest was not closed")
	}
}

// Seats held by signed-in players are keyed by their raw profile id, which the
// leaderboards publish. A caller with no session supplies a token of their own
// choosing, so the transport namespaces it (GuestPID). A guest who sends
// somebody's profile id as their token must land in a seat of their own and
// leave the player's seat, host included, untouched.
func TestGuestTokenCannotTakeASignedInPlayersSeat(t *testing.T) {
	const profileID = "6f1c2a84-1b7e-4a39-9d2e-0a5b8c7d1e42"
	h := New()
	player := &rec{id: "c1", name: "TopPlayer"}
	if role, ok := h.Join("SEAT1", player, profileID); !ok || role != RoleHost {
		t.Fatalf("signed-in player joined as %q ok=%v, want host", role, ok)
	}

	attacker := &rec{id: "c2", name: "Mallory"}
	role, ok := h.Join("SEAT1", attacker, GuestPID(profileID))
	if !ok {
		t.Fatal("the guest could not join at all")
	}
	if role == RoleHost {
		t.Fatalf("a guest sending a profile id as its token took the host seat")
	}
	if player.isClosed() {
		t.Fatal("the signed-in player was evicted by a guest's token")
	}
	h.SetState("SEAT1", attacker, []byte(`{"owned":true}`))
	if st := player.lastOfType("state"); st != nil {
		t.Fatalf("a guest's state was accepted as the host's: %v", st)
	}

	// The player's own reconnect, by profile id, still reclaims their seat.
	again := &rec{id: "c3", name: "TopPlayer"}
	if role, ok := h.Join("SEAT1", again, profileID); !ok || role != RoleHost {
		t.Fatalf("player reconnect = %q ok=%v, want host", role, ok)
	}
	if !player.isClosed() {
		t.Fatal("the reconnect did not supersede the player's stale connection")
	}
}

func TestGuestPIDKeepsTheEmptyTokenEmpty(t *testing.T) {
	if got := GuestPID(""); got != "" {
		t.Fatalf("GuestPID(\"\") = %q, want empty so token-less guests never share a seat", got)
	}
	if got := GuestPID("abc"); got != GuestPIDPrefix+"abc" {
		t.Fatalf("GuestPID(abc) = %q", got)
	}
}

// A host learns a guest's token as the guest minted it, not as the hub stores
// it, so a kick by the bare token must still reach the guest.
func TestKickResolvesAGuestsBareToken(t *testing.T) {
	h := New()
	host := &rec{id: "h", name: "Host"}
	guest := &rec{id: "g", name: "Guest"}
	h.Join("KICK3", host, GuestPID("host-token"))
	h.Join("KICK3", guest, GuestPID("guest-token"))
	if !h.Kick("KICK3", host, "guest-token") {
		t.Fatal("kick by the guest's bare token returned false")
	}
	if !guest.isClosed() {
		t.Fatal("the guest was not closed")
	}
	if host.isClosed() {
		t.Fatal("the host should stay connected")
	}
}

func TestKickStillResolvesASignedInPlayerByProfileID(t *testing.T) {
	const profileID = "11111111-2222-4333-8444-555555555555"
	h := New()
	host := &rec{id: "h", name: "Host"}
	player := &rec{id: "p", name: "Player"}
	h.Join("KICK4", host, GuestPID("host-token"))
	h.Join("KICK4", player, profileID)
	if !h.Kick("KICK4", host, profileID) || !player.isClosed() {
		t.Fatal("the host could not kick a signed-in player by profile id")
	}
}

// The host may not eject itself, whichever form of its own token it names.
func TestHostCannotKickItselfByItsBareToken(t *testing.T) {
	h := New()
	host := &rec{id: "h", name: "Host"}
	h.Join("KICK5", host, GuestPID("host-token"))
	if h.Kick("KICK5", host, "host-token") {
		t.Fatal("the host kicked itself by its bare guest token")
	}
	if host.isClosed() {
		t.Fatal("the host was closed by its own kick")
	}
}

// Only the host may kick, and a bare token must not widen that.
func TestNonHostCannotKickByBareToken(t *testing.T) {
	h := New()
	host := &rec{id: "h", name: "Host"}
	guest := &rec{id: "g", name: "Guest"}
	h.Join("KICK6", host, GuestPID("host-token"))
	h.Join("KICK6", guest, GuestPID("guest-token"))
	if h.Kick("KICK6", guest, "host-token") {
		t.Fatal("a non-host ejected the host")
	}
	if host.isClosed() {
		t.Fatal("the host was closed by a guest's kick")
	}
}
