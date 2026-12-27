package youtubestudio

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"strings"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	maxMemberScriptBytes = 1 << 20
	maxMemberScripts     = 1000
	// maxMemberStudioListBytes bounds one list response. The count caps alone
	// allowed 1000 × 1 MiB scripts (500 × 1 MiB articles) in one GET, held in
	// memory twice over while encoding: a few parallel lists from one paid
	// account could exhaust the API process.
	maxMemberStudioListBytes = 32 << 20
)

var (
	memberScriptID          = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,80}$`)
	errMemberScriptConflict = errors.New("script changed in another session")
	// errMemberScriptLimit is a create refused by the per-owner cap. It used to
	// read as errMemberScriptConflict, so the studio reloaded forever instead of
	// saying the account was full.
	errMemberScriptLimit = errors.New("script limit reached")
)

type memberYouTubeRecord struct {
	Script   json.RawMessage `json:"script"`
	Revision int64           `json:"revision"`
}

type memberYouTubeStorage interface {
	List(context.Context, string) ([]memberYouTubeRecord, error)
	Put(context.Context, string, string, json.RawMessage, int64) (int64, error)
	Delete(context.Context, string, string, int64) error
}

// memberStudioActor admits a member whose plan includes Video Creatives.
func (h *Handler) memberStudioActor(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	p, ok := h.memberStudioOwner(w, r)
	if !ok {
		return nil, false
	}
	code, msg := entitlementkit.Require(r.Context(), h.engine, entitlementkit.ResolveOptions{
		ProfileID: p.ID, PlanID: p.PlanID, SubscriptionStatus: p.SubscriptionStatus,
		CurrentPeriodEnd: p.CurrentPeriodEnd, IsAdmin: p.HasStaffEntitlements(),
	}, entitlementkit.FlagVideoCreatives)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return nil, false
	}
	return p, true
}

// memberStudioDocumentActor lets a downgraded member read and delete what they
// already saved; only writing needs the plan.
func (h *Handler) memberStudioDocumentActor(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	if r.Method == http.MethodGet || r.Method == http.MethodDelete {
		return h.memberStudioOwner(w, r)
	}
	return h.memberStudioActor(w, r)
}

func (h *Handler) memberStudioOwner(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Robots-Tag", "noindex, nofollow, noarchive")
	w.Header().Add("Vary", "Cookie")
	if h.auth == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return nil, false
	}
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return nil, false
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return nil, false
	}
	if accountID := r.Header.Get("X-LinearBits-Studio-Account"); accountID != "" && accountID != p.ID {
		httputil.WriteErr(w, http.StatusConflict, "studio account changed; reload this page")
		return nil, false
	}
	if auth, ok := h.auth.(interface{ IsImpersonating(context.Context) bool }); ok && auth.IsImpersonating(r.Context()) {
		httputil.WriteErr(w, http.StatusForbidden, "studio is unavailable during impersonation")
		return nil, false
	}
	return p, true
}

func (h *Handler) memberStudioStorage(_ http.ResponseWriter) memberYouTubeStorage {
	if h.memberYouTubeStore != nil {
		return h.memberYouTubeStore
	}
	return memberYouTubeDB{db: h.db}
}

func validMemberScript(id string, raw json.RawMessage) bool {
	if !memberScriptID.MatchString(id) || len(raw) == 0 || len(raw) > maxMemberScriptBytes {
		return false
	}
	var script struct {
		ID              string `json:"id"`
		Title           string `json:"title"`
		ActiveVersionID string `json:"activeVersionId"`
		Versions        []struct {
			ID         string `json:"id"`
			Transcript string `json:"transcript"`
		} `json:"versions"`
	}
	if json.Unmarshal(raw, &script) != nil || script.ID != id || strings.TrimSpace(script.Title) == "" ||
		utf8.RuneCountInString(script.Title) > 200 || len(script.Versions) == 0 || len(script.Versions) > 60 {
		return false
	}
	for _, version := range script.Versions {
		if version.ID == script.ActiveVersionID && len(version.Transcript) <= 250_000 {
			return true
		}
	}
	return false
}

func (h *Handler) handleMemberYouTubeScripts(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.memberStudioDocumentActor(w, r)
	if !ok {
		return
	}
	store := h.memberStudioStorage(w)
	if store == nil {
		return
	}
	items, err := store.List(r.Context(), actor.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "studio scripts unavailable")
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(items)
}

func (h *Handler) handleMemberYouTubeScript(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.memberStudioDocumentActor(w, r)
	if !ok {
		return
	}
	store := h.memberStudioStorage(w)
	if store == nil {
		return
	}
	id := r.PathValue("id")
	if !memberScriptID.MatchString(id) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid script id")
		return
	}
	var input memberYouTubeRecord
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxMemberScriptBytes+4096))
	if err != nil {
		writeStudioDecodeError(w, err, "invalid script payload")
		return
	}
	if json.Unmarshal(body, &input) != nil || input.Revision < 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid script payload")
		return
	}
	if r.Method == http.MethodPut {
		if len(input.Script) > maxMemberScriptBytes {
			httputil.WriteErr(w, http.StatusRequestEntityTooLarge, studioTooLargeMessage)
			return
		}
		if !validMemberScript(id, input.Script) {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid script")
			return
		}
		next, err := store.Put(r.Context(), actor.ID, id, input.Script, input.Revision)
		if errors.Is(err, errMemberScriptConflict) {
			httputil.WriteErr(w, http.StatusConflict, "script changed in another session")
			return
		}
		if errors.Is(err, errMemberScriptLimit) {
			httputil.WriteErr(w, http.StatusUnprocessableEntity,
				fmt.Sprintf("script limit reached: an account keeps at most %d scripts; delete one to add another", maxMemberScripts))
			return
		}
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "script could not be saved")
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(memberYouTubeRecord{Script: input.Script, Revision: next})
		return
	}
	if len(input.Script) != 0 || input.Revision < 1 {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid delete request")
		return
	}
	err = store.Delete(r.Context(), actor.ID, id, input.Revision)
	if errors.Is(err, errMemberScriptConflict) {
		httputil.WriteErr(w, http.StatusConflict, "script changed in another session")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "script could not be deleted")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) registerMemberYouTubeStudioRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/studio/youtube/scripts", h.handleMemberYouTubeScripts)
	mux.HandleFunc("PUT /api/studio/youtube/scripts/{id}", h.handleMemberYouTubeScript)
	mux.HandleFunc("DELETE /api/studio/youtube/scripts/{id}", h.handleMemberYouTubeScript)
	mux.HandleFunc("GET /api/studio/youtube/ai/status", h.handleYouTubeStudioAIStatus)
	mux.HandleFunc("POST /api/studio/youtube/ai/config", h.handleYouTubeStudioAIConfig)
	mux.HandleFunc("POST /api/studio/youtube/ai/generate", h.handleYouTubeStudioAIGenerate)
}
