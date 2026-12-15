package admin

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/jackc/pgx/v5"
)

const maxPlanTemplateItems = 500

// CatalogCacheInvalidator drops the in-memory public catalog snapshot after
// plan-template changes. *content.Handler supplies this narrow interface.
type CatalogCacheInvalidator interface {
	InvalidateCatalogCache()
}

func (h *Handler) SetCatalogCacheInvalidator(inv CatalogCacheInvalidator) {
	h.catalogCache = inv
}

// PlanTemplatesInvalidator drops a memoized published-template list (the prep
// handler's) so an admin template write is visible on this replica at once
// instead of after that cache's TTL.
type PlanTemplatesInvalidator interface {
	InvalidatePlanTemplates()
}

func (h *Handler) SetPlanTemplatesInvalidator(inv PlanTemplatesInvalidator) {
	h.planTemplates = inv
}

var (
	planTemplateIDPattern = regexp.MustCompile(`^[a-z0-9]+(?:-[a-z0-9]+)*$`)
	hexAccentPattern      = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)
)

type adminPlanTemplateStats struct {
	ItemCount        int `json:"itemCount"`
	ResolvedCount    int `json:"resolvedCount"`
	UnresolvedCount  int `json:"unresolvedCount"`
	EstimatedMinutes int `json:"estimatedMinutes"`
	Easy             int `json:"easy"`
	Medium           int `json:"medium"`
	Hard             int `json:"hard"`
}

type adminPlanTemplateItem struct {
	ItemID           string `json:"itemId"`
	Position         int    `json:"position"`
	Resolved         bool   `json:"resolved"`
	Title            string `json:"title,omitempty"`
	Kind             string `json:"kind,omitempty"`
	Difficulty       string `json:"difficulty,omitempty"`
	EstimatedMinutes int    `json:"estimatedMinutes,omitempty"`
}

type adminPlanTemplate struct {
	ID                  string                  `json:"id"`
	Title               string                  `json:"title"`
	Tagline             string                  `json:"tagline"`
	Icon                string                  `json:"icon"`
	Accent              *string                 `json:"accent"`
	TargetMinutes       *int                    `json:"targetMinutes"`
	SortOrder           int                     `json:"sortOrder"`
	IsFreeSet           bool                    `json:"isFreeSet"`
	Status              string                  `json:"status"`
	PublishedAt         *time.Time              `json:"publishedAt"`
	ArchivedAt          *time.Time              `json:"archivedAt"`
	CreatedAt           time.Time               `json:"createdAt"`
	UpdatedAt           time.Time               `json:"updatedAt"`
	Version             int64                   `json:"version"`
	ReferencedPlanCount int                     `json:"referencedPlanCount"`
	Stats               adminPlanTemplateStats  `json:"stats"`
	Items               []adminPlanTemplateItem `json:"items"`
	UnresolvedItemIDs   []string                `json:"unresolvedItemIds"`
}

type planTemplateInput struct {
	ID              string   `json:"id"`
	Title           string   `json:"title"`
	Tagline         string   `json:"tagline"`
	Icon            string   `json:"icon"`
	Accent          *string  `json:"accent"`
	TargetMinutes   *int     `json:"targetMinutes"`
	SortOrder       int      `json:"sortOrder"`
	ItemIDs         []string `json:"itemIds"`
	ExpectedVersion int64    `json:"expectedVersion"`
}

type planTemplateVersionInput struct {
	ExpectedVersion int64 `json:"expectedVersion"`
}

type planTemplateOrderEntry struct {
	ID      string `json:"id"`
	Version int64  `json:"version"`
}

type planTemplateOrderInput struct {
	Items []planTemplateOrderEntry `json:"items"`
}

type planTemplateQuerier interface {
	Query(context.Context, string, ...any) (pgx.Rows, error)
	QueryRow(context.Context, string, ...any) pgx.Row
}

type planTemplateScanner interface {
	Scan(...any) error
}

func (h *Handler) registerPlanTemplateRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/plan-templates", h.handleListAdminPlanTemplates)
	mux.HandleFunc("POST /api/admin/plan-templates", h.handleCreateAdminPlanTemplate)
	mux.HandleFunc("PUT /api/admin/plan-templates/order", h.handleReorderAdminPlanTemplates)
	mux.HandleFunc("GET /api/admin/plan-templates/{id}", h.handleGetAdminPlanTemplate)
	mux.HandleFunc("PUT /api/admin/plan-templates/{id}", h.handleUpdateAdminPlanTemplate)
	mux.HandleFunc("DELETE /api/admin/plan-templates/{id}", h.handleDeleteAdminPlanTemplate)
	mux.HandleFunc("POST /api/admin/plan-templates/{id}/publish", h.handlePublishAdminPlanTemplate)
	mux.HandleFunc("POST /api/admin/plan-templates/{id}/archive", h.handleArchiveAdminPlanTemplate)
	mux.HandleFunc("POST /api/admin/plan-templates/{id}/restore", h.handleRestoreAdminPlanTemplate)
}

func (h *Handler) planTemplateAdmin(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	return h.planTemplateActor(w, r, permPlanTemplateRead)
}

func (h *Handler) planTemplateWriter(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	return h.planTemplateActor(w, r, permPlanTemplateWrite)
}

func (h *Handler) planTemplateActor(
	w http.ResponseWriter, r *http.Request, perm func(*identitykit.Profile) bool,
) (*identitykit.Profile, bool) {
	actor, ok := h.adminProfileWith(w, r, perm)
	if !ok {
		return nil, false
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return nil, false
	}
	w.Header().Set("Cache-Control", "no-store")
	return actor, true
}

func decodePlanTemplateJSON(w http.ResponseWriter, r *http.Request, dst any) bool {
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(dst); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return false
	}
	return true
}

func planTemplateStatus(publishedAt, archivedAt *time.Time) string {
	if archivedAt != nil {
		return "archived"
	}
	if publishedAt != nil {
		return "published"
	}
	return "draft"
}

func scanAdminPlanTemplate(row planTemplateScanner) (*adminPlanTemplate, error) {
	var out adminPlanTemplate
	var accent *string
	var targetMinutes *int
	if err := row.Scan(
		&out.ID, &out.Title, &out.Tagline, &out.Icon, &accent, &targetMinutes,
		&out.SortOrder, &out.IsFreeSet, &out.PublishedAt, &out.ArchivedAt,
		&out.CreatedAt, &out.UpdatedAt, &out.Version, &out.Stats.ItemCount,
		&out.Stats.ResolvedCount, &out.Stats.EstimatedMinutes, &out.Stats.Easy,
		&out.Stats.Medium, &out.Stats.Hard, &out.ReferencedPlanCount,
	); err != nil {
		return nil, err
	}
	out.Accent = accent
	out.TargetMinutes = targetMinutes
	out.Status = planTemplateStatus(out.PublishedAt, out.ArchivedAt)
	out.Stats.UnresolvedCount = out.Stats.ItemCount - out.Stats.ResolvedCount
	out.Items = []adminPlanTemplateItem{}
	out.UnresolvedItemIDs = []string{}
	return &out, nil
}

const adminPlanTemplateSelect = `
select
  t.id, t.title, t.tagline, t.icon, t.accent, t.target_minutes,
  t.sort_order, t.is_free_set, t.published_at, t.archived_at,
  t.created_at, t.updated_at, t.version,
  coalesce(s.item_count, 0)::int,
  coalesce(s.resolved_count, 0)::int,
  coalesce(s.estimated_minutes, 0)::int,
  coalesce(s.easy_count, 0)::int,
  coalesce(s.medium_count, 0)::int,
  coalesce(s.hard_count, 0)::int,
  coalesce(rc.referenced_plan_count, 0)::int
from public.plan_templates t
left join (
  select source_template_id as template_id, count(*)::int as referenced_plan_count
  from public.prep_plans
  where source_template_id is not null
  group by source_template_id
) rc on rc.template_id = t.id
left join lateral (
  select
    count(*)::int as item_count,
    count(*) filter (
      where i.id is not null and i.archived_at is null and i.published_at is not null
        and (i.kind <> 'problem' or (i.problem_id is not null and p.id is not null and p.archived_at is null))
    )::int as resolved_count,
    coalesce(sum(
      case when i.id is not null and i.archived_at is null and i.published_at is not null
        and (i.kind <> 'problem' or (i.problem_id is not null and p.id is not null and p.archived_at is null))
        then coalesce(i.estimated_minutes, 15) else 0 end
    ), 0)::int as estimated_minutes,
    count(*) filter (
      where i.archived_at is null and i.published_at is not null and i.difficulty = 'Easy'
        and (i.kind <> 'problem' or (i.problem_id is not null and p.id is not null and p.archived_at is null))
    )::int as easy_count,
    count(*) filter (
      where i.archived_at is null and i.published_at is not null and i.difficulty = 'Medium'
        and (i.kind <> 'problem' or (i.problem_id is not null and p.id is not null and p.archived_at is null))
    )::int as medium_count,
    count(*) filter (
      where i.archived_at is null and i.published_at is not null and i.difficulty = 'Hard'
        and (i.kind <> 'problem' or (i.problem_id is not null and p.id is not null and p.archived_at is null))
    )::int as hard_count
  from public.plan_template_items ti
  left join public.items i on i.id = ti.item_id
  left join public.problems p on p.id = i.problem_id
  where ti.template_id = t.id
) s on true`

func loadAdminPlanTemplate(ctx context.Context, q planTemplateQuerier, id string) (*adminPlanTemplate, error) {
	out, err := scanAdminPlanTemplate(q.QueryRow(ctx, adminPlanTemplateSelect+` where t.id = $1`, id))
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	rows, err := q.Query(ctx, `
select
  ti.item_id, ti.position,
  (
    i.id is not null and i.archived_at is null and i.published_at is not null
    and (i.kind <> 'problem' or (i.problem_id is not null and p.id is not null and p.archived_at is null))
  ) as resolved,
  coalesce(i.title, ''), coalesce(i.kind, ''), coalesce(i.difficulty, ''),
  case when i.id is null then 0 else coalesce(i.estimated_minutes, 15) end
from public.plan_template_items ti
left join public.items i on i.id = ti.item_id
left join public.problems p on p.id = i.problem_id
where ti.template_id = $1
order by ti.position asc, ti.item_id asc`, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var item adminPlanTemplateItem
		if err := rows.Scan(&item.ItemID, &item.Position, &item.Resolved, &item.Title,
			&item.Kind, &item.Difficulty, &item.EstimatedMinutes); err != nil {
			return nil, err
		}
		out.Items = append(out.Items, item)
		if !item.Resolved {
			out.UnresolvedItemIDs = append(out.UnresolvedItemIDs, item.ItemID)
		}
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return out, nil
}

func listAdminPlanTemplates(ctx context.Context, q planTemplateQuerier, query, status string) ([]adminPlanTemplate, error) {
	args := []any{}
	where := []string{"true"}
	if query = strings.TrimSpace(query); query != "" {
		args = append(args, likeContains(query))
		where = append(where, fmt.Sprintf(`(t.id ilike $%[1]d escape '\' or t.title ilike $%[1]d escape '\' or t.tagline ilike $%[1]d escape '\')`, len(args)))
	}
	switch status {
	case "", "all":
	case "draft":
		where = append(where, "t.published_at is null and t.archived_at is null")
	case "published":
		where = append(where, "t.published_at is not null and t.archived_at is null")
	case "archived":
		where = append(where, "t.archived_at is not null")
	default:
		return nil, fmt.Errorf("status must be draft, published, archived, or all")
	}
	rows, err := q.Query(ctx, adminPlanTemplateSelect+" where "+strings.Join(where, " and ")+" order by t.sort_order asc, t.id asc", args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []adminPlanTemplate{}
	for rows.Next() {
		row, err := scanAdminPlanTemplate(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, *row)
	}
	return out, rows.Err()
}

func validatePlanTemplateInput(in *planTemplateInput, creating bool) error {
	if in == nil {
		return errors.New("template is required")
	}
	in.ID = strings.TrimSpace(strings.ToLower(in.ID))
	in.Title = strings.TrimSpace(in.Title)
	in.Tagline = strings.TrimSpace(in.Tagline)
	in.Icon = strings.TrimSpace(in.Icon)
	if creating {
		if len(in.ID) < 2 || len(in.ID) > 80 || !planTemplateIDPattern.MatchString(in.ID) {
			return errors.New("id must be a 2-80 character lowercase slug")
		}
	} else if in.ID != "" {
		return errors.New("id cannot be changed")
	}
	if in.Title == "" || utf8.RuneCountInString(in.Title) > 160 {
		return errors.New("title is required and must be at most 160 characters")
	}
	if utf8.RuneCountInString(in.Tagline) > 500 {
		return errors.New("tagline must be at most 500 characters")
	}
	if in.Icon == "" {
		in.Icon = "BookMarked"
	}
	if len(in.Icon) > 64 {
		return errors.New("icon must be at most 64 characters")
	}
	if in.Accent != nil {
		accent := strings.TrimSpace(*in.Accent)
		if accent == "" {
			in.Accent = nil
		} else if !hexAccentPattern.MatchString(accent) {
			return errors.New("accent must be a six-digit hex color")
		} else {
			in.Accent = &accent
		}
	}
	if in.TargetMinutes != nil && (*in.TargetMinutes <= 0 || *in.TargetMinutes > 10080) {
		return errors.New("targetMinutes must be between 1 and 10080")
	}
	if in.SortOrder < -1000000 || in.SortOrder > 1000000 {
		return errors.New("sortOrder must be between -1000000 and 1000000")
	}
	if len(in.ItemIDs) > maxPlanTemplateItems {
		return fmt.Errorf("itemIds cannot contain more than %d entries", maxPlanTemplateItems)
	}
	seen := make(map[string]bool, len(in.ItemIDs))
	for i := range in.ItemIDs {
		in.ItemIDs[i] = strings.TrimSpace(in.ItemIDs[i])
		if in.ItemIDs[i] == "" {
			return fmt.Errorf("itemIds[%d] cannot be empty", i)
		}
		if len(in.ItemIDs[i]) > 200 {
			return fmt.Errorf("itemIds[%d] is too long", i)
		}
		if seen[in.ItemIDs[i]] {
			return fmt.Errorf("itemIds contains duplicate %q", in.ItemIDs[i])
		}
		seen[in.ItemIDs[i]] = true
	}
	if !creating && in.ExpectedVersion <= 0 {
		return errors.New("expectedVersion is required")
	}
	return nil
}

func planTemplateAuditState(t *adminPlanTemplate) json.RawMessage {
	if t == nil {
		return nil
	}
	itemIDs := make([]string, len(t.Items))
	for i := range t.Items {
		itemIDs[i] = t.Items[i].ItemID
	}
	raw, _ := json.Marshal(map[string]any{
		"id": t.ID, "title": t.Title, "tagline": t.Tagline, "icon": t.Icon,
		"accent": t.Accent, "targetMinutes": t.TargetMinutes, "sortOrder": t.SortOrder,
		"isFreeSet": t.IsFreeSet, "status": t.Status, "version": t.Version,
		"itemIds": itemIDs, "unresolvedItemIds": t.UnresolvedItemIDs,
	})
	return raw
}

func replacePlanTemplateItems(ctx context.Context, tx pgx.Tx, id string, itemIDs []string) error {
	if _, err := tx.Exec(ctx, `delete from public.plan_template_items where template_id = $1`, id); err != nil {
		return err
	}
	if len(itemIDs) == 0 {
		return nil
	}
	_, err := tx.Exec(ctx, `
insert into public.plan_template_items (template_id, item_id, position)
select $1, item_id, (ordinality - 1)::int
from unnest($2::text[]) with ordinality as authored(item_id, ordinality)`, id, itemIDs)
	return err
}

func planTemplateItemIDs(t *adminPlanTemplate) []string {
	if t == nil {
		return nil
	}
	ids := make([]string, len(t.Items))
	for i := range t.Items {
		ids[i] = t.Items[i].ItemID
	}
	return ids
}

func equalPlanTemplateItemIDs(left, right []string) bool {
	if len(left) != len(right) {
		return false
	}
	for i := range left {
		if left[i] != right[i] {
			return false
		}
	}
	return true
}

func (h *Handler) invalidatePlanTemplateCaches() {
	if h.freeAccess != nil {
		h.freeAccess.InvalidateList()
	}
	if h.catalogCache != nil {
		h.catalogCache.InvalidateCatalogCache()
	}
	if h.planTemplates != nil {
		h.planTemplates.InvalidatePlanTemplates()
	}
}

func (h *Handler) handleListAdminPlanTemplates(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.planTemplateAdmin(w, r); !ok {
		return
	}
	rows, err := listAdminPlanTemplates(r.Context(), h.db.Pool(), r.URL.Query().Get("q"), r.URL.Query().Get("status"))
	if err != nil {
		if strings.Contains(err.Error(), "status must") {
			httputil.WriteErr(w, http.StatusBadRequest, err.Error())
			return
		}
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "list plan templates failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"rows": rows, "total": len(rows)})
}

func (h *Handler) handleGetAdminPlanTemplate(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.planTemplateAdmin(w, r); !ok {
		return
	}
	row, err := loadAdminPlanTemplate(r.Context(), h.db.Pool(), r.PathValue("id"))
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "get plan template failed")
		return
	}
	if row == nil {
		httputil.WriteErr(w, http.StatusNotFound, "plan template not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, row)
}

func (h *Handler) handleCreateAdminPlanTemplate(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.planTemplateWriter(w, r)
	if !ok {
		return
	}
	var in planTemplateInput
	if !decodePlanTemplateJSON(w, r, &in) {
		return
	}
	if err := validatePlanTemplateInput(&in, true); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	tx, err := h.db.Pool().Begin(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "create plan template failed")
		return
	}
	defer tx.Rollback(r.Context()) //nolint:errcheck
	_, err = tx.Exec(r.Context(), `
insert into public.plan_templates
  (id, title, tagline, icon, accent, target_minutes, sort_order, published_at, archived_at, version, updated_at)
values ($1, $2, $3, $4, $5, $6, $7, null, null, 1, now())`,
		in.ID, in.Title, in.Tagline, in.Icon, in.Accent, in.TargetMinutes, in.SortOrder)
	if err != nil {
		if database.IsUniqueViolation(err) {
			httputil.WriteErr(w, http.StatusConflict, "plan template id already exists")
			return
		}
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "create plan template failed")
		return
	}
	if err := replacePlanTemplateItems(r.Context(), tx, in.ID, in.ItemIDs); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "create plan template items failed")
		return
	}
	created, err := loadAdminPlanTemplate(r.Context(), tx, in.ID)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "read created plan template failed")
		return
	}
	if err := insertAudit(r.Context(), tx, actor, r, auditEntry{
		Action: auditCreate, Resource: "plan_templates", RecordID: in.ID,
		Summary: "Created draft study-plan template " + in.ID, After: planTemplateAuditState(created),
	}); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "plan template audit failed")
		return
	}
	if err := tx.Commit(r.Context()); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "create plan template failed")
		return
	}
	h.invalidatePlanTemplateCaches()
	httputil.WriteJSON(w, http.StatusCreated, created)
}

func lockAdminPlanTemplate(ctx context.Context, tx pgx.Tx, id string) (int64, error) {
	var version int64
	err := tx.QueryRow(ctx, `select version from public.plan_templates where id = $1 for update`, id).Scan(&version)
	return version, err
}

func requirePlanTemplateVersion(w http.ResponseWriter, actual, expected int64) bool {
	if expected <= 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "expectedVersion is required")
		return false
	}
	if actual != expected {
		httputil.WriteErr(w, http.StatusConflict, "plan template changed; reload and try again")
		return false
	}
	return true
}

func (h *Handler) handleUpdateAdminPlanTemplate(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.planTemplateWriter(w, r)
	if !ok {
		return
	}
	var in planTemplateInput
	if !decodePlanTemplateJSON(w, r, &in) {
		return
	}
	if err := validatePlanTemplateInput(&in, false); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	id := r.PathValue("id")
	tx, err := h.db.Pool().Begin(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "update plan template failed")
		return
	}
	defer tx.Rollback(r.Context()) //nolint:errcheck
	actual, err := lockAdminPlanTemplate(r.Context(), tx, id)
	if database.IsNoRows(err) {
		httputil.WriteErr(w, http.StatusNotFound, "plan template not found")
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "lock plan template failed")
		return
	}
	if !requirePlanTemplateVersion(w, actual, in.ExpectedVersion) {
		return
	}
	before, err := loadAdminPlanTemplate(r.Context(), tx, id)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "read plan template failed")
		return
	}
	if before.Status == "archived" {
		httputil.WriteErr(w, http.StatusConflict, "restore the plan template before editing")
		return
	}
	if before.IsFreeSet && !equalPlanTemplateItemIDs(planTemplateItemIDs(before), in.ItemIDs) {
		httputil.WriteErr(w, http.StatusConflict, "Free Practice v1 ordered items are fixed")
		return
	}
	_, err = tx.Exec(r.Context(), `
update public.plan_templates
set title = $2, tagline = $3, icon = $4, accent = $5, target_minutes = $6,
    sort_order = $7, updated_at = now(), version = version + 1
where id = $1`, id, in.Title, in.Tagline, in.Icon, in.Accent, in.TargetMinutes, in.SortOrder)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "update plan template failed")
		return
	}
	if !before.IsFreeSet {
		if err := replacePlanTemplateItems(r.Context(), tx, id, in.ItemIDs); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "update plan template items failed")
			return
		}
	}
	after, err := loadAdminPlanTemplate(r.Context(), tx, id)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "read updated plan template failed")
		return
	}
	if before.Status == "published" {
		if err := validatePublishablePlanTemplate(after); err != nil {
			httputil.WriteErr(w, http.StatusConflict, "published template update rejected: "+err.Error())
			return
		}
	}
	if err := insertAudit(r.Context(), tx, actor, r, auditEntry{
		Action: auditUpdate, Resource: "plan_templates", RecordID: id,
		Summary: "Updated study-plan template " + id,
		Before:  planTemplateAuditState(before), After: planTemplateAuditState(after),
	}); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "plan template audit failed")
		return
	}
	if err := tx.Commit(r.Context()); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "update plan template failed")
		return
	}
	h.invalidatePlanTemplateCaches()
	httputil.WriteJSON(w, http.StatusOK, after)
}
