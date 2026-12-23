package admin

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"sort"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5"
)

var (
	errPlanTemplateFreeSetNoArchive = errors.New("the active free-set template cannot be archived")
	errPlanTemplateFreeSetNoDelete  = errors.New("the active free-set template cannot be deleted")
	errPlanTemplateArchiveFirst     = errors.New("archive the plan template before deleting it")
	errPlanTemplateHasLearnerPlans  = errors.New("this template has learner plans; keep it archived for history")
	errPlanTemplateBadOperation     = errors.New("unsupported lifecycle operation")
	errPlanTemplateOrderChanged     = errors.New("plan template list changed; reload and try again")
)

type planTemplateConflictError struct {
	err error
}

func (e *planTemplateConflictError) Error() string { return e.err.Error() }
func (e *planTemplateConflictError) Unwrap() error { return e.err }

func (h *Handler) applyPlanTemplateLifecycle(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	id, operation string,
	expectedVersion int64,
) (*adminPlanTemplate, bool, error) {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return nil, false, &planTemplateStepError{msg: operation + " plan template failed", err: err}
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	actual, err := lockAdminPlanTemplate(ctx, tx, id)
	if database.IsNoRows(err) {
		return nil, false, errPlanTemplateNotFound
	}
	if err != nil {
		return nil, false, &planTemplateStepError{msg: "lock plan template failed", err: err}
	}
	if expectedVersion <= 0 {
		return nil, false, errPlanTemplateVersionRequired
	}
	if actual != expectedVersion {
		return nil, false, errPlanTemplateVersionMismatch
	}
	before, err := loadAdminPlanTemplate(ctx, tx, id)
	if err != nil {
		return nil, false, &planTemplateStepError{msg: "read plan template failed", err: err}
	}
	switch operation {
	case "publish":
		if err := validatePublishablePlanTemplate(before); err != nil {
			return nil, false, &planTemplateConflictError{err: err}
		}
		if before.Status == "published" {
			return before, false, nil
		}
		_, err = tx.Exec(ctx, `
update public.plan_templates
set published_at = now(), archived_at = null, updated_at = now(), version = version + 1
where id = $1`, id)
	case "archive":
		if before.IsFreeSet {
			return nil, false, errPlanTemplateFreeSetNoArchive
		}
		if before.Status == "archived" {
			return before, false, nil
		}
		_, err = tx.Exec(ctx, `
update public.plan_templates
set published_at = null, archived_at = now(), updated_at = now(), version = version + 1
where id = $1`, id)
	case "restore":
		if before.Status != "archived" {
			return before, false, nil
		}
		_, err = tx.Exec(ctx, `
update public.plan_templates
set archived_at = null, updated_at = now(), version = version + 1
where id = $1`, id)
	default:
		return nil, false, errPlanTemplateBadOperation
	}
	if err != nil {
		return nil, false, &planTemplateStepError{msg: operation + " plan template failed", err: err}
	}
	after, err := loadAdminPlanTemplate(ctx, tx, id)
	if err != nil {
		return nil, false, &planTemplateStepError{msg: "read changed plan template failed", err: err}
	}
	if err := insertAudit(ctx, tx, actor, r, auditEntry{
		Action: operation, Resource: "plan_templates", RecordID: id,
		Summary: planTemplateLifecycleSummary(operation, id),
		Before:  planTemplateAuditState(before), After: planTemplateAuditState(after),
	}); err != nil {
		return nil, false, &planTemplateStepError{msg: "plan template audit failed", err: err}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, false, &planTemplateStepError{msg: operation + " plan template failed", err: err}
	}
	return after, true, nil
}

func (h *Handler) deleteAdminPlanTemplate(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	id string,
	expectedVersion int64,
) error {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return &planTemplateStepError{msg: "delete plan template failed", err: err}
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	actual, err := lockAdminPlanTemplate(ctx, tx, id)
	if database.IsNoRows(err) {
		return errPlanTemplateNotFound
	}
	if err != nil {
		return &planTemplateStepError{msg: "lock plan template failed", err: err}
	}
	if expectedVersion <= 0 {
		return errPlanTemplateVersionRequired
	}
	if actual != expectedVersion {
		return errPlanTemplateVersionMismatch
	}
	before, err := loadAdminPlanTemplate(ctx, tx, id)
	if err != nil {
		return &planTemplateStepError{msg: "read plan template failed", err: err}
	}
	if before.IsFreeSet {
		return errPlanTemplateFreeSetNoDelete
	}
	if before.Status == "published" {
		return errPlanTemplateArchiveFirst
	}
	if before.ReferencedPlanCount > 0 {
		return errPlanTemplateHasLearnerPlans
	}
	if _, err := tx.Exec(ctx, `delete from public.plan_templates where id = $1`, id); err != nil {
		return &planTemplateStepError{msg: "delete plan template failed", err: err}
	}
	if err := insertAudit(ctx, tx, actor, r, auditEntry{
		Action: auditDelete, Resource: "plan_templates", RecordID: id,
		Summary: "Deleted study-plan template " + id, Before: planTemplateAuditState(before),
	}); err != nil {
		return &planTemplateStepError{msg: "plan template audit failed", err: err}
	}
	if err := tx.Commit(ctx); err != nil {
		return &planTemplateStepError{msg: "delete plan template failed", err: err}
	}
	return nil
}

func (h *Handler) reorderAdminPlanTemplates(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	in planTemplateOrderInput,
) error {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return &planTemplateStepError{msg: "reorder plan templates failed", err: err}
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	rows, err := tx.Query(ctx, `select id, version, sort_order from public.plan_templates order by id for update`)
	if err != nil {
		return &planTemplateStepError{msg: "lock plan templates failed", err: err}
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
			return &planTemplateStepError{msg: "read plan template versions failed", err: err}
		}
		current[id] = currentOrderEntry{id: id, version: version, sortOrder: sortOrder}
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return &planTemplateStepError{msg: "read plan template versions failed", err: err}
	}
	if len(current) != len(in.Items) {
		return errPlanTemplateOrderChanged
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
			return errPlanTemplateOrderChanged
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
	if err := tx.SendBatch(ctx, reorder).Close(); err != nil {
		return &planTemplateStepError{msg: "reorder plan templates failed", err: err}
	}
	beforeRaw, _ := json.Marshal(map[string]any{"order": beforeOrder})
	afterRaw, _ := json.Marshal(map[string]any{"order": afterOrder})
	if err := insertAudit(ctx, tx, actor, r, auditEntry{
		Action: "reorder", Resource: "plan_templates", RecordID: "order",
		Summary: fmt.Sprintf("Reordered %d study-plan templates", len(in.Items)),
		Before:  beforeRaw, After: afterRaw,
	}); err != nil {
		return &planTemplateStepError{msg: "plan template audit failed", err: err}
	}
	if err := tx.Commit(ctx); err != nil {
		return &planTemplateStepError{msg: "reorder plan templates failed", err: err}
	}
	return nil
}
