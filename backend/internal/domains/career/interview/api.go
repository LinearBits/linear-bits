// Package interview handles mock interviews, peer-to-peer coding sessions, and feedback.
package interview

import (
	"context"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// Store defines the data access methods required by this domain.
type Store interface {
	ListInterviewSessions(
		ctx context.Context,
		ownerProfileID string,
		archived bool,
		limit, offset int,
	) ([]InterviewSummary, int, error)
	// UpdateInterviewSessionArchived hides (archived) or restores one of the
	// owner's boards; found is false for a missing or foreign session.
	UpdateInterviewSessionArchived(ctx context.Context, id, ownerProfileID string, archived bool) (*time.Time, bool, error)
	CreateInterviewSession(ctx context.Context, ownerProfileID, title, purpose string) (*InterviewSession, error)
	GetInterviewSessionByToken(ctx context.Context, token string) (*InterviewSession, error)
	GetInterviewSession(ctx context.Context, id string) (*InterviewSession, error)
	GetInterviewSessionByRoomCode(ctx context.Context, roomCode string) (*InterviewSession, error)
	// GetInterviewSessionAccessByRoomCodeAny ignores status: hub admission must
	// see an ended interview room as an interview room, not as a free arcade
	// room. It reads only the access columns (no board, brief or rubric): hub
	// admission runs it on every WebSocket join.
	GetInterviewSessionAccessByRoomCodeAny(ctx context.Context, roomCode string) (*InterviewSession, error)
	UpdateInterviewSession(ctx context.Context, id, ownerProfileID string, patch InterviewPatch) (*InterviewSession, bool, error)
	EndInterviewSession(ctx context.Context, id, ownerProfileID string) (*InterviewSession, bool, error)
	ReopenInterviewSession(ctx context.Context, id, ownerProfileID string) (*InterviewSession, bool, error)
	RotateInterviewToken(ctx context.Context, id, ownerProfileID string) (*InterviewSession, bool, error)
	// DeleteInterviewSession removes a draft or ended session the caller owns;
	// found is false for a live room, a foreign row, or a missing one.
	DeleteInterviewSession(ctx context.Context, id, ownerProfileID string) (bool, error)
	ListParticipants(ctx context.Context, sessionID string) ([]InterviewParticipant, error)
	UpsertJoinRequest(ctx context.Context, sessionID, profileID, displayName string) (*InterviewParticipant, error)
	GetParticipant(ctx context.Context, sessionID, profileID string) (*InterviewParticipant, error)
	UpdateParticipantAdmission(ctx context.Context, sessionID, profileID, status string) (*InterviewParticipant, bool, error)
}

// RoomEjector closes a live hub peer when the host kicks them. Optional — when
// nil, kick still updates admission state and collab authz will deny remints.
type RoomEjector interface {
	EjectByPID(roomCode, pid string) bool
}

type Handler struct {
	repo              Store
	auth              identitykit.Authenticator
	ejector           RoomEjector
	docs              DocumentRevoker
	flags             featureflags.Gate
	engine            BoardAllowances
	participantLimits func(ctx context.Context) (maxPending, maxRoster int)
}

// HandlerOption configures optional dependencies on an interview Handler.
type HandlerOption func(*Handler)

// WithParticipantLimits installs a live provider for waiting-room and roster caps.
func WithParticipantLimits(fn func(ctx context.Context) (maxPending, maxRoster int)) HandlerOption {
	return func(h *Handler) {
		h.participantLimits = fn
	}
}

func (h *Handler) effectiveParticipantLimits(ctx context.Context) (int, int) {
	maxPending, maxRoster := MaxPendingJoinRequests, MaxRosterRows
	if h != nil && h.participantLimits != nil {
		if p, r := h.participantLimits(ctx); p > 0 && r > 0 {
			maxPending, maxRoster = p, r
		}
	}
	return maxPending, maxRoster
}

// BoardAllowances is the slice of the commerce entitlement engine this handler meters
// against; internal/app passes the engine.
type BoardAllowances interface {
	CountAllowance(ctx context.Context, opts entitlementkit.ResolveOptions, meterKey string, current int) (a entitlementkit.Allowance, allowed, known bool, err error)
	entitlementkit.UpgradePlanner
}

// DocumentRevoker has the collaboration relay re-check a document's live
// connections now. The relay re-checks every connection once a minute, so an
// end, a kick, a lock or a rotated invite otherwise reached a connected guest
// up to a minute late. Optional.
type DocumentRevoker interface {
	RevokeDocument(doc string)
}

// WithDocumentRevoker wires the collaboration relay's immediate re-check.
func WithDocumentRevoker(r DocumentRevoker) HandlerOption {
	return func(h *Handler) { h.docs = r }
}

// revokeDocuments has the relay re-check the session's board documents: its
// own, and the room code older clients named it after.
func (h *Handler) revokeDocuments(session *InterviewSession) {
	if h.docs == nil || session == nil {
		return
	}
	h.docs.RevokeDocument("interview:" + session.ID)
	if session.RoomCode != nil && strings.TrimSpace(*session.RoomCode) != "" {
		h.docs.RevokeDocument(strings.TrimSpace(*session.RoomCode))
	}
}

// RevokeAndEjectSession revokes the session's live Hocuspocus docs immediately
// and optionally ejects approved guests from the live hub room (for external
// end/cancel/admin mutations outside the owner HTTP handlers).
func (h *Handler) RevokeAndEjectSession(ctx context.Context, sessionID, roomCode string, ejectGuests bool) {
	if h == nil || sessionID == "" {
		return
	}
	roomCode = strings.TrimSpace(roomCode)
	var rc *string
	if roomCode != "" {
		rc = &roomCode
	}
	session := &InterviewSession{ID: sessionID, RoomCode: rc}
	h.revokeDocuments(session)
	if ejectGuests && roomCode != "" && h.ejector != nil {
		h.ejectGuests(ctx, session, AdmissionApproved)
	}
}

// WithEntitlementEngine wires the interview_boards usage limit (migration 299).
// Without an engine, board creation is unmetered.
func WithEntitlementEngine(e BoardAllowances) HandlerOption {
	return func(h *Handler) { h.engine = e }
}

func NewHandler(repo Store, auth identitykit.Authenticator, opts ...HandlerOption) *Handler {
	h := &Handler{repo: repo, auth: auth}
	for _, opt := range opts {
		if opt != nil {
			opt(h)
		}
	}
	return h
}

// RoomHostLookup reports who hosts a live relay room. The realtime hub
// implements it next to RoomEjector; it is optional so DB-only deployments and
// tests still bind room codes.
type RoomHostLookup interface {
	HostPID(roomCode string) (pid string, live bool)
}

// WithRoomEjector wires the realtime hub so REST kicks disconnect immediately.
func WithRoomEjector(e RoomEjector) HandlerOption {
	return func(h *Handler) { h.ejector = e }
}

// RoomCodeIssuer reports which signed-in profile the hub's /new minted a
// still-reserved code for. Like RoomHostLookup it is optional.
type RoomCodeIssuer interface {
	IssuedTo(roomCode string) (issuer string, ok bool)
}

// WithFeatureGate wires the release-flag gate.
func WithFeatureGate(flags featureflags.Gate) HandlerOption {
	return func(h *Handler) { h.flags = flags }
}

func (h *Handler) requireInterviewEnabled(w http.ResponseWriter, r *http.Request) bool {
	if featureflags.Enabled(r.Context(), h.flags, featureflags.Interview) {
		return true
	}
	w.Header().Set("Retry-After", "60")
	httputil.WriteErr(w, http.StatusServiceUnavailable, "feature temporarily unavailable")
	return false
}

// Register wires the interview REST surface.
//
// Drain policy for the `interview` release flag — an explicit allow-list, not a
// pattern to infer. When the flag is off the product is being wound down, so
// anything that CREATES is refused (503) and anything that lets a person finish
// or leave an existing session stays open:
//
//	closed: POST /api/interviews                      (new session)
//	closed: POST /api/interviews/token/{token}/join-request
//	closed: PATCH /api/interviews/{id}                (durable board/brief write) —
//	        except a patch of only notes/rubric/recommendation and/or
//	        guestLinkEnabled:false, which finishes a debrief or closes a door
//	closed: POST /api/interviews/{id}/reopen          (restarts an ended session)
//	closed: POST /api/interviews/{id}/rotate-token    (mints a fresh invite)
//	open:   every GET — the owner keeps reading and copying out what exists
//	open:   POST /api/interviews/{id}/end             — ending IS the drain operation
//	open:   POST /api/interviews/{id}/archive|restore — filing a board away only
//	        hides or unhides what exists; it never ends, reopens or creates
//	open:   participants approve/kick — join-request is closed, so these only
//	        resolve requests that predate the flip, and the host must keep
//	        control of who occupies a live room until it ends
//
// internal/interview/release_flags_test.go pins this table over every route
// registered below, so a new route cannot join the surface without a decision.
func (h *Handler) Register(mux httproute.Router) {
	user := httproute.With(mux, httproute.Access(httproute.User))
	guest := httproute.With(mux, httproute.Access(httproute.Guest))
	delegated := httproute.With(mux, httproute.Access(httproute.Delegated))
	user.HandleFunc("GET /api/interviews", h.handleListInterviews)
	user.HandleFunc("POST /api/interviews", h.handleCreateInterview)
	delegated.HandleFunc("GET /api/interviews/token/{token}", h.handleGetInterviewByToken)
	guest.HandleFunc("POST /api/interviews/token/{token}/join-request", h.handleJoinRequest)
	user.HandleFunc("GET /api/interviews/{id}", h.handleGetInterview)
	user.HandleFunc("PATCH /api/interviews/{id}", h.handleUpdateInterview)
	user.HandleFunc("POST /api/interviews/{id}/end", h.handleEndInterview)
	user.HandleFunc("POST /api/interviews/{id}/reopen", h.handleReopenInterview)
	user.HandleFunc("POST /api/interviews/{id}/rotate-token", h.handleRotateToken)
	user.HandleFunc("POST /api/interviews/{id}/archive", h.handleArchiveInterview)
	user.HandleFunc("POST /api/interviews/{id}/restore", h.handleRestoreInterview)
	user.HandleFunc("DELETE /api/interviews/{id}", h.handleDeleteInterview)
	// Literal "sessions" avoids conflicting with GET /api/interviews/token/{token}
	// (Go ServeMux rejects overlapping wildcards at the same path depth).
	user.HandleFunc("GET /api/interviews/sessions/{id}/participants", h.handleListParticipants)
	user.HandleFunc("POST /api/interviews/sessions/{id}/participants/{profileId}/approve", h.handleApproveParticipant)
	user.HandleFunc("POST /api/interviews/sessions/{id}/participants/{profileId}/kick", h.handleKickParticipant)
}

// sessionAccessReader is the access-columns read (GetInterviewSessionAccess).
// The write path's checks need only owner, status, room and version; the full
// read carried the board (up to 2 MiB) on every autosave.
type sessionAccessReader interface {
	GetInterviewSessionAccess(ctx context.Context, id string) (*InterviewSession, error)
}

func (h *Handler) sessionAccess(ctx context.Context, id string) (*InterviewSession, error) {
	if reader, ok := h.repo.(sessionAccessReader); ok {
		return reader.GetInterviewSessionAccess(ctx, id)
	}
	return h.repo.GetInterviewSession(ctx, id)
}

func (h *Handler) ownerSession(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, *InterviewSession, bool) {
	ctx := r.Context()
	p, code, msg := h.auth.ProfileFromRequest(ctx, r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return nil, nil, false
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return nil, nil, false
	}
	id := r.PathValue("id")
	// Access columns only: these routes are polled every few seconds by the
	// host console, and the full row carries the board (up to ~3 MB).
	session, err := h.sessionAccess(ctx, id)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return nil, nil, false
	}
	if session == nil || session.OwnerProfileID == nil || *session.OwnerProfileID != p.ID {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return nil, nil, false
	}
	return p, session, true
}

// AdmissionForRoom reports whether profileID may occupy a hub seat in roomCode.
// isInterview is false only when no interview session holds the code (arcade
// rooms stay open). An ended session keeps its code and stays an interview
// room: the owner may still open it to review, nobody else gets in. An active
// room admits the owner and approved guests. owner is the interview's owner,
// whoever is asking: the hub keeps the host seat for them.
func (h *Handler) AdmissionForRoom(
	ctx context.Context, roomCode, profileID string,
) (allowed bool, isInterview bool, owner string, err error) {
	if h == nil || h.repo == nil {
		return true, false, "", nil
	}
	code := strings.TrimSpace(roomCode)
	if code == "" {
		return true, false, "", nil
	}
	session, err := h.repo.GetInterviewSessionAccessByRoomCodeAny(ctx, code)
	if err != nil {
		return false, false, "", err
	}
	if session == nil {
		return true, false, "", nil
	}
	if session.OwnerProfileID != nil {
		owner = *session.OwnerProfileID
	}
	if profileID == "" {
		return false, true, owner, nil
	}
	if owner != "" && owner == profileID {
		return true, true, owner, nil
	}
	if session.Status != "active" {
		return false, true, owner, nil
	}
	// A disabled invite link revokes guests from the collab document
	// (collab.authorizeConnected); the live room must not keep admitting them.
	if !session.GuestLinkEnabled {
		return false, true, owner, nil
	}
	participant, err := h.repo.GetParticipant(ctx, session.ID, profileID)
	if err != nil {
		return false, true, owner, err
	}
	if participant == nil {
		return false, true, owner, nil
	}
	return participant.AdmissionStatus == AdmissionApproved, true, owner, nil
}

// KickParticipantByRoomCode persists a realtime-hub kick for an interview room
// (setting admission_status = 'kicked' and revoking interview:<id> plus roomCode
// on Hocuspocus). Returns handled=false when roomCode does not belong to an
// interview session so the caller can fall back to collab_room_bans.
func (h *Handler) KickParticipantByRoomCode(ctx context.Context, roomCode, profileID string) (handled bool, err error) {
	if h == nil || h.repo == nil {
		return false, nil
	}
	code := strings.TrimSpace(roomCode)
	pid := canonicalProfileID(profileID)
	if code == "" || pid == "" {
		return false, nil
	}
	session, err := h.repo.GetInterviewSessionAccessByRoomCodeAny(ctx, code)
	if err != nil || session == nil {
		return false, err
	}
	if session.OwnerProfileID != nil && canonicalProfileID(*session.OwnerProfileID) == pid {
		return true, nil
	}
	if _, _, err := h.setAdmission(ctx, session.ID, pid, AdmissionKicked, -1); err != nil {
		return true, err
	}
	h.revokeDocuments(session)
	return true, nil
}

// canonicalProfileID spells a UUID profile id the way Postgres returns it, so
// string compares against stored ids and live-socket pids match whatever case
// or separators the client sent. Non-UUID ids pass through trimmed.
func canonicalProfileID(raw string) string {
	id := strings.TrimSpace(raw)
	if u, err := database.ParseUUID(id); err == nil && u.Valid {
		return u.String()
	}
	return id
}
