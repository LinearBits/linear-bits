package interview

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/safe"
)

// handleAction is the gated owner-action path. The release check lives here
// rather than in each caller so a new owner action is closed by default when the
// product is switched off — reopen and rotate-token were ungated for exactly as
// long as the check was every caller's job to remember.
func (h *Handler) handleAction(w http.ResponseWriter, r *http.Request, actionFunc func(ctx context.Context, id, ownerProfileID string) (*InterviewSession, bool, error)) {
	if !h.requireInterviewEnabled(w, r) {
		return
	}
	h.runOwnerAction(w, r, actionFunc)
}

// runOwnerAction is handleAction without the release check. Only the drain
// operation may use it directly.
func (h *Handler) runOwnerAction(w http.ResponseWriter, r *http.Request, actionFunc func(ctx context.Context, id, ownerProfileID string) (*InterviewSession, bool, error)) {
	ctx := r.Context()
	p, code, msg := h.auth.ProfileFromRequest(ctx, r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return
	}
	h.runOwnerActionFor(w, r, p.ID, actionFunc)
}

func (h *Handler) runOwnerActionFor(w http.ResponseWriter, r *http.Request, ownerID string, actionFunc func(ctx context.Context, id, ownerProfileID string) (*InterviewSession, bool, error)) {
	id := r.PathValue("id")
	session, ok, err := actionFunc(r.Context(), id, ownerID)
	var limited limitReachedError
	if errors.As(err, &limited) {
		h.writeLimitReached(w, r, limited.allowance)
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "update failed")
		return
	}
	if !ok {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	httputil.WriteJSON(w, http.StatusOK, session)
}

// endedGuestEjectGrace is how long approved guests keep their live-room
// socket after the host ends the session. The host broadcasts "ended" over the
// room only once this request returns, and an eject arrives as "kicked", so
// closing at once showed candidates the removal screen instead of the end one.
const endedGuestEjectGrace = 10 * time.Second

// scheduleEndedEject runs f after d; tests replace it to run f at once.
var scheduleEndedEject = func(d time.Duration, f func()) { time.AfterFunc(d, f) }

// handleEndInterview deliberately bypasses the release check: ending is how a
// live session drains, so switching the product off must never strand one open.
func (h *Handler) handleEndInterview(w http.ResponseWriter, r *http.Request) {
	h.runOwnerAction(w, r, func(ctx context.Context, id, ownerProfileID string) (*InterviewSession, bool, error) {
		session, ok, err := h.repo.EndInterviewSession(ctx, id, ownerProfileID)
		if err == nil && ok {
			h.revokeDocuments(session)
			h.ejectGuestsAfterEnd(session)
		}
		return session, ok, err
	})
}

// ejectGuestsAfterEnd closes approved guests' live-room sockets once the host's
// end message has had time to land. Admission only gates a join, so a client
// that ignored the end message kept receiving the host's live room. A reopen in
// the meantime leaves them alone: it resets and ejects guests itself.
func (h *Handler) ejectGuestsAfterEnd(session *InterviewSession) {
	if h.ejector == nil || session == nil || session.RoomCode == nil {
		return
	}
	id, endedAt := session.ID, endedAtOf(session)
	scheduleEndedEject(endedGuestEjectGrace, func() {
		defer safe.Recover(context.Background(), "interview.ejectGuestsAfterEnd")
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		current, err := h.repo.GetInterviewSession(ctx, id)
		if err != nil {
			slog.Warn("interview: ended room keeps its guests; session unreadable", "session_id", id, "error", err)
			return
		}
		if current == nil || current.Status != "ended" || current.RoomCode == nil {
			return
		}
		// Reopened and ended again inside the grace: that later end scheduled
		// its own eject, and guests approved after the reopen get its full grace.
		if !endedAtOf(current).Equal(endedAt) {
			return
		}
		// A personal code can already host the next session, whose guests the
		// move to it has sorted out; leave that room alone.
		if holder, err := h.repo.GetInterviewSessionByRoomCode(ctx, *current.RoomCode); err != nil ||
			(holder != nil && holder.ID != id) {
			return
		}
		h.ejectGuests(ctx, current, AdmissionApproved)
	})
}

func endedAtOf(s *InterviewSession) time.Time {
	if s.EndedAt == nil {
		return time.Time{}
	}
	return *s.EndedAt
}

func (h *Handler) handleReopenInterview(w http.ResponseWriter, r *http.Request) {
	if !h.requireInterviewEnabled(w, r) {
		return
	}
	// Ending a board freed its interview_boards slot, so reopening one takes a
	// slot again: without this check a Free host could end, create and reopen
	// their way to any number of open boards.
	reopen := h.repo.ReopenInterviewSession
	if h.engine != nil {
		p, session, ok := h.ownerSession(w, r)
		if !ok {
			return
		}
		limit, allowance, ok := h.allowAnotherBoard(w, r, p, session.Status != "ended")
		if !ok {
			return
		}
		if capped, ok := h.repo.(boardSlotStore); ok && limit >= 0 {
			reopen = func(ctx context.Context, id, ownerProfileID string) (*InterviewSession, bool, error) {
				session, found, err := capped.ReopenInterviewSessionWithinLimit(ctx, id, ownerProfileID, limit)
				if errors.Is(err, ErrBoardLimitReached) {
					return nil, false, limitReachedError{allowance}
				}
				return session, found, err
			}
		}
		h.runOwnerActionFor(w, r, p.ID, h.resettingGuests(reopen))
		return
	}
	h.runOwnerAction(w, r, h.resettingGuests(reopen))
}

func (h *Handler) handleRotateToken(w http.ResponseWriter, r *http.Request) {
	h.handleAction(w, r, h.resettingGuests(h.repo.RotateInterviewToken))
}

// resettingGuests wraps an owner action that sends approved guests back to the
// waiting room (reopen, rotate-token) so their live hub connections go too.
func (h *Handler) resettingGuests(
	action func(ctx context.Context, id, ownerProfileID string) (*InterviewSession, bool, error),
) func(ctx context.Context, id, ownerProfileID string) (*InterviewSession, bool, error) {
	return func(ctx context.Context, id, ownerProfileID string) (*InterviewSession, bool, error) {
		session, ok, err := action(ctx, id, ownerProfileID)
		if err == nil && ok {
			h.ejectGuests(ctx, session, AdmissionPending)
			h.revokeDocuments(session)
		}
		return session, ok, err
	}
}

// ejectGuests closes the hub connections of the session's guests whose
// admission is status, the way a kick does. Admission only gates a join, so a
// guest moved back to pending kept the socket they opened while approved. A
// pending guest cannot have joined since, so for AdmissionPending this reaches
// exactly the ones just reset.
func (h *Handler) ejectGuests(ctx context.Context, session *InterviewSession, status string) {
	if h.ejector == nil || session == nil || session.RoomCode == nil {
		return
	}
	code := strings.TrimSpace(*session.RoomCode)
	if code == "" {
		return
	}
	participants, err := h.repo.ListParticipants(ctx, session.ID)
	if err != nil {
		slog.WarnContext(ctx, "interview: waiting guests not ejected", "session_id", session.ID, "error", err)
		return
	}
	for _, p := range participants {
		if p.Role == "host" || p.AdmissionStatus != status {
			continue
		}
		if session.OwnerProfileID != nil && p.ProfileID == *session.OwnerProfileID {
			continue
		}
		h.ejector.EjectByPID(code, p.ProfileID)
	}
}
