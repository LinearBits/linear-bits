package learning

import (
	"context"
	"encoding/hex"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgtype"
)

// ProblemEvidenceRow holds the strict issuance-gate subset from problem_progress.
type ProblemEvidenceRow struct {
	RunPassed         bool
	RunPassedAssisted bool
	RunPassedVersion  string
	RunPassedAt       *time.Time
	SourceSHA256      string
	JudgeBundleSHA256 string
}

// ProblemEvidenceByIDs reads the best problem_progress row across candidateIDs.
func (r *Repository) ProblemEvidenceByIDs(
	ctx context.Context, profileID string, candidateIDs []string, preferredID string,
) (*ProblemEvidenceRow, bool, error) {
	if len(candidateIDs) == 0 {
		return nil, false, nil
	}
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, false, err
	}
	var (
		row            ProblemEvidenceRow
		runPassedAt    pgtype.Timestamptz
		source, bundle []byte
	)
	err = r.db.Pool().QueryRow(ctx, `
select pp.run_passed, pp.run_passed_assisted, coalesce(pp.run_passed_version, ''),
       pp.run_passed_at, pp.run_passed_source_sha256, pp.run_passed_judge_bundle_sha256
from public.problem_progress pp
where pp.profile_id = $1 and pp.problem_id = any($2::text[])
order by pp.run_passed desc, pp.run_passed_assisted asc,
         pp.run_passed_at desc nulls last, (pp.problem_id = $3) desc
limit 1`, uid, candidateIDs, preferredID).Scan(
		&row.RunPassed, &row.RunPassedAssisted, &row.RunPassedVersion, &runPassedAt, &source, &bundle,
	)
	if database.IsNoRows(err) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	row.RunPassedAssisted = row.RunPassed && row.RunPassedAssisted
	if len(source) > 0 {
		row.SourceSHA256 = hex.EncodeToString(source)
	}
	if len(bundle) > 0 {
		row.JudgeBundleSHA256 = hex.EncodeToString(bundle)
	}
	if runPassedAt.Valid {
		t := runPassedAt.Time
		row.RunPassedAt = &t
	}
	return &row, true, nil
}

// ResetDojoProgressRows deletes the profile's `dojo:%` rows from problem_progress.
func (r *Repository) ResetDojoProgressRows(ctx context.Context, profileID string) (int64, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return 0, err
	}
	tag, err := r.db.Pool().Exec(ctx, `
delete from public.problem_progress
where profile_id = $1 and problem_id like 'dojo:%'`, uid)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}

// QuietActivityProfile holds the last activity day and instant for a quiet profile.
type QuietActivityProfile struct {
	ProfileID    string
	LastDay      time.Time
	LastActiveAt time.Time
}

// ListQuietActivityProfiles returns profiles whose max activity day is <= cutoffDate.
func ListQuietActivityProfiles(
	ctx context.Context, q database.DBTX, cutoffDate time.Time,
) ([]QuietActivityProfile, error) {
	rows, err := q.Query(ctx, `
select d.profile_id::text,
       max(d.day),
       max(coalesce(d.last_at, d.first_at))
from public.learning_activity_days d
group by d.profile_id
having max(d.day) <= ($1::timestamptz at time zone 'utc')::date
order by max(d.day)`, cutoffDate.UTC())
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []QuietActivityProfile
	for rows.Next() {
		var p QuietActivityProfile
		if err := rows.Scan(&p.ProfileID, &p.LastDay, &p.LastActiveAt); err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

// RanCodeProfileIDs returns the subset of profileIDs with any 'run' activity day.
func RanCodeProfileIDs(ctx context.Context, q database.DBTX, profileIDs []string) (map[string]bool, error) {
	out := make(map[string]bool, len(profileIDs))
	if len(profileIDs) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select distinct ad.profile_id::text
from public.learning_activity_days ad
where ad.profile_id = any($1::uuid[]) and ad.kind = 'run'`, profileIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out[id] = true
	}
	return out, rows.Err()
}

// ProgressActivityStats holds aggregated weekly activity day counts for a profile.
type ProgressActivityStats struct {
	Runs       int
	Recalls    int
	Rooms      int
	ActiveDays int
}

// LoadProgressActivityStats aggregates weekly activity stats keyed by profile ID.
func LoadProgressActivityStats(
	ctx context.Context, q database.DBTX, profileIDs []string, weekStart, weekEnd time.Time,
) (map[string]ProgressActivityStats, error) {
	out := make(map[string]ProgressActivityStats)
	if len(profileIDs) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select d.profile_id::text,
       coalesce(sum(d.count) filter (where d.kind='run'), 0)::int,
       coalesce(sum(d.count) filter (where d.kind='recall'), 0)::int,
       coalesce(sum(d.count) filter (where d.kind='onboarding_room'), 0)::int,
       count(distinct d.day)::int
from public.learning_activity_days d
where d.profile_id = any($1::uuid[])
  and d.day >= $2::date and d.day < $3::date
group by d.profile_id`,
		profileIDs, weekStart.Format("2006-01-02"), weekEnd.Format("2006-01-02"))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var s ProgressActivityStats
		if err := rows.Scan(&id, &s.Runs, &s.Recalls, &s.Rooms, &s.ActiveDays); err != nil {
			return nil, err
		}
		out[id] = s
	}
	return out, rows.Err()
}

// LoadProgressSolveCounts returns distinct consumed run challenge problems per profile.
func LoadProgressSolveCounts(
	ctx context.Context, q database.DBTX, profileIDs []string, weekStart, weekEnd time.Time,
) (map[string]int, error) {
	out := make(map[string]int)
	if len(profileIDs) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select c.profile_id::text, count(distinct c.problem_id)::int
from public.learning_run_challenges c
where c.profile_id = any($1::uuid[])
  and c.consumed_at >= $2 and c.consumed_at < $3
group by c.profile_id`,
		profileIDs, weekStart, weekEnd)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var count int
		if err := rows.Scan(&id, &count); err != nil {
			return nil, err
		}
		out[id] = count
	}
	return out, rows.Err()
}

// ReviewScheduleEntry is one row from public.review_schedule.
type ReviewScheduleEntry struct {
	ProblemID string
	Due       time.Time
}

// DigestLearnerSignals holds learner-owned signal inputs for review digest evaluation.
type DigestLearnerSignals struct {
	Reviews             []ReviewScheduleEntry
	LastAttemptAt       *time.Time
	LastProgressAt      *time.Time
	HasJudgedSubmission bool
	ActivityStamps      []time.Time
}

// LoadDigestLearnerSignals reads review_schedule, problem_attempts, problem_progress,
// problem_submissions, and learning_activity_days for profileID.
func LoadDigestLearnerSignals(
	ctx context.Context, q database.DBTX, profileID string, now time.Time,
) (DigestLearnerSignals, error) {
	var out DigestLearnerSignals
	rows, err := q.Query(ctx, `
select problem_id, due from public.review_schedule where profile_id = $1::uuid`, profileID)
	if err != nil {
		return out, err
	}
	for rows.Next() {
		var e ReviewScheduleEntry
		if err := rows.Scan(&e.ProblemID, &e.Due); err != nil {
			rows.Close()
			return out, err
		}
		out.Reviews = append(out.Reviews, e)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return out, err
	}
	rows.Close()

	var (
		lastAttempt  pgtype.Timestamptz
		lastProgress pgtype.Timestamptz
	)
	if err := q.QueryRow(ctx, `
select
  (select max(pa.created_at) from public.problem_attempts pa where pa.profile_id = $1::uuid),
  (select max(pp.last_attempt_at) from public.problem_progress pp where pp.profile_id = $1::uuid),
  exists(select 1 from public.problem_submissions ps where ps.profile_id = $1::uuid),
  (select coalesce(array_agg(span.at), '{}'::timestamptz[])
     from public.learning_activity_days ad
     cross join lateral (values (ad.first_at), (coalesce(ad.last_at, ad.first_at))) span(at)
     where ad.profile_id = $1::uuid
       and ad.day >= (($2::timestamptz) at time zone 'utc')::date - 400)`,
		profileID, now.UTC(),
	).Scan(&lastAttempt, &lastProgress, &out.HasJudgedSubmission, &out.ActivityStamps); err != nil {
		return out, err
	}
	if lastAttempt.Valid {
		t := lastAttempt.Time
		out.LastAttemptAt = &t
	}
	if lastProgress.Valid {
		t := lastProgress.Time
		out.LastProgressAt = &t
	}
	return out, nil
}
