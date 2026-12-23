package admin

import (
	"context"
	"errors"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5"
)

var (
	errPlanTemplateIDExists        = errors.New("plan template id already exists")
	errPlanTemplateNotFound        = errors.New("plan template not found")
	errPlanTemplateArchived        = errors.New("restore the plan template before editing")
	errPlanTemplateFreeSetFixed    = errors.New("Free Practice v1 ordered items are fixed")
	errPlanTemplateVersionRequired = errors.New("expectedVersion is required")
	errPlanTemplateVersionMismatch = errors.New("plan template changed; reload and try again")
)

type planTemplateStepError struct {
	msg string
	err error
}

func (e *planTemplateStepError) Error() string { return e.msg + ": " + e.err.Error() }
func (e *planTemplateStepError) Unwrap() error { return e.err }

type planTemplatePublishConflictError struct {
	err error
}

func (e *planTemplatePublishConflictError) Error() string {
	return "published template update rejected: " + e.err.Error()
}

func fromH2PlanTemplate(p *H2PlanTemplate) *adminPlanTemplate {
	if p == nil {
		return nil
	}
	items := make([]adminPlanTemplateItem, len(p.Items))
	for i, it := range p.Items {
		items[i] = adminPlanTemplateItem{
			ItemID: it.ItemID, Position: it.Position, Resolved: it.Resolved,
			Title: it.Title, Kind: it.Kind, Difficulty: it.Difficulty, EstimatedMinutes: it.EstimatedMinutes,
		}
	}
	unresolved := p.UnresolvedItemIDs
	if unresolved == nil {
		unresolved = []string{}
	}
	return &adminPlanTemplate{
		ID: p.ID, Title: p.Title, Tagline: p.Tagline, Icon: p.Icon, Accent: p.Accent,
		TargetMinutes: p.TargetMinutes, SortOrder: p.SortOrder, IsFreeSet: p.IsFreeSet,
		Status: planTemplateStatus(p.PublishedAt, p.ArchivedAt),
		PublishedAt: p.PublishedAt, ArchivedAt: p.ArchivedAt, CreatedAt: p.CreatedAt,
		UpdatedAt: p.UpdatedAt, Version: p.Version, ReferencedPlanCount: p.ReferencedPlanCount,
		Stats: adminPlanTemplateStats{
			ItemCount: p.Stats.ItemCount, ResolvedCount: p.Stats.ResolvedCount,
			UnresolvedCount: p.Stats.UnresolvedCount, EstimatedMinutes: p.Stats.EstimatedMinutes,
			Easy: p.Stats.Easy, Medium: p.Stats.Medium, Hard: p.Stats.Hard,
		},
		Items: items, UnresolvedItemIDs: unresolved,
	}
}

func (h *Handler) applyTemplateItemInfo(ctx context.Context, tx pgx.Tx, templates []*adminPlanTemplate, includeItems bool) error {
	seen := map[string]struct{}{}
	var allIDs []string
	for _, t := range templates {
		for _, it := range t.Items {
			if _, ok := seen[it.ItemID]; !ok {
				seen[it.ItemID] = struct{}{}
				allIDs = append(allIDs, it.ItemID)
			}
		}
	}
	infoByID, err := h.h2.Content.LookupPlanTemplateItems(ctx, tx, allIDs)
	if err != nil {
		return err
	}
	for _, t := range templates {
		stats := adminPlanTemplateStats{ItemCount: len(t.Items)}
		unresolved := []string{}
		for i := range t.Items {
			info, ok := infoByID[t.Items[i].ItemID]
			if ok && info.Resolved {
				stats.ResolvedCount++
				stats.EstimatedMinutes += info.EstimatedMinutes
				switch info.Difficulty {
				case "Easy":
					stats.Easy++
				case "Medium":
					stats.Medium++
				case "Hard":
					stats.Hard++
				}
			} else {
				unresolved = append(unresolved, t.Items[i].ItemID)
			}
			if ok {
				t.Items[i].Resolved = info.Resolved
				t.Items[i].Title = info.Title
				t.Items[i].Kind = info.Kind
				t.Items[i].Difficulty = info.Difficulty
				t.Items[i].EstimatedMinutes = info.EstimatedMinutes
			}
		}
		stats.UnresolvedCount = stats.ItemCount - stats.ResolvedCount
		t.Stats = stats
		if includeItems {
			t.UnresolvedItemIDs = unresolved
		} else {
			t.Items = []adminPlanTemplateItem{}
			t.UnresolvedItemIDs = []string{}
		}
	}
	return nil
}

func (h *Handler) loadAdminPlanTemplate(ctx context.Context, tx pgx.Tx, id string) (*adminPlanTemplate, error) {
	if h.h2.Prep == nil || h.h2.Content == nil {
		return nil, errH2PortsUnavailable
	}
	p, err := h.h2.Prep.LoadPlanTemplate(ctx, tx, id)
	if err != nil || p == nil {
		return nil, err
	}
	out := fromH2PlanTemplate(p)
	if err := h.applyTemplateItemInfo(ctx, tx, []*adminPlanTemplate{out}, true); err != nil {
		return nil, err
	}
	return out, nil
}

func (h *Handler) listAdminPlanTemplates(ctx context.Context, query, status string) ([]adminPlanTemplate, error) {
	if h.h2.Prep == nil || h.h2.Content == nil {
		return nil, errH2PortsUnavailable
	}
	like := ""
	if query = strings.TrimSpace(query); query != "" {
		like = likeContains(query)
	}
	rows, err := h.h2.Prep.ListPlanTemplates(ctx, nil, like, status)
	if err != nil {
		return nil, err
	}
	out := make([]adminPlanTemplate, len(rows))
	ptrs := make([]*adminPlanTemplate, len(rows))
	tids := make([]string, len(rows))
	for i := range rows {
		out[i] = *fromH2PlanTemplate(&rows[i])
		ptrs[i] = &out[i]
		tids[i] = out[i].ID
	}
	if len(tids) == 0 {
		return out, nil
	}
	itemsByTID, err := h.h2.Prep.ListPlanTemplateItemIDs(ctx, nil, tids)
	if err != nil {
		return nil, err
	}
	for i := range out {
		raw := itemsByTID[out[i].ID]
		items := make([]adminPlanTemplateItem, len(raw))
		for j, it := range raw {
			items[j] = adminPlanTemplateItem{ItemID: it.ItemID, Position: it.Position}
		}
		out[i].Items = items
	}
	if err := h.applyTemplateItemInfo(ctx, nil, ptrs, false); err != nil {
		return nil, err
	}
	return out, nil
}

func (h *Handler) createAdminPlanTemplate(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	in planTemplateInput,
) (*adminPlanTemplate, error) {
	if h.h2.Prep == nil {
		return nil, errH2PortsUnavailable
	}
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return nil, &planTemplateStepError{msg: "create plan template failed", err: err}
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if err := h.h2.Prep.CreatePlanTemplateTx(ctx, tx, H2PlanTemplateInput{
		ID: in.ID, Title: in.Title, Tagline: in.Tagline, Icon: in.Icon,
		Accent: in.Accent, TargetMinutes: in.TargetMinutes, SortOrder: in.SortOrder,
	}); err != nil {
		if database.IsUniqueViolation(err) {
			return nil, errPlanTemplateIDExists
		}
		return nil, &planTemplateStepError{msg: "create plan template failed", err: err}
	}
	if err := h.h2.Prep.ReplacePlanTemplateItemsTx(ctx, tx, in.ID, in.ItemIDs); err != nil {
		return nil, &planTemplateStepError{msg: "create plan template items failed", err: err}
	}
	created, err := h.loadAdminPlanTemplate(ctx, tx, in.ID)
	if err != nil {
		return nil, &planTemplateStepError{msg: "read created plan template failed", err: err}
	}
	if err := insertAudit(ctx, tx, actor, r, auditEntry{
		Action: auditCreate, Resource: "plan_templates", RecordID: in.ID,
		Summary: "Created draft study-plan template " + in.ID, After: planTemplateAuditState(created),
	}); err != nil {
		return nil, &planTemplateStepError{msg: "plan template audit failed", err: err}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, &planTemplateStepError{msg: "create plan template failed", err: err}
	}
	return created, nil
}

func (h *Handler) updateAdminPlanTemplate(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	id string,
	in planTemplateInput,
) (*adminPlanTemplate, error) {
	if h.h2.Prep == nil {
		return nil, errH2PortsUnavailable
	}
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return nil, &planTemplateStepError{msg: "update plan template failed", err: err}
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	actual, err := h.h2.Prep.LockPlanTemplateTx(ctx, tx, id)
	if database.IsNoRows(err) {
		return nil, errPlanTemplateNotFound
	}
	if err != nil {
		return nil, &planTemplateStepError{msg: "lock plan template failed", err: err}
	}
	if in.ExpectedVersion <= 0 {
		return nil, errPlanTemplateVersionRequired
	}
	if actual != in.ExpectedVersion {
		return nil, errPlanTemplateVersionMismatch
	}
	before, err := h.loadAdminPlanTemplate(ctx, tx, id)
	if err != nil {
		return nil, &planTemplateStepError{msg: "read plan template failed", err: err}
	}
	if before.Status == "archived" {
		return nil, errPlanTemplateArchived
	}
	if before.IsFreeSet && !equalPlanTemplateItemIDs(planTemplateItemIDs(before), in.ItemIDs) {
		return nil, errPlanTemplateFreeSetFixed
	}
	if err := h.h2.Prep.UpdatePlanTemplateTx(ctx, tx, id, H2PlanTemplateInput{
		Title: in.Title, Tagline: in.Tagline, Icon: in.Icon,
		Accent: in.Accent, TargetMinutes: in.TargetMinutes, SortOrder: in.SortOrder,
	}); err != nil {
		return nil, &planTemplateStepError{msg: "update plan template failed", err: err}
	}
	if !before.IsFreeSet {
		if err := h.h2.Prep.ReplacePlanTemplateItemsTx(ctx, tx, id, in.ItemIDs); err != nil {
			return nil, &planTemplateStepError{msg: "update plan template items failed", err: err}
		}
	}
	after, err := h.loadAdminPlanTemplate(ctx, tx, id)
	if err != nil {
		return nil, &planTemplateStepError{msg: "read updated plan template failed", err: err}
	}
	if before.Status == "published" {
		if err := validatePublishablePlanTemplate(after); err != nil {
			return nil, &planTemplatePublishConflictError{err: err}
		}
	}
	if err := insertAudit(ctx, tx, actor, r, auditEntry{
		Action: auditUpdate, Resource: "plan_templates", RecordID: id,
		Summary: "Updated study-plan template " + id,
		Before:  planTemplateAuditState(before), After: planTemplateAuditState(after),
	}); err != nil {
		return nil, &planTemplateStepError{msg: "plan template audit failed", err: err}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, &planTemplateStepError{msg: "update plan template failed", err: err}
	}
	return after, nil
}
