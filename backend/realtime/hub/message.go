package hub

import (
	"bytes"
	"encoding/json"
	"strconv"
	"time"
	"unicode/utf8"
)

// serverNowMs is the server clock (Unix ms) stamped on welcome and state
// frames as `now`. Each client measures its own clock against it, so a
// countdown the host publishes as an instant (a shared timer's end) reads the
// same on every screen however far apart the devices' clocks are. Clients
// that predate the field ignore it. A variable so tests can pin it.
var serverNowMs = func() int64 { return time.Now().UnixMilli() }

// Role marks a client's standing in a room. The host (players[0]) owns the
// shared room state; guest/player are the other active seats; a spectator
// watches without a seat. Guest is retained as the name for seat 1 so existing
// two-player games keep working unchanged.
type Role string

const (
	RoleHost      Role = "host"
	RoleGuest     Role = "guest"
	RolePlayer    Role = "player"
	RoleSpectator Role = "spectator"
)

// Peer is the public description of a connected client.
type Peer struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Role Role   `json:"role"`
	// PID is the peer's stable id when it is bound to a session (a profile
	// id), so clients can key authorship on something that survives a
	// reconnect: ID is per connection and restarts at c1 with the process. A
	// guest's reconnect token is its seat credential and is never shown.
	PID string `json:"pid,omitempty"`
}

// Inbound is a message sent by a client to the server.
//
//	{"t":"relay","d":{...}}          — forward d verbatim to everyone else
//	{"t":"relay","to":"host","d":{...}} — forward d to the host only
//	{"t":"state","d":{...}}          — host sets shared room state (echoed to all)
//	{"t":"seat","d":{"want":"..."}}  — request to become "player" or "spectator"
//	{"t":"kick","d":{"pid":"..."}}   — host ejects a peer by stable pid
//	{"t":"kick","d":{"id":"c12"}}    — ...or by the connection id peers see
//	{"t":"ping"}                     — optional app-level heartbeat (no-op)
//
// It is only ever json.Unmarshal'd, never marshaled, so D has no omitempty tag.
type Inbound struct {
	T string          `json:"t"`
	D json.RawMessage `json:"d"`
	// To narrows a relay to one recipient. "host" is the only target: a guest's
	// private ballot (a blind vote, an unrevealed score) goes to the authority
	// that folds it and nowhere else.
	To string `json:"to"`
}

// Message type tags, shared by the server→client builders below and the
// readPump switch in client.go, centralized so the wire strings cannot drift
// between producer and consumer.
const (
	typeWelcome    = "welcome"
	typePeerJoin   = "peer-join"
	typePeerLeave  = "peer-leave"
	typeRoleChange = "role-change"
	typeRelay      = "relay"
	typeState      = "state"
	typeSeat       = "seat"
	typeKick       = "kick"
	typePing       = "ping"
	typeError      = "error"

	relayToHost = "host"
)

// The set of server → client message builders. Each returns marshalled JSON
// ready to hand to Conn.WriteText. Keeping them as small helpers avoids
// scattering map[string]any literals across the hub.

func msgWelcome(self Peer, players, spectators []Peer, capacity int, state json.RawMessage) []byte {
	return mustJSON(map[string]any{
		"t":          typeWelcome,
		"self":       self,
		"players":    players,
		"spectators": spectators,
		"capacity":   capacity,
		"state":      rawOrNull(state),
		"now":        serverNowMs(),
	})
}

func msgPeerJoin(p Peer) []byte {
	return mustJSON(map[string]any{"t": typePeerJoin, "peer": p})
}

func msgPeerLeave(p Peer) []byte {
	return mustJSON(map[string]any{"t": typePeerLeave, "peer": p})
}

// msgRoleChange announces that a peer's role changed (host handoff after the
// host leaves, or a spectator/player seat swap), so clients re-bucket it.
func msgRoleChange(p Peer) []byte {
	return mustJSON(map[string]any{"t": typeRoleChange, "peer": p})
}

// Relay and state frames are the per-move hot path, so they marshal structs
// rather than maps. Field order matches the sorted keys a map would emit.
type relayFrame struct {
	D    json.RawMessage `json:"d"`
	From string          `json:"from"`
	T    string          `json:"t"`
}

type stateFrame struct {
	D   json.RawMessage `json:"d"`
	Now int64           `json:"now"`
	T   string          `json:"t"`
}

// msgRelay frames a relay payload, using the fast path when d was already
// validated by encoding/json (such as Inbound.D from readPump).
func msgRelay(from string, d json.RawMessage) []byte {
	return mustJSON(relayFrame{D: rawOrNull(d), From: from, T: typeRelay})
}

// msgRelayPrevalidated frames an already-validated JSON payload without
// re-scanning up to 256 KiB of RawMessage bytes via encoding/json. Invalid UTF-8
// falls back to encoding/json so RFC 6455 text frames never carry bad bytes
// that would disconnect browsers with WS 1007.
func msgRelayPrevalidated(from string, d json.RawMessage) []byte {
	raw := rawOrNull(d)
	if !utf8.Valid(raw) {
		return msgRelay(from, raw)
	}
	payload := bytes.TrimSpace(raw)
	buf := make([]byte, 0, len(payload)+len(from)+24)
	buf = append(buf, `{"d":`...)
	buf = append(buf, payload...)
	buf = append(buf, `,"from":`...)
	if isPlainJSONString(from) {
		buf = append(buf, '"')
		buf = append(buf, from...)
		buf = append(buf, '"')
	} else if encoded, err := json.Marshal(from); err == nil {
		buf = append(buf, encoded...)
	} else {
		buf = append(buf, `""`...)
	}
	buf = append(buf, `,"t":"relay"}`...)
	return buf
}

// msgState carries the server clock too: a host starting a shared timer
// publishes state, so every peer re-measures its clock against the server's
// at exactly the moment a countdown begins.
func msgState(d json.RawMessage) []byte {
	return mustJSON(stateFrame{D: rawOrNull(d), Now: serverNowMs(), T: typeState})
}

// msgStatePrevalidated frames an already-validated JSON state payload without
// re-scanning up to 1 MiB of RawMessage bytes via encoding/json. Invalid UTF-8
// falls back to encoding/json so RFC 6455 text frames never carry bad bytes.
func msgStatePrevalidated(d json.RawMessage) []byte {
	raw := rawOrNull(d)
	if !utf8.Valid(raw) {
		return msgState(raw)
	}
	payload := bytes.TrimSpace(raw)
	now := serverNowMs()
	buf := make([]byte, 0, len(payload)+36)
	buf = append(buf, `{"d":`...)
	buf = append(buf, payload...)
	buf = append(buf, `,"now":`...)
	buf = strconv.AppendInt(buf, now, 10)
	buf = append(buf, `,"t":"state"}`...)
	return buf
}

func isPlainJSONString(s string) bool {
	for i := range len(s) {
		c := s[i]
		if c < 0x20 || c >= 0x7f || c == '"' || c == '\\' || c == '<' || c == '>' || c == '&' {
			return false
		}
	}
	return true
}

func msgError(reason string) []byte {
	return mustJSON(map[string]any{"t": typeError, "msg": reason})
}

// rawOrNull renders an absent RawMessage as JSON null rather than empty bytes.
func rawOrNull(r json.RawMessage) json.RawMessage {
	if len(r) == 0 {
		return json.RawMessage("null")
	}
	return r
}

func mustJSON(v any) []byte {
	b, err := json.Marshal(v)
	if err != nil {
		// The inputs are all server-controlled maps of marshalable values, so a
		// failure here is a programming error, not a runtime condition.
		return []byte(`{"t":"error","msg":"internal encode error"}`)
	}
	return b
}
