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
	if h.h2.Prep == nil {
		return nil, false, errH2PortsUnavailable
	}
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return nil, false, &planTemplateStepError{msg: operation + " plan template failed", err: err}
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	actual, err := h.h2.Prep.LockPlanTemplateTx(ctx, tx, id)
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
	before, err := h.loadAdminPlanTemplate(ctx, tx, id)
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
		err = h.h2.Prep.PublishPlanTemplateTx(ctx, tx, id)
	case "archive":
		if before.IsFreeSet {
			return nil, false, errPlanTemplateFreeSetNoArchive
		}
		if before.Status == "archived" {
			return before, false, nil
		}
		err = h.h2.Prep.ArchivePlanTemplateTx(ctx, tx, id)
	case "restore":
		if before.Status != "archived" {
			return before, false, nil
		}
		err = h.h2.Prep.RestorePlanTemplateTx(ctx, tx, id)
	default:
		return nil, false, errPlanTemplateBadOperation
	}
	if err != nil {
		return nil, false, &planTemplateStepError{msg: operation + " plan template failed", err: err}
	}
	after, err := h.loadAdminPlanTemplate(ctx, tx, id)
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
	if h.h2.Prep == nil {
		return errH2PortsUnavailable
	}
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return &planTemplateStepError{msg: "delete plan template failed", err: err}
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	actual, err := h.h2.Prep.LockPlanTemplateTx(ctx, tx, id)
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
	before, err := h.loadAdminPlanTemplate(ctx, tx, id)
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
	if err := h.h2.Prep.DeletePlanTemplateTx(ctx, tx, id); err != nil {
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
	if h.h2.Prep == nil {
		return errH2PortsUnavailable
	}
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return &planTemplateStepError{msg: "reorder plan templates failed", err: err}
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	rows, err := h.h2.Prep.LockAllPlanTemplatesForReorderTx(ctx, tx)
	if err != nil {
		return &planTemplateStepError{msg: "lock plan templates failed", err: err}
	}
	current := make(map[string]H2PlanTemplateOrderRow, len(rows))
	for _, row := range rows {
		current[row.ID] = row
	}
	if len(current) != len(in.Items) {
		return errPlanTemplateOrderChanged
	}
	currentOrder := make([]H2PlanTemplateOrderRow, 0, len(current))
	for _, entry := range current {
		currentOrder = append(currentOrder, entry)
	}
	sort.Slice(currentOrder, func(i, j int) bool {
		if currentOrder[i].SortOrder != currentOrder[j].SortOrder {
			return currentOrder[i].SortOrder < currentOrder[j].SortOrder
		}
		return currentOrder[i].ID < currentOrder[j].ID
	})
	beforeOrder := make([]string, len(currentOrder))
	for i := range currentOrder {
		beforeOrder[i] = currentOrder[i].ID
	}
	afterOrder := make([]string, len(in.Items))
	for i, item := range in.Items {
		entry, exists := current[item.ID]
		if !exists || entry.Version != item.Version {
			return errPlanTemplateOrderChanged
		}
		afterOrder[i] = item.ID
	}
	if err := h.h2.Prep.ReorderPlanTemplatesTx(ctx, tx, afterOrder); err != nil {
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
