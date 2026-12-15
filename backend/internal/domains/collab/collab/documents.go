package collab

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"log/slog"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/realtime/hub"
)

// InterviewDocPrefix marks a collab document backed by a durable interview
// session. Everything after the prefix is the session id.
const InterviewDocPrefix = "interview:"

// InterviewDoc is the minimal interview-session state needed to decide whether a
// caller may join that session's collaboration document.
type InterviewDoc struct {
	OwnerProfileID   string
	GuestToken       string
	GuestLinkEnabled bool
	CanvasLocked     bool
	Status           string
	// RoomCode is the realtime hub room the session is bound to, normalized the
	// way the hub keys its rooms, or "" when none is bound. It is only read to
	// ask the hub whether a guest is watching as a spectator.
	RoomCode string
}

// InterviewDocs resolves interview sessions referenced by a collab document name
// and records who joined one.
type InterviewDocs interface {
	InterviewDoc(ctx context.Context, sessionID string) (*InterviewDoc, error)
	// RoomCodeSession returns the interview session holding this freeform
	// document name as its room code — its id, owner and whether it is still
	// active (an ended session keeps its code) — or id "" when none holds it.
	RoomCodeSession(ctx context.Context, doc string) (id, owner string, active bool, err error)
	// RecordParticipant notes an authorized join. Role is "host" or "guest".
	RecordParticipant(ctx context.Context, sessionID, profileID, role string) error
	// ParticipantAdmission returns pending|approved|kicked for a profile, or ""
	// when no row exists.
	ParticipantAdmission(ctx context.Context, sessionID, profileID string) (string, error)
}

var (
	// ErrDocumentNotFound means the document name does not resolve to anything the
	// caller may join. Callers surface it as 404 so probing cannot enumerate sessions.
	ErrDocumentNotFound = errors.New("collab document not found")
	// ErrDocumentUnresolvable means no resolver is wired for this document kind.
	ErrDocumentUnresolvable = errors.New("collab document kind not supported")
	// ErrCanvasLocked means the interview board is frozen to guests. The lock used
	// to be frontend-only, so a guest could keep writing straight to the relay.
	ErrCanvasLocked = errors.New("interview canvas is locked")
	// ErrAdmissionRequired means the guest has not been approved by the host yet.
	// Surface as 403 so the waiting room can distinguish it.
	ErrAdmissionRequired = errors.New("interview admission required")
	// ErrKicked means the host removed this guest from the session. It is a
	// distinct 403 so the client stops re-minting instead of waiting ~30 minutes
	// for an admission that will never come.
	ErrKicked = errors.New("interview guest removed")
	// ErrInterviewUnavailable means the interview collaboration flag is off.
	ErrInterviewUnavailable = errors.New("interview collaboration unavailable")
)

// Access is what an authorized caller may do to a collab document. The zero
// value is write, which is what every authorized caller got before the relay
// learned to open read-only connections.
type Access struct {
	readOnly bool
	deny     []string
}

var (
	// AccessWrite may send document updates.
	AccessWrite = Access{}
	// AccessRead syncs the document and shares awareness (cursors, presence),
	// but the relay refuses every update it sends.
	AccessRead = Access{readOnly: true}
	// accessGuest writes everything but the canvas graph: a guest the host
	// has not let move panels (see roomAccess).
	accessGuest = Access{deny: graphRoots}
)

// graphRoots are the room document's canvas graph (shell/collab/yjs/
// yjsCanvasDoc.ts): the panels, their edges and the graph's bookkeeping.
// Comments, panel content (subdocs) and the interview board's own maps live in
// other root types.
var graphRoots = []string{"edges", "meta", "nodes"}

// ReadOnly reports whether a connection with this access must be read-only.
func (a Access) ReadOnly() bool { return a.readOnly }

// Deny lists the root types of the document the holder may not write.
func (a Access) Deny() []string { return a.deny }

// RoomAccessLookup reads the live realtime room behind a document so the
// server can enforce what the client-side gates (subdocPermissions.ts,
// boardSharePolicy.ts) only ask a well-behaved client to respect. The realtime
// hub implements it. It is optional: without it (DB-only deployments, tests)
// every authorized caller keeps write access, as before.
type RoomAccessLookup interface {
	// RoomAccess reports the pid holding the host seat of room code, whether
	// pid is watching that room as a spectator, and the `v` and `session` of
	// the envelope the host last published. live is false when no room is
	// open under code. A signed-in member's hub pid is their profile id.
	RoomAccess(code, pid string) (host string, spectator bool, state json.RawMessage, live bool)
}

// roomAccess decides what profileID may write to the document of hub room
// code, given that it is already authorized to join it. record is the room's
// owner and stored lock (a freeform board's record, or an interview's owner),
// or nil when the server keeps none.
//
// The owner and the host always write. Anyone else is read-only while they
// watch the room as a spectator, or — when honourLock is set — while the board
// is locked (`session.interviewRuntime.locked` in a non-solo session), which
// is what a locked board means to the client gates. The lock is the live
// envelope's when the host has published one, else the stored one: a locked
// board used to become writable to everyone once its room emptied.
//
// A writer who is not the host may not write the canvas graph unless the
// host's envelope lets guests move panels (`session.interview.
// guestCanMoveNodes`, canMoveCanvasNodes on the client). Comment-only access
// was enforced only in the browser, and a guest that rewrote nodes and edges
// straight into the document wiped the board; the relay now refuses a graph
// update from such a connection. Comments, panel content and the interview
// board's cards stay writable: Comment access there (a guest's own cards,
// votes and reactions) is still a client-side rule, as the relay cannot tell
// whose card a nested update touches.
//
// No lookup wired, or no live room, with no record leaves write access as it
// was: nothing says who owns the document.
func (h *Handler) roomAccess(code, profileID string, honourLock bool, record *Room) Access {
	if code == "" || profileID == "" {
		return AccessWrite
	}
	if record != nil && record.Owner == profileID {
		return AccessWrite
	}
	var (
		host      string
		spectator bool
		state     json.RawMessage
		live      bool
	)
	if h.rooms != nil {
		host, spectator, state, live = h.rooms.RoomAccess(code, profileID)
	}
	if !live && record == nil {
		return AccessWrite
	}
	if live && host != "" && host == profileID {
		return AccessWrite
	}
	if spectator {
		return AccessRead
	}
	policy, published := roomStatePolicy(state)
	locked := policy.locked
	if !published && record != nil {
		locked = record.Locked
	}
	if honourLock && locked {
		return AccessRead
	}
	if policy.guestCanMoveNodes {
		return AccessWrite
	}
	return accessGuest
}

// statePolicy is what a host's envelope says about guests.
type statePolicy struct {
	locked            bool
	guestCanMoveNodes bool
}

// roomStatePolicy reads a host's published room envelope ({v: 1, session:
// {kind, interview: {guestCanMoveNodes}, interviewRuntime: {locked}}}).
// published is whether state is a well-formed v1 envelope at all. It mirrors
// the client's reading (roomState.ts isRoomEnvelope, then boardSharePolicy.ts
// boardLockedFor and subdocPermissions.ts canMoveCanvasNodes): a solo
// session is never locked, and guests move panels only when told they may.
func roomStatePolicy(state json.RawMessage) (policy statePolicy, published bool) {
	if len(state) == 0 {
		return statePolicy{}, false
	}
	var env struct {
		V       int `json:"v"`
		Session *struct {
			Kind      string `json:"kind"`
			Interview *struct {
				GuestCanMoveNodes bool `json:"guestCanMoveNodes"`
			} `json:"interview"`
			InterviewRuntime *struct {
				Locked bool `json:"locked"`
			} `json:"interviewRuntime"`
		} `json:"session"`
	}
	if json.Unmarshal(state, &env) != nil || env.V != 1 || env.Session == nil {
		return statePolicy{}, false
	}
	runtime := env.Session.InterviewRuntime
	policy.locked = env.Session.Kind != "solo" && runtime != nil && runtime.Locked
	policy.guestCanMoveNodes = env.Session.Interview != nil && env.Session.Interview.GuestCanMoveNodes
	return policy, true
}

// minFreeformDocEntropy is how many alphanumeric characters a freeform document
// name must carry to be treated as a share capability.
//
// A freeform document is keyed by the room code and outlives the room, while a
// collab token for it is a write capability on the relay. The relay's 4-character
// codes were ~20 bits and were recycled the moment a room emptied, so minting
// against a short code opened whatever the previous session had drawn. 8
// characters of the room alphabet is 40 bits; hub.FreshCode now mints 12.
const minFreeformDocEntropy = 8

// validDocumentName rejects names that could be confused with a namespaced
// document. Freeform room codes are opaque share codes, so they must not be able
// to smuggle a reserved prefix such as "interview:", and they must be long
// enough that knowing one means something.
func validDocumentName(doc string) bool {
	if doc == "" || len(doc) > 200 {
		return false
	}
	entropy := 0
	for _, r := range doc {
		switch {
		case r >= 'a' && r <= 'z',
			r >= 'A' && r <= 'Z',
			r >= '0' && r <= '9':
			entropy++
		case r == '-', r == '_':
		default:
			return false
		}
	}
	return entropy >= minFreeformDocEntropy
}

// interviewSessionFor resolves which interview session governs doc: the id
// after the prefix, or — for a freeform name — the active session holding that
// name as its room code. Older clients named interview boards after the room
// code, and a host's personal code is reused across interviews and known to
// every past guest, so while an interview holds a code its freeform document
// gets the interview's checks. "" with a nil error is an ordinary freeform room.
func (h *Handler) interviewSessionFor(ctx context.Context, doc string) (string, error) {
	sessionID, _, err := h.resolveDocument(ctx, doc)
	return sessionID, err
}

// endedHolder is the ended interview session still holding a freeform
// document's name as its room code: ended, and that session's owner.
type endedHolder struct {
	ended bool
	owner string
}

// canonicalFreeformRoom maps a freeform document name to its canonical hub room
// lookup key and reports whether doc is a non-canonical case or punctuation
// alias (e.g. lowercase "abcdefghjk23" or hyphenated "ABCD-EFGH-JK23").
func canonicalFreeformRoom(doc string) (lookup string, isAlias bool) {
	norm := hub.NormalizeRoomCode(doc)
	if doc != strings.ToUpper(doc) {
		if len(norm) >= minFreeformDocEntropy {
			return norm, true
		}
		return strings.ToUpper(doc), true
	}
	if strings.ContainsAny(doc, "-_") && len(norm) >= minFreeformDocEntropy {
		return norm, true
	}
	return doc, false
}

// resolveDocument is interviewSessionFor plus, for a freeform name no active
// session holds, the ended session that still does — from one lookup, so the
// relay's re-check does not read the same session row twice.
func (h *Handler) resolveDocument(ctx context.Context, doc string) (string, endedHolder, error) {
	rest, isInterview := strings.CutPrefix(doc, InterviewDocPrefix)
	if isInterview {
		sessionID := strings.TrimSpace(rest)
		if sessionID == "" {
			return "", endedHolder{}, ErrDocumentNotFound
		}
		if h.interviews == nil {
			return "", endedHolder{}, ErrDocumentUnresolvable
		}
		return sessionID, endedHolder{}, nil
	}
	if !validDocumentName(doc) {
		return "", endedHolder{}, ErrDocumentNotFound
	}
	if h.interviews == nil {
		return "", endedHolder{}, nil
	}
	lookup, isAlias := canonicalFreeformRoom(doc)
	id, owner, active, err := h.interviews.RoomCodeSession(ctx, lookup)
	if err != nil || id == "" {
		return "", endedHolder{}, err
	}
	if isAlias {
		return "", endedHolder{}, ErrDocumentNotFound
	}
	if active {
		return id, endedHolder{}, nil
	}
	return "", endedHolder{ended: true, owner: owner}, nil
}

// authorizeDocument decides whether profileID may join documentName, and with
// what access.
//
// Interview documents are owner-scoped: the owner always passes, and a guest
// passes only by presenting the session's current guest token while the guest
// link is enabled and the session is still active. Freeform room codes carry no
// server-side record — the code itself is the share capability — so a signed-in
// caller that knows the code is allowed, matching GET /api/rooms/{code}, unless
// a live interview holds that code, or an ended one still does (then only its
// owner; see endedRoomRefusal). See roomAccess for when an allowed caller is
// read-only.
func (h *Handler) authorizeDocument(ctx context.Context, doc, profileID, guestToken string) (Access, error) {
	sessionID, ended, err := h.resolveDocument(ctx, doc)
	if err != nil {
		return AccessWrite, err
	}
	if sessionID == "" {
		return h.freeformAccess(ctx, doc, profileID, ended)
	}
	session, err := h.interviews.InterviewDoc(ctx, sessionID)
	if err != nil {
		return AccessWrite, err
	}
	if session == nil {
		return AccessWrite, ErrDocumentNotFound
	}
	// An ended room is closed to the host as well as the guest. The owner
	// exception is only for a frozen board, below.
	if session.Status != "active" {
		return AccessWrite, ErrDocumentNotFound
	}
	if session.OwnerProfileID != "" && session.OwnerProfileID == profileID {
		h.recordParticipant(ctx, sessionID, profileID, "host")
		return AccessWrite, nil
	}
	// Guests need the live invite token; rotating it or disabling the link revokes access.
	guestToken = strings.TrimSpace(guestToken)
	if guestToken == "" || session.GuestToken == "" ||
		subtle.ConstantTimeCompare([]byte(guestToken), []byte(session.GuestToken)) != 1 {
		return AccessWrite, ErrDocumentNotFound
	}
	if !session.GuestLinkEnabled {
		return AccessWrite, ErrDocumentNotFound
	}
	// canvas_locked refuses guests outright rather than handing them a
	// read-only token: it is stricter, and the client's lock-retry flow keys on
	// this 403. The host keeps editing.
	if session.CanvasLocked {
		return AccessWrite, ErrCanvasLocked
	}
	if err := h.requireApprovedGuest(ctx, sessionID, profileID); err != nil {
		return AccessWrite, err
	}
	h.recordParticipant(ctx, sessionID, profileID, "guest")
	return h.interviewGuestAccess(session, profileID), nil
}

// interviewGuestAccess is an approved interview guest's access: read-only while
// they watch the session's hub room as a spectator, and without the canvas
// graph unless the host lets guests move panels. The envelope lock is not
// consulted — canvas_locked, above, is the interview's own lock and already
// refuses the guest.
func (h *Handler) interviewGuestAccess(session *InterviewDoc, profileID string) Access {
	return h.roomAccess(session.RoomCode, profileID, false, &Room{Owner: session.OwnerProfileID})
}

// freeformAccess is the access to a freeform document, named after its hub
// room code: refused when an ended interview still holds the code (see
// endedRoomRefusal), when the room's owner removed the caller or closed the
// room, and otherwise as roomAccess says.
func (h *Handler) freeformAccess(ctx context.Context, doc, profileID string, ended endedHolder) (Access, error) {
	if err := endedRoomRefusal(ended, profileID); err != nil {
		return AccessWrite, err
	}
	lookup, isAlias := canonicalFreeformRoom(doc)
	record, err := h.roomRecord(ctx, lookup, profileID)
	if err != nil {
		return AccessWrite, err
	}
	if isAlias {
		return AccessRead, ErrDocumentNotFound
	}
	return h.roomAccess(lookup, profileID, true, record), nil
}

// authorizeConnected re-checks a connection the relay already accepted, and
// reports the access it should have now.
//
// Guest connections must present gth (hash of the invite token embedded in the
// collab JWT). Rotating the invite changes the live hash and revokes the write
// capability before the JWT TTL expires. Hosts skip the hash check.
func (h *Handler) authorizeConnected(ctx context.Context, doc, profileID, gth string) (Access, error) {
	if strings.TrimSpace(profileID) == "" {
		return AccessWrite, ErrDocumentNotFound
	}
	isAnonymous := false
	if h.profileStatus != nil {
		active, anon, err := h.profileStatus(ctx, profileID)
		if err != nil {
			return AccessWrite, err
		}
		if !active {
			return AccessWrite, ErrDocumentNotFound
		}
		isAnonymous = anon
	}
	sessionID, ended, err := h.resolveDocument(ctx, doc)
	if err != nil {
		return AccessWrite, err
	}
	if sessionID == "" {
		if isAnonymous {
			return AccessWrite, ErrDocumentNotFound
		}
		return h.freeformAccess(ctx, doc, profileID, ended)
	}
	session, err := h.interviews.InterviewDoc(ctx, sessionID)
	if err != nil {
		return AccessWrite, err
	}
	if session == nil {
		return AccessWrite, ErrDocumentNotFound
	}
	if session.Status != "active" {
		return AccessWrite, ErrDocumentNotFound
	}
	if session.OwnerProfileID != "" && session.OwnerProfileID == profileID {
		return AccessWrite, nil
	}
	if !session.GuestLinkEnabled {
		return AccessWrite, ErrDocumentNotFound
	}
	if session.CanvasLocked {
		return AccessWrite, ErrCanvasLocked
	}
	want := GuestTokenHash(session.GuestToken)
	if want == "" || gth == "" || subtle.ConstantTimeCompare([]byte(want), []byte(gth)) != 1 {
		return AccessWrite, ErrDocumentNotFound
	}
	if err := h.requireApprovedGuest(ctx, sessionID, profileID); err != nil {
		return AccessWrite, err
	}
	return h.interviewGuestAccess(session, profileID), nil
}

// endedRoomRefusal keeps a freeform document whose room code an ended interview
// still holds to that interview's owner. The hub keeps treating such a room as
// the interview's (interview.AdmissionForRoom: the owner may open it to review,
// nobody else gets in), but the document named by the code fell through to
// "anyone signed in who knows the code" once the session stopped being active:
// every past guest of a personal room could open it, and guests still
// connected when the host ended the interview kept writing to it, because the
// relay's re-check now read it as an ordinary freeform room.
func endedRoomRefusal(ended endedHolder, profileID string) error {
	if ended.ended && (ended.owner == "" || ended.owner != profileID) {
		return ErrDocumentNotFound
	}
	return nil
}

func (h *Handler) requireApprovedGuest(ctx context.Context, sessionID, profileID string) error {
	status, err := h.interviews.ParticipantAdmission(ctx, sessionID, profileID)
	if err != nil {
		return err
	}
	if status == "approved" {
		return nil
	}
	if status == "kicked" {
		return ErrKicked
	}
	return ErrAdmissionRequired
}

// recordParticipant persists proof that profileID joined the session. It is
// best-effort: losing the record must not block a legitimate join, it only
// means no attestation credential can later be bound to that holder.
//
// Every mint used to write the row, so a connection reconnecting every few
// seconds wrote once per reconnect; a holder is now recorded at most once per
// participantRecordInterval (last_seen_at stays that close to the truth).
func (h *Handler) recordParticipant(ctx context.Context, sessionID, profileID, role string) {
	if profileID == "" {
		return
	}
	key := sessionID + "\x00" + profileID + "\x00" + role
	if !h.participants.due(key, time.Now()) {
		return
	}
	if err := h.interviews.RecordParticipant(ctx, sessionID, profileID, role); err != nil {
		h.participants.forget(key)
		slog.Warn("collab: record interview participant failed",
			"session", sessionID, "role", role, "error", err)
	}
}

// participantRecordInterval is how often one holder's join is re-recorded.
const participantRecordInterval = 5 * time.Minute

// maxRecordedParticipants bounds participantLog; past it, expired entries are
// dropped, and if none are, the log starts over.
const maxRecordedParticipants = 4096

// participantLog remembers when each (session, profile, role) was last
// recorded. The zero value is ready to use.
type participantLog struct {
	mu   sync.Mutex
	seen map[string]time.Time
}

// due reports whether key should be recorded now, and if so marks it recorded.
func (l *participantLog) due(key string, now time.Time) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	if at, ok := l.seen[key]; ok && now.Sub(at) < participantRecordInterval {
		return false
	}
	if l.seen == nil || len(l.seen) >= maxRecordedParticipants {
		for k, at := range l.seen {
			if now.Sub(at) >= participantRecordInterval {
				delete(l.seen, k)
			}
		}
		if l.seen == nil || len(l.seen) >= maxRecordedParticipants {
			l.seen = make(map[string]time.Time)
		}
	}
	l.seen[key] = now
	return true
}

// forget lets the next join of key record again (its write failed).
func (l *participantLog) forget(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	delete(l.seen, key)
}
