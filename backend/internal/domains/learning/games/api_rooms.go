package games

import (
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"net/http"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

func publicRoomView(row map[string]any) map[string]any {
	if row == nil {
		return nil
	}
	out := make(map[string]any, len(row))
	for k, v := range row {
		if k == "host_profile_id" || k == "hostProfileId" {
			continue
		}
		out[k] = v
	}
	return out
}

func (h *Handler) handleRoomsPublic(w http.ResponseWriter, r *http.Request) {
	list, err := h.repo.ListPublicRooms(r.Context(), 20)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	public := make([]map[string]any, 0, len(list))
	for _, row := range list {
		public = append(public, publicRoomView(row))
	}
	httputil.WriteJSON(w, http.StatusOK, public)
}

func (h *Handler) handleRoomTouch(w http.ResponseWriter, r *http.Request) {
	p, status, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if status != 0 {
		httputil.WriteErr(w, status, msg)
		return
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return
	}
	code := r.PathValue("code")
	if !storableText(code) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	row, err := h.repo.GetRoom(r.Context(), code)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if row == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	hostID, _ := row["host_profile_id"].(string)
	if hostID == "" || hostID != p.ID {
		httputil.WriteErr(w, http.StatusForbidden, "forbidden")
		return
	}
	if err := h.repo.TouchRoom(r.Context(), code); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "touch failed")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) handleGetRoom(w http.ResponseWriter, r *http.Request) {
	code := r.PathValue("code")
	if !storableText(code) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	row, err := h.repo.GetRoom(r.Context(), code)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if row == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if h.auth != nil {
		p, status, _ := h.auth.ProfileFromRequest(r.Context(), r)
		if status == 0 && p != nil && !p.IsAnonymous {
			hostID, _ := row["host_profile_id"].(string)
			if hostID != "" && hostID == p.ID {
				httputil.WriteJSON(w, http.StatusOK, row)
				return
			}
		}
	}
	httputil.WriteJSON(w, http.StatusOK, publicRoomView(row))
}

// handleUpsertRoom persists arcade room metadata. Requires a non-anonymous
// signed-in profile; host_profile_id is forced to the session (client spoof
// ignored). Updates are host-only — strangers cannot overwrite another lobby.
func (h *Handler) handleUpsertRoom(w http.ResponseWriter, r *http.Request) {
	p, status, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if status != 0 {
		httputil.WriteErr(w, status, msg)
		return
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return
	}
	code := r.PathValue("code")
	if !storableText(code) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid room code")
		return
	}
	if len(code) > maxRoomCodeLen {
		httputil.WriteErr(w, http.StatusBadRequest, fmt.Sprintf("room code must be %d characters or fewer", maxRoomCodeLen))
		return
	}
	existing, err := h.repo.GetRoom(r.Context(), code)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if existing != nil {
		hostID, _ := existing["host_profile_id"].(string)
		if hostID != "" && hostID != p.ID {
			httputil.WriteErr(w, http.StatusForbidden, "forbidden")
			return
		}
	}
	var body map[string]any
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	if body == nil {
		body = map[string]any{}
	}
	if problem := roomFieldProblem(body); problem != "" {
		httputil.WriteErr(w, http.StatusBadRequest, problem)
		return
	}
	body["code"] = code
	// Never trust client-supplied host attribution.
	body["host_profile_id"] = p.ID
	delete(body, "hostProfileId")
	row, err := h.repo.UpsertRoom(r.Context(), body)
	if errors.Is(err, ErrRoomNotHost) {
		httputil.WriteErr(w, http.StatusForbidden, "forbidden")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "upsert failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, row)
}

// roomFieldProblem names the first free-text field of a room body that is over
// its bound, or "" when they all fit. The public lobby serves these fields to
// every visitor, so the bound is enforced where they enter.
func roomFieldProblem(body map[string]any) string {
	if title, ok := body["title"].(string); ok && utf8.RuneCountInString(title) > maxRoomTitleRunes {
		return fmt.Sprintf("title must be %d characters or fewer", maxRoomTitleRunes)
	}
	for _, field := range []string{"title", "game_id", "mode"} {
		if text, ok := body[field].(string); ok && !storableText(text) {
			return field + " contains characters that cannot be stored"
		}
	}
	if gameID, ok := body["game_id"].(string); ok && len(gameID) > maxGameIDLen {
		return fmt.Sprintf("game_id must be %d characters or fewer", maxGameIDLen)
	}
	// learn.rooms check constraints; a value outside them used to reach the
	// insert and come back as a 500. Absent/zero values take the defaults.
	if mode, ok := body["mode"].(string); ok && mode != "" && !validMatchMode(mode) {
		return "mode must be duel, ffa or tournament"
	}
	if capacity, ok := body["capacity"].(float64); ok && capacity != 0 &&
		(math.Trunc(capacity) != capacity || capacity < minRoomCapacity || capacity > maxMatchParticipants) {
		return fmt.Sprintf("capacity must be between %d and %d", minRoomCapacity, maxMatchParticipants)
	}
	return ""
}
