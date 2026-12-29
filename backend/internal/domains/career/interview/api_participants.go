package interview

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strconv"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

func (h *Handler) setAdmission(ctx context.Context, sessionID, profileID, status string, limit int) (*InterviewParticipant, bool, error) {
	if capped, ok := h.repo.(boardSlotStore); ok && status == AdmissionApproved && limit >= 0 {
		return capped.ApproveParticipantWithinLimit(ctx, sessionID, profileID, limit)
	}
	return h.repo.UpdateParticipantAdmission(ctx, sessionID, profileID, status)
}

// allowAnotherGuest answers whether the host's board_guests allowance
// (migration 301) fits one more approved guest in this session. Approving a
// guest who is already approved never counts twice; kicking frees a seat. A
// false ok has already written the response; limit is as allowAnotherBoard's.
func (h *Handler) allowAnotherGuest(w http.ResponseWriter, r *http.Request, host *identitykit.Profile, sessionID, profileID string) (limit int, allowance entitlementkit.Allowance, ok bool) {
	if h.engine == nil {
		return -1, allowance, true
	}
	list, err := h.repo.ListParticipants(r.Context(), sessionID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return 0, allowance, false
	}
	approved := 0
	alreadyApproved := false
	for _, participant := range list {
		if participant.Role == "host" || participant.AdmissionStatus != AdmissionApproved {
			continue
		}
		if participant.ProfileID == profileID {
			alreadyApproved = true
			continue
		}
		approved++
	}
	allowance, allowed, known, err := h.engine.CountAllowance(r.Context(), boardResolveOptions(host),
		entitlementkit.MeterBoardGuests, approved)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "guest allowance unavailable")
		return 0, allowance, false
	}
	// Re-approving an approved guest still takes the locked count with the real
	// limit: a kick landing first makes it a new seat, and the unlocked write
	// let a scripted approve/kick/approve burst seat more guests than the plan.
	if !allowed && !alreadyApproved {
		httputil.WriteJSON(w, http.StatusPaymentRequired, entitlementkit.LimitReachedBody(r.Context(), h.engine, allowance, ""))
		return 0, allowance, false
	}
	if !known || allowance.Unlimited {
		return -1, allowance, true
	}
	return allowance.Limit, allowance, true
}

func (h *Handler) handleJoinRequest(w http.ResponseWriter, r *http.Request) {
	if !h.requireInterviewEnabled(w, r) {
		return
	}
	ctx := r.Context()
	p, code, msg := h.auth.ProfileFromRequest(ctx, r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if p == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "session required")
		return
	}
	token, ok := guestTokenFromPath(r)
	if !ok {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	session, err := h.repo.GetInterviewSessionByToken(ctx, token)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if session == nil || !session.GuestLinkEnabled || session.Status != "active" {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	// Owner rejoining their own invite should not enter the waiting room.
	if session.OwnerProfileID != nil && *session.OwnerProfileID == p.ID {
		httputil.WriteJSON(w, http.StatusOK, InterviewParticipant{
			ProfileID:       p.ID,
			Role:            "host",
			AdmissionStatus: AdmissionApproved,
			DisplayName:     strings.TrimSpace(p.DisplayName),
		})
		return
	}
	var body struct {
		DisplayName string `json:"displayName"`
	}
	r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil && !errors.Is(err, io.EOF) {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "request too large")
			return
		}
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	// The shared name rule: a guest's name lands on the host's roster, so a
	// bidi override, an invisible-only name or a NUL (a 500 from the text
	// column) must not survive.
	name := identitykit.NormalizeDisplayName(body.DisplayName)
	if name == "" {
		name = identitykit.NormalizeDisplayName(p.DisplayName)
	}
	if name == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "displayName required")
		return
	}
	participant, err := h.upsertJoinRequest(ctx, session.ID, p.ID, name)
	if errors.Is(err, ErrWaitingRoomFull) {
		// Not the guest's fault and not permanent: a seat opens as soon as the
		// host admits or removes someone.
		w.Header().Set("Retry-After", "30")
		httputil.WriteErr(w, http.StatusTooManyRequests, "the waiting room is full")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "join request failed")
		return
	}
	if participant == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, participant)
}

// rosterReader is the bounded host roster (Repository.ListParticipantRoster).
type limitedJoinRequestStore interface {
	UpsertJoinRequestWithLimit(ctx context.Context, sessionID, profileID, displayName string, maxPending int) (*InterviewParticipant, error)
}

func (h *Handler) upsertJoinRequest(ctx context.Context, sessionID, profileID, displayName string) (*InterviewParticipant, error) {
	maxPending, _ := h.effectiveParticipantLimits(ctx)
	if limited, ok := h.repo.(limitedJoinRequestStore); ok {
		return limited.UpsertJoinRequestWithLimit(ctx, sessionID, profileID, displayName, maxPending)
	}
	return h.repo.UpsertJoinRequest(ctx, sessionID, profileID, displayName)
}

type rosterReader interface {
	ListParticipantRoster(ctx context.Context, sessionID string, limit int) ([]InterviewParticipant, RosterCounts, error)
}

// handleListParticipants answers the host roster, at most MaxRosterRows rows
// with waiting guests first (?limit= lowers the bound), in an envelope with
// each admission state's full count and the waiting-room cap, so the console
// can say what the page left out and when new guests are being turned away.
type participantRosterResponse struct {
	Items      []InterviewParticipant `json:"items"`
	Counts     RosterCounts           `json:"counts"`
	Limit      int                    `json:"limit"`
	PendingCap int                    `json:"pendingCap"`
}

func (h *Handler) handleListParticipants(w http.ResponseWriter, r *http.Request) {
	_, session, ok := h.ownerSession(w, r)
	if !ok {
		return
	}
	maxPending, limit := h.effectiveParticipantLimits(r.Context())
	if n, err := strconv.Atoi(strings.TrimSpace(r.URL.Query().Get("limit"))); err == nil && n > 0 && n < limit {
		limit = n
	}
	list, counts, err := h.participantRoster(r.Context(), session.ID, limit)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, participantRosterResponse{
		Items:      list,
		Counts:     counts,
		Limit:      limit,
		PendingCap: maxPending,
	})
}

func (h *Handler) participantRoster(ctx context.Context, sessionID string, limit int) ([]InterviewParticipant, RosterCounts, error) {
	if reader, ok := h.repo.(rosterReader); ok {
		return reader.ListParticipantRoster(ctx, sessionID, limit)
	}
	list, err := h.repo.ListParticipants(ctx, sessionID)
	if err != nil {
		return nil, RosterCounts{}, err
	}
	var counts RosterCounts
	for _, p := range list {
		if p.Role == "host" {
			continue
		}
		switch p.AdmissionStatus {
		case AdmissionPending:
			counts.Pending++
		case AdmissionApproved:
			counts.Approved++
		case AdmissionKicked:
			counts.Kicked++
		}
	}
	if len(list) > limit {
		list = list[:limit]
	}
	if list == nil {
		list = []InterviewParticipant{}
	}
	return list, counts, nil
}

func (h *Handler) handleApproveParticipant(w http.ResponseWriter, r *http.Request) {
	h.handleAdmissionChange(w, r, AdmissionApproved)
}

func (h *Handler) handleKickParticipant(w http.ResponseWriter, r *http.Request) {
	h.handleAdmissionChange(w, r, AdmissionKicked)
}

func (h *Handler) handleAdmissionChange(w http.ResponseWriter, r *http.Request, status string) {
	host, session, ok := h.ownerSession(w, r)
	if !ok {
		return
	}
	if session.Status == "ended" {
		httputil.WriteErr(w, http.StatusConflict, "session ended; reopen to change participants")
		return
	}
	profileID := canonicalProfileID(r.PathValue("profileId"))
	if profileID == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "profileId required")
		return
	}
	if session.OwnerProfileID != nil && canonicalProfileID(*session.OwnerProfileID) == profileID {
		httputil.WriteErr(w, http.StatusBadRequest, "cannot change host admission")
		return
	}
	limit := -1
	var allowance entitlementkit.Allowance
	if status == AdmissionApproved {
		var ok bool
		if limit, allowance, ok = h.allowAnotherGuest(w, r, host, session.ID, profileID); !ok {
			return
		}
	}
	participant, found, err := h.setAdmission(r.Context(), session.ID, profileID, status, limit)
	if errors.Is(err, ErrGuestLimitReached) {
		h.writeLimitReached(w, r, allowance)
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "update failed")
		return
	}
	if !found || participant == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if status == AdmissionApproved && session.RoomCode != nil {
		if unbanner, ok := h.ejector.(interface{ Unban(roomCode, pid string) }); ok {
			unbanner.Unban(*session.RoomCode, profileID)
		}
	}
	if status == AdmissionKicked && h.ejector != nil && session.RoomCode != nil {
		h.ejector.EjectByPID(*session.RoomCode, profileID)
	}
	if status == AdmissionKicked {
		h.revokeDocuments(session)
	}
	httputil.WriteJSON(w, http.StatusOK, participant)
}
