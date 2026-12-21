package reminders

import (
	"context"
	"fmt"
	"log/slog"
	"net/url"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
	"github.com/LinearBits/linear-bits/shared/mail"
	"github.com/jackc/pgx/v5/pgxpool"
)

type ProgressSummaryWorker struct {
	pool    *pgxpool.Pool
	baseURL string
	// quiet holds the learners whose week (quietKey) had nothing to report,
	// and queued holds learners already confirmed in the outbox for quietKey.
	// The week is over, so neither answer can change across remaining hourly
	// passes that Monday.
	quiet    map[string]bool
	queued   map[string]bool
	quietKey string
}

const (
	progressSummaryPassLockKey = "notificationemail:progress-summary-pass"
	maxProgressCacheEntries    = 50_000
)

func NewProgressSummaryWorker(pool *pgxpool.Pool, baseURL string) *ProgressSummaryWorker {
	endpoint, err := url.Parse(config.LoadOrigins().APIPublicURL)
	if pool == nil || err != nil || endpoint.Scheme != "https" || endpoint.Host == "" {
		return nil
	}
	return &ProgressSummaryWorker{pool: pool, baseURL: strings.TrimRight(baseURL, "/")}
}

func (w *ProgressSummaryWorker) Run(ctx context.Context) {
	if w == nil {
		return
	}
	w.lockedPass(ctx)
	ticker := time.NewTicker(time.Hour)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			w.lockedPass(ctx)
		}
	}
}

// lockedPass runs one pass on one replica: the outbox dedupe already stops a
// double send, the lock stops every replica repeating the same scan.
func (w *ProgressSummaryWorker) lockedPass(ctx context.Context) {
	now := time.Now().UTC()
	if !progressSummaryWindow(now) {
		return
	}
	if err := withPassLock(ctx, w.pool, progressSummaryPassLockKey, func(ctx context.Context) {
		w.pass(ctx, now)
	}); err != nil {
		slog.Warn("progress summary pass lock failed", "error", err)
	}
}

// After the counted UTC week closes, local Monday ends last in UTC-12.
func progressSummaryWindow(now time.Time) bool {
	utc := now.UTC()
	return utc.Weekday() == time.Monday || (utc.Weekday() == time.Tuesday && utc.Hour() < 12)
}

type progressRecipient struct {
	ID       string
	Email    string
	Timezone string
	Token    string
}

type progressActivityStats struct {
	runs       int
	recalls    int
	rooms      int
	activeDays int
}

type progressWeekBucket struct {
	dedupeKey  string
	weekStart  time.Time
	weekEnd    time.Time
	recipients []progressRecipient
}

func (w *ProgressSummaryWorker) pass(ctx context.Context, now time.Time) {
	// The nil uuid sorts first. Paging on the uuid itself keeps each page an
	// index range; p.id::text > $1 scanned every profile on every page.
	cursor := "00000000-0000-0000-0000-000000000000"
	for {
		if ctx.Err() != nil {
			return
		}
		rows, err := w.pool.Query(ctx, `
select p.id::text, lower(btrim(p.email)), coalesce(nullif(btrim(pref.timezone), ''), 'UTC'), pref.unsubscribe_token
from public.learning_engagement_email_preferences pref
join public.profiles p on p.id=pref.profile_id
where pref.progress_summary and p.id > $1::uuid
  and not p.is_anonymous and not p.is_test and p.account_status = 'active'
  and nullif(btrim(p.email),'') is not null
  and (p.email_verified_at is not null or exists (
    select 1 from public.auth_identities i where i.profile_id=p.id
      and i.email_verified and lower(btrim(i.email))=lower(btrim(p.email))
  ))
order by p.id limit 200`, cursor)
		if err != nil {
			slog.Warn("progress summary recipient query failed", "error", err)
			return
		}
		recipients := make([]progressRecipient, 0, 200)
		for rows.Next() {
			var item progressRecipient
			if err = rows.Scan(&item.ID, &item.Email, &item.Timezone, &item.Token); err != nil {
				break
			}
			recipients = append(recipients, item)
		}
		if err == nil {
			err = rows.Err()
		}
		rows.Close()
		if err != nil {
			slog.Warn("progress summary recipient scan failed", "error", err)
			return
		}
		if len(recipients) > 0 {
			cursor = recipients[len(recipients)-1].ID
			if err := w.enqueuePage(ctx, w.pool, now, recipients); err != nil {
				slog.Warn("progress summary page enqueue failed", "error", err)
			}
		}
		if len(recipients) < 200 {
			return
		}
	}
}

func (w *ProgressSummaryWorker) enqueueFor(ctx context.Context, now time.Time, recipient progressRecipient) error {
	return w.enqueuePage(ctx, w.pool, now, []progressRecipient{recipient})
}

func (w *ProgressSummaryWorker) enqueuePage(ctx context.Context, db notificationemail.DBTX, now time.Time, recipients []progressRecipient) error {
	bucketsByKey := make(map[string]*progressWeekBucket)
	var bucketOrder []*progressWeekBucket
	for _, recipient := range recipients {
		location, err := notificationemail.LoadLocation(recipient.Timezone)
		if err != nil {
			if len(recipients) == 1 {
				return err
			}
			slog.Warn("progress summary invalid timezone", "timezone", recipient.Timezone, "error", err)
			continue
		}
		local := now.In(location)
		if local.Weekday() != time.Monday || local.Hour() < 9 {
			continue
		}
		end := time.Date(local.Year(), local.Month(), local.Day(), 0, 0, 0, 0, location)
		weekEnd := time.Date(end.Year(), end.Month(), end.Day(), 0, 0, 0, 0, time.UTC)
		// The week is counted in UTC days. East of UTC+9, 09:00 local Monday comes
		// before the UTC Sunday ends: the summary missed those last hours, and a
		// learner quiet until then was marked quiet for the week.
		if now.Before(weekEnd) {
			continue
		}
		weekStart := weekEnd.AddDate(0, 0, -7)
		dedupeKey := "progress-summary:" + weekStart.Format("2006-01-02")
		bucket, ok := bucketsByKey[dedupeKey]
		if !ok {
			bucket = &progressWeekBucket{
				dedupeKey: dedupeKey,
				weekStart: weekStart,
				weekEnd:   weekEnd,
			}
			bucketsByKey[dedupeKey] = bucket
			bucketOrder = append(bucketOrder, bucket)
		}
		bucket.recipients = append(bucket.recipients, recipient)
	}

	for _, bucket := range bucketOrder {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		if err := w.enqueueBucket(ctx, db, bucket); err != nil {
			return err
		}
	}
	return nil
}

func (w *ProgressSummaryWorker) enqueueBucket(ctx context.Context, db notificationemail.DBTX, bucket *progressWeekBucket) error {
	if w.quietKey != bucket.dedupeKey {
		w.quiet, w.queued, w.quietKey = map[string]bool{}, map[string]bool{}, bucket.dedupeKey
	}
	pending := make([]progressRecipient, 0, len(bucket.recipients))
	pendingIDs := make([]string, 0, len(bucket.recipients))
	for _, r := range bucket.recipients {
		if w.quiet[r.ID] || w.queued[r.ID] {
			continue
		}
		pending = append(pending, r)
		pendingIDs = append(pendingIDs, r.ID)
	}
	if len(pending) == 0 {
		return nil
	}

	// Batch 1: skip recipients already present in the outbox for this week.
	alreadyQueued, err := notificationemail.QueuedProfiles(ctx, db, notificationemail.EventProgressSummary, bucket.dedupeKey, pendingIDs)
	if err != nil {
		return err
	}
	unqueued := make([]progressRecipient, 0, len(pending))
	unqueuedIDs := make([]string, 0, len(pending))
	for _, r := range pending {
		if alreadyQueued[r.ID] {
			if len(w.queued) < maxProgressCacheEntries {
				w.queued[r.ID] = true
			}
			continue
		}
		unqueued = append(unqueued, r)
		unqueuedIDs = append(unqueuedIDs, r.ID)
	}
	if len(unqueued) == 0 {
		return nil
	}

	// Batch 2 & 3: aggregate weekly activity and verified solves per profile.
	activityByID, err := loadProgressActivityStats(ctx, db, unqueuedIDs, bucket.weekStart, bucket.weekEnd)
	if err != nil {
		return err
	}
	solvesByID, err := loadProgressSolveCounts(ctx, db, unqueuedIDs, bucket.weekStart, bucket.weekEnd)
	if err != nil {
		return err
	}

	// Resolve missing emails only if a direct caller omitted Email (pass() always populates it).
	var missingEmailIDs []string
	active := make([]progressRecipient, 0, len(unqueued))
	for _, r := range unqueued {
		stats := activityByID[r.ID]
		solves := solvesByID[r.ID]
		if stats.runs+stats.recalls+stats.rooms+solves == 0 {
			if len(w.quiet) < maxProgressCacheEntries {
				w.quiet[r.ID] = true
			}
			continue
		}
		active = append(active, r)
		if strings.TrimSpace(r.Email) == "" {
			missingEmailIDs = append(missingEmailIDs, r.ID)
		}
	}
	if len(active) == 0 {
		return nil
	}
	var resolvedEmails map[string]string
	if len(missingEmailIDs) > 0 {
		resolvedEmails, err = loadRecipientEmails(ctx, db, missingEmailIDs)
		if err != nil {
			return err
		}
	}

	entries := make([]notificationemail.ResolvedEntry, 0, len(active))
	rangeText := progressSummaryRange(bucket.weekStart, bucket.weekEnd)
	suggestions := mail.PracticeSuggestionsText(w.baseURL)
	for _, r := range active {
		email := strings.TrimSpace(r.Email)
		if email == "" {
			email = resolvedEmails[r.ID]
		}
		if email == "" {
			continue
		}
		unsubscribe := engagementUnsubscribeURL(r.Token)
		if unsubscribe == "" {
			if len(active) == 1 {
				return fmt.Errorf("unsubscribe URL unavailable")
			}
			slog.Warn("progress summary unsubscribe URL unavailable", "profile_id", r.ID)
			continue
		}
		stats := activityByID[r.ID]
		solves := solvesByID[r.ID]
		subject := progressSummarySubject(stats.activeDays)
		body := fmt.Sprintf(
			"Your learning week (%s, UTC)\n\nActive days: %d\nCode runs recorded: %d\nPractice reviews: %d\nLearning introductions: %d\nVerified problems solved: %d\n\nContinue learning: %s/learn\n%s\nStop these weekly summaries: %s\n",
			rangeText,
			stats.activeDays, stats.runs, stats.recalls, stats.rooms, solves, w.baseURL,
			suggestions, unsubscribe,
		)
		entries = append(entries, notificationemail.ResolvedEntry{
			Params: notificationemail.Params{
				ProfileID:          r.ID,
				Workspace:          notificationemail.WorkspaceCandidate,
				Event:              notificationemail.EventProgressSummary,
				DedupeKey:          bucket.dedupeKey,
				Subject:            subject,
				Body:               body,
				ListUnsubscribeURL: unsubscribe,
			},
			ToAddress: email,
			Cadence:   "immediate",
			Timezone:  r.Timezone,
		})
	}
	if len(entries) == 0 {
		return nil
	}
	if _, err := notificationemail.EnqueueResolvedBatch(ctx, db, entries); err != nil {
		return err
	}
	for _, entry := range entries {
		w.queued[entry.Params.ProfileID] = true
	}
	return nil
}

func loadProgressActivityStats(ctx context.Context, db notificationemail.DBTX, profileIDs []string, weekStart, weekEnd time.Time) (map[string]progressActivityStats, error) {
	rows, err := db.Query(ctx, `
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
	out := make(map[string]progressActivityStats)
	for rows.Next() {
		var id string
		var stats progressActivityStats
		if err := rows.Scan(&id, &stats.runs, &stats.recalls, &stats.rooms, &stats.activeDays); err != nil {
			return nil, err
		}
		out[id] = stats
	}
	return out, rows.Err()
}

func loadProgressSolveCounts(ctx context.Context, db notificationemail.DBTX, profileIDs []string, weekStart, weekEnd time.Time) (map[string]int, error) {
	rows, err := db.Query(ctx, `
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
	out := make(map[string]int)
	for rows.Next() {
		var id string
		var solves int
		if err := rows.Scan(&id, &solves); err != nil {
			return nil, err
		}
		out[id] = solves
	}
	return out, rows.Err()
}

func loadRecipientEmails(ctx context.Context, db notificationemail.DBTX, profileIDs []string) (map[string]string, error) {
	rows, err := db.Query(ctx, `
select p.id::text, lower(btrim(p.email))
from public.profiles p
where p.id = any($1::uuid[])
  and not p.is_anonymous
  and nullif(btrim(p.email), '') is not null`, profileIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make(map[string]string, len(profileIDs))
	for rows.Next() {
		var id, email string
		if err := rows.Scan(&id, &email); err != nil {
			return nil, err
		}
		out[id] = email
	}
	return out, rows.Err()
}

// progressSummaryRange names the counted days. weekEnd is the exclusive bound
// the queries use (the Monday the summary goes out), so the last day named is
// the Sunday before it; printing weekEnd itself claimed a day not counted.
func progressSummaryRange(weekStart, weekEnd time.Time) string {
	return weekStart.Format("2006-01-02") + " to " + weekEnd.AddDate(0, 0, -1).Format("2006-01-02")
}

func progressSummarySubject(activeDays int) string {
	if activeDays == 1 {
		return "Your LinearBits week: 1 active day"
	}
	return fmt.Sprintf("Your LinearBits week: %d active days", activeDays)
}
