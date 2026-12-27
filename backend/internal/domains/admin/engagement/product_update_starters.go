package engagement

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const starterAppURLToken = "{{APP_URL}}"

var productUpdateStarterIDPattern = regexp.MustCompile(`^[a-z0-9][a-z0-9_-]{0,79}$`)

type productUpdateStarter struct {
	ID           string    `json:"id"`
	Label        string    `json:"label"`
	Badge        string    `json:"badge"`
	Subject      string    `json:"subject"`
	Body         string    `json:"body"`
	BodyTemplate string    `json:"bodyTemplate"`
	SortOrder    int       `json:"sortOrder"`
	UpdatedAt    time.Time `json:"updatedAt,omitzero"`
}

type productUpdateStarterInput struct {
	Label        string `json:"label"`
	Badge        string `json:"badge"`
	Subject      string `json:"subject"`
	BodyTemplate string `json:"bodyTemplate"`
	SortOrder    *int   `json:"sortOrder"`
}

type productUpdateStartersResponse struct {
	AppURL   string                 `json:"appUrl"`
	Starters []productUpdateStarter `json:"starters"`
}

func (h *Handler) registerProductUpdateStarterRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/engagement/product-updates/starters", h.handleListProductUpdateStarters)
	mux.HandleFunc("PUT /api/admin/engagement/product-updates/starters/{id}", h.handleUpsertProductUpdateStarter)
	mux.HandleFunc("DELETE /api/admin/engagement/product-updates/starters/{id}", h.handleDeleteProductUpdateStarter)
}

func configuredStarterAppURL() string {
	return strings.TrimRight(strings.TrimSpace(config.LoadOrigins().AppURL), "/")
}

func resolveStarterBody(template, appURL string) string {
	if appURL == "" {
		return template
	}
	return strings.ReplaceAll(template, starterAppURLToken, appURL)
}

// validProductUpdateStarter trims the input and says what is wrong with it, or
// "" when it can be saved.
func validProductUpdateStarter(id string, in productUpdateStarterInput) (productUpdateStarterInput, string) {
	if !productUpdateStarterIDPattern.MatchString(id) {
		return in, "starter id must be lowercase letters, digits, - or _ (at most 80)"
	}
	in.Label = strings.TrimSpace(in.Label)
	in.Badge = strings.TrimSpace(in.Badge)
	in.Subject = strings.TrimSpace(in.Subject)
	in.BodyTemplate = strings.TrimSpace(in.BodyTemplate)
	if utf8.RuneCountInString(in.Label) == 0 || utf8.RuneCountInString(in.Label) > 80 {
		return in, "label must be 1 to 80 characters"
	}
	if utf8.RuneCountInString(in.Badge) == 0 || utf8.RuneCountInString(in.Badge) > 40 {
		return in, "badge must be 1 to 40 characters"
	}
	if utf8.RuneCountInString(in.Subject) == 0 || utf8.RuneCountInString(in.Subject) > 240 || strings.ContainsAny(in.Subject, "\r\n") {
		return in, "subject must be one line of 1 to 240 characters"
	}
	if utf8.RuneCountInString(in.BodyTemplate) < 10 || utf8.RuneCountInString(in.BodyTemplate) > 8000 {
		return in, "body must be 10 to 8000 characters"
	}
	if in.SortOrder != nil && (*in.SortOrder < 0 || *in.SortOrder > 10_000) {
		return in, "sort order must be 0 to 10000"
	}
	return in, ""
}

func (h *Handler) handleListProductUpdateStarters(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).IsPlatformOwner); !ok {
		return
	}
	if !h.productUpdateStarters.available() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "campaign starters unavailable")
		return
	}
	appURL := configuredStarterAppURL()
	starters, err := h.productUpdateStarters.list(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "campaign starters unavailable")
		return
	}
	for i := range starters {
		starters[i].Body = resolveStarterBody(starters[i].BodyTemplate, appURL)
	}
	out := productUpdateStartersResponse{AppURL: appURL, Starters: starters}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (h *Handler) handleUpsertProductUpdateStarter(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).IsPlatformOwner)
	if !ok {
		return
	}
	if !sameOriginEngagement(r) {
		httputil.WriteErr(w, http.StatusForbidden, "same-origin request required")
		return
	}
	if !h.productUpdateStarters.available() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "campaign starters unavailable")
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	var in productUpdateStarterInput
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 64<<10))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&in); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid starter template")
		return
	}
	if err := decoder.Decode(new(any)); err != io.EOF {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid starter template")
		return
	}
	in, fault := validProductUpdateStarter(id, in)
	if fault != "" {
		httputil.WriteErr(w, http.StatusBadRequest, fault)
		return
	}
	sortOrder := 100
	if in.SortOrder != nil {
		sortOrder = *in.SortOrder
	}
	stored, err := h.productUpdateStarters.upsert(r.Context(), actor, audit.RequestMetaFromRequest(r), id, in, sortOrder)
	if err != nil {
		writeProductUpdateStarterError(w, err)
		return
	}
	stored.Body = resolveStarterBody(stored.BodyTemplate, configuredStarterAppURL())
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, stored)
}

func (h *Handler) handleDeleteProductUpdateStarter(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).IsPlatformOwner)
	if !ok {
		return
	}
	if !sameOriginEngagement(r) {
		httputil.WriteErr(w, http.StatusForbidden, "same-origin request required")
		return
	}
	if !h.productUpdateStarters.available() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "campaign starters unavailable")
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	if !productUpdateStarterIDPattern.MatchString(id) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid starter id")
		return
	}
	deleted, err := h.productUpdateStarters.delete(r.Context(), actor, audit.RequestMetaFromRequest(r), id)
	if err != nil {
		writeProductUpdateStarterError(w, err)
		return
	}
	if !deleted {
		httputil.WriteErr(w, http.StatusNotFound, "starter not found")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]bool{"deleted": true})
}

func writeProductUpdateStarterError(w http.ResponseWriter, err error) {
	if errors.Is(err, errProductUpdateStarterAudit) {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "starter audit failed")
		return
	}
	httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "campaign starters unavailable")
}
