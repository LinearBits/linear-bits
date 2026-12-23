package learning

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
)

const mlRecentAttemptsSQL = `
select a.problem_id, a.correct, a.kind, a.created_at
from (
  select id, problem_id, kind, correct, created_at
  from public.problem_attempts
  where profile_id = $1::uuid
  order by created_at desc, id desc
  limit $2
) a
order by a.created_at asc, a.id asc`

func (r *Repository) MLRecentAttempts(ctx context.Context, ownerID string, limit int) ([]mlAttempt, error) {
	if r.catalog == nil {
		return nil, errors.New("learning catalog port not configured")
	}
	rows, err := r.db.Pool().Query(ctx, mlRecentAttemptsSQL, ownerID, boundedRepositoryLimit(limit, mlEvidenceAttempts))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]mlAttempt, 0, limit)
	problemIDs := make([]string, 0, limit)
	for rows.Next() {
		var attempt mlAttempt
		var at time.Time
		if err := rows.Scan(&attempt.ProblemID, &attempt.Correct, &attempt.Kind, &at); err != nil {
			return nil, err
		}
		attempt.CreatedAt = at.UTC().Format(time.RFC3339)
		problemIDs = append(problemIDs, attempt.ProblemID)
		out = append(out, attempt)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	tags, err := r.catalog.PrimaryTagsByProblemIDs(ctx, problemIDs)
	if err != nil {
		return nil, err
	}
	for i := range out {
		if t, ok := tags[out[i].ProblemID]; ok {
			out[i].Tag = t
		} else {
			out[i].Tag = "untagged"
		}
	}
	return out, nil
}

const mlRecentSubmissionsSQL = `
select s.problem_id, s.verdict = 'accepted' as correct, s.created_at
from (
  select id, problem_id, verdict, created_at
  from public.problem_submissions
  where profile_id = $1::uuid
  order by created_at desc, id desc
  limit $2
) s
order by s.created_at asc, s.id asc`

const mlSubmissionAttemptKind = "submission"

func (r *Repository) MLRecentSubmissions(ctx context.Context, ownerID string, limit int) ([]mlAttempt, error) {
	if r.catalog == nil {
		return nil, errors.New("learning catalog port not configured")
	}
	rows, err := r.db.Pool().Query(ctx, mlRecentSubmissionsSQL, ownerID, boundedRepositoryLimit(limit, mlEvidenceSubmissions))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]mlAttempt, 0, limit)
	problemIDs := make([]string, 0, limit)
	for rows.Next() {
		attempt := mlAttempt{Kind: mlSubmissionAttemptKind}
		var at time.Time
		if err := rows.Scan(&attempt.ProblemID, &attempt.Correct, &at); err != nil {
			return nil, err
		}
		attempt.CreatedAt = at.UTC().Format(time.RFC3339)
		problemIDs = append(problemIDs, attempt.ProblemID)
		out = append(out, attempt)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	tags, err := r.catalog.PrimaryTagsByProblemIDs(ctx, problemIDs)
	if err != nil {
		return nil, err
	}
	for i := range out {
		if t, ok := tags[out[i].ProblemID]; ok {
			out[i].Tag = t
		} else {
			out[i].Tag = "untagged"
		}
	}
	return out, nil
}

const mlStudyTimestampsSQL = `
select ts
from (
  (select a.created_at as ts from public.problem_attempts a
    where a.profile_id = $1::uuid
      and a.created_at > now() - interval '365 days' and a.created_at <= now() + interval '1 day'
    order by a.created_at desc limit $2)
  union all
  (select s.created_at from public.problem_submissions s
    where s.profile_id = $1::uuid
      and s.created_at > now() - interval '365 days' and s.created_at <= now() + interval '1 day'
    order by s.created_at desc limit $2)
  union all
  (select d.first_at from public.learning_activity_days d
    where d.profile_id = $1::uuid
      and d.first_at > now() - interval '365 days' and d.first_at <= now() + interval '1 day'
    order by d.first_at desc limit $2)
) events
order by ts desc
limit $2`

func (r *Repository) MLStudyTimestamps(ctx context.Context, ownerID string, limit int) ([]string, error) {
	rows, err := r.db.Pool().Query(ctx, mlStudyTimestampsSQL, ownerID, boundedRepositoryLimit(limit, mlStudyTimestamps))
	if err != nil {
		return nil, err
	}
	stamps, err := pgx.CollectRows(rows, pgx.RowTo[time.Time])
	if err != nil {
		return nil, err
	}
	out := make([]string, len(stamps))
	for i, ts := range stamps {
		out[len(stamps)-1-i] = ts.UTC().Format(time.RFC3339)
	}
	return out, nil
}

const mlActiveDaysSQL = `
select distinct to_char(day, 'YYYY-MM-DD')
from public.learning_activity_days
where profile_id = $1::uuid and day >= $2::date
order by 1`

func (r *Repository) MLActiveDays(ctx context.Context, ownerID string, since time.Time) ([]string, error) {
	rows, err := r.db.Pool().Query(ctx, mlActiveDaysSQL, ownerID, since.UTC().Format(time.DateOnly))
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[string])
}
