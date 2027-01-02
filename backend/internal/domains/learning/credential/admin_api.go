package credential

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

type AdminCredentialStore interface {
	AdminListCredentials(ctx context.Context, filter AdminCredentialFilter) ([]AdminCredential, int, error)
	AdminRevokeCredential(
		ctx context.Context,
		id, reason string,
		actor *identitykit.Profile,
		meta audit.RequestMeta,
	) (*AdminCredential, error)
}

func (h *Handler) fullAdmin(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	if h == nil || h.auth == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "auth unavailable")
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
	// The credential trust panel reads and rewrites account security state, so
	// it follows the Users module's write grant rather than a bare role name.
	if !p.CanManageUserCredentials() {
		httputil.WriteErr(w, http.StatusForbidden, "user management access required")
		return nil, false
	}
	return p, true
}

func (h *Handler) adminCredentialStore(w http.ResponseWriter) (AdminCredentialStore, bool) {
	store, ok := h.repo.(AdminCredentialStore)
	if !ok {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "credential trust operations unavailable")
		return nil, false
	}
	return store, true
}

type adminListCredentialsResponse struct {
	Rows  []AdminCredential `json:"rows"`
	Total int               `json:"total"`
}

func (h *Handler) handleAdminListCredentials(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.fullAdmin(w, r); !ok {
		return
	}
	store, ok := h.adminCredentialStore(w)
	if !ok {
		return
	}
	start, end := credentialAdminPagination(r)
	status := strings.TrimSpace(r.URL.Query().Get("status"))
	if status != "" && status != StatusIssued && status != StatusRevoked {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid status")
		return
	}
	profileID := strings.TrimSpace(r.URL.Query().Get("profile_id"))
	if profileID != "" {
		if _, err := database.ParseUUID(profileID); err != nil {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid profile_id")
			return
		}
	}
	query := strings.TrimSpace(r.URL.Query().Get("q"))
	if len(query) > 200 || !utf8.ValidString(query) || strings.ContainsRune(query, 0) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid search query")
		return
	}
	rows, total, err := store.AdminListCredentials(r.Context(), AdminCredentialFilter{
		Query: query, Status: status, ProfileID: profileID, Offset: start, Limit: end - start,
	})
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "credential search failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Total-Count", strconv.Itoa(total))
	httputil.WriteJSON(w, http.StatusOK, adminListCredentialsResponse{Rows: rows, Total: total})
}

func (h *Handler) handleAdminRevokeCredential(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.fullAdmin(w, r)
	if !ok {
		return
	}
	store, ok := h.adminCredentialStore(w)
	if !ok {
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	if _, err := database.ParseUUID(id); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
		return
	}
	var body struct {
		Reason string `json:"reason"`
	}
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8<<10))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	if err := decoder.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	reason := strings.TrimSpace(body.Reason)
	if reason == "" || utf8.RuneCountInString(reason) > maxRevokeReasonLen || !utf8.ValidString(reason) || strings.ContainsRune(reason, 0) {
		httputil.WriteErr(w, http.StatusBadRequest, "reason is required and must be 500 characters or fewer")
		return
	}
	row, err := store.AdminRevokeCredential(r.Context(), id, reason, actor, audit.RequestMetaFromRequest(r))
	switch {
	case errors.Is(err, ErrAdminCredentialNotFound):
		httputil.WriteErr(w, http.StatusNotFound, "not found")
	case errors.Is(err, ErrAdminCredentialNotRevocable):
		httputil.WriteErr(w, http.StatusConflict, "credential is already revoked")
	case err != nil:
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "credential revocation failed")
	default:
		if h.events != nil && row != nil {
			_ = domainevents.PublishDurable(r.Context(), h.events, domainevents.CredentialIssued, row.ProfileID, domainevents.CredentialIssuedPayload{
				CredentialID: row.ID,
				SubjectKind:  row.SubjectKind,
				SubjectID:    row.SubjectID,
				PublicSlug:   row.PublicSlug,
				Revoked:      true,
			})
		}
		w.Header().Set("Cache-Control", "no-store")
		httputil.WriteJSON(w, http.StatusOK, row)
	}
}

func credentialAdminPagination(r *http.Request) (int, int) {
	start, end := 0, 50
	if n, err := strconv.Atoi(r.URL.Query().Get("_start")); err == nil && n >= 0 {
		start = n
	}
	if n, err := strconv.Atoi(r.URL.Query().Get("_end")); err == nil && n > start {
		end = n
	}
	if end <= start {
		end = start + 50
	}
	if end-start > 200 {
		end = start + 200
	}
	return start, end
}
