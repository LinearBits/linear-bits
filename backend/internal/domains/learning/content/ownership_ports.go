package content

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

// ItemVersionCourse holds content_version and course_id for a catalog item.
type ItemVersionCourse struct {
	ContentVersion string
	CourseID       string
}

// MemoryRoomSpecMeta holds indexed memory room spec metadata.
type MemoryRoomSpecMeta struct {
	CreatedAt    time.Time
	UpdatedAt    time.Time
	SourceDigest string
}

// PrereqEdgeRow is one authored (item_id, prereq_id) prerequisite edge.
type PrereqEdgeRow struct {
	ItemID   string
	PrereqID string
}

// CourseEvidenceCatalogItem is one live required item in a course.
type CourseEvidenceCatalogItem struct {
	CourseID       string
	ItemID         string
	Kind           string
	ContentVersion string
	PassPct        int
	ProblemKey     string
	PluginKey      string
}

// RewardTopicProblems describes a live topic's published problem items.
type RewardTopicProblems struct {
	TopicID string
	Items   []RewardTopicProblemItem
}

// RewardTopicProblemItem holds id, canonical problem_id, and content_version.
type RewardTopicProblemItem struct {
	ItemID         string
	ProblemKey     string
	ContentVersion string
}

// ProblemAliasIDs returns ref plus linked item/problem IDs for dual-id lookups.
func (r *Repository) ProblemAliasIDs(ctx context.Context, ref string) ([]string, error) {
	ref = strings.TrimSpace(ref)
	if ref == "" {
		return nil, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
select id from (
  select $1::text as id
  union select i.id from public.items i where nullif(i.problem_id, '') = $1
  union select nullif(i.problem_id, '') from public.items i where i.id = $1
) u where id is not null`, ref)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out = append(out, id)
	}
	return out, rows.Err()
}

// ProblemAliasIDsByItems returns aliases keyed by each requested item ID.
func (r *Repository) ProblemAliasIDsByItems(ctx context.Context, itemIDs []string) (map[string][]string, error) {
	out := make(map[string][]string)
	if len(itemIDs) == 0 {
		return out, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
select req.id, alias.id
from unnest($1::text[]) as req(id)
join lateral (
  select nullif(i.problem_id, '') as id from public.items i where i.id = req.id
  union
  select i.id from public.items i where i.problem_id = req.id and i.archived_at is null
) alias on alias.id is not null and alias.id <> req.id
order by req.id, alias.id`, itemIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var itemID, alias string
		if err := rows.Scan(&itemID, &alias); err != nil {
			return nil, err
		}
		out[itemID] = append(out[itemID], alias)
	}
	return out, rows.Err()
}

// ProblemActiveAliasIDs returns ref plus its linked problem_id and live item ids.
func (r *Repository) ProblemActiveAliasIDs(ctx context.Context, ref string) ([]string, error) {
	ref = strings.TrimSpace(ref)
	if ref == "" {
		return nil, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
select distinct id from (
  select $1::text as id
  union all
  select i.problem_id from public.items i
    where i.id = $1 and i.problem_id is not null and i.problem_id <> ''
  union all
  select i.id from public.items i
    where i.problem_id = $1 and i.archived_at is null
) u`, ref)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out = append(out, id)
	}
	return out, rows.Err()
}

// ProblemItemIDsByRef returns all problem-kind item IDs matching problemID or itemID.
func (r *Repository) ProblemItemIDsByRef(ctx context.Context, problemID, itemID string) ([]string, error) {
	rows, err := r.db.Pool().Query(ctx, `
select i.id
from public.items i
where i.kind = 'problem'
  and (i.id = $2 or coalesce(nullif(i.problem_id, ''), i.id) = $1)`,
		problemID, itemID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out = append(out, id)
	}
	return out, rows.Err()
}

// CatalogEntityVisible reports whether a catalog item, course, or topic is live and reachable.
func (r *Repository) CatalogEntityVisible(ctx context.Context, kind, entityID string) (bool, error) {
	var query string
	switch kind {
	case "item", "memory-room":
		query = `
select exists (
  select 1
  from public.items i
  join public.courses c on c.id = i.course_id and c.archived_at is null
  left join public.topics t
    on t.id = i.topic_id and t.course_id = i.course_id and t.archived_at is null
  left join public.problems p on p.id = coalesce(nullif(i.problem_id, ''), i.id) and p.archived_at is null
  where i.id = $1
    and i.archived_at is null
    and i.published_at is not null
    and (i.topic_id is null or t.id is not null)
    and (i.kind <> 'problem' or p.id is not null))`
	case "course":
		query = `select exists (select 1 from public.courses where id = $1 and archived_at is null)`
	case "topic":
		query = `
select exists (
  select 1
  from public.topics t
  join public.courses c on c.id = t.course_id and c.archived_at is null
  where t.id = $1 and t.archived_at is null)`
	default:
		return false, nil
	}
	var visible bool
	err := r.db.Pool().QueryRow(ctx, query, entityID).Scan(&visible)
	return visible, err
}

// ItemVersionsAndCourses returns content_version and course_id keyed by item ID.
func (r *Repository) ItemVersionsAndCourses(ctx context.Context, itemIDs []string) (map[string]ItemVersionCourse, error) {
	out := make(map[string]ItemVersionCourse, len(itemIDs))
	if len(itemIDs) == 0 {
		return out, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
select i.id,
       left(coalesce(nullif(btrim(i.content_version), ''), '1'), 80),
       coalesce(i.course_id, '')
from public.items i
where i.id = any($1::text[])`, itemIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var info ItemVersionCourse
		if err := rows.Scan(&id, &info.ContentVersion, &info.CourseID); err != nil {
			return nil, err
		}
		out[id] = info
	}
	return out, rows.Err()
}

// PublishedReadingIDs returns the subset of itemIDs that are live published readings.
func (r *Repository) PublishedReadingIDs(ctx context.Context, itemIDs []string) (map[string]struct{}, error) {
	out := make(map[string]struct{}, len(itemIDs))
	if len(itemIDs) == 0 {
		return out, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
select i.id
from public.items i
join public.courses c on c.id = i.course_id and c.archived_at is null
left join public.topics t on t.id = i.topic_id and t.course_id = i.course_id
where i.id = any($1::text[])
  and i.kind = 'reading'
  and i.archived_at is null
  and i.published_at is not null
  and (i.topic_id is null or (t.id is not null and t.archived_at is null))`, itemIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out[id] = struct{}{}
	}
	return out, rows.Err()
}

// PublishedCatalogItemIDs returns the subset of itemIDs that are live published catalog items.
func (r *Repository) PublishedCatalogItemIDs(ctx context.Context, itemIDs []string) (map[string]struct{}, error) {
	out := make(map[string]struct{}, len(itemIDs))
	if len(itemIDs) == 0 {
		return out, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
select i.id
from public.items i
join public.courses c on c.id = i.course_id and c.archived_at is null
left join public.topics t on t.id = i.topic_id and t.course_id = i.course_id
left join public.problems p on p.id = i.problem_id
where i.id = any($1::text[])
  and i.archived_at is null
  and i.published_at is not null
  and (i.topic_id is null or (t.id is not null and t.archived_at is null))
  and (i.kind <> 'problem' or (p.id is not null and p.archived_at is null))`, itemIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out[id] = struct{}{}
	}
	return out, rows.Err()
}

// ReviewGradeEligibleProblem reports whether problemID refers to a live published problem item.
func (r *Repository) ReviewGradeEligibleProblem(ctx context.Context, problemID string) (bool, error) {
	var eligible bool
	err := r.db.Pool().QueryRow(ctx, `
select exists (
  select 1
  from public.items i
  join public.courses c on c.id = i.course_id and c.archived_at is null
  join public.problems p on p.id = i.problem_id and p.archived_at is null
  left join public.topics t on t.id = i.topic_id and t.course_id = i.course_id
  where (i.id = $1 or i.problem_id = $1) and i.kind = 'problem'
    and i.archived_at is null and i.published_at is not null
    and (i.topic_id is null or (t.id is not null and t.archived_at is null))
)`, problemID).Scan(&eligible)
	return eligible, err
}

// ProblemRevision returns the RFC3339Nano updated_at stamp for a live problem.
func (r *Repository) ProblemRevision(ctx context.Context, problemID string) (string, error) {
	var updatedAt time.Time
	err := r.db.Pool().QueryRow(ctx,
		`select updated_at from public.problems where id = $1 and archived_at is null`,
		problemID,
	).Scan(&updatedAt)
	if err != nil {
		return "", err
	}
	return updatedAt.UTC().Format(time.RFC3339Nano), nil
}

// MemoryRoomSpecMetadata returns indexed room metadata or (nil, nil) when absent.
func (r *Repository) MemoryRoomSpecMetadata(ctx context.Context, itemID string) (*MemoryRoomSpecMeta, error) {
	var m MemoryRoomSpecMeta
	err := r.db.Pool().QueryRow(ctx, `
select created_at, updated_at, source_digest
from public.memory_room_specs where item_id = $1`, itemID).Scan(&m.CreatedAt, &m.UpdatedAt, &m.SourceDigest)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &m, nil
}

// KnownProblemPlugins reports which IDs match a problem, plugin, animation, or problem item.
func (r *Repository) KnownProblemPlugins(ctx context.Context, ids []string) (map[string]bool, error) {
	out := make(map[string]bool, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
select q.id,
  exists (select 1 from public.problems where id = q.id or plugin_id = q.id)
  or exists (select 1 from public.problem_animations where animation_id = q.id)
  or exists (select 1 from public.items where id = q.id and kind = 'problem')
from unnest($1::text[]) as q(id)`, ids)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var known bool
		if err := rows.Scan(&id, &known); err != nil {
			return nil, err
		}
		out[id] = known
	}
	return out, rows.Err()
}

// PrimaryTagsByProblemIDs returns the alphabetically-first tag_id per problem (or absent if untagged).
func (r *Repository) PrimaryTagsByProblemIDs(ctx context.Context, problemIDs []string) (map[string]string, error) {
	out := make(map[string]string, len(problemIDs))
	if len(problemIDs) == 0 {
		return out, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
select pt.problem_id, min(pt.tag_id)
from public.problem_tags pt
where pt.problem_id = any($1::text[])
group by pt.problem_id`, problemIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var problemID, tag string
		if err := rows.Scan(&problemID, &tag); err != nil {
			return nil, err
		}
		out[problemID] = tag
	}
	return out, rows.Err()
}
