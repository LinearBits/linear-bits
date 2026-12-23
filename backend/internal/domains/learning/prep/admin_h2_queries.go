package prep

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Canonical schema-qualified table names owned by domains/learning/prep for
// the admin resource explorer.
const (
	AdminTablePrepPlans         = "public.prep_plans"
	AdminTablePlanTemplates     = "public.plan_templates"
	AdminTablePlanTemplateItems = "public.plan_template_items"
)

// AdminPlanTemplateQuerier is satisfied by both *pgxpool.Pool and pgx.Tx.
type AdminPlanTemplateQuerier interface {
	Query(context.Context, string, ...any) (pgx.Rows, error)
	QueryRow(context.Context, string, ...any) pgx.Row
}

// AdminPlanTemplateStats summarizes item resolution and difficulty breakdown.
type AdminPlanTemplateStats struct {
	ItemCount        int
	ResolvedCount    int
	UnresolvedCount  int
	EstimatedMinutes int
	Easy             int
	Medium           int
	Hard             int
}

// AdminPlanTemplateItem is one ordered item entry within a plan template.
type AdminPlanTemplateItem struct {
	ItemID           string
	Position         int
	Resolved         bool
	Title            string
	Kind             string
	Difficulty       string
	EstimatedMinutes int
}

// AdminPlanTemplate is the full plan template representation for admin console CRUD.
type AdminPlanTemplate struct {
	ID                  string
	Title               string
	Tagline             string
	Icon                string
	Accent              *string
	TargetMinutes       *int
	SortOrder           int
	IsFreeSet           bool
	PublishedAt         *time.Time
	ArchivedAt          *time.Time
	CreatedAt           time.Time
	UpdatedAt           time.Time
	Version             int64
	ReferencedPlanCount int
	Stats               AdminPlanTemplateStats
	Items               []AdminPlanTemplateItem
	UnresolvedItemIDs   []string
}

// AdminPlanTemplateInput carries mutable fields for create/update.
type AdminPlanTemplateInput struct {
	ID            string
	Title         string
	Tagline       string
	Icon          string
	Accent        *string
	TargetMinutes *int
	SortOrder     int
}

// AdminPlanTemplateOrderRow captures locked template order state for reordering.
type AdminPlanTemplateOrderRow struct {
	ID        string
	Version   int64
	SortOrder int
}

const adminPlanTemplateSelectSQL = `
select
  t.id, t.title, t.tagline, t.icon, t.accent, t.target_minutes,
  t.sort_order, t.is_free_set, t.published_at, t.archived_at,
  t.created_at, t.updated_at, t.version,
  coalesce(rc.referenced_plan_count, 0)::int
from public.plan_templates t
left join (
  select source_template_id as template_id, count(*)::int as referenced_plan_count
  from public.prep_plans
  where source_template_id is not null
  group by source_template_id
) rc on rc.template_id = t.id`

func scanAdminPlanTemplateRow(row interface{ Scan(...any) error }) (*AdminPlanTemplate, error) {
	var out AdminPlanTemplate
	var accent *string
	var targetMinutes *int
	if err := row.Scan(
		&out.ID, &out.Title, &out.Tagline, &out.Icon, &accent, &targetMinutes,
		&out.SortOrder, &out.IsFreeSet, &out.PublishedAt, &out.ArchivedAt,
		&out.CreatedAt, &out.UpdatedAt, &out.Version, &out.ReferencedPlanCount,
	); err != nil {
		return nil, err
	}
	out.Accent = accent
	out.TargetMinutes = targetMinutes
	out.Items = []AdminPlanTemplateItem{}
	out.UnresolvedItemIDs = []string{}
	return &out, nil
}

// LoadAdminPlanTemplate returns one template with ordered item IDs, or nil when not found.
func LoadAdminPlanTemplate(ctx context.Context, q AdminPlanTemplateQuerier, id string) (*AdminPlanTemplate, error) {
	out, err := scanAdminPlanTemplateRow(q.QueryRow(ctx, adminPlanTemplateSelectSQL+` where t.id = $1`, id))
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	rows, err := q.Query(ctx, `
select ti.item_id, ti.position
from public.plan_template_items ti
where ti.template_id = $1
order by ti.position asc, ti.item_id asc`, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var item AdminPlanTemplateItem
		if err := rows.Scan(&item.ItemID, &item.Position); err != nil {
			return nil, err
		}
		out.Items = append(out.Items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return out, nil
}

// ListAdminPlanTemplateItemIDs returns ordered (template_id -> []item_id) for the given templates.
func ListAdminPlanTemplateItemIDs(ctx context.Context, q AdminPlanTemplateQuerier, templateIDs []string) (map[string][]AdminPlanTemplateItem, error) {
	out := make(map[string][]AdminPlanTemplateItem, len(templateIDs))
	if len(templateIDs) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select template_id, item_id, position
from public.plan_template_items
where template_id = any($1::text[])
order by template_id asc, position asc, item_id asc`, templateIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var tid string
		var item AdminPlanTemplateItem
		if err := rows.Scan(&tid, &item.ItemID, &item.Position); err != nil {
			return nil, err
		}
		out[tid] = append(out[tid], item)
	}
	return out, rows.Err()
}

// ListAdminPlanTemplates lists templates filtered by optional LIKE pattern and status.
func ListAdminPlanTemplates(ctx context.Context, q AdminPlanTemplateQuerier, likePattern, status string) ([]AdminPlanTemplate, error) {
	args := []any{}
	where := []string{"true"}
	if likePattern != "" {
		args = append(args, likePattern)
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
	rows, err := q.Query(ctx, adminPlanTemplateSelectSQL+" where "+strings.Join(where, " and ")+" order by t.sort_order asc, t.id asc", args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []AdminPlanTemplate{}
	for rows.Next() {
		row, err := scanAdminPlanTemplateRow(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, *row)
	}
	return out, rows.Err()
}

// ReplaceAdminPlanTemplateItemsTx replaces the ordered item list for template id.
func ReplaceAdminPlanTemplateItemsTx(ctx context.Context, tx pgx.Tx, id string, itemIDs []string) error {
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

// LockAdminPlanTemplateTx locks a template row and returns its current version.
func LockAdminPlanTemplateTx(ctx context.Context, tx pgx.Tx, id string) (int64, error) {
	var version int64
	err := tx.QueryRow(ctx, `select version from public.plan_templates where id = $1 for update`, id).Scan(&version)
	return version, err
}

// CreateAdminPlanTemplateTx inserts a new draft template row inside tx.
func CreateAdminPlanTemplateTx(ctx context.Context, tx pgx.Tx, in AdminPlanTemplateInput) error {
	_, err := tx.Exec(ctx, `
insert into public.plan_templates
  (id, title, tagline, icon, accent, target_minutes, sort_order, published_at, archived_at, version, updated_at)
values ($1, $2, $3, $4, $5, $6, $7, null, null, 1, now())`,
		in.ID, in.Title, in.Tagline, in.Icon, in.Accent, in.TargetMinutes, in.SortOrder)
	return err
}

// UpdateAdminPlanTemplateTx updates mutable fields and bumps version inside tx.
func UpdateAdminPlanTemplateTx(ctx context.Context, tx pgx.Tx, id string, in AdminPlanTemplateInput) error {
	_, err := tx.Exec(ctx, `
update public.plan_templates
set title = $2, tagline = $3, icon = $4, accent = $5, target_minutes = $6,
    sort_order = $7, updated_at = now(), version = version + 1
where id = $1`, id, in.Title, in.Tagline, in.Icon, in.Accent, in.TargetMinutes, in.SortOrder)
	return err
}

// PublishAdminPlanTemplateTx marks a template published inside tx.
func PublishAdminPlanTemplateTx(ctx context.Context, tx pgx.Tx, id string) error {
	_, err := tx.Exec(ctx, `
update public.plan_templates
set published_at = now(), archived_at = null, updated_at = now(), version = version + 1
where id = $1`, id)
	return err
}

// ArchiveAdminPlanTemplateTx marks a template archived inside tx.
func ArchiveAdminPlanTemplateTx(ctx context.Context, tx pgx.Tx, id string) error {
	_, err := tx.Exec(ctx, `
update public.plan_templates
set published_at = null, archived_at = now(), updated_at = now(), version = version + 1
where id = $1`, id)
	return err
}

// RestoreAdminPlanTemplateTx clears archived_at inside tx.
func RestoreAdminPlanTemplateTx(ctx context.Context, tx pgx.Tx, id string) error {
	_, err := tx.Exec(ctx, `
update public.plan_templates
set archived_at = null, updated_at = now(), version = version + 1
where id = $1`, id)
	return err
}

// DeleteAdminPlanTemplateTx deletes a template row inside tx.
func DeleteAdminPlanTemplateTx(ctx context.Context, tx pgx.Tx, id string) error {
	_, err := tx.Exec(ctx, `delete from public.plan_templates where id = $1`, id)
	return err
}

// LockAllAdminPlanTemplatesForReorderTx locks all templates for atomic reordering.
func LockAllAdminPlanTemplatesForReorderTx(ctx context.Context, tx pgx.Tx) ([]AdminPlanTemplateOrderRow, error) {
	rows, err := tx.Query(ctx, `select id, version, sort_order from public.plan_templates order by id for update`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []AdminPlanTemplateOrderRow
	for rows.Next() {
		var r AdminPlanTemplateOrderRow
		if err := rows.Scan(&r.ID, &r.Version, &r.SortOrder); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

// ReorderAdminPlanTemplatesTx persists the new sort order across all templates.
func ReorderAdminPlanTemplatesTx(ctx context.Context, tx pgx.Tx, orderedIDs []string) error {
	batch := &pgx.Batch{}
	for i, id := range orderedIDs {
		batch.Queue(`
update public.plan_templates
set sort_order = $2, updated_at = now(), version = version + 1
where id = $1`, id, i*10)
	}
	return tx.SendBatch(ctx, batch).Close()
}

// CountPlansForProfileIfExists returns the profile's prep-plan count, or nil
// when the table has not been migrated yet.
func CountPlansForProfileIfExists(ctx context.Context, pool *pgxpool.Pool, uid pgtype.UUID) (*int, error) {
	var exists bool
	if err := pool.QueryRow(ctx, `select to_regclass('public.prep_plans') is not null`).Scan(&exists); err != nil {
		return nil, err
	}
	if !exists {
		return nil, nil
	}
	var n int
	if err := pool.QueryRow(ctx, `select count(*)::int from public.prep_plans where owner_profile_id = $1`, uid).Scan(&n); err != nil {
		return nil, err
	}
	return &n, nil
}

// CountPlansForExport counts prep_plans rows owned by uid.
func CountPlansForExport(ctx context.Context, pool *pgxpool.Pool, uid pgtype.UUID) (int64, error) {
	var n int64
	err := pool.QueryRow(ctx, `select count(*) from public.prep_plans where owner_profile_id = $1`, uid).Scan(&n)
	return n, err
}
