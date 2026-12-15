package hub

import (
	"bytes"
	"encoding/json"
	"time"
)

// relay forwards d to every other connected member (players and spectators, so
// watchers see the game too), tagged with from's id. A board edit from a
// view-only seat goes nowhere (see viewonly.go). throttled reports that the
// room's relay budget refused d, which the sender is told about.
func (r *room) relay(from Sender, d json.RawMessage) (throttled bool) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.dead || !r.inRoomLocked(from) || r.refusesRelayLocked(from, d) {
		return false
	}
	if !r.relayBudget.AllowN(time.Now(), len(d)) {
		return true
	}
	fromID := from.ID()
	r.broadcastExceptLocked(fromID, msgRelay(fromID, d))
	return false
}

// relayToHost forwards d to the host (players[0]) only.
func (r *room) relayToHost(from Sender, d json.RawMessage) (throttled bool) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.dead || len(r.players) == 0 || !r.inRoomLocked(from) {
		return false
	}
	host := r.players[0]
	if host == nil || host.ID() == from.ID() || r.refusesRelayLocked(from, d) {
		return false
	}
	if !r.relayBudget.AllowN(time.Now(), len(d)) {
		return true
	}
	host.Send(msgRelay(from.ID(), d))
	return false
}

// stateCapLocked is the largest state the room retains. Callers must hold r.mu.
func (r *room) stateCapLocked() int {
	if r.membersOnly || r.owner != "" {
		return maxOwnedStateBytes
	}
	return maxStateBytes
}

// setState stores the shared room state and broadcasts it to everyone in the
// room, including from. Only the host may publish shared state. State over the
// room's cap, or past the hub's retained budget, is refused and the host told.
// changed reports that the envelope's lock, or whether guests may move panels,
// now reads differently from the last one published (or was published for the
// first time), host the pid that published it, and locked the lock.
func (r *room) setState(from Sender, d json.RawMessage) (changed bool, host string, locked bool) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.dead || !r.isHostLocked(from) {
		return false, "", false
	}
	if len(d) > r.stateCapLocked() {
		from.Send(msgError(errStateTooLarge))
		return false, "", false
	}
	if len(r.state) > 0 && r.stateByMember == r.accounts[0] && bytes.Equal(r.state, d) {
		from.Send(msgState(d))
		return false, "", false
	}
	grow := int64(len(d) - len(r.state))
	if grow > 0 && r.retained.Add(grow) > r.retainedLimit {
		r.retained.Add(-grow)
		from.Send(msgError(errStateNoRoom))
		return false, "", false
	}
	if grow <= 0 {
		r.retained.Add(grow)
	}
	r.state = append(json.RawMessage(nil), d...)
	r.stateByMember = r.accounts[0]
	r.lockKnown = false
	r.broadcastLocked(msgState(d))
	meta, ok := envelopeSession(r.state)
	if !ok {
		return false, "", false
	}
	locked = envelopeLockedFromSession(meta)
	r.locked, r.lockKnown = locked, true
	move := envelopeGuestsMoveFromSession(meta)
	changed = !r.published || r.publishedLock != locked || r.publishedMove != move
	r.published, r.publishedLock, r.publishedMove = true, locked, move
	return changed, r.pids[0], locked
}
