package orbit

import (
	"context"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// AdminCommentFilter narrows admin comment queries.
type AdminCommentFilter struct {
	Like       string
	EntityType string
	Status     string
	ProfileID  string
}

// AdminCommentRow is one orbit comment row projected for admin moderation.
type AdminCommentRow struct {
	ID                 string
	EntityType         string
	EntityID           string
	ProfileID          *string
	Reaction           string
	Body               string
	CreatedAt          time.Time
	EditedAt           *time.Time
	DeletedAt          *time.Time
	DeletedByProfileID *string
}

// AdminCommentStats aggregates live/deleted orbit comment counts.
type AdminCommentStats struct {
	Total   int64
	Live    int64
	Deleted int64
	Last7d  int64
	Last30d int64
}

// AdminTopEntity ranks entities by combined comments and orbit reactions over 30d.
type AdminTopEntity struct {
	EntityType string
	EntityID   string
	Comments   int64
	Reactions  int64
}

// AdminReactionRow summarizes reactions per (entity_type, entity_id).
type AdminReactionRow struct {
	EntityType string
	EntityID   string
	Counts     map[string]int64
	Total      int64
	LastAt     *time.Time
}

const adminOrbitCommentCols = `c.id::text, c.entity_type, c.entity_id, c.profile_id::text,
  coalesce(c.reaction, ''), c.body, c.created_at, c.edited_at, c.deleted_at, c.deleted_by_profile_id::text`

func scanAdminComment(row interface{ Scan(...any) error }) (AdminCommentRow, error) {
	var c AdminCommentRow
	err := row.Scan(&c.ID, &c.EntityType, &c.EntityID, &c.ProfileID,
		&c.Reaction, &c.Body, &c.CreatedAt, &c.EditedAt, &c.DeletedAt, &c.DeletedByProfileID)
	return c, err
}

// HasOrbitCommentsTable checks whether public.orbit_comments exists.
func HasOrbitCommentsTable(ctx context.Context, pool *pgxpool.Pool) (bool, error) {
	var ok bool
	err := pool.QueryRow(ctx, `select to_regclass('public.orbit_comments') is not null`).Scan(&ok)
	return ok, err
}

// HasOrbitReactionsTable checks whether public.orbit_reactions exists.
func HasOrbitReactionsTable(ctx context.Context, pool *pgxpool.Pool) (bool, error) {
	var ok bool
	err := pool.QueryRow(ctx, `select to_regclass('public.orbit_reactions') is not null`).Scan(&ok)
	return ok, err
}

func adminCommentWhere(f AdminCommentFilter, add func(any) string) string {
	where := []string{"true"}
	switch f.Status {
	case "live":
		where = append(where, "c.deleted_at is null")
	case "deleted":
		where = append(where, "c.deleted_at is not null")
	}
	if f.EntityType != "" {
		where = append(where, "c.entity_type = "+add(f.EntityType))
	}
	if f.ProfileID != "" {
		where = append(where, "c.profile_id = "+add(f.ProfileID)+"::uuid")
	}
	if f.Like != "" {
		p := add(f.Like)
		where = append(where, "(c.body ilike "+p+` escape '\'`+" or c.entity_id ilike "+p+` escape '\'`+")")
	}
	return strings.Join(where, " and ")
}

// ListAdminComments returns a page of orbit comments matching f.
func ListAdminComments(ctx context.Context, pool *pgxpool.Pool, f AdminCommentFilter, limit, offset int, count bool) ([]AdminCommentRow, int, error) {
	args := []any{}
	add := func(v any) string {
		args = append(args, v)
		return "$" + strconv.Itoa(len(args))
	}
	from := ` from public.orbit_comments c where ` + adminCommentWhere(f, add)
	total := 0
	if count {
		if err := pool.QueryRow(ctx, `select count(*)`+from, args...).Scan(&total); err != nil {
			return nil, 0, err
		}
	}
	rows, err := pool.Query(ctx, `select `+adminOrbitCommentCols+from+
		` order by c.created_at desc, c.id desc limit `+add(limit)+` offset `+add(offset), args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	out := []AdminCommentRow{}
	for rows.Next() {
		c, err := scanAdminComment(rows)
		if err != nil {
			return nil, 0, err
		}
		out = append(out, c)
	}
	return out, total, rows.Err()
}

// GetAdminCommentByID fetches one orbit comment by UUID.
func GetAdminCommentByID(ctx context.Context, pool *pgxpool.Pool, id string) (AdminCommentRow, bool, error) {
	c, err := scanAdminComment(pool.QueryRow(ctx,
		`select `+adminOrbitCommentCols+` from public.orbit_comments c where c.id = $1::uuid`, id))
	if database.IsNoRows(err) {
		return c, false, nil
	}
	if err != nil {
		return c, false, err
	}
	return c, true, nil
}

// ListAdminThread returns live comments on the same entity ordered newest first.
func ListAdminThread(ctx context.Context, pool *pgxpool.Pool, entityType, entityID string, limit int) ([]AdminCommentRow, error) {
	rows, err := pool.Query(ctx, `select `+adminOrbitCommentCols+` from public.orbit_comments c
where c.entity_type = $1 and c.entity_id = $2 and c.deleted_at is null
order by c.created_at desc, c.id desc limit $3`, entityType, entityID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []AdminCommentRow{}
	for rows.Next() {
		c, err := scanAdminComment(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

// LockAdminCommentTx locks one orbit comment row for moderation updates.
func LockAdminCommentTx(ctx context.Context, tx pgx.Tx, id string) (AdminCommentRow, bool, error) {
	c, err := scanAdminComment(tx.QueryRow(ctx,
		`select `+adminOrbitCommentCols+` from public.orbit_comments c where c.id = $1::uuid for update of c`, id))
	if database.IsNoRows(err) {
		return c, false, nil
	}
	if err != nil {
		return c, false, err
	}
	return c, true, nil
}

// SoftDeleteAdminCommentTx soft-deletes a comment inside tx and returns the updated row.
func SoftDeleteAdminCommentTx(ctx context.Context, tx pgx.Tx, id, actorID string) (AdminCommentRow, error) {
	if _, err := tx.Exec(ctx,
		`update public.orbit_comments set deleted_at = now(), deleted_by_profile_id = $2::uuid where id = $1::uuid`,
		id, actorID); err != nil {
		return AdminCommentRow{}, err
	}
	return scanAdminComment(tx.QueryRow(ctx,
		`select `+adminOrbitCommentCols+` from public.orbit_comments c where c.id = $1::uuid`, id))
}

// RestoreAdminCommentTx clears soft-deletion inside tx and returns the updated row.
func RestoreAdminCommentTx(ctx context.Context, tx pgx.Tx, id string) (AdminCommentRow, error) {
	if _, err := tx.Exec(ctx,
		`update public.orbit_comments set deleted_at = null, deleted_by_profile_id = null where id = $1::uuid`,
		id); err != nil {
		return AdminCommentRow{}, err
	}
	return scanAdminComment(tx.QueryRow(ctx,
		`select `+adminOrbitCommentCols+` from public.orbit_comments c where c.id = $1::uuid`, id))
}

// QueryAdminOverview returns comment stats, orbit reaction counts, and top entities.
func QueryAdminOverview(ctx context.Context, pool *pgxpool.Pool, topLimit int) (AdminCommentStats, int64, int64, []AdminTopEntity, error) {
	var c AdminCommentStats
	if err := pool.QueryRow(ctx, `select count(*),
  count(*) filter (where deleted_at is null),
  count(*) filter (where deleted_at is not null),
  count(*) filter (where created_at >= now() - interval '7 days'),
  count(*) filter (where created_at >= now() - interval '30 days')
from public.orbit_comments`).Scan(&c.Total, &c.Live, &c.Deleted, &c.Last7d, &c.Last30d); err != nil {
		return c, 0, 0, nil, err
	}
	var orbitTotal, orbitLast7d int64
	if err := pool.QueryRow(ctx, `select count(*),
  count(*) filter (where created_at >= now() - interval '7 days') from public.orbit_reactions`).
		Scan(&orbitTotal, &orbitLast7d); err != nil {
		return c, 0, 0, nil, err
	}
	rows, err := pool.Query(ctx, `with c as (
  select entity_type, entity_id, count(*) as n from public.orbit_comments
  where deleted_at is null and created_at >= now() - interval '30 days' group by 1, 2
), r as (
  select entity_type, entity_id, count(*) as n from public.orbit_reactions
  where created_at >= now() - interval '30 days' group by 1, 2
)
select coalesce(c.entity_type, r.entity_type), coalesce(c.entity_id, r.entity_id),
  coalesce(c.n, 0), coalesce(r.n, 0)
from c full outer join r on r.entity_type = c.entity_type and r.entity_id = c.entity_id
order by coalesce(c.n, 0) + coalesce(r.n, 0) desc, 1, 2
limit $1`, topLimit)
	if err != nil {
		return c, 0, 0, nil, err
	}
	defer rows.Close()
	top := []AdminTopEntity{}
	for rows.Next() {
		var t AdminTopEntity
		if err := rows.Scan(&t.EntityType, &t.EntityID, &t.Comments, &t.Reactions); err != nil {
			return c, 0, 0, nil, err
		}
		top = append(top, t)
	}
	return c, orbitTotal, orbitLast7d, top, rows.Err()
}

// ListAdminReactions pages per-entity aggregates from public.orbit_reactions.
func ListAdminReactions(ctx context.Context, pool *pgxpool.Pool, entityType, like, sort string, page, size int) ([]AdminReactionRow, int, error) {
	args := []any{}
	add := func(v any) string {
		args = append(args, v)
		return "$" + strconv.Itoa(len(args))
	}
	where := []string{"true"}
	if entityType != "" {
		where = append(where, "entity_type = "+add(entityType))
	}
	if like != "" {
		where = append(where, "entity_id ilike "+add(like)+` escape '\'`)
	}
	base := `from public.orbit_reactions where ` + strings.Join(where, " and ")
	var total int
	if err := pool.QueryRow(ctx,
		`select count(*) from (select 1 `+base+` group by entity_type, entity_id) g`, args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	order := "total desc, last_at desc"
	if sort == "recent" {
		order = "last_at desc, total desc"
	}
	rows, err := pool.Query(ctx, `select entity_type, entity_id, counts, total, last_at from (
  select entity_type, entity_id,
    jsonb_object_agg(reaction, n) as counts, sum(n)::bigint as total, max(last_at) as last_at
  from (
    select entity_type, entity_id, reaction, count(*) as n, max(updated_at) as last_at `+base+`
    group by entity_type, entity_id, reaction
  ) per_reaction
  group by entity_type, entity_id
) agg order by `+order+`, entity_type, entity_id limit `+add(size)+` offset `+add((page-1)*size), args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	items := []AdminReactionRow{}
	for rows.Next() {
		var row AdminReactionRow
		if err := rows.Scan(&row.EntityType, &row.EntityID, &row.Counts, &row.Total, &row.LastAt); err != nil {
			return nil, 0, err
		}
		if row.Counts == nil {
			row.Counts = map[string]int64{}
		}
		items = append(items, row)
	}
	return items, total, rows.Err()
}
