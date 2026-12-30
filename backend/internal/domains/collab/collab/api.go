package collab

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/egress"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

type Handler struct {
	auth          identitykit.Authenticator
	interviews    InterviewDocs
	flags         featureflags.Gate
	rooms         RoomAccessLookup
	store         RoomStore
	closer        RoomCloser
	profileStatus func(ctx context.Context, profileID string) (active bool, isAnonymous bool, err error)
	protectedDocs func(ctx context.Context) ([]string, error)
	revokeURL     func() string
	closeMu       sync.Mutex
	closed        bool
	closedCh      chan struct{}
	revokeWG      sync.WaitGroup
	revokeClient  *http.Client
	// participants throttles RecordParticipant (see recordParticipant).
	participants participantLog
	// One writer per room for its lock, one relay re-check per document; see
	// RoomPolicyChanged and RevokeDocument.
	lockWrites latestPerKey[roomLock]
	revokes    latestPerKey[struct{}]
}

// HandlerOption configures optional constructor dependencies on a collab Handler.
type HandlerOption func(*Handler)

// WithProfileStatusChecker wires an account status lookup so relay re-checks
// (POST /api/collab/authz) revoke live sockets for suspended or erased accounts.
func WithProfileStatusChecker(fn func(ctx context.Context, profileID string) (active bool, isAnonymous bool, err error)) HandlerOption {
	return func(h *Handler) {
		h.profileStatus = fn
	}
}

// WithProtectedDocNames wires a lookup returning Yjs document names that must
// be spared by the idle retention sweeper (for example upcoming confirmed bookings).
func WithProtectedDocNames(fn func(ctx context.Context) ([]string, error)) HandlerOption {
	return func(h *Handler) {
		h.protectedDocs = fn
	}
}

func NewHandler(auth identitykit.Authenticator, interviews InterviewDocs, opts ...HandlerOption) *Handler {
	h := &Handler{
		auth:         auth,
		interviews:   interviews,
		closedCh:     make(chan struct{}),
		revokeClient: egress.NewClient(egress.Options{Name: "collab_relay_revoke", Timeout: relayRevokeTimeout}),
	}
	for _, opt := range opts {
		if opt != nil {
			opt(h)
		}
	}
	return h
}

// WithFeatureGate wires the release gate. A collab token for an interview
// document is the realtime write capability on that board — the one thing the
// `interview` kill switch most needs to be able to stop ISSUING. Stopping an
// already-issued one is a different question, answered by the drain table on
// Register.
func WithFeatureGate(flags featureflags.Gate) HandlerOption {
	return func(h *Handler) { h.flags = flags }
}

// WithRoomAccess wires the realtime hub so a spectator, or a non-host on a
// board the host has locked, gets a read-only relay connection (see
// roomAccess). Optional: without it every authorized caller may write.
func WithRoomAccess(rooms RoomAccessLookup) HandlerOption {
	return func(h *Handler) { h.rooms = rooms }
}

// interviewCollabEnabled reports whether interview documents may be served.
// Freeform room codes are not covered: those belong to rooms/games, not to the
// interview product. Never guard this with `if h.flags != nil`.
func (h *Handler) interviewCollabEnabled(ctx context.Context) bool {
	return featureflags.Enabled(ctx, h.flags, featureflags.Interview)
}

// Register wires the collab surface.
//
// Drain policy for the `interview` release flag — the realtime half of the
// table internal/interview/api.go carries on its own Register. That table keeps
// GETs, POST /api/interviews/{id}/end and participants approve/kick OPEN so a
// host can wind a live room down; this one must not sever the room out from
// under them first. The split falls out of what each route can actually do:
//
//	closed: POST /api/collab/token  for interview:* documents — the only way to
//	        obtain a NEW 30-minute relay write capability, and the server cannot
//	        tell a first join from a refresh, so it refuses both. That stops new
//	        boards and new joins for host and guest alike (authorizeDocument
//	        short-circuits on ownership, so only a release check can refuse the
//	        host). It severs nothing: the relay verifies the JWT once, in
//	        onAuthenticate at socket open (linear-services/hocuspocus/server.mjs),
//	        so an established socket outlives its token. What the refusal does
//	        cost a live peer is the ability to RECONNECT after a network drop,
//	        which is a new join by any honest reading.
//	open:   POST /api/collab/authz — the relay asks this only about connections
//	        it already holds, and maps allowed:false to
//	        connection.close(4403) (policy.mjs sweepRevocations). A release
//	        verdict here would eject every live participant mid-session, which
//	        is precisely what internal/interview's open /end and approve/kick
//	        rows promise cannot happen. Real revocations are unaffected: an
//	        ended session, a disabled or rotated invite link, a locked canvas
//	        and a kicked guest all still answer allowed:false, and ending the
//	        session — open under the drain table — is what closes the board.
//	        While it drains the host can still end, kick and turn the link off;
//	        locking the canvas and rotating the invite are closed there.
//	open:   freeform room codes on both routes — they belong to rooms/games, not
//	        to the interview product.
//
// release_flags_test.go pins both halves, and reads internal/interview's table
// so the two cannot drift into contradicting each other again.
//
// Access level. Both routes also say whether an authorized caller is read-only
// (roomAccess: a spectator, or a non-host while the host's envelope has the
// board locked). The token route signs it into the JWT as `ro`; the relay
// opens that connection with Hocuspocus' readOnly, which refuses every update
// while sync and awareness still flow. The authz route answers
// {"allowed":true,"readOnly":true}, and the relay applies it to the live
// connection in both directions, so a later lock or unlock (or a spectator
// taking a seat) reaches a connected peer on the next sweep. Both routes
// answer from roomAccess, so the live answer is the token's `ro` brought up to
// date; the relay keeps the token's `ro` only while it cannot get one.
func (h *Handler) Register(mux httproute.Router) {
	// An anonymous guest holding an interview invite may mint a token, so the
	// token route takes any session; the handler decides what a guest may open.
	httproute.With(mux, httproute.Access(httproute.Guest)).HandleFunc("POST /api/collab/token", h.handleMintToken)
	// The relay proves itself with the shared X-Collab-Secret, not a session.
	httproute.With(mux, httproute.Access(httproute.Delegated)).HandleFunc("POST /api/collab/authz", h.handleRelayAuthz)
	user := httproute.With(mux, httproute.Access(httproute.User))
	user.HandleFunc("POST /api/collab/rooms/{code}/close", h.handleCloseRoom(true))
	user.HandleFunc("POST /api/collab/rooms/{code}/reopen", h.handleCloseRoom(false))
}

// handleRelayAuthz answers the Hocuspocus relay's periodic re-check for one live
// connection. It is server-to-server: the caller proves itself with the shared
// HOCUSPOCUS_AUTH_SECRET rather than a session cookie, and the profile id
// travels in the body so it stays out of access logs.
//
// A 5xx here means "unknown". The relay allows one indeterminate re-check so a
// brief database blip does not eject the room, then fails closed. 401/403 and
// an explicit allowed:false close a connection immediately.
func (h *Handler) handleRelayAuthz(w http.ResponseWriter, r *http.Request) {
	secret := Secret()
	if secret == "" {
		// Without a shared secret the relay has nothing to present, so this would
		// be an unauthenticated probe for which interview sessions exist.
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	presented := strings.TrimSpace(r.Header.Get("X-Collab-Secret"))
	if subtle.ConstantTimeCompare([]byte(presented), []byte(secret)) != 1 {
		httputil.WriteErr(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	var body struct {
		Document string `json:"document"`
		Sub      string `json:"sub"`
		// Guest token hash from the collab JWT — required to revoke guests after rotate.
		Gth string `json:"gth"`
	}
	if !decodeStrict(w, r, &body) {
		return
	}
	doc := strings.TrimSpace(body.Document)
	if doc == "" || len(doc) > 200 {
		httputil.WriteErr(w, http.StatusBadRequest, "document required")
		return
	}
	// Deliberately no `interview` release check here — see the drain table on
	// Register. This route describes a connection the relay already holds, and
	// allowed:false is a mid-session eject; the kill switch stops NEW capability
	// at handleMintToken instead. Every real revocation below still applies, so a
	// host retains the de-escalation path internal/interview keeps open while it
	// drains: end the session, kick the guest, turn the invite link off. Locking
	// the canvas and rotating the invite are NOT on it — PATCH canvasLocked and
	// POST rotate-token answer the drain refusal (interview release_flags_test
	// pins both), so the host's lever there is the link switch.
	access, err := h.authorizeConnected(r.Context(), doc, strings.TrimSpace(body.Sub), strings.TrimSpace(body.Gth))
	switch {
	case err == nil:
		verdict := relayAuthzResponse{Allowed: true}
		if access.ReadOnly() {
			verdict.ReadOnly = true
		} else if deny := access.Deny(); len(deny) > 0 {
			verdict.Deny = deny
		}
		httputil.WriteJSON(w, http.StatusOK, verdict)
	case errors.Is(err, ErrCanvasLocked):
		httputil.WriteJSON(w, http.StatusOK, relayAuthzResponse{Allowed: false, Reason: "canvas locked"})
	case errors.Is(err, ErrAdmissionRequired):
		httputil.WriteJSON(w, http.StatusOK, relayAuthzResponse{Allowed: false, Reason: "admission required"})
	case errors.Is(err, ErrKicked):
		httputil.WriteJSON(w, http.StatusOK, relayAuthzResponse{Allowed: false, Reason: "removed from the interview"})
	case errors.Is(err, ErrRemoved):
		httputil.WriteJSON(w, http.StatusOK, relayAuthzResponse{Allowed: false, Reason: "removed from the room"})
	case errors.Is(err, ErrDocumentNotFound), errors.Is(err, ErrDocumentUnresolvable):
		httputil.WriteJSON(w, http.StatusOK, relayAuthzResponse{Allowed: false, Reason: "not authorized"})
	default:
		// Infrastructure errors stay 503 (unknown). The relay retries once then
		// fails closed — returning allowed:false here would kick every live peer
		// on a single DB blip. True revocations still use allowed:false above.
		httputil.WriteErr(w, http.StatusServiceUnavailable, "authz unavailable")
	}
}

func (h *Handler) handleMintToken(w http.ResponseWriter, r *http.Request) {
	if h.auth == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "auth unavailable")
		return
	}
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if p == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return
	}
	var body struct {
		DocumentName string `json:"documentName"`
		// Invite token proving a non-owner guest may join an interview document.
		GuestToken string `json:"guestToken"`
	}
	if !decodeStrict(w, r, &body) {
		return
	}
	doc := strings.TrimSpace(body.DocumentName)
	if doc == "" || len(doc) > 200 {
		httputil.WriteErr(w, http.StatusBadRequest, "documentName required")
		return
	}
	isInterviewDoc := strings.HasPrefix(doc, InterviewDocPrefix)
	guestToken := strings.TrimSpace(body.GuestToken)
	// Real accounts may mint for any authorized doc. Anonymous profiles may mint
	// only for interview docs with a live guest invite (candidates need no
	// account). Freeform room codes still require a signed-in non-anonymous user
	// unless the room code currently backs an active interview session.
	if p.IsAnonymous {
		if guestToken == "" {
			httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
			return
		}
		if !isInterviewDoc {
			sid, err := h.interviewSessionFor(r.Context(), doc)
			if err != nil && !errors.Is(err, ErrDocumentNotFound) && !errors.Is(err, ErrDocumentUnresolvable) {
				// A lookup failure is not a refusal: the client retries a 5xx.
				httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "lookup unavailable")
				return
			}
			if err != nil || sid == "" {
				httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
				return
			}
		}
	}
	// Refuse before authorizeDocument: a collab token is a 30-minute write
	// capability on the relay, and this is the only place one is issued, so while
	// the interview product is switched off no new board and no new join may
	// start — host and guest alike (authorizeDocument short-circuits on
	// ownership, so it can never refuse the host). This is the whole of the
	// realtime kill switch: handleRelayAuthz deliberately keeps already-connected
	// peers authorized so a live room can be drained. Freeform room codes fall
	// through — they belong to rooms/games, not to `interview`.
	if isInterviewDoc && !h.interviewCollabEnabled(r.Context()) {
		w.Header().Set("Retry-After", "60")
		httputil.WriteErr(w, http.StatusServiceUnavailable, "feature temporarily unavailable")
		return
	}
	// Authorize before the dev short-circuit so a missing secret cannot be used to
	// probe which interview sessions exist.
	if !isInterviewDoc && !h.interviewCollabEnabled(r.Context()) && h.interviews != nil && validDocumentName(doc) {
		if sid, err := h.interviewSessionFor(r.Context(), doc); err == nil && sid != "" {
			w.Header().Set("Retry-After", "60")
			httputil.WriteErr(w, http.StatusServiceUnavailable, "feature temporarily unavailable")
			return
		}
	}
	access, err := h.authorizeDocument(r.Context(), doc, p.ID, guestToken)
	if err != nil {
		switch {
		case errors.Is(err, ErrCanvasLocked):
			httputil.WriteErr(w, http.StatusForbidden, "interview canvas is locked")
		case errors.Is(err, ErrAdmissionRequired):
			httputil.WriteErr(w, http.StatusForbidden, "waiting for host approval")
		case errors.Is(err, ErrKicked):
			// Terminal for the client: unlike the waiting room, nothing the host
			// does next lets this mint through, so the message must not match
			// the "approval" copy the admission poller keys on.
			httputil.WriteErr(w, http.StatusForbidden, "removed from the interview")
		case errors.Is(err, ErrRemoved):
			httputil.WriteErr(w, http.StatusForbidden, "removed from the room")
		case errors.Is(err, ErrDocumentNotFound), errors.Is(err, ErrDocumentUnresolvable):
			httputil.WriteErr(w, http.StatusNotFound, "not found")
		default:
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		}
		return
	}
	secret := Secret()
	if secret == "" {
		if config.IsProduction() || !config.LoadCollab().AllowInsecure {
			httputil.WriteErr(w, http.StatusServiceUnavailable, "collab auth not configured")
			return
		}
		// Local-only opt-in: clients may connect without a token.
		httputil.WriteJSON(w, http.StatusOK, mintTokenResponse{
			Token:     "",
			ExpiresAt: time.Now().UTC().Add(tokenTTL).Format(time.RFC3339Nano),
			Optional:  true,
			// Without a secret the relay runs insecure and cannot enforce this;
			// it tells a local client which mode it would get.
			ReadOnly: access.ReadOnly(),
		})
		return
	}
	gth := ""
	if gt := strings.TrimSpace(body.GuestToken); gt != "" {
		gth = GuestTokenHash(gt)
	}
	token, exp, err := MintScoped(secret, p.ID, doc, gth, access.ReadOnly(), access.Deny())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "mint failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, mintTokenResponse{
		Token:     token,
		ExpiresAt: exp.Format(time.RFC3339Nano),
		ReadOnly:  access.ReadOnly(),
	})
}

type relayAuthzResponse struct {
	Allowed  bool     `json:"allowed"`
	ReadOnly bool     `json:"readOnly,omitempty"`
	Deny     []string `json:"deny,omitempty"`
	Reason   string   `json:"reason,omitempty"`
}

type mintTokenResponse struct {
	Token     string `json:"token"`
	ExpiresAt string `json:"expiresAt"`
	Optional  bool   `json:"optional,omitempty"`
	ReadOnly  bool   `json:"readOnly"`
}

// maxCollabBody caps the two tiny JSON bodies here well under the 2 MB
// server-wide limit: a document name, a profile id and a guest token.
const maxCollabBody = 16 << 10

func decodeStrict(w http.ResponseWriter, r *http.Request, dst any) bool {
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxCollabBody))
	if err := dec.Decode(dst); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return false
	}
	if err := dec.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return false
	}
	return true
}
