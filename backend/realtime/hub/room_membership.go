package hub

// join places c into the room. It first tries to reclaim the exact seat a prior
// connection held for this pid unless the joiner explicitly asks to spectate
// (so an ordinary reconnecting host stays host, superseding any stale
// connection still parked there); else it takes the lowest free
// player seat; else — when every seat is taken or c asked to spectate — it
// joins as a spectator. retry reports that the room was concurrently emptied
// and removed from the Hub between the caller fetching it and this call
// acquiring r.mu; the caller should re-fetch and try again.
func (r *room) join(c Sender, pid string, opts JoinOptions) (role Role, ok bool, retry bool) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.dead {
		return "", false, true
	}
	if _, banned := r.banned[pid]; banned && pid != "" {
		c.Send(msgError(errKicked))
		return "", false, false
	}
	if !r.admitLocked(opts) {
		c.Send(msgError(errSignInRequired))
		return "", false, false
	}
	// A room opened before its code was bound (its owner hosting it live)
	// learns its owner from the first join that names one, unless someone
	// else already holds the host seat (including a pid-less anonymous guest).
	if r.owner == "" && opts.Owner != "" && ((r.players[0] == nil && r.pids[0] == "") || r.pids[0] == opts.Owner) {
		r.owner = opts.Owner
	}
	// The owner sizes their own room: a guest who opened the code first with a
	// smaller ?cap= must not cap the owner's board.
	if r.owner != "" && pid == r.owner {
		r.growLocked(opts.Capacity)
	}
	asSpectator := opts.AsSpectator

	// 1) Reconnect: reclaim the same player seat by pid.
	if pid != "" {
		for i := range r.players {
			if r.pids[i] != pid {
				continue
			}
			if asSpectator {
				if len(r.spectators) >= maxSpectators {
					c.Send(msgError("room-full"))
					return "", false, false
				}
				evictStale(r.players[i], c)
				r.players[i] = nil
				r.pids[i] = ""
				r.accounts[i] = false
				if i == 0 {
					if promoted := r.promoteHostLocked(); promoted != nil {
						r.broadcastLocked(msgRoleChange(r.peerLocked(promoted)))
					}
				}
				break
			}
			evictStale(r.players[i], c)
			r.players[i] = c
			r.accounts[i] = opts.Member
			c.SetRole(roleForSeat(i))
			return r.finishJoin(c), true, false
		}
		// ...or the same spectator slot by pid.
		if i := r.spectatorPidIndex(pid); i >= 0 {
			evictStale(r.spectators[i].sender, c)
			r.spectators[i].sender = c
			r.spectators[i].account = opts.Member
			c.SetRole(RoleSpectator)
			return r.finishJoin(c), true, false
		}
	}

	// 2) The lowest free player seat, unless the joiner wants to spectate.
	if !asSpectator {
		if seat := r.freeSeat(pid); seat >= 0 {
			r.players[seat] = c
			r.pids[seat] = pid
			r.accounts[seat] = opts.Member
			c.SetRole(roleForSeat(seat))
			return r.finishJoin(c), true, false
		}
	}

	// 3) Otherwise a spectator (explicit request or overflow past capacity).
	if len(r.spectators) >= maxSpectators {
		c.Send(msgError("room-full"))
		return "", false, false
	}
	c.SetRole(RoleSpectator)
	r.spectators = append(r.spectators, member{sender: c, pid: pid, account: opts.Member})
	return r.finishJoin(c), true, false
}

// admitLocked applies the members-only rule and reports whether the joiner may
// come in. A collaboration board is for signed-in accounts: anyone else is
// refused, whether they ask for a seat or only to watch, and cannot open one.
// A members-only join that finds the code already open (someone without an
// account got there first) turns the rule on and drops everyone without an
// account, so knowing a board's code before its people arrive keeps nobody in
// it. Rooms nobody asked to make members-only (games, the Session Toolkit,
// interviews, whose candidates join without an account) are untouched.
// Callers must hold r.mu.
func (r *room) admitLocked(opts JoinOptions) bool {
	if !opts.MembersOnly && !r.membersOnly {
		return true
	}
	if !opts.Member {
		return false
	}
	if !r.membersOnly {
		r.membersOnly = true
		r.dropNonMembersLocked()
	}
	return true
}

// dropNonMembersLocked closes every connection in the room that did not join
// as a signed-in account, and forgets their seats so a reconnect cannot
// reclaim one. They are taken out of the room here, under the lock, so not
// one more frame reaches them. Callers must hold r.mu.
func (r *room) dropNonMembersLocked() {
	var dropped []Sender
	hostDropped := false
	for i, s := range r.players {
		if r.accounts[i] {
			continue
		}
		r.pids[i] = ""
		if s == nil {
			continue
		}
		r.players[i] = nil
		dropped = append(dropped, s)
		hostDropped = hostDropped || i == 0
	}
	kept := r.spectators[:0]
	for _, m := range r.spectators {
		if m.account {
			kept = append(kept, m)
		} else {
			dropped = append(dropped, m.sender)
		}
	}
	clear(r.spectators[len(kept):])
	r.spectators = kept
	if !r.stateByMember {
		r.retained.Add(-int64(len(r.state)))
		r.state = nil
		r.sessionEnvelope = nil
		r.lockKnown = false
	}
	var promoted Sender
	if hostDropped {
		promoted = r.promoteHostLocked()
	}
	for _, s := range dropped {
		if r.droppedIDs == nil {
			r.droppedIDs = make(map[string]struct{}, len(dropped))
		}
		r.droppedIDs[s.ID()] = struct{}{}
		s.Send(msgError(errSignInRequired))
		s.Close()
		r.broadcastLocked(msgPeerLeave(peerOf(s)))
	}
	if promoted != nil {
		r.broadcastLocked(msgRoleChange(r.peerLocked(promoted)))
	}
}

func (r *room) spectatorPidIndex(pid string) int {
	if pid == "" {
		return -1
	}
	for i := range r.spectators {
		if r.spectators[i].pid == pid {
			return i
		}
	}
	return -1
}

// finishJoin sends the newcomer its welcome (current roster + shared state) and
// tells everyone else it arrived. Callers must hold r.mu.
func (r *room) finishJoin(c Sender) Role {
	self := r.peerLocked(c)
	c.Send(msgWelcome(self, r.playerPeers(), r.spectatorPeers(), r.capacity, r.state))
	r.broadcastExceptLocked(self.ID, msgPeerJoin(self))
	return c.Role()
}

// leave removes c from the room and notifies whoever remains, reporting whether
// the room is now empty. A vacated non-host player seat is kept as a tombstone
// (its pid retained) so a reconnect reclaims it. When the host disconnects,
// another seated peer is promoted to seat 0 / RoleHost so shared state is not
// frozen; the host's pid tombstone is cleared so the handoff sticks.
//
// An owned room is the exception: the owner's seat is kept like any other
// tombstone and nobody is promoted. Handing an interview's host seat to the
// candidate on a reload or a network blip made the candidate the host for good
// and brought the interviewer back as a guest.
func (r *room) leave(c Sender) bool {
	r.mu.Lock()
	defer r.mu.Unlock()

	left := peerOf(c)
	var promoted Sender

	if seat := r.seatOf(c); seat >= 0 {
		wasHost := seat == 0
		r.players[seat] = nil
		if wasHost && r.owner == "" {
			r.pids[seat] = "" // release host seat for promotion / next joiner
			r.accounts[seat] = false
			promoted = r.promoteHostLocked()
		}
		// Non-host seats keep r.pids[seat] for reconnect reclaim.
	} else if i := r.spectatorIndex(c); i >= 0 {
		r.spectators, _ = removeSpectator(r.spectators, i)
	} else if _, wasDropped := r.droppedIDs[c.ID()]; wasDropped {
		delete(r.droppedIDs, c.ID())
		return r.empty()
	}
	// If c was found in neither, it was already superseded by a reconnect; we
	// still announce the leave so peers drop the old id from their roster.

	r.broadcastLocked(msgPeerLeave(left))
	if promoted != nil {
		r.broadcastLocked(msgRoleChange(r.peerLocked(promoted)))
	}
	return r.empty()
}

// promoteHostLocked moves the lowest-index remaining player into seat 0 and
// assigns RoleHost. Callers must hold r.mu. Returns the promoted sender, or nil
// when no seated peer remains (the next joiner will take seat 0 as host).
func (r *room) promoteHostLocked() Sender {
	if r.owner != "" {
		return nil
	}
	for i := 1; i < len(r.players); i++ {
		if r.players[i] == nil {
			continue
		}
		r.players[0] = r.players[i]
		r.pids[0] = r.pids[i]
		r.accounts[0] = r.accounts[i]
		r.players[i] = nil
		r.pids[i] = ""
		r.accounts[i] = false
		r.players[0].SetRole(RoleHost)
		return r.players[0]
	}
	return nil
}

// setSeat lets a spectator claim a free player seat, or a player step down to
// spectator, and broadcasts the resulting role-change. It is a no-op if the
// move is impossible (no free seat, or c is already in the target group).
func (r *room) setSeat(c Sender, wantPlayer bool) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.dead {
		return
	}

	var promoted Sender
	if wantPlayer {
		si := r.spectatorIndex(c)
		if si < 0 {
			return // already a player
		}
		seat := r.freeSeat(r.spectators[si].pid)
		if seat < 0 {
			c.Send(msgError("seats-full"))
			return
		}
		var m member
		r.spectators, m = removeSpectator(r.spectators, si)
		r.players[seat] = c
		r.pids[seat] = m.pid
		r.accounts[seat] = m.account
		c.SetRole(roleForSeat(seat))
	} else {
		seat := r.seatOf(c)
		if seat < 0 {
			return // already a spectator
		}
		if len(r.spectators) >= maxSpectators {
			c.Send(msgError("room-full"))
			return
		}
		pid, account := r.pids[seat], r.accounts[seat]
		r.players[seat] = nil
		r.pids[seat] = "" // released voluntarily; free for anyone to take
		r.accounts[seat] = false
		c.SetRole(RoleSpectator)
		r.spectators = append(r.spectators, member{sender: c, pid: pid, account: account})
		if seat == 0 {
			promoted = r.promoteHostLocked()
		}
	}

	p := r.peerLocked(c)
	r.broadcastLocked(msgRoleChange(p))
	if promoted != nil {
		r.broadcastLocked(msgRoleChange(r.peerLocked(promoted)))
	}
}
