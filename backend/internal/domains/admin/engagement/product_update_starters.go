package engagement

import (
	"encoding/json"
	"io"
	"net/http"
	"regexp"
	"strings"
	"time"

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

func validProductUpdateStarter(id string, in productUpdateStarterInput) (productUpdateStarterInput, bool) {
	if !productUpdateStarterIDPattern.MatchString(id) {
		return in, false
	}
	in.Label = strings.TrimSpace(in.Label)
	in.Badge = strings.TrimSpace(in.Badge)
	in.Subject = strings.TrimSpace(in.Subject)
	in.BodyTemplate = strings.TrimSpace(in.BodyTemplate)
	if len(in.Label) == 0 || len(in.Label) > 80 {
		return in, false
	}
	if len(in.Badge) == 0 || len(in.Badge) > 40 {
		return in, false
	}
	if len(in.Subject) == 0 || len(in.Subject) > 240 || strings.ContainsAny(in.Subject, "\r\n") {
		return in, false
	}
	if len(in.BodyTemplate) < 10 || len(in.BodyTemplate) > 8000 {
		return in, false
	}
	if in.SortOrder != nil && (*in.SortOrder < 0 || *in.SortOrder > 10_000) {
		return in, false
	}
	return in, true
}

func (h *Handler) handleListProductUpdateStarters(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).IsPlatformOwner); !ok {
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "campaign starters unavailable")
		return
	}
	appURL := configuredStarterAppURL()
	rows, err := h.db.Pool().Query(r.Context(), `
select id, label, badge, subject, body, sort_order, updated_at
from public.admin_product_update_starters
order by sort_order asc, id asc`)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "campaign starters unavailable")
		return
	}
	defer rows.Close()
	out := productUpdateStartersResponse{AppURL: appURL, Starters: []productUpdateStarter{}}
	for rows.Next() {
		var s productUpdateStarter
		if err := rows.Scan(&s.ID, &s.Label, &s.Badge, &s.Subject, &s.BodyTemplate, &s.SortOrder, &s.UpdatedAt); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "campaign starters unavailable")
			return
		}
		s.Body = resolveStarterBody(s.BodyTemplate, appURL)
		out.Starters = append(out.Starters, s)
	}
	if err := rows.Err(); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "campaign starters unavailable")
		return
	}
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
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "campaign starters unavailable")
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	var in productUpdateStarterInput
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16<<10))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&in); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid starter template")
		return
	}
	if err := decoder.Decode(new(any)); err != io.EOF {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid starter template")
		return
	}
	in, valid := validProductUpdateStarter(id, in)
	if !valid {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid starter template")
		return
	}
	sortOrder := 100
	if in.SortOrder != nil {
		sortOrder = *in.SortOrder
	}
	tx, err := h.db.Pool().Begin(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "campaign starters unavailable")
		return
	}
	defer tx.Rollback(r.Context())
	var stored productUpdateStarter
	err = tx.QueryRow(r.Context(), `
insert into public.admin_product_update_starters (id, label, badge, subject, body, sort_order, updated_at, updated_by)
values ($1, $2, $3, $4, $5, $6, now(), $7::uuid)
on conflict (id) do update set
  label = excluded.label,
  badge = excluded.badge,
  subject = excluded.subject,
  body = excluded.body,
  sort_order = excluded.sort_order,
  updated_at = now(),
  updated_by = excluded.updated_by
returning id, label, badge, subject, body, sort_order, updated_at`,
		id, in.Label, in.Badge, in.Subject, in.BodyTemplate, sortOrder, actor.ID,
	).Scan(&stored.ID, &stored.Label, &stored.Badge, &stored.Subject, &stored.BodyTemplate, &stored.SortOrder, &stored.UpdatedAt)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "campaign starters unavailable")
		return
	}
	after, _ := json.Marshal(map[string]any{"label": stored.Label, "badge": stored.Badge, "sortOrder": stored.SortOrder})
	if err := audit.InsertEntry(r.Context(), tx, actor, r, auditEntry{
		Action: auditConfig, Resource: "product_update_starter", RecordID: stored.ID,
		Summary: "Saved product update starter " + stored.ID, After: after,
	}); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "starter audit failed")
		return
	}
	if err := tx.Commit(r.Context()); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "campaign starters unavailable")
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
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "campaign starters unavailable")
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	if !productUpdateStarterIDPattern.MatchString(id) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid starter id")
		return
	}
	tx, err := h.db.Pool().Begin(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "campaign starters unavailable")
		return
	}
	defer tx.Rollback(r.Context())
	tag, err := tx.Exec(r.Context(), `delete from public.admin_product_update_starters where id = $1`, id)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "campaign starters unavailable")
		return
	}
	if tag.RowsAffected() == 0 {
		httputil.WriteErr(w, http.StatusNotFound, "starter not found")
		return
	}
	if err := audit.InsertEntry(r.Context(), tx, actor, r, auditEntry{
		Action: audit.ActionDelete, Resource: "product_update_starter", RecordID: id,
		Summary: "Deleted product update starter " + id,
	}); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "starter audit failed")
		return
	}
	if err := tx.Commit(r.Context()); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "campaign starters unavailable")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]bool{"deleted": true})
}
