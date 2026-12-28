package interview

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// Advisory size bounds mirroring the interview-canvas reference.
const (
	maxInterviewCanvas         = 2 << 20   // 2 MiB
	maxInterviewJSON           = 256 << 10 // 256 KiB (brief / questions / rubric / timeline)
	maxInterviewNotes          = 100_000
	maxInterviewTitle          = 200
	maxInterviewRecommendation = 8 << 10 // 8 KiB
)

// Room codes address a shared relay channel, so a 2-character code was both
// guessable and near-certain to collide with another session.
var interviewRoomCodeRE = regexp.MustCompile(`^[A-Za-z0-9]{8,32}$`)

func sanitizeInterviewTitle(s string) string {
	// Strip control, C1, and bidi override/isolate chars because titles are
	// served to unauthenticated guests on GET /api/interviews/token/{token}.
	s = strings.Map(func(r rune) rune {
		if r == 0 || r < 0x20 || (r >= 0x7f && r <= 0x9f) ||
			(r >= 0x202a && r <= 0x202e) || (r >= 0x2066 && r <= 0x2069) {
			return -1
		}
		return r
	}, s)
	s = strings.TrimSpace(s)
	if s == "" {
		return "Untitled interview"
	}
	return clipRunes(s, maxInterviewTitle)
}

func stripNUL(s string) string { return strings.ReplaceAll(s, "\x00", "") }

// clipRunes cuts s to at most max characters, never mid-rune (Postgres rejects
// a text value that ends in half a multibyte character). Titles and display
// names are capped by character count on the client; clipping bytes cut a
// multibyte value shorter than the gate had promised.
func clipRunes(s string, max int) string {
	if utf8.RuneCountInString(s) <= max {
		return s
	}
	return string([]rune(s)[:max])
}

// mayBindRoomCode decides whether profileID may bind code to interview id.
// Binding turns the relay room into an interview room the caller owns, and
// AdmissionForRoom then shuts everyone else out, so the caller must hold the
// code: they host it live, /new minted it for them, or it is already this
// interview's code (an idempotent re-save). Without the issuance check a caller
// could bind a code that is not live yet and squat it before its owner opens
// it. Signed-in seats and issuers are keyed by the raw profile id.
//
// Deployments without a wired hub (DB-only, tests) keep the old rule: only a
// live room hosted by someone else is refused.
func (h *Handler) mayBindRoomCode(ctx context.Context, id, code, profileID string) (bool, error) {
	if hub, ok := h.ejector.(interface{ HubAttached() bool }); ok && !hub.HubAttached() {
		return true, nil
	}
	lookup, hasLookup := h.ejector.(RoomHostLookup)
	issuer, hasIssuer := h.ejector.(RoomCodeIssuer)
	if !hasLookup && !hasIssuer {
		return true, nil
	}
	heldByAnother := false
	if seatCheck, ok := h.ejector.(interface {
		SeatZeroOccupied(code string) (pid string, occupied, live bool)
	}); ok {
		host, occupied, live := seatCheck.SeatZeroOccupied(code)
		if live && host == profileID {
			return true, nil
		}
		// Any occupied seat 0 (including a pid-less anonymous guest) blocks bind.
		heldByAnother = live && (host != "" || occupied)
	} else if hasLookup {
		host, live := lookup.HostPID(code)
		if live && host == profileID {
			return true, nil
		}
		heldByAnother = live && host != ""
	}
	if !heldByAnother {
		if !hasIssuer {
			return true, nil
		}
		if to, ok := issuer.IssuedTo(code); ok && to == profileID {
			return true, nil
		}
	}
	// Last: the code this interview already holds. Read only on the refusal
	// path, so a normal bind costs no extra query.
	session, err := h.sessionAccess(ctx, id)
	if err != nil {
		return false, err
	}
	return session != nil && session.OwnerProfileID != nil && *session.OwnerProfileID == profileID &&
		session.RoomCode != nil && *session.RoomCode == code, nil
}

// interviewPatchDrainSafe reports whether a PATCH only finishes or closes what
// exists — debrief notes, rubric and recommendation, and/or guestLinkEnabled
// false — and so stays open while the interview flag drains. Any other field,
// or turning the guest link back on, needs the product on.
func interviewPatchDrainSafe(title, roomCode *string, canvasLocked, guestLinkEnabled *bool, raw ...json.RawMessage) bool {
	if title != nil || roomCode != nil || canvasLocked != nil {
		return false
	}
	if guestLinkEnabled != nil && *guestLinkEnabled {
		return false
	}
	for _, field := range raw {
		if field != nil {
			return false
		}
	}
	return true
}

// interviewChangedError is the 409 a versioned PATCH gets once the session has
// been saved elsewhere since the client's copy; the console matches on it to
// refetch and merge rather than retry the same stale write.
const interviewChangedError = "session changed since it was loaded"

func (h *Handler) handleUpdateInterview(w http.ResponseWriter, r *http.Request) {
	// The durable write path: canvas (up to 2 MiB), brief, questions, rubric and
	// timeline all land in the row from here. A switched-off product must stop
	// accepting new state, not just stop handing out new sessions — but the
	// release check waits for the body: a debrief save or turning the guest
	// link off stays open (see interviewPatchDrainSafe).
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
	minimal := r.URL.Query().Get("return") == "minimal"
	var body struct {
		Title            *string         `json:"title"`
		Brief            json.RawMessage `json:"brief"`
		Canvas           json.RawMessage `json:"canvas"`
		Questions        json.RawMessage `json:"questions"`
		Notes            *string         `json:"notes"`
		Rubric           json.RawMessage `json:"rubric"`
		Recommendation   *string         `json:"recommendation"`
		Timeline         json.RawMessage `json:"timeline"`
		Settings         json.RawMessage `json:"settings"`
		CanvasLocked     *bool           `json:"canvasLocked"`
		GuestLinkEnabled *bool           `json:"guestLinkEnabled"`
		RoomCode         *string         `json:"roomCode"`
		// The updatedAt this write was built on. A device or tab holding an
		// older copy is refused with 409 instead of overwriting newer notes,
		// rubric or board; omitted (older clients) the write lands as before.
		ExpectedUpdatedAt *string `json:"expectedUpdatedAt"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "request too large")
			return
		}
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	// A JSON null is "not sent": stored, it became a jsonb null where the list
	// and summary readers expect an object or array.
	for _, field := range []*json.RawMessage{&body.Brief, &body.Canvas, &body.Questions, &body.Rubric, &body.Timeline, &body.Settings} {
		if bytes.Equal(bytes.TrimSpace(*field), []byte("null")) {
			*field = nil
		}
	}
	drainSafe := interviewPatchDrainSafe(body.Title, body.RoomCode, body.CanvasLocked, body.GuestLinkEnabled,
		body.Brief, body.Canvas, body.Questions, body.Timeline, body.Settings)
	if !drainSafe && !h.requireInterviewEnabled(w, r) {
		return
	}
	var expectedUpdatedAt *time.Time
	if body.ExpectedUpdatedAt != nil && strings.TrimSpace(*body.ExpectedUpdatedAt) != "" {
		t, err := time.Parse(time.RFC3339Nano, strings.TrimSpace(*body.ExpectedUpdatedAt))
		if err != nil {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid expectedUpdatedAt")
			return
		}
		expectedUpdatedAt = &t
	}
	if len(body.Canvas) > maxInterviewCanvas {
		httputil.WriteErr(w, http.StatusBadRequest, "canvas too large")
		return
	}
	if len(body.Brief) > maxInterviewJSON || len(body.Questions) > maxInterviewJSON || len(body.Rubric) > maxInterviewJSON || len(body.Timeline) > maxInterviewJSON || len(body.Settings) > maxInterviewJSON {
		httputil.WriteErr(w, http.StatusBadRequest, "payload too large")
		return
	}
	// A NUL is refused by the text columns, which answered a 500 on every
	// autosave of the same notes; jsonb also refuses half an emoji.
	for _, text := range []*string{body.Notes, body.Recommendation} {
		if text != nil {
			*text = stripNUL(*text)
		}
	}
	for _, field := range []*json.RawMessage{&body.Brief, &body.Canvas, &body.Questions, &body.Rubric, &body.Timeline, &body.Settings} {
		if *field == nil {
			continue
		}
		safe, err := database.JSONBSafe(*field)
		if err != nil {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
			return
		}
		*field = safe
	}
	if body.Notes != nil && len(*body.Notes) > maxInterviewNotes {
		httputil.WriteErr(w, http.StatusBadRequest, "notes too large")
		return
	}
	if body.Recommendation != nil && len(*body.Recommendation) > maxInterviewRecommendation {
		httputil.WriteErr(w, http.StatusBadRequest, "recommendation too large")
		return
	}
	if body.RoomCode != nil {
		code := strings.TrimSpace(*body.RoomCode)
		if code == "" {
			body.RoomCode = &code
		} else if !interviewRoomCodeRE.MatchString(code) {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid roomCode")
			return
		} else {
			allowed, err := h.mayBindRoomCode(ctx, id, code, p.ID)
			if err != nil {
				httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "update failed")
				return
			}
			if !allowed {
				httputil.WriteErr(w, http.StatusConflict, "room code belongs to someone else")
				return
			}
			body.RoomCode = &code
		}
	}
	if body.Title != nil {
		t := sanitizeInterviewTitle(*body.Title)
		body.Title = &t
	}
	// The board is sealed with the session. Ending writes the final code
	// snapshot into canvas and then the host leaves; the leave flushed one
	// more whiteboard-only autosave that replaced the whole canvas and dropped
	// the snapshot. Notes, rubric and recommendation stay writable in debrief.
	if body.Canvas != nil {
		current, err := h.sessionAccess(ctx, id)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "update failed")
			return
		}
		if current != nil && current.OwnerProfileID != nil && *current.OwnerProfileID == p.ID &&
			current.Status == "ended" {
			httputil.WriteErr(w, http.StatusConflict, "session ended; the board is read-only")
			return
		}
	}
	patch := InterviewPatch{
		Title:            body.Title,
		Brief:            body.Brief,
		Canvas:           body.Canvas,
		Questions:        body.Questions,
		Notes:            body.Notes,
		Rubric:           body.Rubric,
		Recommendation:   body.Recommendation,
		Timeline:         body.Timeline,
		Settings:         body.Settings,
		CanvasLocked:     body.CanvasLocked,
		GuestLinkEnabled: body.GuestLinkEnabled,
		RoomCode:         body.RoomCode,

		ExpectedUpdatedAt: expectedUpdatedAt,
		// An autosave only needs to know the write landed; the follow-up
		// ejects and revokes read just the access columns.
		AccessOnly: minimal,
	}
	if patch.IsEmpty() {
		httputil.WriteErr(w, http.StatusBadRequest, "no fields to update")
		return
	}
	var previousRoomCode string
	if body.RoomCode != nil && *body.RoomCode == "" && (h.ejector != nil || h.docs != nil) {
		if prev, err := h.sessionAccess(ctx, id); err == nil && prev != nil &&
			prev.OwnerProfileID != nil && *prev.OwnerProfileID == p.ID && prev.RoomCode != nil {
			previousRoomCode = strings.TrimSpace(*prev.RoomCode)
		}
	}
	session, ok, err := h.repo.UpdateInterviewSession(ctx, id, p.ID, patch)
	if err != nil {
		// The partial unique index on room_code: an ended session keeps its code,
		// so a recycled one collides here rather than in the bind check above.
		// The client already handles 409 (it mints a fresh code); a 500 read as a
		// degraded backend and the host carried on without a durable room.
		if database.IsUniqueViolation(err) {
			httputil.WriteErr(w, http.StatusConflict, "room code belongs to another session")
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "update failed")
		return
	}
	if !ok {
		// A canvas write is refused in SQL once the session has ended; an end
		// that landed between the pre-check above and the update must still read
		// as the same 409, not as a vanished session. A versioned write misses
		// the same way when another tab or device saved first.
		if body.Canvas != nil || expectedUpdatedAt != nil {
			current, err := h.sessionAccess(ctx, id)
			if err == nil && current != nil && current.OwnerProfileID != nil &&
				*current.OwnerProfileID == p.ID {
				if body.Canvas != nil && current.Status == "ended" {
					httputil.WriteErr(w, http.StatusConflict, "session ended; the board is read-only")
					return
				}
				if expectedUpdatedAt != nil && !current.UpdatedAt.Equal(*expectedUpdatedAt) {
					httputil.WriteJSON(w, http.StatusConflict, interviewConflictResponse{
						Error:     interviewChangedError,
						UpdatedAt: current.UpdatedAt,
					})
					return
				}
			}
		}
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	newRoomCode := ""
	if session.RoomCode != nil {
		newRoomCode = strings.TrimSpace(*session.RoomCode)
	}
	if session.PreviousRoomCode != nil {
		previousRoomCode = strings.TrimSpace(*session.PreviousRoomCode)
	}
	if previousRoomCode != "" && !strings.EqualFold(previousRoomCode, newRoomCode) {
		prevSession := *session
		prevSession.RoomCode = &previousRoomCode
		h.ejectGuests(ctx, &prevSession, AdmissionApproved)
		if h.docs != nil {
			h.docs.RevokeDocument(previousRoomCode)
		}
	}
	// Turning the invite link off shuts the room to guests (AdmissionForRoom);
	// the ones already in it must go too, as they do from the collab document.
	if body.GuestLinkEnabled != nil && !*body.GuestLinkEnabled {
		h.ejectGuests(ctx, session, AdmissionApproved)
	}
	if body.CanvasLocked != nil ||
		(body.GuestLinkEnabled != nil && !*body.GuestLinkEnabled) || body.RoomCode != nil {
		h.revokeDocuments(session)
	}
	// Autosaves only need to know the write landed; echoing the whole row back
	// (canvas up to 2 MiB) on every save is pure waste. Opt-in via a query
	// param so older clients that read the echoed session keep working and no
	// CORS header allowlist change is needed.
	if minimal {
		ack := map[string]any{
			"id":        session.ID,
			"updatedAt": session.UpdatedAt,
		}
		// The version this write replaced: an unversioned writer (a board
		// autosave) adopts updatedAt only when this is the one it already knew.
		if session.PreviousUpdatedAt != nil {
			ack["previousUpdatedAt"] = session.PreviousUpdatedAt
		}
		httputil.WriteJSON(w, http.StatusOK, ack)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, session)
}
