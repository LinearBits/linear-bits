package learning

import (
	"context"
	"errors"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

// learningAchievementScope is the scope column value 135 gives the Learn badge
// catalog. Arcade badges keep 'arcade' and are invisible here.
const learningAchievementScope = "learning"

const maxLearningXPAward = 500

var errLearningXPAwardTooLarge = errors.New("learning XP award exceeds the ledger limit")

func (r *Repository) lockRewardProfile(ctx context.Context, tx pgx.Tx, ownerID string) error {
	if r.profiles == nil {
		return errors.New("learning profile port not configured")
	}
	found, err := r.profiles.LockProfileIDTx(ctx, tx, ownerID)
	if err != nil {
		return err
	}
	if !found {
		return pgx.ErrNoRows
	}
	return nil
}

func (r *Repository) awardXPInTransaction(
	ctx context.Context,
	tx pgx.Tx,
	owner pgtype.UUID,
	ownerID string,
	day pgtype.Date,
	source string,
	amount int,
) (int, error) {
	var awarded int32
	err := tx.QueryRow(ctx, `
with claimed as (
  insert into public.learning_xp_events (profile_id, earned_on, source, amount)
  values ($1, $2, $3, $4)
  on conflict (profile_id, earned_on, source) do nothing
  returning amount
)
select coalesce((select amount from claimed), 0)`,
		owner, day, source, int32(amount),
	).Scan(&awarded)
	if err != nil {
		return 0, err
	}
	if awarded > 0 {
		if r.profiles == nil {
			return 0, errors.New("learning profile port not configured")
		}
		if err := r.profiles.AddProfileXPTx(ctx, tx, ownerID, int(awarded)); err != nil {
			return 0, err
		}
	}
	return int(awarded), nil
}

// AwardXP locks the profile before inserting the (profile, UTC day, source)
// ledger row and rolling its amount into profiles.xp. The shared lock order
// keeps this single-source path compatible with concurrent daily batches. The
// ledger's primary key remains the idempotency guarantee: a replayed request
// inserts nothing, so the CTE that bumps the balance never runs and the caller
// is told 0 was awarded.
func (r *Repository) AwardXP(
	ctx context.Context,
	ownerID string,
	day time.Time,
	source string,
	amount int,
) (int, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return 0, err
	}
	if amount <= 0 {
		return 0, nil
	}
	if amount > maxLearningXPAward {
		return 0, errLearningXPAwardTooLarge
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if err := r.lockRewardProfile(ctx, tx, ownerID); err != nil {
		return 0, err
	}
	awarded, err := r.awardXPInTransaction(ctx, tx, uid, ownerID, pgDate(utcDay(day)), source, amount)
	if err != nil {
		return 0, err
	}
	if err := tx.Commit(ctx); err != nil {
		return 0, err
	}
	return awarded, nil
}

// AwardAchievements unlocks learning-scoped badges for the owner and returns
// the ids this call newly unlocked. Unknown ids and arcade badges match no row
// and are silently skipped: the join to public.achievements IS the allowlist.
func (r *Repository) AwardAchievements(
	ctx context.Context,
	ownerID string,
	ids []string,
) ([]string, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	if len(ids) == 0 {
		return nil, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
insert into public.profile_achievements (profile_id, achievement_id)
select $1, a.id
from public.achievements a
where a.id = any($2::text[]) and a.scope = $3
on conflict (profile_id, achievement_id) do nothing
returning achievement_id`, uid, ids, learningAchievementScope)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]string, 0, len(ids))
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out = append(out, id)
	}
	return out, rows.Err()
}

// Rewards reads the learner's XP, level, full learning badge wall (earned and
// not) and the recent XP ledger.
func (r *Repository) Rewards(
	ctx context.Context,
	ownerID string,
	recentDays int,
) (RewardsDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return RewardsDTO{}, err
	}
	if recentDays <= 0 || recentDays > 400 {
		recentDays = rewardLedgerWindow
	}
	out := RewardsDTO{
		Achievements: []AchievementDTO{},
		RecentXP:     []XPEventDTO{},
	}
	if r.profiles == nil {
		return RewardsDTO{}, errors.New("learning profile port not configured")
	}
	xp, level, err := r.profiles.RewardBalance(ctx, ownerID)
	if err != nil {
		return RewardsDTO{}, err
	}
	out.XP, out.Level = xp, level
	var batch pgx.Batch
	batch.Queue(`
select a.id, a.title, a.description, a.icon, a.points, a.sort_order, pa.unlocked_at
from public.achievements a
left join public.profile_achievements pa
  on pa.achievement_id = a.id and pa.profile_id = $1
where a.scope = $2
order by a.sort_order, a.id`, uid, learningAchievementScope)
	batch.Queue(`
select to_char(e.earned_on, 'YYYY-MM-DD'), e.source, e.amount
from public.learning_xp_events e
where e.profile_id = $1
  and e.earned_on > ((now() at time zone 'utc')::date - $2::int)
order by e.earned_on desc, e.source`, uid, int32(recentDays))

	br := r.db.Pool().SendBatch(ctx, &batch)
	defer br.Close()

	achievementRows, err := br.Query()
	if err != nil {
		return RewardsDTO{}, err
	}
	for achievementRows.Next() {
		var (
			item     AchievementDTO
			earnedAt pgtype.Timestamptz
		)
		if err := achievementRows.Scan(
			&item.ID, &item.Title, &item.Description, &item.Icon,
			&item.Points, &item.SortOrder, &earnedAt,
		); err != nil {
			achievementRows.Close()
			return RewardsDTO{}, err
		}
		if earnedAt.Valid {
			at := utc(earnedAt)
			item.EarnedAt = &at
		}
		out.Achievements = append(out.Achievements, item)
	}
	achievementRows.Close()
	if err := achievementRows.Err(); err != nil {
		return RewardsDTO{}, err
	}
	ledgerRows, err := br.Query()
	if err != nil {
		return RewardsDTO{}, err
	}
	for ledgerRows.Next() {
		var event XPEventDTO
		if err := ledgerRows.Scan(&event.Day, &event.Source, &event.Amount); err != nil {
			ledgerRows.Close()
			return RewardsDTO{}, err
		}
		out.RecentXP = append(out.RecentXP, event)
	}
	ledgerRows.Close()
	if err := ledgerRows.Err(); err != nil {
		return RewardsDTO{}, err
	}
	return out, br.Close()
}

// lateNightUTCHour is the end of the "night owl" window. Everything here is UTC
// because UTC is the only clock the server stamps — see the RewardEvidence doc
// and the copy change in migration 136.
const lateNightUTCHour = 4

const rewardCountersQuery = `
with published_lesson_reads as (
  select lr.profile_id, lr.item_id, lr.read_at
  from public.lesson_reads lr
  where lr.profile_id = $1 and lr.item_id = any($5::text[])
),
trusted_attempts as (
  select a.id, a.profile_id, a.problem_id, a.correct, a.created_at, a.detail
  from public.problem_attempts a
  where a.profile_id = $1
    and a.kind = 'learning_event'
    and (a.detail ? 'fsrsGrade' or (a.detail ? 'scheduler' and not a.detail ? 'practice'))
  order by a.created_at desc
  limit 2000
),
solve_evidence as (
  select coalesce(m.canonical_id, p.problem_id) as problem_id,
         bool_or(p.run_passed or p.mastered) as solved,
         bool_or(p.run_passed and not p.run_passed_assisted) as attested
  from public.problem_progress p
  left join unnest($6::text[], $7::text[]) as m(item_id, canonical_id) on m.item_id = p.problem_id
  where p.profile_id = $1
  group by coalesce(m.canonical_id, p.problem_id)
)
select
  (select count(*) from solve_evidence where solved)::int,
  (select count(*) from solve_evidence where attested)::int,
  (select count(*) from public.learning_daily_completions c
     where c.profile_id = $1)::int,
  (select least(
     (select count(*) from (
        select distinct a.problem_id, (a.created_at at time zone 'utc')::date
        from trusted_attempts a
        where a.detail ? 'fsrsGrade'
          and exists (
            select 1 from public.problem_attempts prior
            where prior.profile_id = $1
              and prior.problem_id = a.problem_id
              and prior.kind = 'learning_event'
              and prior.detail ? 'fsrsGrade'
              and (prior.created_at, prior.id) < (a.created_at, a.id))
      ) spaced)
     + (select count(*) from trusted_attempts a where not a.detail ? 'fsrsGrade'),
     1000000)::int),
  0::int,
  -- Night Owl accepts only trusted study evidence. A database-stamped clock on
  -- a client-written attempt is not an attestation that the work succeeded.
  (exists (select 1 from public.problem_progress p
     where p.profile_id = $1 and p.run_passed
       and extract(hour from (p.run_passed_at at time zone 'utc')) < $4::int)
   or exists (select 1 from trusted_attempts a
     where a.profile_id = $1
       and extract(hour from (a.created_at at time zone 'utc')) < $4::int)
   or exists (select 1 from published_lesson_reads l
     where l.profile_id = $1
       and extract(hour from (l.read_at at time zone 'utc')) < $4::int)
   or exists (select 1 from public.assessment_results ar
     where ar.profile_id = $1 and ar.passed_at is not null
       and ar.checkpoint_id not like 'recall-dojo:%' and ar.checkpoint_id not like 'mock:%'
       and extract(hour from (ar.passed_at at time zone 'utc')) < $4::int)),
  -- "Solved something today", never "a solved row was touched today".
  -- problem_progress.updated_at is set to now() by EVERY mirror sync, so reading
  -- it here minted problem_solved XP for signing in on a device that had solved
  -- anything, ever. run_passed_at is written only by the attested runner
  -- (trust.go). Memory-house scheduler rows carry client-supplied correct and
  -- must not mint problem_solved — they still count toward review reps below.
  (exists (select 1 from public.problem_progress p
     where p.profile_id = $1 and p.run_passed and p.run_passed_at >= $2)),
  exists (select 1 from public.learning_daily_completions c
     where c.profile_id = $1 and c.challenge_date = $3),
  -- Grade-path evidence only: POST /api/reviews/grade writes a learning_event
  -- with detail.fsrsGrade. review_schedule.updated_at is bumped by every
  -- mirror sync and must not mint review_session XP.
  exists (select 1 from trusted_attempts a
     where a.profile_id = $1 and a.created_at >= $2
       and a.detail ? 'fsrsGrade'),
  exists (select 1 from published_lesson_reads l
     where l.profile_id = $1 and l.read_at >= $2),
  exists (select 1 from public.assessment_results ar
     where ar.profile_id = $1 and ar.passed_at >= $2
       and ar.checkpoint_id not like 'recall-dojo:%' and ar.checkpoint_id not like 'mock:%')`

// RewardEvidence derives the learner's standing from rows the server owns.
// Nothing on a request reaches this function; a caller supplies only their own
// authenticated id and the current time.
//
// Six statements in one round trip: the counters are a single query, the
// course-clear count is the shared course evidence (course_evidence.go, the
// rule completion and track credentials use), the daily-challenge streak is
// the UTC challenge dates, and the study-day streak is the one learning streak
// (studyDayStreak, the rule GET /api/learning/streak serves) on the learner's
// own calendar. The XP day and Night Owl stay on UTC.
func (r *Repository) RewardEvidence(
	ctx context.Context,
	ownerID string,
	now time.Time,
) (RewardEvidence, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return RewardEvidence{}, err
	}
	day := utcDay(now)
	var (
		out             RewardEvidence
		solvedToday     bool
		dailyToday      bool
		reviewToday     bool
		lessonToday     bool
		checkpointToday bool
		completions     []DailyCompletionDTO
		zone            string
		spans           []activitySpan
		freezes         []time.Time
	)
	if r.catalog == nil {
		return RewardEvidence{}, errors.New("learning catalog port not configured")
	}
	readingIDs, err := r.catalog.PublishedReadingIDsAll(ctx)
	if err != nil {
		return RewardEvidence{}, err
	}
	topicMeta, err := r.catalog.RewardTopicProblemsList(ctx)
	if err != nil {
		return RewardEvidence{}, err
	}
	progIDRows, err := r.db.Pool().Query(ctx,
		`select problem_id, run_passed, coalesce(run_passed_version, '') from public.problem_progress where profile_id = $1`, uid)
	if err != nil {
		return RewardEvidence{}, err
	}
	var progIDs []string
	passedVer := make(map[string]map[string]bool)
	for progIDRows.Next() {
		var pid, ver string
		var passed bool
		if err := progIDRows.Scan(&pid, &passed, &ver); err != nil {
			progIDRows.Close()
			return RewardEvidence{}, err
		}
		progIDs = append(progIDs, pid)
		if passed {
			if passedVer[pid] == nil {
				passedVer[pid] = map[string]bool{}
			}
			passedVer[pid][ver] = true
		}
	}
	if err := progIDRows.Err(); err != nil {
		progIDRows.Close()
		return RewardEvidence{}, err
	}
	progIDRows.Close()
	itemToProblem, err := r.catalog.ItemToProblemMap(ctx, progIDs)
	if err != nil {
		return RewardEvidence{}, err
	}
	mapKeys := make([]string, 0, len(itemToProblem))
	mapVals := make([]string, 0, len(itemToProblem))
	for k, v := range itemToProblem {
		mapKeys = append(mapKeys, k)
		mapVals = append(mapVals, v)
	}
	topicsMastered := 0
	for _, topic := range topicMeta {
		if len(topic.Items) == 0 {
			continue
		}
		allDone := true
		for _, it := range topic.Items {
			if !passedVer[it.ItemID][it.ContentVersion] && !passedVer[it.ProblemKey][it.ContentVersion] {
				allDone = false
				break
			}
		}
		if allDone {
			topicsMastered++
		}
	}
	// The learner's zone is read alongside the days it places, so the days are
	// read from the earliest date any zone could ask for and cut to size after.
	earliest := streakSince(day.AddDate(0, 0, -1))
	if err := r.together(ctx,
		func(r *Repository) error {
			return r.reader().QueryRow(ctx, rewardCountersQuery,
				uid, day, pgDate(day), int32(lateNightUTCHour), readingIDs, mapKeys, mapVals,
			).Scan(
				&out.SolvedProblems, &out.AttestedSolves, &out.DailyCompletions,
				&out.ReviewReps, &out.TopicsMastered,
				&out.LateNightUTC,
				&solvedToday, &dailyToday, &reviewToday, &lessonToday,
				&checkpointToday,
			)
		},
		func(r *Repository) (err error) {
			out.CoursesCompleted, err = r.completedCourseCount(ctx, uid)
			return err
		},
		func(r *Repository) (err error) {
			completions, err = r.ListDailyCompletions(ctx, ownerID, dailyStreakScan)
			return err
		},
		func(r *Repository) (err error) {
			zone, err = r.ActivityTimeZone(ctx, ownerID)
			return err
		},
		func(r *Repository) (err error) {
			spans, err = r.activitySpans(ctx, ownerID, earliest)
			return err
		},
		func(r *Repository) (err error) {
			freezes, err = r.ListStreakFreezes(ctx, ownerID, earliest)
			return err
		},
	); err != nil {
		return RewardEvidence{}, err
	}

	out.TopicsMastered = topicsMastered
	dailyDays := make([]time.Time, 0, len(completions))
	for _, c := range completions {
		parsed, err := time.Parse(dayLayout, c.Date)
		if err != nil {
			continue
		}
		dailyDays = append(dailyDays, parsed)
	}
	out.DailyStreak = dailyStreak(dailyDays, day)
	out.StudyDayStreak, out.BestStudyDayStreak = studyDayStreak(spans, freezes, now, zoneLocation(zone))

	// Built in a fixed order so a replay awards in the same sequence and the
	// response is diffable.
	for _, candidate := range []struct {
		source string
		earned bool
	}{
		{"checkpoint_passed", checkpointToday},
		{"daily_challenge", dailyToday},
		{"lesson_read", lessonToday},
		{"problem_solved", solvedToday},
		{"review_session", reviewToday},
	} {
		if candidate.earned {
			out.TodaySources = append(out.TodaySources, candidate.source)
		}
	}
	if out.TodaySources == nil {
		out.TodaySources = []string{}
	}
	return out, nil
}

// studyDayStreak is the learner's day streak and best run, by the rule GET
// /api/learning/streak serves (learning_streak.go): days the server accepted a
// learning write, on the learner's stored calendar, with their streak freezes.
// The streak badges and the certificate day_streak requirement read it, so a
// certificate never disagrees with the streak the learner was shown. spans and
// freezes may start before the window; it takes only what is in it.
func studyDayStreak(spans []activitySpan, freezes []time.Time, now time.Time, loc *time.Location) (current, best int) {
	today := civilDay(now, loc)
	since := streakSince(today)
	inWindow := make([]time.Time, 0, len(freezes))
	for _, freeze := range freezes {
		if !freeze.Before(since) {
			inWindow = append(inWindow, freeze)
		}
	}
	return streakFromDays(localActivityDays(spanStamps(spans), since, loc), inWindow, today)
}

func streakSince(today time.Time) time.Time { return today.AddDate(0, 0, -streakWindowDays) }

var _ RewardStore = (*Repository)(nil)
