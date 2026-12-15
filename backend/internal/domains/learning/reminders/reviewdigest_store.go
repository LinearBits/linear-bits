package reminders

import (
	"context"
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type reviewDigestPostgresStore struct {
	pool *pgxpool.Pool
}

// reviewDigestSignalQuery keeps lifecycle mail inside the same launch boundary
// as the learner UI. Review rows survive a downgrade by design, but locked,
// unpublished, archived, and unknown rows must not become reminder counts.
var reviewDigestSignalQuery = fmt.Sprintf(`
		with viewer as (
		  select coalesce(p.is_admin, false) or (
		    lower(btrim(coalesce(p.plan_id, ''))) = 'pro'
		    and (
		      lower(btrim(coalesce(p.subscription_status, ''))) in ('active', 'trialing')
		      or (
		        lower(btrim(coalesce(p.subscription_status, ''))) = 'comp'
		        and (p.current_period_end is null or p.current_period_end > $2)
		      )
		      -- Dunning keeps the plan until the period being collected for ends
		      -- (entitlement.EffectivePlanIDAt).
		      or (
		        lower(btrim(coalesce(p.subscription_status, ''))) in ('past_due', 'unpaid')
		        and p.current_period_end > $2
		      )
		    )
		  ) as full_library
		  from public.profiles p
		  where p.id = $1::uuid
		), accessible_reviews as (
		  select rs.problem_id, rs.due
		  from public.review_schedule rs
		  cross join viewer v
		  where rs.profile_id = $1::uuid
		    and exists (
		      select 1
		      from public.items i
		      join public.problems problem
		        on problem.id = i.problem_id
		       and problem.archived_at is null
		      join public.courses course
		        on course.id = i.course_id
		       and course.archived_at is null
		      left join public.topics topic
		        on topic.id = i.topic_id
		       and topic.course_id = i.course_id
		       and topic.archived_at is null
		      where i.kind = 'problem'
		        and i.published_at is not null
		        and i.archived_at is null
		        and (i.topic_id is null or topic.id is not null)
		        and (
		          i.problem_id = rs.problem_id
		          or i.id = case rs.problem_id
		            when 'memory-house:two-pointers' then 'two-sum-sorted'
		            else rs.problem_id
		          end
		        )
		        and (
		          v.full_library
		          or exists (
		            select 1
		            from public.plan_template_items pti
		            join public.plan_templates pt
		              on pt.id = pti.template_id
		             and pt.id = 'free-practice'
		             and pt.is_free_set
		             and pt.published_at is not null
		             and pt.archived_at is null
		            join public.site_config sc
		              on sc.key = 'freeAccess'
		             and sc.value @> '{"enabled":true,"guestTasteCount":%d,"templateId":"free-practice","keepStarterProblems":false}'::jsonb
		            where pti.item_id = i.id
		          )
		        )
		    )
		)
		select
		  (select count(*) from accessible_reviews ar where ar.due <= $2),
		  (select count(*) from accessible_reviews),
		  (select max(pa.created_at) from public.problem_attempts pa
		    where pa.profile_id=$1::uuid),
		  (select max(pp.last_attempt_at) from public.problem_progress pp
		    where pp.profile_id=$1::uuid),
		  (select p.created_at from public.profiles p where p.id=$1::uuid),
		  exists(select 1 from public.problem_submissions ps where ps.profile_id=$1::uuid),
		  exists(select 1 from public.learning_reminder_digests d
		    where d.profile_id=$1::uuid and d.reason='unfinished_first_run' and d.outcome='queued'),
		  (select coalesce(array_agg(span.at), '{}'::timestamptz[])
		    from public.learning_activity_days ad
		    cross join lateral (values (ad.first_at), (coalesce(ad.last_at, ad.first_at))) span(at)
		    where ad.profile_id=$1::uuid
		      -- 400 days: a 32-day window capped every streak the digest quoted
		      -- at about a month.
		      and ad.day >= (($2::timestamptz) at time zone 'utc')::date - 400)`,
	database.CanonicalFreePracticeGuestTasteCount,
)

// activityStreak reads activity timestamps into the two streak fields on the
// calendar of now's location (the learner's zone): whether today is on it, and
// how many consecutive days end at yesterday. The stamps are the first and last
// event of each UTC activity row; a UTC day overlaps at most two local dates
// and both ends are real events, so together they name every local date that
// saw activity.
func activityStreak(stamps []time.Time, now time.Time) (throughYesterday int, activeToday bool) {
	loc := now.Location()
	civil := func(t time.Time) time.Time {
		l := t.In(loc)
		return time.Date(l.Year(), l.Month(), l.Day(), 0, 0, 0, 0, time.UTC)
	}
	days := make(map[time.Time]bool, len(stamps))
	for _, at := range stamps {
		days[civil(at)] = true
	}
	today := civil(now)
	activeToday = days[today]
	for day := today.AddDate(0, 0, -1); days[day]; day = day.AddDate(0, 0, -1) {
		throughYesterday++
	}
	return throughYesterday, activeToday
}

func (s *reviewDigestPostgresStore) ListRecipients(
	ctx context.Context,
	afterProfileID string,
	limit int,
) ([]reminderSettings, error) {
	rows, err := s.pool.Query(ctx, `
		select pref.profile_id::text, pref.cadence,
		  coalesce(nullif(btrim(pref.timezone), ''), 'UTC'),
		  coalesce(to_char(pref.quiet_hours_start, 'HH24:MI'), ''),
		  coalesce(to_char(pref.quiet_hours_end, 'HH24:MI'), '')
		from public.learning_reminder_preferences pref
		join public.profiles p on p.id=pref.profile_id
		where pref.opted_in
		  and not p.is_anonymous and not p.is_test and p.account_status = 'active'
		  and nullif(btrim(p.email), '') is not null
		  and (p.email_verified_at is not null or exists (
		    select 1 from public.auth_identities i
		    where i.profile_id = p.id and i.email_verified
		      and lower(btrim(i.email)) = lower(btrim(p.email))
		  ))
		  and ($1 = '' or pref.profile_id > $1::uuid)
		order by pref.profile_id
		limit $2`,
		afterProfileID, limit,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	recipients := make([]reminderSettings, 0, limit)
	for rows.Next() {
		recipient := reminderSettings{OptedIn: true}
		if err := rows.Scan(
			&recipient.ProfileID, &recipient.Cadence, &recipient.Timezone,
			&recipient.QuietHoursStart, &recipient.QuietHoursEnd,
		); err != nil {
			return nil, err
		}
		recipients = append(recipients, recipient)
	}
	return recipients, rows.Err()
}

func (s *reviewDigestPostgresStore) Signal(
	ctx context.Context,
	profileID string,
	now time.Time,
) (reviewSignal, error) {
	var signal reviewSignal
	var lastAttempt, lastProgress *time.Time
	var activityStamps []time.Time
	err := s.pool.QueryRow(ctx, reviewDigestSignalQuery,
		profileID, now,
	).Scan(&signal.DueCount, &signal.TrackedCount, &lastAttempt, &lastProgress,
		&signal.AccountCreatedAt, &signal.HasJudgedSubmission, &signal.FirstRunReminderSent,
		&activityStamps)
	if err != nil {
		return signal, err
	}
	signal.LastActivityAt = laterTime(lastAttempt, lastProgress)
	signal.StreakThroughYesterday, signal.ActiveToday = activityStreak(activityStamps, now)
	return signal, nil
}

func (s *reviewDigestPostgresStore) Decided(
	ctx context.Context,
	profileID string,
	localDate time.Time,
) (bool, error) {
	var decided bool
	err := s.pool.QueryRow(ctx, `
		select exists(select 1 from public.learning_reminder_digests
		  where profile_id=$1::uuid and local_date=$2::date)`,
		profileID, localDate.Format("2006-01-02"),
	).Scan(&decided)
	return decided, err
}

func (s *reviewDigestPostgresStore) DecidedBatch(
	ctx context.Context,
	keys []reviewDigestDecidedKey,
) (map[reviewDigestDecidedKey]bool, error) {
	out := make(map[reviewDigestDecidedKey]bool, len(keys))
	if len(keys) == 0 {
		return out, nil
	}
	profileIDs := make([]string, len(keys))
	dates := make([]string, len(keys))
	for i, k := range keys {
		profileIDs[i] = k.profileID
		dates[i] = k.localDate
	}
	rows, err := s.pool.Query(ctx, `
		select d.profile_id::text, to_char(d.local_date, 'YYYY-MM-DD')
		  from public.learning_reminder_digests d
		  join unnest($1::uuid[], $2::date[]) as k(profile_id, local_date)
		    on d.profile_id = k.profile_id and d.local_date = k.local_date`,
		profileIDs, dates,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var k reviewDigestDecidedKey
		if err := rows.Scan(&k.profileID, &k.localDate); err != nil {
			return nil, err
		}
		out[k] = true
	}
	return out, rows.Err()
}

const reviewDigestPassLockKey = "notificationemail:review-digest-pass"

// withPassLock runs fn only when this session wins the pass advisory lock; a
// replica that loses simply skips the tick.
func (s *reviewDigestPostgresStore) withPassLock(ctx context.Context, fn func(context.Context)) error {
	return withPassLock(ctx, s.pool, reviewDigestPassLockKey, fn)
}

func withPassLock(ctx context.Context, pool *pgxpool.Pool, key string, fn func(context.Context)) error {
	_, err := database.TryWithAdvisoryLock(ctx, pool, key, func() { fn(ctx) })
	return err
}

func (s *reviewDigestPostgresStore) Record(
	ctx context.Context,
	profileID string,
	localDate time.Time,
	outcome string,
	dueCount int,
	reason reviewDigestReason,
) (bool, error) {
	return recordDigestDecision(ctx, s.pool, profileID, localDate, outcome, dueCount, reason)
}

func recordDigestDecision(ctx context.Context, db notificationemail.DBTX, profileID string, localDate time.Time, outcome string, dueCount int, reason reviewDigestReason) (bool, error) {
	tag, err := db.Exec(ctx, `
		insert into public.learning_reminder_digests
		  (profile_id, local_date, outcome, due_count, reason)
		values ($1::uuid, $2::date, $3, $4, $5)
		on conflict (profile_id, local_date) do nothing`,
		profileID, localDate.Format("2006-01-02"), outcome, dueCount, string(reason),
	)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() == 1, nil
}

// The daily decision and its outbox row must survive a restart together.
func (s *reviewDigestPostgresStore) QueueDigest(ctx context.Context, date time.Time, dueCount int, reason reviewDigestReason, params notificationemail.Params) (bool, error) {
	var queued bool
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		claimed, err := recordDigestDecision(ctx, tx, params.ProfileID, date, "queued", dueCount, reason)
		if err != nil || !claimed {
			return err
		}
		queued, err = notificationemail.Enqueue(ctx, tx, params, Preferences{})
		if err != nil || queued {
			return err
		}
		// Enqueue declined (no recipient, preference off, or a dedupe hit). A
		// "queued" row here would make FirstRunReminderSent true for a mail that
		// never went out, so the first-run reminder would never be sent.
		_, err = tx.Exec(ctx, `
			update public.learning_reminder_digests set outcome='skipped'
			where profile_id=$1::uuid and local_date=$2::date`,
			params.ProfileID, date.Format("2006-01-02"))
		return err
	})
	return queued && err == nil, err
}

func (s *reviewDigestPostgresStore) UnsubscribeToken(
	ctx context.Context,
	profileID string,
) (string, error) {
	var token string
	err := s.pool.QueryRow(ctx, `
		select unsubscribe_token
		from public.learning_reminder_preferences
		where profile_id=$1::uuid and opted_in`,
		profileID,
	).Scan(&token)
	return token, err
}

func (s *reviewDigestPostgresStore) PruneLedger(
	ctx context.Context,
	before time.Time,
	limit int,
) (int64, error) {
	tag, err := s.pool.Exec(ctx, `
		delete from public.learning_reminder_digests
		where ctid = any (array(
		  select ctid from public.learning_reminder_digests
		  where created_at < $1 and reason <> 'unfinished_first_run'
		  order by created_at
		  limit $2
		))`,
		before, limit,
	)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}

func laterTime(a, b *time.Time) *time.Time {
	switch {
	case a == nil:
		return b
	case b == nil:
		return a
	case b.After(*a):
		return b
	default:
		return a
	}
}

func envFlag(key string, fallback bool) bool {
	raw := strings.ToLower(strings.TrimSpace(os.Getenv(key)))
	if raw == "" {
		return fallback
	}
	return raw == "1" || raw == "true" || raw == "yes" || raw == "on"
}

func envInt(key string, fallback, min, max int) int {
	parsed, err := strconv.Atoi(strings.TrimSpace(os.Getenv(key)))
	if err != nil || parsed < min || parsed > max {
		return fallback
	}
	return parsed
}

func firstNonEmptyEnv(keys ...string) string {
	for _, key := range keys {
		if value := strings.TrimSpace(os.Getenv(key)); value != "" {
			return value
		}
	}
	return ""
}

var _ reviewDigestStore = (*reviewDigestPostgresStore)(nil)
