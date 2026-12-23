package content

import (
	"context"
	"sort"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Canonical schema-qualified table names owned by domains/learning/content for
// the admin resource explorer.
const (
	AdminTableCourses       = "public.courses"
	AdminTableTopics        = "public.topics"
	AdminTableStoryRegions  = "public.story_regions"
	AdminTableProblems      = "public.problems"
	AdminTableItems         = "public.items"
	AdminTableSolutions     = "public.solutions"
	AdminTableTags          = "public.tags"
	AdminTableQuizQuestions = "public.quiz_questions"
	AdminTableQuizChoices   = "public.quiz_choices"
)

// AdminContentCourse is a single unarchived course row for the content-access matrix.
type AdminContentCourse struct {
	ID        string
	Title     string
	Family    string
	Group     string
	SortOrder int
}

// AdminProblemPlacement is a single live problem placement for the content-access matrix.
type AdminProblemPlacement struct {
	ProblemID          string
	ProblemTitle       string
	ProblemDifficulty  string
	ItemID             string
	CourseID           string
	CourseTitle        string
	TopicID            string
	TopicTitle         string
	EffectiveDifficulty string
}

// UnknownCourseIDsTx returns the subset of ids that do not match an unarchived course.
func UnknownCourseIDsTx(ctx context.Context, tx pgx.Tx, ids []string) ([]string, error) {
	return unknownCatalogIDsTx(ctx, tx,
		`select id from public.courses where id = any($1) and archived_at is null`, ids)
}

// UnknownProblemIDsTx returns the subset of ids that do not match an unarchived problem.
func UnknownProblemIDsTx(ctx context.Context, tx pgx.Tx, ids []string) ([]string, error) {
	return unknownCatalogIDsTx(ctx, tx,
		`select id from public.problems where id = any($1) and archived_at is null`, ids)
}

func unknownCatalogIDsTx(ctx context.Context, tx pgx.Tx, query string, ids []string) ([]string, error) {
	if len(ids) == 0 {
		return nil, nil
	}
	rows, err := tx.Query(ctx, query, ids)
	if err != nil {
		return nil, err
	}
	found := map[string]bool{}
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			rows.Close()
			return nil, err
		}
		found[id] = true
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, err
	}
	var missing []string
	for _, id := range ids {
		if !found[id] {
			missing = append(missing, id)
		}
	}
	sort.Strings(missing)
	return missing, nil
}

// ListContentAccessCourses returns unarchived courses in display order.
func ListContentAccessCourses(ctx context.Context, pool *pgxpool.Pool) ([]AdminContentCourse, error) {
	rows, err := pool.Query(ctx, `
select c.id, coalesce(nullif(btrim(c.title), ''), c.id), coalesce(c.family, ''),
  coalesce(c."group", ''), c.sort_order
from public.courses c
where c.archived_at is null
order by c.sort_order, c.title, c.id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []AdminContentCourse
	for rows.Next() {
		var c AdminContentCourse
		if err := rows.Scan(&c.ID, &c.Title, &c.Family, &c.Group, &c.SortOrder); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

// ListContentAccessProblemPlacements returns live published problem placements in display order.
func ListContentAccessProblemPlacements(ctx context.Context, pool *pgxpool.Pool) ([]AdminProblemPlacement, error) {
	rows, err := pool.Query(ctx, `
select p.id, coalesce(nullif(btrim(p.title), ''), p.id), coalesce(p.difficulty, ''),
  i.id, c.id, coalesce(nullif(btrim(c.title), ''), c.id),
  coalesce(t.id, ''), coalesce(t.title, ''),
  coalesce(nullif(btrim(i.difficulty), ''), p.difficulty, '')
from public.problems p
join public.items i on i.problem_id = p.id and i.kind = 'problem' and i.archived_at is null
  and i.published_at is not null
join public.courses c on c.id = i.course_id and c.archived_at is null
left join public.topics t on t.id = i.topic_id and t.course_id = i.course_id and t.archived_at is null
where p.archived_at is null
  and (i.topic_id is null or t.id is not null)
order by c.sort_order, c.title, c.id, t.sort_order nulls first, i.sort_order, i.id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []AdminProblemPlacement
	for rows.Next() {
		var pl AdminProblemPlacement
		if err := rows.Scan(&pl.ProblemID, &pl.ProblemTitle, &pl.ProblemDifficulty,
			&pl.ItemID, &pl.CourseID, &pl.CourseTitle,
			&pl.TopicID, &pl.TopicTitle, &pl.EffectiveDifficulty); err != nil {
			return nil, err
		}
		out = append(out, pl)
	}
	return out, rows.Err()
}

// AdminResolvedFreeSetCountSQL counts curated problem item IDs learners can still open.
const AdminResolvedFreeSetCountSQL = `
select count(*)::int
from public.items i
join public.problems p on p.id = i.problem_id and p.archived_at is null
join public.courses c on c.id = i.course_id and c.archived_at is null
left join public.topics t on t.id = i.topic_id
  and t.course_id = i.course_id and t.archived_at is null
where i.id = any($1::text[])
  and i.kind = 'problem'
  and i.archived_at is null
  and i.published_at is not null
  and (i.topic_id is null or t.id is not null)`

// CountResolvedFreeSet counts curated problem item IDs learners can still open.
func CountResolvedFreeSet(ctx context.Context, pool *pgxpool.Pool, ids []string) (int, error) {
	var n int
	err := pool.QueryRow(ctx, AdminResolvedFreeSetCountSQL, ids).Scan(&n)
	if err != nil {
		return 0, err
	}
	return n, nil
}

// QueryDashboardCatalogCounts returns counts of unarchived courses, problems, and items.
func QueryDashboardCatalogCounts(ctx context.Context, pool *pgxpool.Pool) (courses, problems, items int, err error) {
	err = pool.QueryRow(ctx, `
select
  (select count(*)::int from public.courses where archived_at is null),
  (select count(*)::int from public.problems where archived_at is null),
  (select count(*)::int from public.items where archived_at is null)`).Scan(&courses, &problems, &items)
	return courses, problems, items, err
}

// AdminTemplateItemInfo holds catalog metadata for a plan_template_items entry.
type AdminTemplateItemInfo struct {
	ItemID           string
	Resolved         bool
	Title            string
	Kind             string
	Difficulty       string
	EstimatedMinutes int
}

// LookupAdminPlanTemplateItems resolves item IDs against public.items and public.problems.
func LookupAdminPlanTemplateItems(
	ctx context.Context,
	q interface{ Query(context.Context, string, ...any) (pgx.Rows, error) },
	itemIDs []string,
) (map[string]AdminTemplateItemInfo, error) {
	out := make(map[string]AdminTemplateItemInfo, len(itemIDs))
	if len(itemIDs) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select
  i.id,
  (
    i.archived_at is null and i.published_at is not null
    and (i.kind <> 'problem' or (i.problem_id is not null and p.id is not null and p.archived_at is null))
  ) as resolved,
  coalesce(i.title, ''), coalesce(i.kind, ''), coalesce(i.difficulty, ''),
  coalesce(i.estimated_minutes, 15)
from public.items i
left join public.problems p on p.id = i.problem_id
where i.id = any($1::text[])`, itemIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var info AdminTemplateItemInfo
		if err := rows.Scan(&info.ItemID, &info.Resolved, &info.Title,
			&info.Kind, &info.Difficulty, &info.EstimatedMinutes); err != nil {
			return nil, err
		}
		out[info.ItemID] = info
	}
	return out, rows.Err()
}
