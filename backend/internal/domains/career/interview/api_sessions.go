package interview

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// guestTokenFromPath reads the {token} path value. A value carrying NUL or
// invalid UTF-8 can never match a stored token, and Postgres refuses it as a
// text parameter, so querying it answered a public link probe with a 500.
func guestTokenFromPath(r *http.Request) (string, bool) {
	token := r.PathValue("token")
	return token, token != "" && utf8.ValidString(token) && !strings.ContainsRune(token, 0)
}

func normalizeBoardPurpose(purpose string) (string, bool) {
	switch purpose {
	case "", "interview":
		return "interview", true
	case "study":
		return "study", true
	default:
		return "", false
	}
}

func (h *Handler) handleListInterviews(w http.ResponseWriter, r *http.Request) {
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
	// ?limit=&offset= returns a page envelope; a bare GET keeps the legacy array
	// response for older clients. Either way the window is resolved in SQL —
	// slicing a fixed 200-row fetch in memory made every page past row 200 empty
	// and reported a total that was really just "how many rows we happened to
	// load".
	paged := strings.TrimSpace(r.URL.Query().Get("limit")) != ""
	limit, offset := interviewPageWindow(r)
	if !paged {
		// The legacy array response always returned up to 200 rows; keep that.
		limit = interviewPageMax
	}
	// ?archived=1 lists the boards the owner archived; the default is the
	// working list, which leaves them out.
	archived := queryFlag(r, "archived")
	list, total, err := h.repo.ListInterviewSessions(ctx, p.ID, archived, limit, offset)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if paged {
		body := map[string]any{
			"items":  list,
			"total":  total,
			"limit":  limit,
			"offset": offset,
		}
		// The hub's allowance badge counts every open board, not the rows in
		// this window. A count failure still returns the page.
		if active, activeErr := h.activeBoardCount(ctx, p); activeErr != nil {
			slog.WarnContext(r.Context(), "interview active board count", "error", activeErr)
		} else {
			body["activeCount"] = active
		}
		if archived {
			body["archivedCount"] = total
		} else if counter, ok := h.repo.(archivedBoardCounter); ok {
			if n, countErr := counter.CountArchivedInterviewSessions(ctx, p.ID); countErr != nil {
				slog.WarnContext(r.Context(), "interview archived board count", "error", countErr)
			} else {
				body["archivedCount"] = n
			}
		}
		httputil.WriteJSON(w, http.StatusOK, body)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, list)
}

// archivedBoardCounter is the Archived view's badge count, read without loading
// the archived rows.
type archivedBoardCounter interface {
	CountArchivedInterviewSessions(ctx context.Context, ownerProfileID string) (int, error)
}

func queryFlag(r *http.Request, name string) bool {
	switch strings.ToLower(strings.TrimSpace(r.URL.Query().Get(name))) {
	case "1", "true", "yes":
		return true
	}
	return false
}

const (
	interviewPageDefault = 50
	interviewPageMax     = 200
	interviewOffsetMax   = 1 << 30
)

func interviewPageWindow(r *http.Request) (limit, offset int) {
	limit = interviewPageDefault
	if n, err := strconv.Atoi(strings.TrimSpace(r.URL.Query().Get("limit"))); err == nil && n > 0 {
		limit = n
	}
	if limit > interviewPageMax {
		limit = interviewPageMax
	}
	if n, err := strconv.Atoi(strings.TrimSpace(r.URL.Query().Get("offset"))); err == nil && n > 0 {
		offset = n
	}
	// The repository hands the offset to Postgres as int32; past that it wrapped
	// negative and the list answered 500.
	if offset > interviewOffsetMax {
		offset = interviewOffsetMax
	}
	return limit, offset
}

func (h *Handler) handleCreateInterview(w http.ResponseWriter, r *http.Request) {
	if !h.requireInterviewEnabled(w, r) {
		return
	}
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
	var body struct {
		Title   string `json:"title"`
		Purpose string `json:"purpose"`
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
	purpose, valid := normalizeBoardPurpose(body.Purpose)
	if !valid {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid purpose")
		return
	}
	limit, allowance, ok := h.allowAnotherBoard(w, r, p, false)
	if !ok {
		return
	}
	session, err := h.createBoard(ctx, p, sanitizeInterviewTitle(body.Title), purpose, limit)
	if errors.Is(err, ErrBoardLimitReached) {
		h.writeLimitReached(w, allowance)
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "create failed")
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	httputil.WriteJSON(w, http.StatusOK, session)
}

// allowAnotherBoard checks whether this host can open a live board. The write
// checks again under the owner's lock. alreadyOpen avoids counting an active
// board against itself if its reopen request is retried.
func (h *Handler) allowAnotherBoard(w http.ResponseWriter, r *http.Request, p *identitykit.Profile, alreadyOpen bool) (limit int, allowance entitlementkit.Allowance, ok bool) {
	if h.engine == nil {
		return -1, allowance, true
	}
	ctx := r.Context()
	active, err := h.activeBoardCount(ctx, p)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return 0, allowance, false
	}
	if alreadyOpen && active > 0 {
		active--
	}
	allowance, allowed, known, err := h.engine.CountAllowance(ctx, boardResolveOptions(p),
		entitlementkit.MeterInterviewBoards, active)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "board allowance unavailable")
		return 0, allowance, false
	}
	if !known || allowance.Unlimited {
		return -1, allowance, true
	}
	if !allowed {
		httputil.WriteJSON(w, http.StatusPaymentRequired, entitlementkit.LimitReachedBody(h.engine, allowance, ""))
		return 0, allowance, false
	}
	return allowance.Limit, allowance, true
}

// boardSlotStore re-checks the interview_boards and board_guests caps inside
// the write, under a lock: the counts above alone let parallel requests each
// see room for one more.
type boardSlotStore interface {
	CreateInterviewSessionWithinLimit(ctx context.Context, ownerID, title, purpose string, limit int) (*InterviewSession, error)
	ReopenInterviewSessionWithinLimit(ctx context.Context, id, ownerID string, limit int) (*InterviewSession, bool, error)
	ApproveParticipantWithinLimit(ctx context.Context, sessionID, profileID string, limit int) (*InterviewParticipant, bool, error)
}

var _ boardSlotStore = (*Repository)(nil)

// limitReachedError carries a locked write's refusal back through
// runOwnerAction as the shared usage-limit 402.
type limitReachedError struct{ allowance entitlementkit.Allowance }

func (limitReachedError) Error() string { return "usage limit reached" }

func (h *Handler) createBoard(ctx context.Context, p *identitykit.Profile, title, purpose string, limit int) (*InterviewSession, error) {
	if capped, ok := h.repo.(boardSlotStore); ok && limit >= 0 {
		return capped.CreateInterviewSessionWithinLimit(ctx, p.ID, title, purpose, limit)
	}
	return h.repo.CreateInterviewSession(ctx, p.ID, title, purpose)
}

func (h *Handler) writeLimitReached(w http.ResponseWriter, allowance entitlementkit.Allowance) {
	allowance.Remaining = 0
	httputil.WriteJSON(w, http.StatusPaymentRequired, entitlementkit.LimitReachedBody(h.engine, allowance, ""))
}

// activeBoardCount is what the interview_boards standing limit counts: the
// owner's boards that are still open. Ending a board frees its slot. Boards
// beyond a downgraded allowance remain readable and editable.
func (h *Handler) activeBoardCount(ctx context.Context, p *identitykit.Profile) (int, error) {
	// Counting in SQL: reading every summary (brief JSON included) of every board
	// the owner ever made, ended ones too, cost three queries per create.
	if counter, ok := h.repo.(activeBoardCounter); ok {
		return counter.CountActiveInterviewBoards(ctx, p.ID)
	}
	// Archived boards still hold their slot until they are ended, so both sides
	// of the list are counted.
	var sessions []InterviewSummary
	for _, archived := range []bool{false, true} {
		_, total, err := h.repo.ListInterviewSessions(ctx, p.ID, archived, 0, 0)
		if err != nil {
			return 0, err
		}
		if total == 0 {
			continue
		}
		page, _, err := h.repo.ListInterviewSessions(ctx, p.ID, archived, total, 0)
		if err != nil {
			return 0, err
		}
		sessions = append(sessions, page...)
	}
	active := 0
	for _, session := range sessions {
		if session.Status == "ended" {
			continue
		}
		active++
	}
	return active, nil
}

type activeBoardCounter interface {
	CountActiveInterviewBoards(ctx context.Context, ownerProfileID string) (int, error)
}

func boardResolveOptions(p *identitykit.Profile) entitlementkit.ResolveOptions {
	return entitlementkit.ResolveOptions{
		ProfileID: p.ID, PlanID: p.PlanID, SubscriptionStatus: p.SubscriptionStatus,
		CurrentPeriodEnd: p.CurrentPeriodEnd, IsAdmin: p.HasStaffEntitlements(),
	}
}

func (h *Handler) handleGetInterviewByToken(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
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
	// Disabled / ended / missing links are indistinguishable to guests.
	if session == nil || !session.GuestLinkEnabled || session.Status != "active" {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	// The gate only needs enough to render "join this interview". The board
	// itself (up to 2 MiB) is deliberately withheld: it carries the host's
	// prepared questions and annotations, and a guest link travels through
	// referrers, chat previews and link scanners. Guests receive it over the
	// collab document instead, once the token is checked there.
	//
	// roomCode is returned, even though it grants room access, because the
	// invite URL already carries both it and this token — withholding it would
	// protect nothing while breaking guests whose link predates a room
	// rotation, since the server is their only way to learn the current code.
	httputil.WriteJSON(w, http.StatusOK, guestInterviewResponse{
		ID:           session.ID,
		Title:        session.Title,
		Purpose:      session.Purpose,
		Status:       session.Status,
		CanvasLocked: session.CanvasLocked,
		RoomCode:     session.RoomCode,
	})
}

func (h *Handler) handleGetInterview(w http.ResponseWriter, r *http.Request) {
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
	id := r.PathValue("id")
	session, err := h.repo.GetInterviewSession(ctx, id)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if session == nil || session.OwnerProfileID == nil || *session.OwnerProfileID != p.ID {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	// View-as reads the board, not the invite: the guest token is a bearer
	// capability that would seat the admin in the member's live room from
	// another browser, outside the read-only session.
	if viewer, ok := h.auth.(interface{ IsImpersonating(context.Context) bool }); ok && viewer.IsImpersonating(ctx) {
		redacted := *session
		redacted.GuestToken = ""
		session = &redacted
	}
	w.Header().Set("Cache-Control", "private, no-store")
	httputil.WriteJSON(w, http.StatusOK, session)
}

// handleArchiveInterview hides an owned board from the working list. It is not
// an end: a live room stays live, status (which the board quota counts) is left
// alone, and the board stays readable and restorable from the Archived view.
func (h *Handler) handleArchiveInterview(w http.ResponseWriter, r *http.Request) {
	h.setInterviewArchived(w, r, true)
}

// handleRestoreInterview brings an archived board back to the working list.
func (h *Handler) handleRestoreInterview(w http.ResponseWriter, r *http.Request) {
	h.setInterviewArchived(w, r, false)
}

func (h *Handler) setInterviewArchived(w http.ResponseWriter, r *http.Request, archived bool) {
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
	id := r.PathValue("id")
	archivedAt, found, err := h.repo.UpdateInterviewSessionArchived(ctx, id, p.ID, archived)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "update failed")
		return
	}
	if !found {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, interviewArchivedResponse{
		ID:         id,
		Archived:   archivedAt != nil,
		ArchivedAt: archivedAt,
	})
}

// handleDeleteInterview removes a draft (never bound to a room) or an ended
// session. A live room must be ended first: deleting it from under its guests
// would drop the hub seats without the end envelope. Not gated by the release
// flag — removing the owner's own state is cleanup, not creation.
func (h *Handler) handleDeleteInterview(w http.ResponseWriter, r *http.Request) {
	_, session, ok := h.ownerSession(w, r)
	if !ok {
		return
	}
	if session.Status == "active" && session.RoomCode != nil && strings.TrimSpace(*session.RoomCode) != "" {
		httputil.WriteErr(w, http.StatusConflict, "end the session before deleting it")
		return
	}
	found, err := h.repo.DeleteInterviewSession(r.Context(), session.ID, *session.OwnerProfileID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "delete failed")
		return
	}
	if !found {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if evictor, ok := h.docs.(interface{ EvictDocument(doc string) }); ok {
		evictor.EvictDocument("interview:" + session.ID)
	}
	httputil.WriteJSON(w, http.StatusOK, interviewDeletedResponse{ID: session.ID, Deleted: true})
}
