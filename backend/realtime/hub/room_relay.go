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
	return r.relayWithTags(from, d, inspectRelayTags(d), false)
}

func (r *room) relayWithTags(from Sender, d json.RawMessage, tags relayTags, prevalidated bool) (throttled bool) {
	fromID := from.ID()
	r.mu.Lock()
	if r.dead || !r.inRoomLocked(from) || r.refusesRelayWithTagsLocked(from, tags) {
		r.mu.Unlock()
		return false
	}
	recipients := r.recipientCountExceptLocked(fromID)
	if recipients == 0 {
		r.mu.Unlock()
		return false
	}
	r.mu.Unlock()

	var frame []byte
	if prevalidated {
		frame = msgRelayPrevalidated(fromID, d)
	} else {
		frame = msgRelay(fromID, d)
	}

	r.mu.Lock()
	defer r.mu.Unlock()
	if r.dead || !r.inRoomLocked(from) || r.refusesRelayWithTagsLocked(from, tags) {
		return false
	}
	recipients = r.recipientCountExceptLocked(fromID)
	if recipients == 0 {
		return false
	}
	// Meter fan-out bytes, not just inbound bytes, so one room cannot amplify
	// 1 MiB/s inbound into 70+ MiB/s outbound across spectators.
	cost := len(d) * recipients
	if !r.relayBudget.AllowN(time.Now(), cost) {
		return true
	}
	r.broadcastExceptLocked(fromID, frame)
	return false
}

// relayToHost forwards d to the host (players[0]) only.
func (r *room) relayToHost(from Sender, d json.RawMessage) (throttled bool) {
	return r.relayToHostWithTags(from, d, inspectRelayTags(d), false)
}

func (r *room) relayToHostWithTags(from Sender, d json.RawMessage, tags relayTags, prevalidated bool) (throttled bool) {
	fromID := from.ID()
	r.mu.Lock()
	if r.dead || len(r.players) == 0 || !r.inRoomLocked(from) {
		r.mu.Unlock()
		return false
	}
	host := r.players[0]
	if host == nil || host.ID() == fromID || r.refusesRelayWithTagsLocked(from, tags) {
		r.mu.Unlock()
		return false
	}
	r.mu.Unlock()

	var frame []byte
	if prevalidated {
		frame = msgRelayPrevalidated(fromID, d)
	} else {
		frame = msgRelay(fromID, d)
	}

	r.mu.Lock()
	defer r.mu.Unlock()
	if r.dead || len(r.players) == 0 || !r.inRoomLocked(from) {
		return false
	}
	host = r.players[0]
	if host == nil || host.ID() == fromID || r.refusesRelayWithTagsLocked(from, tags) {
		return false
	}
	if !r.relayBudget.AllowN(time.Now(), len(d)) {
		return true
	}
	host.Send(frame)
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
	return r.setStateEncoded(from, d, false)
}

func (r *room) setStateEncoded(from Sender, d json.RawMessage, prevalidated bool) (changed bool, host string, locked bool) {
	// Authorize and check the room's size cap before decoding or allocating an
	// outbound frame so a non-host or oversized publish cannot amplify CPU/RAM.
	r.mu.Lock()
	if r.dead || !r.isHostLocked(from) {
		r.mu.Unlock()
		return false, "", false
	}
	if len(d) > r.stateCapLocked() {
		from.Send(msgError(errStateTooLarge))
		r.mu.Unlock()
		return false, "", false
	}
	unchanged := len(r.state) > 0 && r.stateByMember == r.accounts[0] && bytes.Equal(r.state, d)
	r.mu.Unlock()

	var (
		hasMeta         bool
		metaLocked      bool
		metaMove        bool
		sessionEnvelope json.RawMessage
		frame           []byte
	)
	if !unchanged {
		if rawSession, ok := envelopeSessionRaw(d); ok {
			var meta map[string]json.RawMessage
			if json.Unmarshal(rawSession, &meta) == nil && meta != nil {
				hasMeta = true
				sessionEnvelope, metaLocked, metaMove = BuildPolicyEnvelope(meta)
			}
		}
	}
	if prevalidated {
		frame = msgStatePrevalidated(d)
	} else {
		frame = msgState(d)
	}

	r.mu.Lock()
	defer r.mu.Unlock()
	if r.dead || !r.isHostLocked(from) {
		return false, "", false
	}
	if len(d) > r.stateCapLocked() {
		from.Send(msgError(errStateTooLarge))
		return false, "", false
	}
	if unchanged || (len(r.state) > 0 && r.stateByMember == r.accounts[0] && bytes.Equal(r.state, d)) {
		from.Send(frame)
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
	r.sessionEnvelope = sessionEnvelope
	r.stateByMember = r.accounts[0]
	r.lockKnown = false
	r.broadcastLocked(frame)
	if !hasMeta {
		if r.published {
			// A host replacing a v1 envelope with a non-envelope clears the hub
			// lock; report the unlock so DB and Hocuspocus do not split-brain.
			wasChanged := r.publishedLock || r.publishedMove
			r.published = true
			r.publishedLock = false
			r.publishedMove = false
			return wasChanged, r.pids[0], false
		}
		return false, "", false
	}
	r.locked, r.lockKnown = metaLocked, true
	changed = !r.published || r.publishedLock != metaLocked || r.publishedMove != metaMove
	r.published, r.publishedLock, r.publishedMove = true, metaLocked, metaMove
	return changed, r.pids[0], metaLocked
}
