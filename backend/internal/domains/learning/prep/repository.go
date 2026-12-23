package prep

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/learning/prep/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgtype"
)

// TemplateItemMeta holds catalog fields used to resolve prep plan templates.
type TemplateItemMeta struct {
	ID               string
	Kind             string
	Difficulty       string
	EstimatedMinutes int
	Resolved         bool
}

// TemplateItemResolver batch-resolves catalog metadata for template item IDs.
type TemplateItemResolver interface {
	ResolvePlanTemplateItemMeta(ctx context.Context, itemIDs []string) (map[string]TemplateItemMeta, error)
}

// RepositoryOption configures optional domain ports on a prep Repository.
type RepositoryOption func(*Repository)

// WithTemplateItemResolver wires content catalog resolution into prep templates.
func WithTemplateItemResolver(resolver TemplateItemResolver) RepositoryOption {
	return func(r *Repository) {
		r.itemMeta = resolver
	}
}

type Repository struct {
	db       *database.DB
	q        *sqlcgen.Queries
	itemMeta TemplateItemResolver
}

var (
	errCompletedItemNotInPlan = errors.New("completed item is not in plan")
	errTooManyPrepPlanItems   = errors.New("too many plan items")
)

func NewRepository(db *database.DB, opts ...RepositoryOption) *Repository {
	r := &Repository{db: db, q: sqlcgen.New(db.Pool())}
	for _, opt := range opts {
		if opt != nil {
			opt(r)
		}
	}
	return r
}

func mergePrepPlanItems(
	current []PrepPlanItem,
	itemIDs []string,
	completedSet map[string]bool,
) ([]PrepPlanItem, error) {
	currentCompleted := make(map[string]bool, len(current))
	for _, item := range current {
		currentCompleted[item.ItemID] = item.Completed
	}
	desiredIDs := itemIDs
	if desiredIDs == nil {
		desiredIDs = make([]string, len(current))
		for i, item := range current {
			desiredIDs[i] = item.ItemID
		}
	}
	desiredSet := make(map[string]bool, len(desiredIDs))
	for _, itemID := range desiredIDs {
		desiredSet[itemID] = true
	}
	for completedID := range completedSet {
		if !desiredSet[completedID] {
			return nil, errCompletedItemNotInPlan
		}
	}
	merged := make([]PrepPlanItem, len(desiredIDs))
	for pos, itemID := range desiredIDs {
		completed := currentCompleted[itemID]
		if completedSet != nil {
			completed = completedSet[itemID]
		}
		merged[pos] = PrepPlanItem{ItemID: itemID, Position: pos, Completed: completed}
	}
	return merged, nil
}

func appendPrepPlanItems(current []PrepPlanItem, requested []string) ([]PrepPlanItem, error) {
	merged := append([]PrepPlanItem(nil), current...)
	seen := make(map[string]bool, len(current)+len(requested))
	for i := range merged {
		seen[merged[i].ItemID] = true
		merged[i].Position = i
	}
	for _, id := range requested {
		if seen[id] {
			continue
		}
		seen[id] = true
		merged = append(merged, PrepPlanItem{ItemID: id, Position: len(merged)})
	}
	if len(merged) > maxPrepPlanItems {
		return nil, errTooManyPrepPlanItems
	}
	return merged, nil
}

func (r *Repository) ListPrepPlans(ctx context.Context, ownerID string) ([]PrepPlanSummary, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	rows, err := r.q.ListPrepPlanSummaries(ctx, uid)
	if err != nil {
		return nil, err
	}
	out := make([]PrepPlanSummary, len(rows))
	for i, row := range rows {
		out[i] = PrepPlanSummary{
			ID:               row.ID,
			Title:            row.Title,
			Origin:           row.Origin,
			SourceTemplateID: row.SourceTemplateID.String,
			ItemCount:        int(row.ItemCount),
			ItemIDs:          row.ItemIds,
			CompletedCount:   int(row.CompletedCount),
			UpdatedAt:        database.PgTimestamptzTime(row.UpdatedAt),
			ArchivedAt:       prepArchivedAt(row.ArchivedAt),
		}
	}
	return out, nil
}

func (r *Repository) ListFullPrepPlans(ctx context.Context, ownerID string) ([]PrepPlan, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	rows, err := r.q.ListFullPrepPlans(ctx, uid)
	if err != nil {
		return nil, err
	}
	out := make([]PrepPlan, len(rows))
	for i, row := range rows {
		plan, err := prepPlanFromFullRow(row)
		if err != nil {
			return nil, err
		}
		out[i] = plan
	}
	return out, nil
}

// ListPlanTemplates assembles the published template catalog from two bulk
// queries (headers and item refs) plus one batch catalog metadata lookup.
func (r *Repository) ListPlanTemplates(ctx context.Context) ([]PlanTemplate, error) {
	rows, err := r.q.ListPlanTemplates(ctx)
	if err != nil {
		return nil, err
	}
	itemRefs, err := r.q.ListAllPlanTemplateItemRefs(ctx)
	if err != nil {
		return nil, err
	}
	seen := make(map[string]struct{}, len(itemRefs))
	uniqueIDs := make([]string, 0, len(itemRefs))
	for _, ref := range itemRefs {
		if _, ok := seen[ref.ItemID]; !ok {
			seen[ref.ItemID] = struct{}{}
			uniqueIDs = append(uniqueIDs, ref.ItemID)
		}
	}
	var metaByID map[string]TemplateItemMeta
	if r.itemMeta != nil && len(uniqueIDs) > 0 {
		metaByID, err = r.itemMeta.ResolvePlanTemplateItemMeta(ctx, uniqueIDs)
		if err != nil {
			return nil, err
		}
	}
	itemsByTemplate := make(map[string][]string, len(rows))
	statsByTemplate := make(map[string]PlanTemplateStats, len(rows))
	for _, ref := range itemRefs {
		stat := statsByTemplate[ref.TemplateID]
		stat.ItemCount++
		if meta, ok := metaByID[ref.ItemID]; ok {
			if meta.Resolved {
				stat.ResolvedCount++
				stat.EstimatedMinutes += meta.EstimatedMinutes
				switch meta.Difficulty {
				case "Easy":
					stat.Easy++
				case "Medium":
					stat.Medium++
				case "Hard":
					stat.Hard++
				}
				if ref.TemplatePublished.Valid && ref.TemplatePublished.Bool {
					itemsByTemplate[ref.TemplateID] = append(itemsByTemplate[ref.TemplateID], ref.ItemID)
				}
			}
		}
		statsByTemplate[ref.TemplateID] = stat
	}
	out := make([]PlanTemplate, len(rows))
	for i, row := range rows {
		tpl := PlanTemplate{
			ID:        row.ID,
			Title:     row.Title,
			Tagline:   row.Tagline,
			Icon:      row.Icon,
			SortOrder: int(row.SortOrder),
			ItemIDs:   itemsByTemplate[row.ID],
			IsFreeSet: row.IsFreeSet,
			Stats:     statsByTemplate[row.ID],
		}
		if tpl.ItemIDs == nil {
			tpl.ItemIDs = []string{}
		}
		if row.Accent.Valid {
			accent := row.Accent.String
			tpl.Accent = &accent
		}
		if row.TargetMinutes.Valid {
			minutes := int(row.TargetMinutes.Int32)
			tpl.TargetMinutes = &minutes
		}
		out[i] = tpl
	}
	return out, nil
}

func (r *Repository) CreatePrepPlan(
	ctx context.Context,
	ownerID, title, origin string,
	sourceTemplateID *string,
	generationParams json.RawMessage,
	itemIDs []string,
) (*PrepPlan, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	qtx := r.q.WithTx(tx)
	row, err := qtx.CreatePrepPlan(ctx, sqlcgen.CreatePrepPlanParams{
		OwnerProfileID:   uid,
		Title:            title,
		Origin:           origin,
		SourceTemplateID: database.OptionalText(sourceTemplateID),
		GenerationParams: generationParams,
	})
	if err != nil {
		return nil, err
	}
	plan := prepPlanFromCreate(row)
	if len(itemIDs) > 0 {
		planID, err := database.ParseUUID(plan.ID)
		if err != nil {
			return nil, err
		}
		positions := make([]int32, len(itemIDs))
		completed := make([]bool, len(itemIDs))
		plan.Items = make([]PrepPlanItem, len(itemIDs))
		for pos, itemID := range itemIDs {
			positions[pos] = int32(pos)
			plan.Items[pos] = PrepPlanItem{ItemID: itemID, Position: pos}
		}
		if err := qtx.InsertPrepPlanItems(ctx, sqlcgen.InsertPrepPlanItemsParams{
			PlanID: planID, ItemIds: itemIDs, Positions: positions, Completed: completed,
		}); err != nil {
			return nil, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return &plan, nil
}

func (r *Repository) GetPrepPlan(ctx context.Context, id, ownerID string) (*PrepPlan, error) {
	planID, ok := database.ResourceUUID(id)
	if !ok {
		// Malformed client ids (e.g. guest "local-…" pointers) are absences, not 500s.
		return nil, nil
	}
	ownerUUID, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	header, err := r.q.GetPrepPlanHeader(ctx, sqlcgen.GetPrepPlanHeaderParams{
		ID:             planID,
		OwnerProfileID: ownerUUID,
	})
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	plan := prepPlanFromHeader(header)
	items, err := r.q.ListPrepPlanItems(ctx, planID)
	if err != nil {
		return nil, err
	}
	plan.Items = prepItemsFromRows(items)
	return &plan, nil
}

func (r *Repository) UpdatePrepPlan(
	ctx context.Context,
	id, ownerID string,
	title, notes *string,
	itemIDs []string,
	completedSet map[string]bool,
) (*PrepPlan, bool, error) {
	planID, ok := database.ResourceUUID(id)
	if !ok {
		return nil, false, nil
	}
	ownerUUID, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, false, err
	}

	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	qtx := r.q.WithTx(tx)
	header, err := qtx.UpdatePrepPlanMeta(ctx, sqlcgen.UpdatePrepPlanMetaParams{
		ID:             planID,
		OwnerProfileID: ownerUUID,
		Title:          database.OptionalText(title),
		Notes:          database.OptionalText(notes),
	})
	if database.IsNoRows(err) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	plan := prepPlanFromUpdate(header)

	items, err := qtx.ListPrepPlanItems(ctx, planID)
	if err != nil {
		return nil, false, err
	}
	currentItems := prepItemsFromRows(items)
	if itemIDs != nil || completedSet != nil {
		plan.Items, err = mergePrepPlanItems(currentItems, itemIDs, completedSet)
		if err != nil {
			return nil, false, err
		}
		if err := replacePrepPlanItems(ctx, qtx, planID, plan.Items); err != nil {
			return nil, false, err
		}
	} else {
		plan.Items = currentItems
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, false, err
	}
	return &plan, true, nil
}

// AppendPrepPlanItems repairs an older Free Practice clone without replacing
// concurrent completion writes or removing items already in the learner's plan.
func (r *Repository) AppendPrepPlanItems(
	ctx context.Context, id, ownerID string, requested []string,
) (*PrepPlan, bool, error) {
	planID, ok := database.ResourceUUID(id)
	if !ok {
		return nil, false, nil
	}
	ownerUUID, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, false, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	qtx := r.q.WithTx(tx)
	header, err := qtx.UpdatePrepPlanMeta(ctx, sqlcgen.UpdatePrepPlanMetaParams{
		ID: planID, OwnerProfileID: ownerUUID,
	})
	if database.IsNoRows(err) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	rows, err := qtx.ListPrepPlanItems(ctx, planID)
	if err != nil {
		return nil, false, err
	}
	merged, err := appendPrepPlanItems(prepItemsFromRows(rows), requested)
	if err != nil {
		return nil, false, err
	}
	if err := replacePrepPlanItems(ctx, qtx, planID, merged); err != nil {
		return nil, false, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, false, err
	}
	plan := prepPlanFromUpdate(header)
	plan.Items = merged
	return &plan, true, nil
}

// replacePrepPlanItems rewrites a plan's item rows inside the caller's
// transaction. Positions come from the items, which every caller has already
// numbered 0..n-1 in order.
func replacePrepPlanItems(ctx context.Context, qtx *sqlcgen.Queries, planID pgtype.UUID, items []PrepPlanItem) error {
	if err := qtx.DeletePrepPlanItems(ctx, planID); err != nil {
		return err
	}
	if len(items) == 0 {
		return nil
	}
	ids := make([]string, len(items))
	positions := make([]int32, len(items))
	completed := make([]bool, len(items))
	for i, item := range items {
		ids[i], positions[i], completed[i] = item.ItemID, int32(item.Position), item.Completed
	}
	return qtx.InsertPrepPlanItems(ctx, sqlcgen.InsertPrepPlanItemsParams{
		PlanID: planID, ItemIds: ids, Positions: positions, Completed: completed,
	})
}

// ApplyPrepPlanCompletion flips completion for the named items only. Bumping
// the plan header first takes its row lock (owner-scoped), which is the same
// lock UpdatePrepPlan's full replace holds, so a delta never interleaves with
// a replace's delete-and-reinsert of the item rows.
func (r *Repository) ApplyPrepPlanCompletion(
	ctx context.Context,
	id, ownerID string,
	add, remove []string,
) (*PrepPlan, bool, error) {
	planID, ok := database.ResourceUUID(id)
	if !ok {
		return nil, false, nil
	}
	ownerUUID, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, false, err
	}

	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	qtx := r.q.WithTx(tx)
	header, err := qtx.UpdatePrepPlanMeta(ctx, sqlcgen.UpdatePrepPlanMetaParams{
		ID:             planID,
		OwnerProfileID: ownerUUID,
	})
	if database.IsNoRows(err) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	plan := prepPlanFromUpdate(header)

	if len(add) > 0 || len(remove) > 0 {
		if add == nil {
			add = []string{}
		}
		if remove == nil {
			remove = []string{}
		}
		if _, err := tx.Exec(ctx, `
update public.prep_plan_items i
set completed = (i.item_id = any($3::text[]))
where i.plan_id = $1::uuid
  and (i.item_id = any($3::text[]) or i.item_id = any($4::text[]))
  and exists (
    select 1 from public.prep_plans p
    where p.id = i.plan_id and p.owner_profile_id = $2::uuid
  )`, planID, ownerUUID, add, remove); err != nil {
			return nil, false, err
		}
	}

	items, err := qtx.ListPrepPlanItems(ctx, planID)
	if err != nil {
		return nil, false, err
	}
	plan.Items = prepItemsFromRows(items)
	if err := tx.Commit(ctx); err != nil {
		return nil, false, err
	}
	return &plan, true, nil
}

func (r *Repository) DeletePrepPlan(ctx context.Context, id, ownerID string) (bool, error) {
	planID, ok := database.ResourceUUID(id)
	if !ok {
		return false, nil
	}
	ownerUUID, err := database.ParseUUID(ownerID)
	if err != nil {
		return false, err
	}
	n, err := r.q.DeletePrepPlan(ctx, sqlcgen.DeletePrepPlanParams{
		ID:             planID,
		OwnerProfileID: ownerUUID,
	})
	if err != nil {
		return false, err
	}
	return n > 0, nil
}

// UpdatePrepPlanArchived files a plan away or brings it back. It reports false
// when the plan does not exist or belongs to someone else. Archiving keeps
// the first archived time and never touches updated_at.
func (r *Repository) UpdatePrepPlanArchived(
	ctx context.Context, id, ownerID string, archived bool,
) (*time.Time, bool, error) {
	planID, ok := database.ResourceUUID(id)
	if !ok {
		return nil, false, nil
	}
	ownerUUID, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, false, err
	}
	at, err := r.q.SetPrepPlanArchived(ctx, sqlcgen.SetPrepPlanArchivedParams{
		Archived:       archived,
		ID:             planID,
		OwnerProfileID: ownerUUID,
	})
	if database.IsNoRows(err) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	return prepArchivedAt(at), true, nil
}
