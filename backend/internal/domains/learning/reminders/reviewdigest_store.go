package reminders

import (
	"context"
	"errors"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type reviewDigestPostgresStore struct {
	pool            *pgxpool.Pool
	loadFreeItemIDs func(context.Context) ([]string, error)
	profiles        ProfilePort
	auth            AuthPort
	catalog         CatalogPort
	learning        LearningPort
}

// activityStreak reads activity timestamps into the two streak fields on the
// calendar of now's location (the learner's zone): whether today is on it, and
// how many consecutive days end at yesterday.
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
	if s.profiles == nil || s.auth == nil {
		return nil, errors.New("review digest profile/auth ports not configured")
	}
	cursor := afterProfileID
	recipients := make([]reminderSettings, 0, limit)
	pageSize := max(limit*2, 100)
	for len(recipients) < limit {
		rows, err := s.pool.Query(ctx, `
			select pref.profile_id::text, pref.cadence,
			  coalesce(nullif(btrim(pref.timezone), ''), 'UTC'),
			  coalesce(to_char(pref.quiet_hours_start, 'HH24:MI'), ''),
			  coalesce(to_char(pref.quiet_hours_end, 'HH24:MI'), '')
			from public.learning_reminder_preferences pref
			where pref.opted_in
			  and ($1 = '' or pref.profile_id > $1::uuid)
			order by pref.profile_id
			limit $2`,
			cursor, pageSize,
		)
		if err != nil {
			return nil, err
		}
		var page []reminderSettings
		var ids []string
		for rows.Next() {
			r := reminderSettings{OptedIn: true}
			if err := rows.Scan(&r.ProfileID, &r.Cadence, &r.Timezone, &r.QuietHoursStart, &r.QuietHoursEnd); err != nil {
				rows.Close()
				return nil, err
			}
			page = append(page, r)
			ids = append(ids, r.ProfileID)
		}
		err = rows.Err()
		rows.Close()
		if err != nil {
			return nil, err
		}
		if len(page) == 0 {
			break
		}
		cursor = page[len(page)-1].ProfileID
		profs, err := s.profiles.DripProfilesByIDs(ctx, ids)
		if err != nil {
			return nil, err
		}
		needVerify := make(map[string]string)
		for _, r := range page {
			p, ok := profs[r.ProfileID]
			if !ok || p.IsAnonymous || p.IsTest || p.AccountStatus != "active" || p.Email == "" {
				continue
			}
			if p.EmailVerifiedAt == nil {
				needVerify[r.ProfileID] = p.Email
			}
		}
		verifiedIDs, err := s.auth.VerifiedEmailIdentityProfileIDs(ctx, needVerify)
		if err != nil {
			return nil, err
		}
		for _, r := range page {
			p, ok := profs[r.ProfileID]
			if !ok || p.IsAnonymous || p.IsTest || p.AccountStatus != "active" || p.Email == "" {
				continue
			}
			if p.EmailVerifiedAt == nil && !verifiedIDs[r.ProfileID] {
				continue
			}
			recipients = append(recipients, r)
			if len(recipients) >= limit {
				break
			}
		}
		if len(page) < pageSize {
			break
		}
	}
	return recipients, nil
}

func (s *reviewDigestPostgresStore) Signal(
	ctx context.Context,
	profileID string,
	now time.Time,
) (reviewSignal, error) {
	if s.profiles == nil || s.auth == nil || s.catalog == nil || s.learning == nil {
		return reviewSignal{}, errors.New("review digest ownership ports not configured")
	}
	viewer, err := s.profiles.ReviewDigestViewerByID(ctx, profileID, now)
	if err != nil {
		return reviewSignal{}, err
	}
	var freeItemIDs []string
	if !viewer.FullLibrary && s.loadFreeItemIDs != nil {
		ok, err := s.auth.FreeAccessConfigMatches(ctx, database.CanonicalFreePracticeGuestTasteCount)
		if err != nil {
			return reviewSignal{}, err
		}
		if ok {
			freeItemIDs, err = s.loadFreeItemIDs(ctx)
			if err != nil {
				return reviewSignal{}, err
			}
		}
	}
	learns, err := s.learning.LoadDigestLearnerSignals(ctx, profileID, now)
	if err != nil {
		return reviewSignal{}, err
	}
	reviewIDs := make([]string, 0, len(learns.Reviews))
	seen := make(map[string]struct{}, len(learns.Reviews))
	for _, r := range learns.Reviews {
		if _, dup := seen[r.ProblemID]; !dup {
			seen[r.ProblemID] = struct{}{}
			reviewIDs = append(reviewIDs, r.ProblemID)
		}
	}
	accessible, err := s.catalog.AccessibleReviewProblemIDs(ctx, reviewIDs, viewer.FullLibrary, freeItemIDs)
	if err != nil {
		return reviewSignal{}, err
	}
	var dueCount, trackedCount int
	for _, r := range learns.Reviews {
		if !accessible[r.ProblemID] {
			continue
		}
		trackedCount++
		if !r.Due.After(now) {
			dueCount++
		}
	}
	var firstRunSent bool
	if err := s.pool.QueryRow(ctx, `
		select exists(select 1 from public.learning_reminder_digests d
		  where d.profile_id=$1::uuid and d.reason='unfinished_first_run' and d.outcome='queued')`,
		profileID,
	).Scan(&firstRunSent); err != nil {
		return reviewSignal{}, err
	}
	signal := reviewSignal{
		DueCount:             dueCount,
		TrackedCount:         trackedCount,
		LastActivityAt:       laterTime(learns.LastAttemptAt, learns.LastProgressAt),
		AccountCreatedAt:     viewer.CreatedAt,
		HasJudgedSubmission:  learns.HasJudgedSubmission,
		FirstRunReminderSent: firstRunSent,
	}
	signal.StreakThroughYesterday, signal.ActiveToday = activityStreak(learns.ActivityStamps, now)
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
	return config.Bool(key, fallback)
}

func envInt(key string, fallback, minVal, maxVal int) int {
	return config.Int(key, fallback, minVal, maxVal)
}

func firstNonEmptyEnv(keys ...string) string {
	return config.FirstString(keys...)
}

var _ reviewDigestStore = (*reviewDigestPostgresStore)(nil)
