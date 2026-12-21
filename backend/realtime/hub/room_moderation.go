package hub

import "strings"

// dropSenderLocked removes target from its player seat or spectator slot under
// r.mu, records droppedIDs so a subsequent Leave does not re-broadcast, and
// announces peer-leave to whoever remains.
func (r *room) dropSenderLocked(target Sender) Sender {
	if target == nil {
		return nil
	}
	var promoted Sender
	if seat := r.seatOf(target); seat >= 0 {
		r.players[seat] = nil
		if seat == 0 && r.owner == "" {
			r.pids[0] = ""
			r.accounts[0] = false
			promoted = r.promoteHostLocked()
		}
	} else if si := r.spectatorIndex(target); si >= 0 {
		r.spectators, _ = removeSpectator(r.spectators, si)
	} else {
		return nil
	}
	if r.droppedIDs == nil {
		r.droppedIDs = make(map[string]struct{})
	}
	r.droppedIDs[target.ID()] = struct{}{}
	r.broadcastLocked(msgPeerLeave(peerOf(target)))
	if promoted != nil {
		r.broadcastLocked(msgRoleChange(r.peerLocked(promoted)))
	}
	return promoted
}

// kick lets the host eject a peer by stable pid, or by the connection id
// peers see (id; the roster never shows a guest's pid). The peer's pid is
// banned from the room for as long as it lives. It returns that pid ("" for a
// peer without one) and true when a connection or seat tombstone was removed.
// Callers must not hold r.mu.
func (r *room) kick(from Sender, pid, id string) (string, bool) {
	r.mu.Lock()
	if r.dead || !r.isHostLocked(from) {
		r.mu.Unlock()
		return "", false
	}
	if pid == "" && id != "" && id != from.ID() {
		pid, _ = r.pidForIDLocked(id)
		if pid == "" {
			// A pid-less guest: closed, with nothing to ban.
			target := r.senderByIDLocked(id)
			if target != nil {
				r.dropSenderLocked(target)
			}
			r.mu.Unlock()
			if target == nil {
				return "", false
			}
			target.Send(msgError(errKicked))
			target.Close()
			return "", true
		}
	}
	if pid == "" {
		r.mu.Unlock()
		return "", false
	}
	// Host cannot kick themselves via pid (or bare guest token) matching seat 0.
	if r.seatOf(from) == 0 && (r.pids[0] == pid || (!strings.HasPrefix(pid, GuestPIDPrefix) && r.pids[0] == GuestPID(pid))) {
		r.mu.Unlock()
		return "", false
	}
	target, seat, banned := r.memberByPIDLocked(pid)
	// A guest's token is stored namespaced (GuestPID) but is known to the host as
	// the guest minted it, so a bare token also names that guest. The exact match
	// goes first, which keeps a signed-in player reachable by profile id.
	if banned == "" && !strings.HasPrefix(pid, GuestPIDPrefix) {
		target, seat, banned = r.memberByPIDLocked(GuestPID(pid))
	}
	// ...and the host stays unkickable by either form of its own token.
	if banned == "" || seat == 0 || (target != nil && target.ID() == from.ID()) {
		r.mu.Unlock()
		return "", false
	}
	r.addBanLocked(banned)
	if seat > 0 {
		r.pids[seat] = ""
		r.accounts[seat] = false
	}
	if target != nil {
		r.dropSenderLocked(target)
	}
	r.mu.Unlock()
	if target != nil {
		target.Send(msgError(errKicked))
		target.Close()
	}
	return banned, true
}

// pidForIDLocked returns the pid of the connection whose id peers see as id,
// and whether one is in the room. Callers must hold r.mu.
func (r *room) pidForIDLocked(id string) (string, bool) {
	for i, s := range r.players {
		if s != nil && s.ID() == id {
			return r.pids[i], true
		}
	}
	for _, m := range r.spectators {
		if m.sender.ID() == id {
			return m.pid, true
		}
	}
	return "", false
}

// ejectOthers closes every connection in the room whose pid is not keep (an
// owner closing their room). Returns how many it closed.
func (r *room) ejectOthers(keep string) int {
	r.mu.Lock()
	var targets []Sender
	hostDropped := false
	for i, s := range r.players {
		if r.pids[i] == keep && keep != "" {
			continue
		}
		r.pids[i] = ""
		r.accounts[i] = false
		if s != nil {
			r.players[i] = nil
			targets = append(targets, s)
			hostDropped = hostDropped || i == 0
		}
	}
	kept := r.spectators[:0]
	for _, m := range r.spectators {
		if m.pid == keep && keep != "" {
			kept = append(kept, m)
		} else {
			targets = append(targets, m.sender)
		}
	}
	clear(r.spectators[len(kept):])
	r.spectators = kept
	var promoted Sender
	if hostDropped {
		promoted = r.promoteHostLocked()
	}
	for _, s := range targets {
		if r.droppedIDs == nil {
			r.droppedIDs = make(map[string]struct{}, len(targets))
		}
		r.droppedIDs[s.ID()] = struct{}{}
		r.broadcastLocked(msgPeerLeave(peerOf(s)))
	}
	if promoted != nil {
		r.broadcastLocked(msgRoleChange(r.peerLocked(promoted)))
	}
	r.mu.Unlock()
	for _, s := range targets {
		s.Send(msgError(errKicked))
		s.Close()
	}
	return len(targets)
}

// ejectByPID closes every connection (or clears a disconnected seat tombstone)
// whose stable pid matches.
func (r *room) ejectByPID(pid string) bool {
	r.mu.Lock()
	if r.dead || pid == "" {
		r.mu.Unlock()
		return false
	}
	target, seat, matched := r.memberByPIDLocked(pid)
	if matched == "" && !strings.HasPrefix(pid, GuestPIDPrefix) {
		target, seat, matched = r.memberByPIDLocked(GuestPID(pid))
	}
	if matched != "" {
		r.addBanLocked(matched)
	} else {
		// Guard against a join racing between REST admission and Hub.JoinWith
		// under either the signed-in profile id or the guest-namespaced token.
		r.addBanLocked(pid)
		if !strings.HasPrefix(pid, GuestPIDPrefix) {
			r.addBanLocked(GuestPID(pid))
		}
		r.mu.Unlock()
		return false
	}
	if seat > 0 || (seat == 0 && r.owner == "") {
		r.pids[seat] = ""
		r.accounts[seat] = false
	}
	if target != nil {
		r.dropSenderLocked(target)
	}
	r.mu.Unlock()
	if target != nil {
		target.Send(msgError("kicked"))
		target.Close()
	}
	return true
}

// memberByPIDLocked finds a seated player (including a disconnected seat
// tombstone where players[i] == nil) or connected spectator matching pid.
func (r *room) memberByPIDLocked(pid string) (Sender, int, string) {
	if pid == "" {
		return nil, -1, ""
	}
	for i, p := range r.pids {
		if p == pid {
			return r.players[i], i, p
		}
	}
	if i := r.spectatorPidIndex(pid); i >= 0 {
		return r.spectators[i].sender, -1, r.spectators[i].pid
	}
	return nil, -1, ""
}

// senderByIDLocked returns the connection with id, or nil. Callers must hold
// r.mu.
func (r *room) senderByIDLocked(id string) Sender {
	for _, s := range r.everyone() {
		if s.ID() == id {
			return s
		}
	}
	return nil
}
