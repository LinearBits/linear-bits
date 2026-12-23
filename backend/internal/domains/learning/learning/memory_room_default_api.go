package learning

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/pgtext"
)

var errMemoryRoomDefaultUnpublished = errors.New("cannot make an unpublished room the platform default")

type memoryRoomDefaultRequest struct {
	ExpectedVersion int64  `json:"expectedVersion"`
	Reason          string `json:"reason"`
}

type memoryRoomDefaultStore interface {
	SaveDefaultMemoryRoom(context.Context, string, string, int64, memoryRoomAuditContext) ([]memoryRoomOverrideRow, error)
}

func (h *Handler) handleSetDefaultMemoryRoom(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.memoryRoomAdmin(w, r)
	if !ok {
		return
	}
	if !actor.IsAdminTier() {
		httputil.WriteErr(w, http.StatusForbidden, "forbidden")
		return
	}
	itemID := strings.TrimSpace(r.PathValue("itemId"))
	roomID := strings.TrimSpace(r.PathValue("roomId"))
	if !validMemoryRoomItemID(itemID) || !memoryRoomIDPattern.MatchString(roomID) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid memory room identifier")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxMemoryRoomAdminBody)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	var body memoryRoomDefaultRequest
	if err := decoder.Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid memory room default payload")
		return
	}
	if err := decoder.Decode(&struct{}{}); err != io.EOF {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid memory room default payload")
		return
	}
	body.Reason = strings.TrimSpace(pgtext.Text(body.Reason))
	if body.ExpectedVersion < 0 || utf8.RuneCountInString(body.Reason) < 3 || utf8.RuneCountInString(body.Reason) > 500 {
		httputil.WriteErr(w, http.StatusBadRequest, "reason must be 3-500 characters and expectedVersion must be >= 0")
		return
	}
	store, ok := storeOrUnavailable[memoryRoomDefaultStore](h, w, "memory room administration unavailable")
	if !ok {
		return
	}
	audit := memoryRoomAuditContextFor(actor, r)
	audit.Reason = body.Reason
	rows, err := store.SaveDefaultMemoryRoom(r.Context(), itemID, roomID, body.ExpectedVersion, audit)
	if errors.Is(err, errMemoryRoomOverrideConflict) || errors.Is(err, errMemoryRoomDefaultUnpublished) {
		httputil.WriteErr(w, http.StatusConflict, err.Error())
		return
	}
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "set memory room default failed")
		return
	}
	h.invalidatePublicMemoryRoomOverrideCache()
	out := make([]publicMemoryRoomOverride, 0, len(rows))
	for _, row := range rows {
		out = append(out, publicMemoryRoomOverrideFromRow(row))
	}
	w.Header().Set("Cache-Control", "private, no-store")
	httputil.WriteJSON(w, http.StatusOK, publicMemoryRoomOverridesResponse{Overrides: out})
}
