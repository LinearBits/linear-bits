package admin

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"sort"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5"
)

var (
	errUserSessionsNotFound   = errors.New("not found")
	errUserSessionsOutranked  = errors.New(outrankedMessage)
	errUserSessionNotFound    = errors.New("session not found or already ended")
)

type userSessionsStepError struct {
	msg string
	err error
}

func (e *userSessionsStepError) Error() string { return e.msg + ": " + e.err.Error() }
func (e *userSessionsStepError) Unwrap() error { return e.err }

type sessionQuerier interface {
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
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

func (h *Handler) listUserSessions(
	ctx context.Context,
	actor *identitykit.Profile,
	uid any,
	id, currentToken string,
) ([]userSession, error) {
	var epoch int
	var hasTable, targetIsAdmin bool
	var targetRole *string
	err := h.db.Pool().QueryRow(ctx, `
select session_epoch, to_regclass('public.sessions') is not null, is_admin, admin_role
from public.profiles where id = $1`, uid).Scan(&epoch, &hasTable, &targetIsAdmin, &targetRole)
	if database.IsNoRows(err) {
		return nil, errUserSessionsNotFound
	}
	if err != nil {
		return nil, err
	}
	role := ""
	if targetRole != nil {
		role = *targetRole
	}
	if targetOutranksActor(actor, targetIsAdmin, role) {
		return nil, errUserSessionsOutranked
	}
	out := []userSession{}
	if hasTable {
		records, err := liveSessionsFor(ctx, h.db.Pool(), id, epoch, time.Now(), currentToken)
		if err != nil {
			return nil, err
		}
		for _, rec := range sessionsVisibleTo(actor, records) {
			out = append(out, rec.userSession)
		}
	}
	return out, nil
}

func (h *Handler) revokeUserSession(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	uid any,
	id, sessionID, currentToken string,
) (bool, error) {
	// Scan public.sessions BEFORE acquiring profiles FOR UPDATE so a full-table
	// session scan never holds the target profile's row lock across I/O.
	var preIsAdmin bool
	var preRole *string
	var preEpoch int
	err := h.db.Pool().QueryRow(ctx, `
select is_admin, admin_role, session_epoch from public.profiles where id = $1`, uid).
		Scan(&preIsAdmin, &preRole, &preEpoch)
	if database.IsNoRows(err) {
		return false, errUserSessionsNotFound
	}
	if err != nil {
		return false, &userSessionsStepError{msg: "revoke failed", err: err}
	}
	role := ""
	if preRole != nil {
		role = *preRole
	}
	if targetOutranksActor(actor, preIsAdmin, role) {
		return false, errUserSessionsOutranked
	}
	records, err := liveSessionsFor(ctx, h.db.Pool(), id, preEpoch, time.Now(), currentToken)
	if err != nil {
		return false, &userSessionsStepError{msg: "revoke failed", err: err}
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
		return false, errUserSessionNotFound
	}

	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return false, &userSessionsStepError{msg: "revoke failed", err: err}
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	var targetIsAdmin bool
	var targetRole *string
	var epoch int
	err = tx.QueryRow(ctx, `
select is_admin, admin_role, session_epoch from public.profiles where id = $1 for update`, uid).
		Scan(&targetIsAdmin, &targetRole, &epoch)
	if database.IsNoRows(err) {
		return false, errUserSessionsNotFound
	}
	if err != nil {
		return false, &userSessionsStepError{msg: "revoke failed", err: err}
	}
	role = ""
	if targetRole != nil {
		role = *targetRole
	}
	if targetOutranksActor(actor, targetIsAdmin, role) {
		return false, errUserSessionsOutranked
	}
	// Re-verify the matched token by primary key under lock before deleting.
	var data []byte
	var expiry time.Time
	err = tx.QueryRow(ctx, `
select data, expiry from public.sessions where token = $1 for update`, match.token).
		Scan(&data, &expiry)
	if database.IsNoRows(err) || !expiry.After(time.Now()) {
		return false, errUserSessionNotFound
	}
	if err != nil {
		return false, &userSessionsStepError{msg: "revoke failed", err: err}
	}
	impersonated, stillMatches := sessionMatchesProfile(data, id, epoch)
	if !stillMatches || (impersonated && !actor.IsPlatformOwner()) {
		return false, errUserSessionNotFound
	}
	match.ExpiresAt = expiry.UTC()
	match.Impersonated = impersonated
	if _, err := tx.Exec(ctx, `delete from public.sessions where token = $1`, match.token); err != nil {
		return false, &userSessionsStepError{msg: "revoke failed", err: err}
	}
	before, _ := json.Marshal(map[string]any{
		"session_id": match.ID, "expires_at": match.ExpiresAt, "impersonated": match.Impersonated,
	})
	if err := insertAudit(ctx, tx, actor, r, auditEntry{
		Action: "session_revoke", Resource: "profiles", RecordID: id,
		Summary: "Revoked session " + match.ID[:8] + " for " + id, Before: before,
	}); err != nil {
		return false, &userSessionsStepError{msg: "audit write failed; the session was not revoked", err: err}
	}
	if err := tx.Commit(ctx); err != nil {
		return false, &userSessionsStepError{msg: "revoke failed", err: err}
	}
	return match.Current, nil
}
