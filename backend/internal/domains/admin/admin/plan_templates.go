package admin

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/jackc/pgx/v5"
)

func (h *Handler) SetCatalogCacheInvalidator(inv CatalogCacheInvalidator) {
	h.catalogCache = inv
}

func (h *Handler) SetPlanTemplatesInvalidator(inv PlanTemplatesInvalidator) {
	h.planTemplates = inv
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
