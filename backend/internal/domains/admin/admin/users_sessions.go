package admin

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"net/http"
	"regexp"
	"time"

	"github.com/alexedwards/scs/v2"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// sessionLifetime mirrors the absolute lifetime auth's session manager sets
// (newSessionManager: Lifetime 30 days, no idle timeout). public.sessions keeps
// only the expiry, so the issue time shown to operators is derived from it.
const sessionLifetime = 30 * 24 * time.Hour

// Session keys written by internal/auth (sessionProfileKey, sessionEpochKey,
// impersonatorKey). Read-only here: admin never writes session data.
const (
	sessionKeyProfile      = "profile_id"
	sessionKeyEpoch        = "session_epoch"
	sessionKeyImpersonator = "impersonator_id"
	sessionKeyImpEpoch     = "impersonator_session_epoch"
)

var sessionPublicIDPattern = regexp.MustCompile(`^[0-9a-f]{16}$`)

// userSession is one live session as the console sees it. The session token is
// a bearer credential, so neither it nor anything reversible to it leaves the
// server: the id is a truncated SHA-256 of the token.
//
// public.sessions (migration 011, the scs layout) stores no IP, user agent or
// last-used time, so none is reported.
type userSession struct {
	ID           string    `json:"id"`
	IssuedAt     time.Time `json:"issued_at"`
	ExpiresAt    time.Time `json:"expires_at"`
	Impersonated bool      `json:"impersonated"`
	Current      bool      `json:"current"`
}

type sessionRecord struct {
	token string
	userSession
}

func sessionPublicID(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:8])
}

// decodeSessionOwner reads the owner of one scs session blob. ok is false for a
// blob that is not an authenticated session (a guest before sign-in, or bytes
// this codec cannot read).
func decodeSessionOwner(data []byte) (profileID string, epoch int, impersonated bool, ok bool) {
	_, values, err := scs.GobCodec{}.Decode(data)
	if err != nil {
		return "", 0, false, false
	}
	profileID, _ = values[sessionKeyProfile].(string)
	if profileID == "" {
		return "", 0, false, false
	}
	epoch, _ = values[sessionKeyEpoch].(int)
	imp, _ := values[sessionKeyImpersonator].(string)
	return profileID, epoch, imp != "", true
}

func decodeSessionImpersonator(data []byte) (impersonatorID string, epoch int, ok bool) {
	_, values, err := scs.GobCodec{}.Decode(data)
	if err != nil {
		return "", 0, false
	}
	impersonatorID, _ = values[sessionKeyImpersonator].(string)
	if impersonatorID == "" {
		return "", 0, false
	}
	epoch, _ = values[sessionKeyImpEpoch].(int)
	return impersonatorID, epoch, true
}

func sessionMatchesProfile(data []byte, profileID string, currentEpoch int) (impersonated bool, matched bool) {
	owner, epoch, imp, ok := decodeSessionOwner(data)
	if !ok {
		return false, false
	}
	if owner == profileID && epoch >= currentEpoch {
		return imp, true
	}
	if imp {
		impID, impEpoch, impOK := decodeSessionImpersonator(data)
		if impOK && impID == profileID && impEpoch >= currentEpoch {
			return true, true
		}
	}
	return false, false
}

// sessionsVisibleTo drops view-as sessions for anyone but the platform owner.
// Only the owner can impersonate, so a view-as session on the target is the
// owner's own login: a lower tier could otherwise read that the owner is
// viewing as this account and revoke it, signing the owner out.
func sessionsVisibleTo(actor *identitykit.Profile, records []sessionRecord) []sessionRecord {
	if actor.IsPlatformOwner() {
		return records
	}
	out := records[:0:0]
	for _, rec := range records {
		if !rec.Impersonated {
			out = append(out, rec)
		}
	}
	return out
}

func requestSessionToken(r *http.Request) string {
	if c, err := r.Cookie(identitykit.SessionCookieName); err == nil {
		return c.Value
	}
	return ""
}

// handleListUserSessions is a users view read with the revoke's rank rule:
// session state (including view-as) of a higher tier is not a lower tier's to
// read, the same way it is not theirs to end.
func (h *Handler) handleListUserSessions(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageUsers)
	if !ok {
		return
	}
	uid, err := database.ParseUUID(r.PathValue("id"))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
		return
	}
	id := database.PgUUIDString(uid)
	out, err := h.listUserSessions(r.Context(), actor, uid, id, requestSessionToken(r))
	if errors.Is(err, errUserSessionsNotFound) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if errors.Is(err, errUserSessionsOutranked) {
		httputil.WriteErr(w, http.StatusForbidden, outrankedMessage)
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "session lookup failed")
		return
	}
	if h.auditStaffView(w, r, actor, id, staffViewSessions) {
		httputil.WriteJSON(w, http.StatusOK, userSessionsListResponse{Rows: out})
	}
}

// handleRevokeUserSession ends one session. Same gate and rank rule as force
// logout: users:manage, and an operator acts on their own tier and below.
func (h *Handler) handleRevokeUserSession(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanEditUsers)
	if !ok {
		return
	}
	uid, err := database.ParseUUID(r.PathValue("id"))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
		return
	}
	sessionID := r.PathValue("sessionId")
	if !sessionPublicIDPattern.MatchString(sessionID) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid session id")
		return
	}
	id := database.PgUUIDString(uid)
	current, err := h.revokeUserSession(r.Context(), actor, r, uid, id, sessionID, requestSessionToken(r))
	if errors.Is(err, errUserSessionsNotFound) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if errors.Is(err, errUserSessionsOutranked) {
		httputil.WriteErr(w, http.StatusForbidden, outrankedMessage)
		return
	}
	if errors.Is(err, errUserSessionNotFound) {
		httputil.WriteErr(w, http.StatusNotFound, err.Error())
		return
	}
	if err != nil {
		var stepErr *userSessionsStepError
		if errors.As(err, &stepErr) {
			httputil.LogAndWriteErrForRequest(w, r, stepErr.err, http.StatusInternalServerError, stepErr.msg)
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "revoke failed")
		return
	}
	h.invalidateAccessCaches(id)
	httputil.WriteJSON(w, http.StatusOK, revokeUserSessionResponse{OK: true, Current: current})
}
