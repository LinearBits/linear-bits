package games

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

func (h *Handler) handleGetFriends(w http.ResponseWriter, r *http.Request) {
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return
	}
	list, err := h.repo.ListFriends(r.Context(), p.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, list)
}

func (h *Handler) handleAddFriend(w http.ResponseWriter, r *http.Request) {
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return
	}
	var body struct {
		FriendProfileID string `json:"friend_profile_id"`
		Status          string `json:"status"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	fid, err := database.ParseUUID(strings.TrimSpace(body.FriendProfileID))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid friend id")
		return
	}
	// Canonical spelling: the parse also takes upper-case and unhyphenated ids,
	// which slipped past the store's self-request check and hit the table's
	// profile_id <> friend_profile_id constraint as a 500.
	friendID := database.PgUUIDString(fid)
	// Caller can only initiate a request; peer consent (accepted) is not
	// forgeable here — the addressee accepts through /accept.
	if err := h.repo.AddFriend(r.Context(), p.ID, friendID, "pending"); err != nil {
		if errors.Is(err, ErrInvalidFriendID) {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid friend id")
			return
		}
		if errors.Is(err, ErrFriendNotFound) {
			httputil.WriteErr(w, http.StatusNotFound, "not found")
			return
		}
		if errors.Is(err, ErrFriendRequestLimit) {
			httputil.WriteErr(w, http.StatusTooManyRequests, "too many friend requests today — try again tomorrow")
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "add failed")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) handleAcceptFriend(w http.ResponseWriter, r *http.Request) {
	h.decideFriendRequest(w, r, true)
}

func (h *Handler) handleDeclineFriend(w http.ResponseWriter, r *http.Request) {
	h.decideFriendRequest(w, r, false)
}

// decideFriendRequest settles a pending request addressed to the caller.
// Accepting also writes the reciprocal row (in the same transaction, inside
// AcceptFriend), so both sides see the friendship;
// declining removes the request outright (the status check constraint has no
// 'declined' value, and a kept row would just re-offer forever).
func (h *Handler) decideFriendRequest(w http.ResponseWriter, r *http.Request, accept bool) {
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return
	}
	requesterID := r.PathValue("requesterID")
	if requesterID == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "missing requester id")
		return
	}
	// A malformed id cannot name a pending request; without this check the
	// repository's UUID parse failed and surfaced as a 500.
	if _, err := database.ParseUUID(requesterID); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid requester id")
		return
	}
	settle := h.repo.DeclineFriend
	if accept {
		settle = h.repo.AcceptFriend
	}
	found, err := settle(r.Context(), p.ID, requesterID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "update failed")
		return
	}
	if !found {
		httputil.WriteErr(w, http.StatusNotFound, "no pending request")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
