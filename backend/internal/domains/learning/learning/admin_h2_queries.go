package learning

import (
	"context"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Canonical schema-qualified table names owned by domains/learning/learning
// for the admin resource explorer.
const (
	AdminTableAchievements            = "public.achievements"
	AdminTableLearningDailyChallenges = "public.learning_daily_challenges"
	AdminTableProblemAttempts         = "public.problem_attempts"
	AdminTableStudyEvents             = "public.study_events"
	AdminTableProblemSubmissions      = "public.problem_submissions"
	AdminTableProblemStats            = "public.problem_stats"
)

// AdminContentReactionRow summarizes content reactions per (entity_type, entity_id).
type AdminContentReactionRow struct {
	EntityType string
	EntityID   string
	Counts     map[string]int64
	Total      int64
	LastAt     *time.Time
}

// AdminEnrollmentRow represents one course_enrollments row for admin inspection.
type AdminEnrollmentRow struct {
	CourseID   string
	Completed  bool
	Progress   float32
	EnrolledAt time.Time
	UpdatedAt  time.Time
}

// HasContentReactionsTable checks whether public.content_reactions exists.
func HasContentReactionsTable(ctx context.Context, pool *pgxpool.Pool) (bool, error) {
	var ok bool
	err := pool.QueryRow(ctx, `select to_regclass('public.content_reactions') is not null`).Scan(&ok)
	return ok, err
}

// QueryContentReactionStats returns total and 7d counts for public.content_reactions.
func QueryContentReactionStats(ctx context.Context, pool *pgxpool.Pool) (available bool, total, last7d int64, err error) {
	available, err = HasContentReactionsTable(ctx, pool)
	if err != nil || !available {
		return false, 0, 0, err
	}
	err = pool.QueryRow(ctx, `select count(*),
  count(*) filter (where created_at >= now() - interval '7 days') from public.content_reactions`).
		Scan(&total, &last7d)
	return true, total, last7d, err
}

// ListAdminContentReactions pages per-entity aggregates from public.content_reactions.
func ListAdminContentReactions(ctx context.Context, pool *pgxpool.Pool, entityType, like, sort string, page, size int) (bool, []AdminContentReactionRow, int, error) {
	available, err := HasContentReactionsTable(ctx, pool)
	if err != nil || !available {
		return false, nil, 0, err
	}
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
	base := `from public.content_reactions where ` + strings.Join(where, " and ")
	var total int
	if err := pool.QueryRow(ctx,
		`select count(*) from (select 1 `+base+` group by entity_type, entity_id) g`, args...).Scan(&total); err != nil {
		return true, nil, 0, err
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
		return true, nil, 0, err
	}
	defer rows.Close()
	items := []AdminContentReactionRow{}
	for rows.Next() {
		var row AdminContentReactionRow
		if err := rows.Scan(&row.EntityType, &row.EntityID, &row.Counts, &row.Total, &row.LastAt); err != nil {
			return true, nil, 0, err
		}
		if row.Counts == nil {
			row.Counts = map[string]int64{}
		}
		items = append(items, row)
	}
	return true, items, total, rows.Err()
}

// GetAdminProblemProgress reads problem_progress summary metrics for uid.
func GetAdminProblemProgress(
	ctx context.Context,
	pool *pgxpool.Pool,
	uid pgtype.UUID,
) (available bool, attempted, solved int, lastActivity *time.Time, err error) {
	if err = pool.QueryRow(ctx, `select to_regclass('public.problem_progress') is not null`).Scan(&available); err != nil {
		return false, 0, 0, nil, err
	}
	if !available {
		return false, 0, 0, nil, nil
	}
	err = pool.QueryRow(ctx, `
select count(*) filter (where attempts > 0)::int,
       count(*) filter (where mastered)::int,
       max(last_attempt_at)
from public.problem_progress where profile_id = $1`, uid).Scan(&attempted, &solved, &lastActivity)
	return true, attempted, solved, lastActivity, err
}

// ListAdminActivityDays returns distinct UTC activity days over the last 400 days.
func ListAdminActivityDays(ctx context.Context, pool *pgxpool.Pool, uid pgtype.UUID) (bool, []time.Time, error) {
	var available bool
	if err := pool.QueryRow(ctx, `select to_regclass('public.learning_activity_days') is not null`).Scan(&available); err != nil {
		return false, nil, err
	}
	if !available {
		return false, nil, nil
	}
	rows, err := pool.Query(ctx, `
select distinct day from public.learning_activity_days
where profile_id = $1 and day >= (current_date - interval '400 days')
order by day desc`, uid)
	if err != nil {
		return true, nil, err
	}
	defer rows.Close()
	var days []time.Time
	for rows.Next() {
		var d time.Time
		if err := rows.Scan(&d); err != nil {
			return true, nil, err
		}
		days = append(days, time.Date(d.Year(), d.Month(), d.Day(), 0, 0, 0, 0, time.UTC))
	}
	return true, days, rows.Err()
}

// ListAdminCourseEnrollments returns recent course enrollments for uid.
func ListAdminCourseEnrollments(ctx context.Context, pool *pgxpool.Pool, uid pgtype.UUID, limit int) (bool, []AdminEnrollmentRow, error) {
	var available bool
	if err := pool.QueryRow(ctx, `select to_regclass('public.course_enrollments') is not null`).Scan(&available); err != nil {
		return false, nil, err
	}
	if !available {
		return false, nil, nil
	}
	rows, err := pool.Query(ctx, `
select course_id, completed_at is not null, progress, enrolled_at, updated_at
from public.course_enrollments where profile_id = $1
order by updated_at desc limit $2`, uid, limit)
	if err != nil {
		return true, nil, err
	}
	defer rows.Close()
	items := []AdminEnrollmentRow{}
	for rows.Next() {
		var e AdminEnrollmentRow
		if err := rows.Scan(&e.CourseID, &e.Completed, &e.Progress, &e.EnrolledAt, &e.UpdatedAt); err != nil {
			return true, nil, err
		}
		items = append(items, e)
	}
	return true, items, rows.Err()
}

// GetAdminReviewScheduleCounts returns due and total scheduled review items for uid.
func GetAdminReviewScheduleCounts(ctx context.Context, pool *pgxpool.Pool, uid pgtype.UUID) (available bool, due, scheduled int, err error) {
	if err = pool.QueryRow(ctx, `select to_regclass('public.review_schedule') is not null`).Scan(&available); err != nil {
		return false, 0, 0, err
	}
	if !available {
		return false, 0, 0, nil
	}
	err = pool.QueryRow(ctx, `
select count(*) filter (where due <= now())::int, count(*)::int
from public.review_schedule where profile_id = $1`, uid).Scan(&due, &scheduled)
	return true, due, scheduled, err
}

// CountAdminLearningTablesIfExists counts notes, bookmarks, tags, and submissions
// for uid; missing tables yield a nil entry.
func CountAdminLearningTablesIfExists(ctx context.Context, pool *pgxpool.Pool, uid pgtype.UUID) (map[string]*int, error) {
	defs := []struct {
		key   string
		table string
	}{
		{"notes", "public.learning_notes"},
		{"bookmarks", "public.bookmarks"},
		{"tags", "public.learner_problem_tags"},
		{"submissions", "public.problem_submissions"},
	}
	names := make([]string, len(defs))
	for i, d := range defs {
		names[i] = d.table
	}
	rows, err := pool.Query(ctx, `select t from unnest($1::text[]) as t where to_regclass(t) is not null`, names)
	if err != nil {
		return nil, err
	}
	exists := make(map[string]bool, len(defs))
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			rows.Close()
			return nil, err
		}
		exists[name] = true
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, err
	}
	out := make(map[string]*int, len(defs))
	var presentIdx []int
	var sqlBuf strings.Builder
	sqlBuf.WriteString("select ")
	for i, d := range defs {
		if !exists[d.table] {
			out[d.key] = nil
			continue
		}
		if len(presentIdx) > 0 {
			sqlBuf.WriteString(", ")
		}
		presentIdx = append(presentIdx, i)
		sqlBuf.WriteString("(select count(*)::int from ")
		sqlBuf.WriteString(d.table)
		sqlBuf.WriteString(" where profile_id = $1)")
	}
	if len(presentIdx) == 0 {
		return out, nil
	}
	counts := make([]int, len(presentIdx))
	dest := make([]any, len(presentIdx))
	for i := range presentIdx {
		dest[i] = &counts[i]
	}
	if err := pool.QueryRow(ctx, sqlBuf.String(), uid).Scan(dest...); err != nil {
		return nil, err
	}
	for i, idx := range presentIdx {
		v := counts[i]
		out[defs[idx].key] = &v
	}
	return out, nil
}

// CountUserExportLearningRows sums learning-owned row counts included in GDPR user export estimates.
func CountUserExportLearningRows(ctx context.Context, pool *pgxpool.Pool, uid pgtype.UUID) (int64, error) {
	var total int64
	for _, q := range []string{
		`select count(*) from public.problem_progress where profile_id = $1`,
		`select count(*) from public.problem_attempts where profile_id = $1`,
		`select count(*) from public.problem_submissions where profile_id = $1`,
		`select count(*) from public.learning_notes where profile_id = $1`,
		`select count(*) from public.bookmarks where profile_id = $1`,
		`select count(*) from public.review_schedule where profile_id = $1`,
		`select count(*) from public.course_enrollments where profile_id = $1`,
		`select count(*) from public.study_events where profile_id = $1`,
	} {
		var n int64
		if err := pool.QueryRow(ctx, q, uid).Scan(&n); err != nil {
			return 0, err
		}
		total += n
	}
	return total, nil
}
