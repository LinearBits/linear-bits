// Package hub implements the game-agnostic realtime relay: players pair into a
// room by a short code, and the server forwards messages between the two of
// them, tracks presence, and remembers the host's shared "state" so a late
// joiner sees the current game. It knows nothing about any specific game — the
// games live entirely in the frontend and speak their own JSON over "relay".
package hub

import (
	"context"
	"encoding/json"
	"sync"
	"sync/atomic"
)

// Hub owns every active room and the code → room map itself. It is safe for
// concurrent use. Hub.mu only ever guards that map (lookup, creation,
// deletion); a room's own state (slots/pids/state) is guarded by the room's
// own mutex instead (see room.go), so a slow operation confined to one room
// can never stall Join/Leave/Relay/SetState for any other room.
type Hub struct {
	mu       sync.RWMutex
	rooms    map[string]*room
	maxRooms int // 0 means unlimited
	// roomsBy counts the live rooms each quota key (a creator's address or
	// account) opened; see JoinOptions.ClientIP. Guarded by mu.
	roomsBy map[string]int
	closed  bool
	serveWG sync.WaitGroup
	// Codes /new minted for signed-in callers; see issued.go. Own mutex.
	issued issuedCodes
	// retained is the state bytes every room retains; see room.setState.
	retained      atomic.Int64
	retainedLimit int64
	// hooks are set once, before serving; see OnKick and OnBoardPolicy.
	onKick   func(code, pid string)
	onPolicy func(code, host string, locked bool)
	// relay optionally broadcasts room frames to sibling replicas via Garnet.
	relay *GarnetRelay
}

// Per-creator room caps. The global cap alone let a handful of addresses,
// each keeping idle sockets on fresh codes, fill every room the server would
// open; each address and each account may now hold only so many at once. An
// address is generous because a classroom shares one.
const (
	maxRoomsPerIP      = 64
	maxRoomsPerAccount = 16
)

// New returns an empty Hub with no cap on concurrent rooms.
func New() *Hub {
	return &Hub{rooms: make(map[string]*room), roomsBy: make(map[string]int), retainedLimit: defaultRetainedStateBytes}
}

// OnKick registers fn to hear about every pid a host removes from a room, so
// the caller can make the removal outlive the room. fn runs outside every hub
// lock and must not block for long. Call before serving.
func (h *Hub) OnKick(fn func(code, pid string)) { h.onKick = fn }

// OnBoardPolicy registers fn to hear when what a room's host (by pid)
// publishes about guests in its envelope changes — the lock, or whether
// guests may move panels — so a board's lock outlives the room and the relay
// can re-check the board's connections at once. Same rules as OnKick.
func (h *Hub) OnBoardPolicy(fn func(code, host string, locked bool)) { h.onPolicy = fn }

// AttachRelay wires an optional cross-replica GarnetRelay into the hub. Call
// before serving.
func (h *Hub) AttachRelay(r *GarnetRelay) { h.relay = r }

// BroadcastRemote delivers a frame received from a sibling replica to all local
// senders in room code without re-publishing it to Garnet.
func (h *Hub) BroadcastRemote(code string, payload []byte) {
	r := h.getRoom(code)
	if r == nil || len(payload) == 0 {
		return
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.dead {
		return
	}
	r.broadcastLocked(payload)
}

// NewWithMaxRooms returns an empty Hub that refuses to create a new room once
// maxRooms distinct room codes are concurrently active (existing rooms, and
// reconnects to them, are unaffected). A non-positive maxRooms means
// unlimited, same as New(). This bounds steady-state memory/goroutine growth,
// which the /ws upgrade-rate limiter alone does not: that limiter only caps
// burst rate, not how many rooms accumulate over time.
func NewWithMaxRooms(maxRooms int) *Hub {
	h := New()
	h.maxRooms = maxRooms
	return h
}

// RoomCount reports how many rooms currently exist (for /healthz + tests).
func (h *Hub) RoomCount() int {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return len(h.rooms)
}

// JoinOptions carries how a client wants to join a room. Capacity sizes the
// room's player seats but only takes effect for the client that creates the
// room (a later cap for an existing room is ignored). AsSpectator asks to watch
// rather than take a player seat.
type JoinOptions struct {
	Capacity    int
	AsSpectator bool
	// MembersOnly asks for a room only signed-in accounts may be in (a
	// collaboration board), and Member says this joiner is one. The transport
	// sets Member from the session cookie, never from anything the client
	// sends; see room.admitLocked.
	MembersOnly bool
	Member      bool
	// Owner is the profile that owns the room (an interview's interviewer),
	// looked up by the transport from its own records. It outlives the /new
	// reservation, which lapses after IssuedCodeTTL: without it, a room first
	// opened after that by an approved candidate had no owner, and the
	// candidate took the host seat. Compared against pids, so it carries the
	// same sanitising.
	Owner string
	// ClientIP is the joiner's address, read by the transport. With the
	// joiner's account (a Member's pid) it names whose quota a room the join
	// creates counts against; see maxRoomsPerIP.
	ClientIP string
	// Refusal, when set, is the error the transport's own records refuse this
	// joiner with (a member the room's owner removed, a closed board). The
	// joiner is told it and never enters the room.
	Refusal string
	// Locked seeds a newly created board room as locked until the host
	// publishes a v1 state envelope.
	Locked bool
}

// quotaKeys names whose room quota a room opened by this join counts
// against.
func quotaKeys(pid string, opts JoinOptions) []string {
	var keys []string
	if opts.ClientIP != "" {
		keys = append(keys, "ip:"+opts.ClientIP)
	}
	if opts.Member && pid != "" {
		keys = append(keys, "acct:"+pid)
	}
	return keys
}

func quotaCap(key string) int {
	if len(key) > 3 && key[:3] == "ip:" {
		return maxRoomsPerIP
	}
	return maxRoomsPerAccount
}

// Join places c into the room identified by code as a player with the default
// capacity, creating the room if needed. See JoinWith for the full-control
// variant.
func (h *Hub) Join(code string, c Sender, pid string) (Role, bool) {
	return h.JoinWith(code, c, pid, JoinOptions{})
}

// JoinWith places c into the room identified by code, creating the room if
// needed. It returns the assigned role and true on success. A join past the
// room's player capacity, or one that asks to spectate, lands in the
// spectators (still true). It returns ("", false) — after sending an error to
// c — only when the server is at its room cap, the spectator gallery is full,
// or the room is for signed-in accounts and c is not one; the caller should
// then close the connection.
func (h *Hub) JoinWith(code string, c Sender, pid string, opts JoinOptions) (Role, bool) {
	if opts.Refusal != "" {
		c.Send(msgError(opts.Refusal))
		return "", false
	}
	for {
		r, refusal := h.roomFor(code, pid, opts)
		if refusal != "" {
			c.Send(msgError(refusal))
			return "", false
		}
		role, ok, retry := r.join(c, pid, opts)
		if retry {
			// r was emptied and reaped between us fetching it and locking it;
			// go around and get/create a fresh room for code.
			continue
		}
		if !ok {
			// A refused joiner may be the one roomFor just created r for; nobody
			// would ever Leave it, so an empty room must not stay in the map.
			h.deleteIfStillEmpty(code, r)
		}
		return role, ok
	}
}

// roomFor returns the room for code, creating it (subject to the maxRooms
// cap, and sized to opts.Capacity) if it doesn't exist yet. Only Hub.mu is
// held here — the room's own state is untouched until the caller locks r.mu
// separately.
func (h *Hub) roomFor(code string, pid string, opts JoinOptions) (*room, string) {
	if r := h.getRoom(code); r != nil {
		return r, ""
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.closed {
		return nil, "server-closing"
	}

	r := h.rooms[code]
	if r == nil {
		if h.maxRooms > 0 && len(h.rooms) >= h.maxRooms {
			return nil, "server-full"
		}
		quota := quotaKeys(pid, opts)
		for _, key := range quota {
			if h.roomsBy[key] >= quotaCap(key) {
				return nil, errTooManyRooms
			}
		}
		size := clampCapacity(opts.Capacity)
		// Read once, here: the reservation lapses, the room's ownership must not.
		owner := opts.Owner
		if owner == "" {
			owner, _ = h.issued.issuer(code)
		}
		r = newRoom(size, &h.retained, h.retainedLimit)
		r.owner = owner
		if opts.Locked {
			r.locked = true
			r.lockKnown = true
		}
		r.quota = quota
		for _, key := range quota {
			h.roomsBy[key]++
		}
		h.rooms[code] = r
	}
	return r, ""
}

func (h *Hub) getRoom(code string) *room {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return h.rooms[code]
}

// Leave removes c from its room and notifies the remaining player. Empty rooms
// are deleted so their codes are reusable.
func (h *Hub) Leave(code string, c Sender) {
	r := h.getRoom(code)
	if r == nil {
		return
	}
	if r.leave(c) {
		h.deleteIfStillEmpty(code, r)
	}
}

// deleteIfStillEmpty removes r from the map, but only if it is still the room
// registered for code (a newer room may have replaced it already) and it is
// still empty (a concurrent Join may have reoccupied it since r.leave
// observed it as empty).
func (h *Hub) deleteIfStillEmpty(code string, r *room) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.dead || !r.empty() {
		return
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.rooms[code] != r {
		return
	}
	r.dead = true
	r.retained.Add(-int64(len(r.state)))
	r.state = nil
	r.sessionEnvelope = nil
	delete(h.rooms, code)
	for _, key := range r.quota {
		if h.roomsBy[key]--; h.roomsBy[key] <= 0 {
			delete(h.roomsBy, key)
		}
	}
}

// Relay forwards d to the other player(s) in the room, tagged with the sender.
// throttled reports that the room's relay budget dropped it.
func (h *Hub) Relay(code string, from Sender, d json.RawMessage) (throttled bool) {
	r := h.getRoom(code)
	if r == nil {
		return false
	}
	var frame []byte
	throttled, frame = r.relayWithFrame(from, d, inspectRelayTags(d), false, h.relay != nil)
	if !throttled && len(frame) > 0 && h.relay != nil {
		h.relay.Publish(context.Background(), code, frame)
	}
	return throttled
}

func (h *Hub) relayPrevalidated(code string, from Sender, d json.RawMessage, tags relayTags) (throttled bool) {
	r := h.getRoom(code)
	if r == nil {
		return false
	}
	var frame []byte
	throttled, frame = r.relayWithFrame(from, d, tags, true, h.relay != nil)
	if !throttled && len(frame) > 0 && h.relay != nil {
		h.relay.Publish(context.Background(), code, frame)
	}
	return throttled
}

// RelayToHost forwards d to the room's host alone, tagged with the sender. A
// frame from the host itself goes nowhere.
func (h *Hub) RelayToHost(code string, from Sender, d json.RawMessage) (throttled bool) {
	r := h.getRoom(code)
	if r == nil {
		return false
	}
	return r.relayToHost(from, d)
}

func (h *Hub) relayToHostPrevalidated(code string, from Sender, d json.RawMessage, tags relayTags) (throttled bool) {
	r := h.getRoom(code)
	if r == nil {
		return false
	}
	return r.relayToHostWithTags(from, d, tags, true)
}

// SetState stores the shared room state and broadcasts it to EVERYONE in the
// room, including the sender. Only the host may publish shared state.
func (h *Hub) SetState(code string, from Sender, d json.RawMessage) {
	h.setState(code, from, d, false)
}

func (h *Hub) setState(code string, from Sender, d json.RawMessage, prevalidated bool) {
	r := h.getRoom(code)
	if r == nil {
		return
	}
	changed, host, locked, frame := r.setStateWithFrame(from, d, prevalidated)
	if changed && h.onPolicy != nil {
		h.onPolicy(code, host, locked)
	}
	if len(frame) > 0 && h.relay != nil {
		h.relay.Publish(context.Background(), code, frame)
	}
}

// SetSeat moves c between the player seats and the spectator gallery. wantPlayer
// true tries to claim a free player seat; false steps down to spectator.
func (h *Hub) SetSeat(code string, c Sender, wantPlayer bool) {
	r := h.getRoom(code)
	if r == nil {
		return
	}
	r.setSeat(c, wantPlayer)
}

// Kick asks the host (from) to eject the peer whose stable pid matches.
// Non-hosts are ignored. The peer may not rejoin while the room lives, and
// OnKick hears of its pid. Returns true when a connection was closed.
func (h *Hub) Kick(code string, from Sender, pid string) bool {
	return h.kick(code, from, pid, "")
}

// KickID is Kick by the connection id peers see in the roster, which is all a
// host's client knows of a guest.
func (h *Hub) KickID(code string, from Sender, id string) bool {
	return h.kick(code, from, "", id)
}

func (h *Hub) kick(code string, from Sender, pid, id string) bool {
	r := h.getRoom(code)
	if r == nil {
		return false
	}
	banned, ok := r.kick(from, pid, id)
	if ok && banned != "" && h.onKick != nil {
		h.onKick(code, banned)
	}
	return ok
}

// EjectOthers closes every connection in room code except keep's (an owner
// closing their board). Returns how many it closed.
func (h *Hub) EjectOthers(code, keep string) int {
	r := h.getRoom(code)
	if r == nil {
		return 0
	}
	n := r.ejectOthers(keep)
	if n > 0 {
		h.deleteIfStillEmpty(code, r)
	}
	return n
}

func (h *Hub) lookupRoom(code string) (string, *room) {
	if r := h.getRoom(code); r != nil {
		return code, r
	}
	norm := NormalizeRoomCode(code)
	if norm != "" && norm != code {
		if r := h.getRoom(norm); r != nil {
			return norm, r
		}
	}
	return code, nil
}

// EjectByPID closes every connection in room code whose stable pid matches,
// regardless of who asked (used by REST kick after admission is revoked), and
// bans the pid from the live room so a racing WS join cannot slip back in.
func (h *Hub) EjectByPID(code, pid string) bool {
	code, r := h.lookupRoom(code)
	if r == nil {
		return false
	}
	ok := r.ejectByPID(pid)
	if ok {
		h.deleteIfStillEmpty(code, r)
	}
	return ok
}

// Unban lifts a live room ban when a host re-approves a previously kicked peer.
func (h *Hub) Unban(code, pid string) {
	_, r := h.lookupRoom(code)
	if r == nil {
		return
	}
	r.mu.Lock()
	r.removeBanLocked(pid)
	r.removeBanLocked(GuestPID(pid))
	r.mu.Unlock()
}

// SeatZeroOccupied reports whether a live room currently has a connection in
// seat 0 (even a pid-less guest).
func (h *Hub) SeatZeroOccupied(code string) (pid string, occupied, live bool) {
	_, r := h.lookupRoom(code)
	if r == nil {
		return "", false, false
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.dead {
		return "", false, false
	}
	if len(r.players) == 0 {
		return "", false, true
	}
	return r.pids[0], r.players[0] != nil, true
}

// isHost reports whether c currently occupies seat 0 in room code.
func (h *Hub) isHost(code string, c Sender) bool {
	r := h.getRoom(code)
	if r == nil {
		return false
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	return !r.dead && r.isHostLocked(c)
}

func (h *Hub) trackServe() bool {
	h.mu.RLock()
	defer h.mu.RUnlock()
	if h.closed {
		return false
	}
	h.serveWG.Add(1)
	return true
}

func (h *Hub) doneServe() { h.serveWG.Done() }

// Close disconnects every active peer across all rooms during graceful server
// shutdown so clients receive a clean close rather than a hard socket drop,
// stops accepting new rooms/serves, and waits for active Serve callbacks to exit.
func (h *Hub) Close() {
	h.mu.Lock()
	h.closed = true
	rooms := make([]*room, 0, len(h.rooms))
	for _, r := range h.rooms {
		rooms = append(rooms, r)
	}
	clear(h.rooms)
	clear(h.roomsBy)
	h.mu.Unlock()
	for _, r := range rooms {
		r.mu.Lock()
		targets := r.everyone()
		r.dead = true
		r.retained.Add(-int64(len(r.state)))
		r.state = nil
		r.sessionEnvelope = nil
		r.mu.Unlock()
		for _, s := range targets {
			s.Close()
		}
	}
	h.serveWG.Wait()
}

// HostPID reports the stable pid that holds the host seat of a live room, and
// whether the room is live at all. A host mid-reconnect still owns the seat, so
// its retained pid is returned even while the seat reads as free. An empty pid
// with ok=true means the room is live but no one holds the host seat.
func (h *Hub) HostPID(code string) (pid string, ok bool) {
	r := h.getRoom(code)
	if r == nil {
		return "", false
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.dead {
		return "", false
	}
	if len(r.pids) == 0 {
		return "", true
	}
	return r.pids[0], true
}

// RoomAccess reports what the collab token minter needs to decide whether pid
// may write a live room's shared document: the pid holding the host seat (as
// HostPID), whether pid is watching from the spectator gallery, and the part
// of the host's last published envelope that speaks to guests (its `v` and
// `session`; nil when the state is not a v1 envelope). A board mirrored into
// the envelope after them (up to a megabyte) is neither copied nor decoded on
// every mint and relay re-check. live is false when no room is open under
// code. An empty pid is never a spectator.
func (h *Hub) RoomAccess(code, pid string) (host string, spectator bool, state json.RawMessage, live bool) {
	r := h.getRoom(code)
	if r == nil {
		return "", false, nil, false
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.dead {
		return "", false, nil, false
	}
	if len(r.pids) > 0 {
		host = r.pids[0]
	}
	spectator = r.spectatorPidIndex(pid) >= 0
	if len(r.sessionEnvelope) > 0 {
		state = append(json.RawMessage(nil), r.sessionEnvelope...)
	}
	return host, spectator, state, true
}
