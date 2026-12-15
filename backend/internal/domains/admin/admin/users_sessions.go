package admin

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"regexp"
	"sort"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/alexedwards/scs/v2"
	"github.com/jackc/pgx/v5"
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

type sessionQuerier interface {
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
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

// liveSessionsFor lists the unexpired sessions that still authenticate as the
// profile: those issued at or after its current session_epoch. Older rows are
// already refused by auth (force logout, password change, suspension) and are
// only waiting for the expiry sweep, so they are not "active".
//
// The table has no profile column. The byte prefilter narrows the scan to rows
// whose gob payload contains the id string; the decode then confirms the id is
// the session owner or the active impersonator.
func liveSessionsFor(ctx context.Context, q sessionQuerier, profileID string, currentEpoch int, now time.Time, currentToken string) ([]sessionRecord, error) {
	rows, err := q.Query(ctx, `
select token, data, expiry from public.sessions
where expiry > $2 and position(convert_to($1, 'UTF8') in data) > 0`, profileID, now)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []sessionRecord{}
	for rows.Next() {
		var token string
		var data []byte
		var expiry time.Time
		if err := rows.Scan(&token, &data, &expiry); err != nil {
			return nil, err
		}
		impersonated, matches := sessionMatchesProfile(data, profileID, currentEpoch)
		if !matches {
			continue
		}
		out = append(out, sessionRecord{token: token, userSession: userSession{
			ID:           sessionPublicID(token),
			IssuedAt:     expiry.Add(-sessionLifetime).UTC(),
			ExpiresAt:    expiry.UTC(),
			Impersonated: impersonated,
			Current:      currentToken != "" && token == currentToken,
		}})
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	sort.Slice(out, func(i, j int) bool { return out[i].ExpiresAt.After(out[j].ExpiresAt) })
	return out, nil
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
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	id := database.PgUUIDString(uid)
	var epoch int
	var hasTable, targetIsAdmin bool
	var targetRole *string
	err = h.db.Pool().QueryRow(r.Context(), `
select session_epoch, to_regclass('public.sessions') is not null, is_admin, admin_role
from public.profiles where id = $1`, uid).Scan(&epoch, &hasTable, &targetIsAdmin, &targetRole)
	if database.IsNoRows(err) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "session lookup failed")
		return
	}
	role := ""
	if targetRole != nil {
		role = *targetRole
	}
	if targetOutranksActor(actor, targetIsAdmin, role) {
		httputil.WriteErr(w, http.StatusForbidden, outrankedMessage)
		return
	}
	out := []userSession{}
	if hasTable {
		records, err := liveSessionsFor(r.Context(), h.db.Pool(), id, epoch, time.Now(), requestSessionToken(r))
		if err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "session lookup failed")
			return
		}
		for _, rec := range sessionsVisibleTo(actor, records) {
			out = append(out, rec.userSession)
		}
	}
	if h.auditStaffView(w, r, actor, id, staffViewSessions) {
		httputil.WriteJSON(w, http.StatusOK, map[string]any{"rows": out})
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
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	id := database.PgUUIDString(uid)
	// Scan public.sessions BEFORE acquiring profiles FOR UPDATE so a full-table
	// session scan never holds the target profile's row lock across I/O.
	var preIsAdmin bool
	var preRole *string
	var preEpoch int
	err = h.db.Pool().QueryRow(r.Context(), `
select is_admin, admin_role, session_epoch from public.profiles where id = $1`, uid).
		Scan(&preIsAdmin, &preRole, &preEpoch)
	if database.IsNoRows(err) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "revoke failed")
		return
	}
	role := ""
	if preRole != nil {
		role = *preRole
	}
	if targetOutranksActor(actor, preIsAdmin, role) {
		httputil.WriteErr(w, http.StatusForbidden, outrankedMessage)
		return
	}
	now := time.Now()
	currentToken := requestSessionToken(r)
	records, err := liveSessionsFor(r.Context(), h.db.Pool(), id, preEpoch, now, currentToken)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "revoke failed")
		return
	}
	records = sessionsVisibleTo(actor, records)
	var match *sessionRecord
	for i := range records {
		if records[i].ID == sessionID {
			match = &records[i]
			break
		}
	}
	if match == nil {
		httputil.WriteErr(w, http.StatusNotFound, "session not found or already ended")
		return
	}

	tx, err := h.db.Pool().Begin(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "revoke failed")
		return
	}
	defer tx.Rollback(r.Context()) //nolint:errcheck
	var targetIsAdmin bool
	var targetRole *string
	var epoch int
	err = tx.QueryRow(r.Context(), `
select is_admin, admin_role, session_epoch from public.profiles where id = $1 for update`, uid).
		Scan(&targetIsAdmin, &targetRole, &epoch)
	if database.IsNoRows(err) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "revoke failed")
		return
	}
	role = ""
	if targetRole != nil {
		role = *targetRole
	}
	if targetOutranksActor(actor, targetIsAdmin, role) {
		httputil.WriteErr(w, http.StatusForbidden, outrankedMessage)
		return
	}
	// Re-verify the matched token by primary key under lock before deleting.
	var data []byte
	var expiry time.Time
	err = tx.QueryRow(r.Context(), `
select data, expiry from public.sessions where token = $1 for update`, match.token).
		Scan(&data, &expiry)
	if database.IsNoRows(err) || !expiry.After(time.Now()) {
		httputil.WriteErr(w, http.StatusNotFound, "session not found or already ended")
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "revoke failed")
		return
	}
	impersonated, stillMatches := sessionMatchesProfile(data, id, epoch)
	if !stillMatches || (impersonated && !actor.IsPlatformOwner()) {
		httputil.WriteErr(w, http.StatusNotFound, "session not found or already ended")
		return
	}
	match.ExpiresAt = expiry.UTC()
	match.Impersonated = impersonated
	if _, err := tx.Exec(r.Context(), `delete from public.sessions where token = $1`, match.token); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "revoke failed")
		return
	}
	before, _ := json.Marshal(map[string]any{
		"session_id": match.ID, "expires_at": match.ExpiresAt, "impersonated": match.Impersonated,
	})
	if err := insertAudit(r.Context(), tx, actor, r, auditEntry{
		Action: "session_revoke", Resource: "profiles", RecordID: id,
		Summary: "Revoked session " + match.ID[:8] + " for " + id, Before: before,
	}); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "audit write failed; the session was not revoked")
		return
	}
	if err := tx.Commit(r.Context()); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "revoke failed")
		return
	}
	h.invalidateAccessCaches(id)
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"ok": true, "current": match.Current})
}
