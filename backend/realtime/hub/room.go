package hub

import (
	"encoding/json"
	"strings"
	"sync"
	"sync/atomic"

	"golang.org/x/time/rate"
)

// Capacity bounds for a room's active-player seats. Spectators are tracked
// separately and bounded by maxSpectators.
const (
	defaultCapacity = 2
	minCapacity     = 2
	maxCapacity     = 10
	maxSpectators   = 64
)

// Payload bounds. A relay frame fans out to every member, so one sender
// streaming megabyte frames filled each peer's 4 MiB send queue within a second
// and the hub closed every other connection in the room. Relay payloads are
// capped and metered per sender (client.go) and per room (below); an oversized
// or over-budget frame is dropped for its sender alone. Retained state lives in
// the API process for the room's lifetime, so it is capped per room and across
// the hub: only a room whose publisher is a verified account (members-only, or
// owned) may retain a relay-transport canvas mirror up to the frame limit.
const (
	maxRelayBytes      = 256 << 10
	maxStateBytes      = 256 << 10
	maxOwnedStateBytes = 1 << 20
	// roomRelayBytesPerSec bounds what all of a room's senders together make
	// the hub fan out.
	roomRelayBytesPerSec = 1 << 20
	roomRelayBurstBytes  = 2 << 20
	// defaultRetainedStateBytes bounds the state every room together retains.
	defaultRetainedStateBytes = 256 << 20
	// maxBannedPerRoom bounds the in-memory ban set per room so a host kicking
	// cycling guest PIDs cannot grow room memory without limit.
	maxBannedPerRoom = 2048
)

// Errors a sender is told about its own frame.
const (
	errThrottled     = "throttled"
	errStateTooLarge = "state-too-large"
	errStateNoRoom   = "server-busy"
	errFrameTooLarge = "frame-too-large"
	errKicked        = "kicked"
	errTooManyRooms  = "too-many-rooms"
	canvasTag        = "__canvas"
	canvasSummonKind = "summon"
)

// publicPID is the pid a peer may be shown as (see Peer.PID).
func publicPID(pid string) string {
	if strings.HasPrefix(pid, GuestPIDPrefix) {
		return ""
	}
	return pid
}

// Sender is the minimal outbound surface a room needs from a connected client.
// Real clients back this with a buffered channel drained to a WebSocket; tests
// back it with a slice recorder.
type Sender interface {
	ID() string
	Name() string
	Role() Role
	SetRole(Role)
	// Send enqueues one server → client message. Implementations must not block
	// the caller (the hub calls this while holding a room's lock).
	Send(payload []byte)
	// Close disconnects the underlying connection. Implementations must not
	// block the caller (the hub may call this while holding a room's lock,
	// e.g. to evict a stale connection during a reconnect).
	Close()
}

func peerOf(s Sender) Peer {
	return Peer{ID: s.ID(), Name: s.Name(), Role: s.Role()}
}

// member pairs a connected spectator with the stable pid used to reclaim its
// place across reconnects, and whether it joined as a signed-in account.
type member struct {
	sender  Sender
	pid     string
	account bool
}

// errSignInRequired refuses a joiner without an account a members-only room.
const errSignInRequired = "sign-in-required"

func removeSpectator(spectators []member, index int) ([]member, member) {
	removed := spectators[index]
	copy(spectators[index:], spectators[index+1:])
	last := len(spectators) - 1
	spectators[last] = member{}
	return spectators[:last], removed
}

// room is a single match: up to `capacity` ordered player seats (slot 0 is the
// host, who owns the shared state) plus any number of watch-only spectators.
//
// Player seats are a fixed-length array indexed by seat: a nil entry is free,
// and the parallel pids array remembers which stable player id last held each
// seat so a reconnecting player reclaims their exact seat and role (a
// reconnecting host stays host) even while the seat reads as free. This is the
// two-player relay's original design generalised to N seats. A join past the
// last free seat — or one that asks to spectate — lands in spectators instead
// of being rejected, which is what lets extra people watch a live game.
//
// Each room owns its own lock rather than sharing the Hub's: Join/Leave/Relay/
// SetState/SetSeat all do their real work under r.mu, and the Hub's mutex is
// only ever held briefly to look a room up in (or remove one from) its map.
type room struct {
	mu sync.Mutex
	// dead is set once this room has been removed from Hub.rooms. A Join that
	// fetched this *room just before that removal, then blocked on mu behind it,
	// observes dead and retries against a fresh room for the code instead of
	// resurrecting one the Hub no longer knows about.
	dead       bool
	capacity   int
	players    []Sender // length == capacity; nil = free seat
	pids       []string // parallel to players; retained across reconnects
	accounts   []bool   // parallel to pids: that seat's joiner is a signed-in account
	spectators []member
	state      json.RawMessage
	// sessionEnvelope caches {"v":1,"session":...} built once in setState so
	// RoomAccess never re-tokenizes state under r.mu.Lock().
	sessionEnvelope json.RawMessage
	// stateByMember records whether the retained state was published by a
	// signed-in account, so turning the room members-only can discard state
	// someone without one left behind.
	stateByMember bool
	// locked caches whether state locks the board (envelopeLocked) for the
	// view-only relay gate; lockKnown is cleared whenever state changes.
	lockKnown bool
	locked    bool
	// membersOnly marks a collaboration board: only signed-in accounts may be
	// in it, seated or watching. The first members-only join turns it on and
	// nothing turns it off while the room lives (see admitLocked).
	membersOnly bool
	// owner is the signed-in profile the room's code was minted for (an
	// interview or other owned room), or "" for a room anyone opened. It is
	// fixed when the room is created, from the hub's own issuance record —
	// never from anything the client sends. In an owned room seat 0 belongs to
	// the owner alone: it is not handed to another member when the owner's
	// socket closes, and no one else is seated in it. A signed-in member's pid
	// is their profile id, bound by the transport from the session cookie, and
	// a guest's always carries GuestPIDPrefix, so only the owner's own session
	// can match.
	owner      string
	droppedIDs map[string]struct{}
	// banned holds the pids the host removed (bounded by maxBannedPerRoom):
	// they may not come back while the room lives. Durable records live in the
	// transport (see Hub.OnKick).
	banned    map[string]struct{}
	banOrder  []string
	// relayBudget meters the relay bytes all senders make the room fan out.
	relayBudget *rate.Limiter
	// retained is the hub-wide count of retained state bytes, shared by every
	// room, and retainedLimit its ceiling.
	retained      *atomic.Int64
	retainedLimit int64
	// published is whether a v1 envelope was ever read off state, and
	// publishedLock and publishedMove what it said about guests; Hub.SetState
	// reports a change to the policy hook.
	published     bool
	publishedLock bool
	publishedMove bool
	// quota names who opened the room (the creator's address and account), so
	// the hub can count the rooms each one holds.
	quota []string
}

// newRoom builds an empty room. Callers fill in owner and quota.
func newRoom(size int, retained *atomic.Int64, retainedLimit int64) *room {
	return &room{
		capacity:      size,
		players:       make([]Sender, size),
		pids:          make([]string, size),
		accounts:      make([]bool, size),
		relayBudget:   rate.NewLimiter(rate.Limit(roomRelayBytesPerSec), roomRelayBurstBytes),
		retained:      retained,
		retainedLimit: retainedLimit,
	}
}

// pidOfLocked returns the pid c is seated or watching under. Callers must hold
// r.mu.
func (r *room) pidOfLocked(c Sender) string {
	if i := r.seatOf(c); i >= 0 {
		return r.pids[i]
	}
	if i := r.spectatorIndex(c); i >= 0 {
		return r.spectators[i].pid
	}
	return ""
}

// peerLocked is peerOf with the peer's public pid. Callers must hold r.mu.
func (r *room) peerLocked(c Sender) Peer {
	p := peerOf(c)
	p.PID = publicPID(r.pidOfLocked(c))
	return p
}

// seatOpenTo reports whether pid may be seated at index i. Callers must hold r.mu.
func (r *room) seatOpenTo(i int, pid string) bool {
	return i != 0 || r.owner == "" || pid == r.owner
}

// growLocked raises the room's player seats to capacity (clamped). Rooms only
// grow, so no seated player loses a seat. Callers must hold r.mu.
func (r *room) growLocked(capacity int) {
	if capacity <= 0 {
		return
	}
	extra := clampCapacity(capacity) - r.capacity
	if extra <= 0 {
		return
	}
	r.players = append(r.players, make([]Sender, extra)...)
	r.pids = append(r.pids, make([]string, extra)...)
	r.accounts = append(r.accounts, make([]bool, extra)...)
	r.capacity += extra
}

func clampCapacity(c int) int {
	switch {
	case c <= 0:
		return defaultCapacity
	case c < minCapacity:
		return minCapacity
	case c > maxCapacity:
		return maxCapacity
	default:
		return c
	}
}

// roleForSeat maps a seat index to its role. Seat 0 is the host; seat 1 keeps
// the historical "guest" name so existing two-player games need no change; any
// further seats are plain players.
func roleForSeat(i int) Role {
	switch i {
	case 0:
		return RoleHost
	case 1:
		return RoleGuest
	default:
		return RolePlayer
	}
}

// freeSeat returns the lowest unoccupied player seat pid may take, or -1 if
// there is none. A seat still remembered for a player who dropped is handed out
// only when no unclaimed seat is left, so a newcomer arriving during someone's
// network blip does not take the seat (and role) they are about to reclaim.
// Callers must hold r.mu.
func (r *room) freeSeat(pid string) int {
	fallback := -1
	for i, s := range r.players {
		if s != nil || !r.seatOpenTo(i, pid) {
			continue
		}
		if r.pids[i] == "" || r.pids[i] == pid {
			return i
		}
		if fallback < 0 {
			fallback = i
		}
	}
	return fallback
}

// seatOf returns c's player seat index, or -1 if c holds no seat. Callers must
// hold r.mu.
func (r *room) seatOf(c Sender) int {
	for i, s := range r.players {
		if s != nil && s.ID() == c.ID() {
			return i
		}
	}
	return -1
}

// isHostLocked reports whether c holds seat 0 right now. Authority is read off
// the seat, not c.Role(): a connection the room has already dropped (a
// non-member when a board turns members-only, a host evicted by a spectator
// reconnect) keeps its last role until its socket finishes closing, and its
// read pump can deliver frames for that whole time. Callers must hold r.mu.
func (r *room) isHostLocked(c Sender) bool {
	return len(r.players) > 0 && r.players[0] != nil && r.players[0].ID() == c.ID()
}

// inRoomLocked reports whether c is still seated or watching. Callers must
// hold r.mu.
func (r *room) inRoomLocked(c Sender) bool {
	return r.seatOf(c) >= 0 || r.spectatorIndex(c) >= 0
}

// spectatorIndex returns c's index in the spectator list, or -1. Callers must
// hold r.mu.
func (r *room) spectatorIndex(c Sender) int {
	for i := range r.spectators {
		if r.spectators[i].sender.ID() == c.ID() {
			return i
		}
	}
	return -1
}

// everyone returns every connected sender (players then spectators). Callers
// must hold r.mu.
func (r *room) everyone() []Sender {
	out := make([]Sender, 0, len(r.players)+len(r.spectators))
	for _, s := range r.players {
		if s != nil {
			out = append(out, s)
		}
	}
	for _, m := range r.spectators {
		out = append(out, m.sender)
	}
	return out
}

// broadcastLocked sends payload to every connected player and spectator without allocating a slice.
// Callers must hold r.mu.
func (r *room) broadcastLocked(payload []byte) {
	for _, s := range r.players {
		if s != nil {
			s.Send(payload)
		}
	}
	for _, m := range r.spectators {
		m.sender.Send(payload)
	}
}

func (r *room) broadcastExceptLocked(exceptID string, payload []byte) {
	for _, s := range r.players {
		if s != nil && s.ID() != exceptID {
			s.Send(payload)
		}
	}
	for _, m := range r.spectators {
		if m.sender.ID() != exceptID {
			m.sender.Send(payload)
		}
	}
}

func (r *room) recipientCountExceptLocked(exceptID string) int {
	n := 0
	for _, s := range r.players {
		if s != nil && s.ID() != exceptID {
			n++
		}
	}
	for _, m := range r.spectators {
		if m.sender.ID() != exceptID {
			n++
		}
	}
	return n
}

func (r *room) addBanLocked(pid string) {
	if pid == "" {
		return
	}
	if r.banned == nil {
		r.banned = make(map[string]struct{})
	}
	if _, exists := r.banned[pid]; exists {
		return
	}
	if len(r.banOrder) >= maxBannedPerRoom {
		oldest := r.banOrder[0]
		copy(r.banOrder, r.banOrder[1:])
		r.banOrder[len(r.banOrder)-1] = pid
		delete(r.banned, oldest)
	} else {
		r.banOrder = append(r.banOrder, pid)
	}
	r.banned[pid] = struct{}{}
}

func (r *room) removeBanLocked(pid string) {
	if pid == "" || len(r.banned) == 0 {
		return
	}
	delete(r.banned, pid)
	for i, existing := range r.banOrder {
		if existing == pid {
			copy(r.banOrder[i:], r.banOrder[i+1:])
			r.banOrder = r.banOrder[:len(r.banOrder)-1]
			break
		}
	}
}

// playerPeers lists the occupied seats in seat order. Callers must hold r.mu.
func (r *room) playerPeers() []Peer {
	peers := make([]Peer, 0, len(r.players))
	for i, s := range r.players {
		if s != nil {
			p := peerOf(s)
			p.PID = publicPID(r.pids[i])
			peers = append(peers, p)
		}
	}
	return peers
}

func (r *room) spectatorPeers() []Peer {
	peers := make([]Peer, 0, len(r.spectators))
	for _, m := range r.spectators {
		p := peerOf(m.sender)
		p.PID = publicPID(m.pid)
		peers = append(peers, p)
	}
	return peers
}

// empty reports whether the room holds no live connection. Callers must hold
// r.mu.
func (r *room) empty() bool {
	for _, s := range r.players {
		if s != nil {
			return false
		}
	}
	return len(r.spectators) == 0
}

// evictStale closes a prior connection being superseded by a reconnect for the
// same pid, unless it is literally the same connection.
func evictStale(prev Sender, c Sender) {
	if prev != nil && prev.ID() != c.ID() {
		prev.Send(msgError("replaced-by-reconnect"))
		prev.Close()
	}
}
