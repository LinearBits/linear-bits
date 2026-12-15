package learning

import (
	"context"

	"github.com/jackc/pgx/v5/pgtype"
)

const problemStatsRefreshLockSQL = `
select pg_try_advisory_xact_lock(
  hashtextextended('linearbits:problem-stats-refresh', 0)
)`

const problemStatsColumns = `
  s.problem_id, s.language, s.attempts, s.accepted, s.distinct_attempters,
  s.distinct_solvers, s.runtime_samples, s.runtime_ladder_ms, s.computed_at`

// ProblemStats reads the precomputed aggregate for the given problems in one
// language. It is a primary-key lookup per problem; nothing is computed here,
// which is the contract public.problem_stats exists to keep.
func (r *Repository) ProblemStats(
	ctx context.Context,
	problemIDs []string,
	language string,
) ([]ProblemStatsRow, error) {
	if len(problemIDs) == 0 {
		return nil, nil
	}
	if len(problemIDs) > maxStatsProblemIDs {
		problemIDs = problemIDs[:maxStatsProblemIDs]
	}
	rows, err := r.db.Pool().Query(ctx, `
select`+problemStatsColumns+`
from public.problem_stats s
where s.problem_id = any($1::text[]) and s.language = $2`, problemIDs, language)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]ProblemStatsRow, 0, len(problemIDs))
	for rows.Next() {
		var (
			item     ProblemStatsRow
			ladder   []int32
			computed pgtype.Timestamptz
		)
		if err := rows.Scan(
			&item.ProblemID, &item.Language, &item.Attempts, &item.Accepted,
			&item.DistinctAttempters, &item.DistinctSolvers, &item.RuntimeSamples,
			&ladder, &computed,
		); err != nil {
			return nil, err
		}
		item.RuntimeLadderMs = make([]int, len(ladder))
		for i, ms := range ladder {
			item.RuntimeLadderMs[i] = int(ms)
		}
		item.ComputedAt = utc(computed)
		out = append(out, item)
	}
	return out, rows.Err()
}

// RefreshProblemStats rebuilds rollups for committed changes. Dirty entries and
// derived statistics change in the same transaction, so failures can retry.
func (r *Repository) RefreshProblemStats(ctx context.Context) (int, error) {
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	var leader bool
	if err := tx.QueryRow(ctx, problemStatsRefreshLockSQL).Scan(&leader); err != nil {
		return 0, err
	}
	if !leader {
		return 0, nil
	}

	var touched []string
	if err := tx.QueryRow(ctx, `
with picked as (
  select problem_id from public.problem_stats_dirty
  order by problem_id collate "C" for update skip locked
), popped as (
  delete from public.problem_stats_dirty d using picked p
  where d.problem_id = p.problem_id returning d.problem_id
)
select coalesce(array_agg(problem_id), '{}') from popped`).Scan(&touched); err != nil {
		return 0, err
	}
	if len(touched) == 0 {
		return 0, tx.Commit(ctx)
	}

	// Replacing all language rows also removes stale languages and the last row
	// for a problem whose submissions were erased.
	removed, err := tx.Exec(ctx, `
delete from public.problem_stats s
where s.problem_id = any($1::text[])`, touched)
	if err != nil {
		return 0, err
	}

	tag, err := tx.Exec(ctx, `
with capped as (
  select s.problem_id,
         coalesce(s.language, '') as language,
         s.verdict,
         s.profile_id,
         s.runtime_ms,
         (pp.profile_id is not null) as qualified,
         row_number() over (partition by s.profile_id, s.problem_id order by s.ingested_at, s.id) as attempt_idx
  from public.problem_submissions s
  left join public.problem_progress pp
    on pp.profile_id = s.profile_id
   and pp.problem_id = s.problem_id
   and pp.run_passed
  where s.problem_id = any($1::text[])
), counts as (
  -- grouping sets emits null for the (problem_id) rollup; the table stores it as ''.
  select s.problem_id,
         coalesce(s.language, '') as language,
         count(*) filter (where s.qualified)::int as attempts,
         count(*) filter (where s.verdict = 'accepted' and s.qualified)::int as accepted,
         count(distinct s.profile_id) filter (where s.qualified)::int as distinct_attempters,
         count(distinct s.profile_id)
           filter (where s.verdict = 'accepted' and s.qualified)::int as distinct_solvers
  from capped s
  where s.attempt_idx <= 100
  group by grouping sets ((s.problem_id, s.language), (s.problem_id))
), ladders as (
  -- Split from counts because an ordered-set aggregate and a distinct aggregate
  -- want different row sets: only accepted runs with a runtime shape a runtime
  -- ladder.
  select s.problem_id,
         coalesce(s.language, '') as language,
         count(*)::int as runtime_samples,
         percentile_disc(array(
           select (g / 100.0)::float8 from generate_series(0, 100) as g
         )) within group (order by s.runtime_ms) as ladder
  from capped s
  where s.verdict = 'accepted' and s.qualified and s.runtime_ms is not null and s.attempt_idx <= 100
  group by grouping sets ((s.problem_id, s.language), (s.problem_id))
)
insert into public.problem_stats
  (problem_id, language, attempts, accepted, distinct_attempters,
   distinct_solvers, runtime_samples, runtime_ladder_ms, computed_at)
select c.problem_id, c.language, c.attempts, c.accepted,
       c.distinct_attempters, c.distinct_solvers,
       coalesce(l.runtime_samples, 0),
       coalesce(l.ladder, '{}'::int[]),
       now()
from counts c
left join ladders l
  on l.problem_id = c.problem_id and l.language = c.language
on conflict (problem_id, language) do update set
  attempts            = excluded.attempts,
  accepted            = excluded.accepted,
  distinct_attempters = excluded.distinct_attempters,
  distinct_solvers    = excluded.distinct_solvers,
  runtime_samples     = excluded.runtime_samples,
  runtime_ladder_ms   = excluded.runtime_ladder_ms,
  computed_at         = excluded.computed_at`, touched)
	if err != nil {
		return 0, err
	}

	if _, err := tx.Exec(ctx, `
update public.problem_stats_refresh set watermark = now(), refreshed_at = now() where singleton`); err != nil {
		return 0, err
	}
	if err := tx.Commit(ctx); err != nil {
		return 0, err
	}
	return int(tag.RowsAffected() + removed.RowsAffected()), nil
}

var _ ProblemStatsStore = (*Repository)(nil)
