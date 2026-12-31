package admin

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"sort"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

var (
	errUserSessionsNotFound  = errors.New("not found")
	errUserSessionsOutranked = errors.New(outrankedMessage)
	errUserSessionNotFound   = errors.New("session not found or already ended")
)

type userSessionsStepError struct {
	msg string
	err error
}

func (e *userSessionsStepError) Error() string { return e.msg + ": " + e.err.Error() }
func (e *userSessionsStepError) Unwrap() error { return e.err }

func (h *Handler) liveSessionsFor(ctx context.Context, profileID string, currentEpoch int, now time.Time, currentToken string) ([]sessionRecord, error) {
	blobs, err := h.h1.Auth.ListSessionBlobsForProfile(ctx, profileID, now)
	if err != nil {
		return nil, err
	}
	out := []sessionRecord{}
	for _, b := range blobs {
		impersonated, matches := sessionMatchesProfile(b.Data, profileID, currentEpoch)
		if !matches {
			continue
		}
		out = append(out, sessionRecord{token: b.Token, userSession: userSession{
			ID:           sessionPublicID(b.Token),
			IssuedAt:     b.Expiry.Add(-sessionLifetime).UTC(),
			ExpiresAt:    b.Expiry.UTC(),
			Impersonated: impersonated,
			Current:      currentToken != "" && b.Token == currentToken,
		}})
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
	if h.h1.Profiles == nil || h.h1.Auth == nil {
		return nil, errH1PortsUnavailable
	}
	epoch, targetIsAdmin, targetRole, found, err := h.h1.Profiles.GetProfileSessionAuth(ctx, uid)
	if err != nil {
		return nil, err
	}
	if !found {
		return nil, errUserSessionsNotFound
	}
	if targetOutranksActor(actor, targetIsAdmin, targetRole) {
		return nil, errUserSessionsOutranked
	}
	hasTable, err := h.h1.Auth.HasSessionsTable(ctx)
	if err != nil {
		return nil, err
	}
	out := []userSession{}
	if hasTable {
		records, err := h.liveSessionsFor(ctx, id, epoch, time.Now(), currentToken)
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
	preEpoch, preIsAdmin, preRole, found, err := h.h1.Profiles.GetProfileSessionAuth(ctx, uid)
	if err != nil {
		return false, &userSessionsStepError{msg: "revoke failed", err: err}
	}
	if !found {
		return false, errUserSessionsNotFound
	}
	if targetOutranksActor(actor, preIsAdmin, preRole) {
		return false, errUserSessionsOutranked
	}
	records, err := h.liveSessionsFor(ctx, id, preEpoch, time.Now(), currentToken)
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
	epoch, targetIsAdmin, targetRole, found, err := h.h1.Profiles.LockProfileSessionAuth(ctx, tx, uid)
	if err != nil {
		return false, &userSessionsStepError{msg: "revoke failed", err: err}
	}
	if !found {
		return false, errUserSessionsNotFound
	}
	if targetOutranksActor(actor, targetIsAdmin, targetRole) {
		return false, errUserSessionsOutranked
	}
	data, expiry, found, err := h.h1.Auth.LockSessionForUpdate(ctx, tx, match.token)
	if err != nil {
		return false, &userSessionsStepError{msg: "revoke failed", err: err}
	}
	if !found || !expiry.After(time.Now()) {
		return false, errUserSessionNotFound
	}
	impersonated, stillMatches := sessionMatchesProfile(data, id, epoch)
	if !stillMatches || (impersonated && !actor.IsPlatformOwner()) {
		return false, errUserSessionNotFound
	}
	match.ExpiresAt = expiry.UTC()
	match.Impersonated = impersonated
	if err := h.h1.Auth.DeleteSessionTx(ctx, tx, match.token); err != nil {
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
	if ev, ok := h.auth.(sessionCacheEvictor); ok {
		evCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
		ev.EvictSessionCache(evCtx, match.token)
		cancel()
	}
	return match.Current, nil
}
