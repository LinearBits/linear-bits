package hub

import (
	"bytes"
	"encoding/json"
)

// A collaboration board's relay frames carry one of two tags the hub can read
// without knowing the board: `__canvas` (linear-learn shell/collab/protocol/
// collabProtocol.ts) and `__subdoc` (lib/session/subdocProtocol.ts). Presence
// under them — cursors, viewports, cursor chat, reactions, pings — is what a
// view-only seat may still send; everything else under them changes the board
// (nodes, edges, comments, whiteboard/code/notes patches and snapshots).
//
// The clients already refuse such edits from a view-only sender, but only on
// the client: the host folded a locked guest's comment intents regardless of
// the lock, and a hand-built client could keep sending. The hub drops them
// instead, from a spectator always and from a seated non-host while the host's
// envelope has the board locked — the same reading the collab token minter
// applies to the board's Yjs document (internal/domains/collab/collab roomAccess).

// canvasPresenceKinds mirrors collabProtocol.ts isEditOp: these are presence,
// any other `__canvas` kind is an edit (a kind added later is an edit until
// it is listed here, as it is on the client).
var canvasPresenceKinds = map[string]struct{}{
	"cursor":           {},
	"selection":        {},
	"viewport":         {},
	"drag":             {},
	"presence-request": {},
	"ping":             {},
	"chat":             {},
	"react":            {},
	"editing":          {},
	"summon":           {}, // presence, but only the host's is relayed
	"laser":            {},
	"connect":          {}, // the wire a peer is dragging out between panels
	"location":         {}, // active surface/route presence for cross-surface follow
}

// subdocPresenceKind is the only `__subdoc` kind that is not an edit
// (subdocProtocol.ts isSubDocEditOp).
const (
	subdocTag          = "__subdoc"
	subdocPresenceKind = "cursor"
)

// boardMutation reports whether a relay payload changes a collaboration
// board. Keys are matched exactly and a repeated key counts by its last
// value, as JSON.parse reads them on the receiving client, so neither a
// different spelling nor a duplicate can carry an edit past this check. A
// payload that sets both tags is judged by either one; no client sends one.
func boardMutation(d json.RawMessage) bool {
	var fields map[string]json.RawMessage
	if json.Unmarshal(d, &fields) != nil {
		return false
	}
	if kind, ok := stringField(fields, canvasTag); ok {
		if _, presence := canvasPresenceKinds[kind]; !presence {
			return true
		}
	}
	if kind, ok := stringField(fields, subdocTag); ok && kind != subdocPresenceKind {
		return true
	}
	return false
}

// relayPresence reports whether a relay payload is board presence (a cursor,
// a viewport, a drag) rather than an edit or a game's own frame. Tags are read
// as boardMutation reads them.
func relayPresence(d json.RawMessage) bool {
	// A game's own frame carries neither tag; skip decoding (and copying) it.
	// A tag spelled with escapes misses this and is charged as an edit, the
	// stricter budget.
	if !bytes.Contains(d, []byte(canvasTag)) && !bytes.Contains(d, []byte(subdocTag)) {
		return false
	}
	var fields map[string]json.RawMessage
	if json.Unmarshal(d, &fields) != nil {
		return false
	}
	canvasKind, canvas := stringField(fields, canvasTag)
	subdocKind, subdoc := stringField(fields, subdocTag)
	if !canvas && !subdoc {
		return false
	}
	if _, presence := canvasPresenceKinds[canvasKind]; canvas && !presence {
		return false
	}
	return !subdoc || subdocKind == subdocPresenceKind
}

// stringField reads fields[key] when it is a JSON string; the clients ignore a
// tag of any other type.
func stringField(fields map[string]json.RawMessage, key string) (string, bool) {
	raw, ok := fields[key]
	if !ok {
		return "", false
	}
	var s string
	if json.Unmarshal(raw, &s) != nil {
		return "", false
	}
	return s, true
}

// envelopeLocked reports whether a host's published room envelope
// ({"v":1,"session":{"kind",…,"interviewRuntime":{"locked":true}}}) has the
// board locked: a v1 envelope whose session is not solo. It is the reading of
// internal/collab roomStateLocked and of the client's boardSharePolicy; any
// other state (a game's) is never locked.
//
// The decoder stops once it has `v` and `session`, which every envelope
// carries first, so a board mirrored into the envelope after them (the
// relay-only transport's canvas, up to a megabyte) is not decoded on the
// guests' relay path. Keys match exactly, as on the client.
func envelopeLocked(state json.RawMessage) bool {
	meta, ok := envelopeSession(state)
	if !ok {
		return false
	}
	return envelopeLockedFromSession(meta)
}

func envelopeLockedFromSession(meta map[string]json.RawMessage) bool {
	if kind, _ := stringField(meta, "kind"); kind == "solo" {
		return false
	}
	var runtime map[string]json.RawMessage
	if json.Unmarshal(meta["interviewRuntime"], &runtime) != nil || runtime == nil {
		return false
	}
	var locked bool
	return json.Unmarshal(runtime["locked"], &locked) == nil && locked
}

// envelopeGuestsMoveFromSession reports whether a v1 envelope's session lets
// guests move panels (`session.interview.guestCanMoveNodes`), which decides
// whether they may write the canvas graph (internal/domains/collab/collab
// roomAccess).
func envelopeGuestsMoveFromSession(meta map[string]json.RawMessage) bool {
	var interview map[string]json.RawMessage
	if json.Unmarshal(meta["interview"], &interview) != nil || interview == nil {
		return false
	}
	var move bool
	return json.Unmarshal(interview["guestCanMoveNodes"], &move) == nil && move
}

// envelopeSession returns the session object of a v1 room envelope.
func envelopeSession(state json.RawMessage) (map[string]json.RawMessage, bool) {
	session, ok := envelopeSessionRaw(state)
	if !ok {
		return nil, false
	}
	var meta map[string]json.RawMessage
	if json.Unmarshal(session, &meta) != nil || meta == nil {
		return nil, false
	}
	return meta, true
}

// envelopeSessionRaw returns the undecoded session value of a v1 room
// envelope.
func envelopeSessionRaw(state json.RawMessage) (json.RawMessage, bool) {
	if len(state) == 0 {
		return nil, false
	}
	dec := json.NewDecoder(bytes.NewReader(state))
	if tok, err := dec.Token(); err != nil || tok != json.Delim('{') {
		return nil, false
	}
	var version, session json.RawMessage
	for dec.More() && (version == nil || session == nil) {
		tok, err := dec.Token()
		if err != nil {
			return nil, false
		}
		var value json.RawMessage
		if err := dec.Decode(&value); err != nil {
			return nil, false
		}
		switch tok {
		case "v":
			version = value
		case "session":
			session = value
		}
	}
	var v float64
	if json.Unmarshal(version, &v) != nil || v != 1 || len(session) == 0 {
		return nil, false
	}
	return session, true
}

// boardLockedLocked reports whether the retained state locks the board,
// reading it at most once per publish. Callers must hold r.mu.
func (r *room) boardLockedLocked() bool {
	if !r.lockKnown {
		r.locked = envelopeLocked(r.state)
		r.lockKnown = true
	}
	return r.locked
}

// viewOnlyLocked reports whether c may only look at the room's board: a
// spectator always, a seated non-host while the board is locked, never the
// host. Callers must hold r.mu.
func (r *room) viewOnlyLocked(c Sender) bool {
	if r.isHostLocked(c) {
		return false
	}
	if r.spectatorIndex(c) >= 0 {
		return true
	}
	return r.boardLockedLocked()
}

// refusesRelayLocked reports whether a relay from c carrying d must be
// dropped: a board edit from a view-only seat, or a summon from anyone but
// the host (it pins every viewer's canvas to the sender's viewport). Only a
// view-only sender's payload, or one that mentions a summon, is decoded.
// Callers must hold r.mu.
func (r *room) refusesRelayLocked(c Sender, d json.RawMessage) bool {
	if r.isHostLocked(c) {
		return false
	}
	// JSON.parse reads "summ\u006fn" as a summon too, so a payload with any
	// escape is decoded rather than passed on the plain-text prefilter.
	if (bytes.Contains(d, []byte(canvasSummonKind)) || bytes.Contains(d, []byte(`\u`))) && summons(d) {
		return true
	}
	return r.viewOnlyLocked(c) && boardMutation(d)
}

// summons reports whether a relay payload is a canvas summon, read the way
// boardMutation reads its tag.
func summons(d json.RawMessage) bool {
	var fields map[string]json.RawMessage
	if json.Unmarshal(d, &fields) != nil {
		return false
	}
	kind, ok := stringField(fields, canvasTag)
	return ok && kind == canvasSummonKind
}
