package admin

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"sort"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/jackc/pgx/v5"
)

func validatePublishablePlanTemplate(t *adminPlanTemplate) error {
	if t == nil {
		return errors.New("plan template not found")
	}
	if t.ArchivedAt != nil {
		return errors.New("restore the plan template before publishing")
	}
	if t.Stats.ItemCount == 0 {
		return errors.New("add at least one item before publishing")
	}
	if len(t.UnresolvedItemIDs) > 0 {
		return fmt.Errorf("resolve or remove unpublished items before publishing: %s", strings.Join(t.UnresolvedItemIDs, ", "))
	}
	return nil
}

func (h *Handler) handlePublishAdminPlanTemplate(w http.ResponseWriter, r *http.Request) {
	h.handlePlanTemplateLifecycle(w, r, "publish")
}

func (h *Handler) handleArchiveAdminPlanTemplate(w http.ResponseWriter, r *http.Request) {
	h.handlePlanTemplateLifecycle(w, r, "archive")
}

func (h *Handler) handleRestoreAdminPlanTemplate(w http.ResponseWriter, r *http.Request) {
	h.handlePlanTemplateLifecycle(w, r, "restore")
}

func (h *Handler) handlePlanTemplateLifecycle(w http.ResponseWriter, r *http.Request, operation string) {
	actor, ok := h.planTemplateWriter(w, r)
	if !ok {
		return
	}
	var in planTemplateVersionInput
	if !decodePlanTemplateJSON(w, r, &in) {
		return
	}
	id := r.PathValue("id")
	tx, err := h.db.Pool().Begin(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, operation+" plan template failed")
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
	switch operation {
	case "publish":
		if err := validatePublishablePlanTemplate(before); err != nil {
			httputil.WriteErr(w, http.StatusConflict, err.Error())
			return
		}
		if before.Status == "published" {
			httputil.WriteJSON(w, http.StatusOK, before)
			return
		}
		_, err = tx.Exec(r.Context(), `
update public.plan_templates
set published_at = now(), archived_at = null, updated_at = now(), version = version + 1
where id = $1`, id)
	case "archive":
		if before.IsFreeSet {
			httputil.WriteErr(w, http.StatusConflict, "the active free-set template cannot be archived")
			return
		}
		if before.Status == "archived" {
			httputil.WriteJSON(w, http.StatusOK, before)
			return
		}
		_, err = tx.Exec(r.Context(), `
update public.plan_templates
set published_at = null, archived_at = now(), updated_at = now(), version = version + 1
where id = $1`, id)
	case "restore":
		if before.Status != "archived" {
			httputil.WriteJSON(w, http.StatusOK, before)
			return
		}
		_, err = tx.Exec(r.Context(), `
update public.plan_templates
set archived_at = null, updated_at = now(), version = version + 1
where id = $1`, id)
	default:
		httputil.WriteErr(w, http.StatusBadRequest, "unsupported lifecycle operation")
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, operation+" plan template failed")
		return
	}
	after, err := loadAdminPlanTemplate(r.Context(), tx, id)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "read changed plan template failed")
		return
	}
	if err := insertAudit(r.Context(), tx, actor, r, auditEntry{
		Action: operation, Resource: "plan_templates", RecordID: id,
		Summary: planTemplateLifecycleSummary(operation, id),
		Before:  planTemplateAuditState(before), After: planTemplateAuditState(after),
	}); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "plan template audit failed")
		return
	}
	if err := tx.Commit(r.Context()); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, operation+" plan template failed")
		return
	}
	h.invalidatePlanTemplateCaches()
	httputil.WriteJSON(w, http.StatusOK, after)
}

// planTemplateLifecycleSummary names a lifecycle change in the past tense. A
// suffix rule ("d") read "Publishd" for the publish case.
func planTemplateLifecycleSummary(operation, id string) string {
	verb := map[string]string{"publish": "Published", "archive": "Archived", "restore": "Restored"}[operation]
	if verb == "" {
		verb = "Changed"
	}
	return verb + " study-plan template " + id
}

func (h *Handler) handleDeleteAdminPlanTemplate(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.planTemplateWriter(w, r)
	if !ok {
		return
	}
	var in planTemplateVersionInput
	if !decodePlanTemplateJSON(w, r, &in) {
		return
	}
	id := r.PathValue("id")
	tx, err := h.db.Pool().Begin(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "delete plan template failed")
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
	if before.IsFreeSet {
		httputil.WriteErr(w, http.StatusConflict, "the active free-set template cannot be deleted")
		return
	}
	if before.Status == "published" {
		httputil.WriteErr(w, http.StatusConflict, "archive the plan template before deleting it")
		return
	}
	if before.ReferencedPlanCount > 0 {
		httputil.WriteErr(w, http.StatusConflict, "this template has learner plans; keep it archived for history")
		return
	}
	if _, err := tx.Exec(r.Context(), `delete from public.plan_templates where id = $1`, id); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "delete plan template failed")
		return
	}
	if err := insertAudit(r.Context(), tx, actor, r, auditEntry{
		Action: auditDelete, Resource: "plan_templates", RecordID: id,
		Summary: "Deleted study-plan template " + id, Before: planTemplateAuditState(before),
	}); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "plan template audit failed")
		return
	}
	if err := tx.Commit(r.Context()); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "delete plan template failed")
		return
	}
	h.invalidatePlanTemplateCaches()
	w.WriteHeader(http.StatusNoContent)
}

func validatePlanTemplateOrder(in planTemplateOrderInput) error {
	if len(in.Items) == 0 {
		return errors.New("items is required")
	}
	seen := make(map[string]bool, len(in.Items))
	for _, item := range in.Items {
		if !planTemplateIDPattern.MatchString(item.ID) || item.Version <= 0 {
			return errors.New("every order item needs a valid id and version")
		}
		if seen[item.ID] {
			return fmt.Errorf("duplicate plan template %q", item.ID)
		}
		seen[item.ID] = true
	}
	return nil
}

func (h *Handler) handleReorderAdminPlanTemplates(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.planTemplateWriter(w, r)
	if !ok {
		return
	}
	var in planTemplateOrderInput
	if !decodePlanTemplateJSON(w, r, &in) {
		return
	}
	if err := validatePlanTemplateOrder(in); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	tx, err := h.db.Pool().Begin(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "reorder plan templates failed")
		return
	}
	defer tx.Rollback(r.Context()) //nolint:errcheck
	rows, err := tx.Query(r.Context(), `select id, version, sort_order from public.plan_templates order by id for update`)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "lock plan templates failed")
		return
	}
	type currentOrderEntry struct {
		id        string
		version   int64
		sortOrder int
	}
	current := map[string]currentOrderEntry{}
	for rows.Next() {
		var id string
		var version int64
		var sortOrder int
		if err := rows.Scan(&id, &version, &sortOrder); err != nil {
			rows.Close()
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "read plan template versions failed")
			return
		}
		current[id] = currentOrderEntry{id: id, version: version, sortOrder: sortOrder}
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "read plan template versions failed")
		return
	}
	if len(current) != len(in.Items) {
		httputil.WriteErr(w, http.StatusConflict, "plan template list changed; reload and try again")
		return
	}
	currentOrder := make([]currentOrderEntry, 0, len(current))
	for _, entry := range current {
		currentOrder = append(currentOrder, entry)
	}
	sort.Slice(currentOrder, func(i, j int) bool {
		if currentOrder[i].sortOrder != currentOrder[j].sortOrder {
			return currentOrder[i].sortOrder < currentOrder[j].sortOrder
		}
		return currentOrder[i].id < currentOrder[j].id
	})
	beforeOrder := make([]string, len(currentOrder))
	for i := range currentOrder {
		beforeOrder[i] = currentOrder[i].id
	}
	afterOrder := make([]string, len(in.Items))
	for i, item := range in.Items {
		entry, exists := current[item.ID]
		if !exists || entry.version != item.Version {
			httputil.WriteErr(w, http.StatusConflict, "plan template list changed; reload and try again")
			return
		}
		afterOrder[i] = item.ID
	}
	reorder := &pgx.Batch{}
	for i, item := range in.Items {
		reorder.Queue(`
update public.plan_templates
set sort_order = $2, updated_at = now(), version = version + 1
where id = $1`, item.ID, i*10)
	}
	if err := tx.SendBatch(r.Context(), reorder).Close(); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "reorder plan templates failed")
		return
	}
	beforeRaw, _ := json.Marshal(map[string]any{"order": beforeOrder})
	afterRaw, _ := json.Marshal(map[string]any{"order": afterOrder})
	if err := insertAudit(r.Context(), tx, actor, r, auditEntry{
		Action: "reorder", Resource: "plan_templates", RecordID: "order",
		Summary: fmt.Sprintf("Reordered %d study-plan templates", len(in.Items)),
		Before:  beforeRaw, After: afterRaw,
	}); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "plan template audit failed")
		return
	}
	if err := tx.Commit(r.Context()); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "reorder plan templates failed")
		return
	}
	h.invalidatePlanTemplateCaches()
	result, err := listAdminPlanTemplates(r.Context(), h.db.Pool(), "", "all")
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "read reordered plan templates failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, planTemplatesListResponse{Rows: result, Total: len(result)})
}
