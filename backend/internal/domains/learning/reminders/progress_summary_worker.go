package reminders

import (
	"context"
	"fmt"
	"log/slog"
	"net/url"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
	"github.com/LinearBits/linear-bits/shared/mail"
)

type ProgressSummaryWorker struct {
	pool     *pgxpool.Pool
	baseURL  string
	profiles ProfilePort
	auth     AuthPort
	learning LearningPort
	quiet    map[string]bool
	queued   map[string]bool
	quietKey string
}

const (
	progressSummaryPassLockKey = "notificationemail:progress-summary-pass"
	maxProgressCacheEntries    = 50_000
)

func NewProgressSummaryWorker(pool *pgxpool.Pool, baseURL string, opts ...ProgressSummaryOption) *ProgressSummaryWorker {
	endpoint, err := url.Parse(config.LoadOrigins().APIPublicURL)
	if pool == nil {
		return nil
	}
	if err != nil || endpoint.Scheme != "https" || endpoint.Host == "" {
		slog.Warn("progress summary worker not started: API_PUBLIC_URL is not an https URL, so no unsubscribe link can be built")
		return nil
	}
	w := &ProgressSummaryWorker{pool: pool, baseURL: strings.TrimRight(baseURL, "/")}
	for _, opt := range opts {
		if opt != nil {
			opt(w)
		}
	}
	return w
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
		slog.WarnContext(ctx, "progress summary pass lock failed", "error", err)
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

type progressWeekBucket struct {
	dedupeKey  string
	weekStart  time.Time
	weekEnd    time.Time
	recipients []progressRecipient
}

func (w *ProgressSummaryWorker) pass(ctx context.Context, now time.Time) {
	if w.profiles == nil || w.auth == nil || w.learning == nil {
		slog.WarnContext(ctx, "progress summary ownership ports not configured")
		return
	}
	cursor := "00000000-0000-0000-0000-000000000000"
	for {
		if ctx.Err() != nil {
			return
		}
		rows, err := w.pool.Query(ctx, `
select pref.profile_id::text, coalesce(nullif(btrim(pref.timezone), ''), 'UTC'), pref.unsubscribe_token
from learn.learning_engagement_email_preferences pref
where pref.progress_summary and pref.profile_id > $1::uuid
order by pref.profile_id limit 200`, cursor)
		if err != nil {
			slog.WarnContext(ctx, "progress summary recipient query failed", "error", err)
			return
		}
		raw := make([]progressRecipient, 0, 200)
		ids := make([]string, 0, 200)
		for rows.Next() {
			var item progressRecipient
			if err = rows.Scan(&item.ID, &item.Timezone, &item.Token); err != nil {
				break
			}
			raw = append(raw, item)
			ids = append(ids, item.ID)
		}
		if err == nil {
			err = rows.Err()
		}
		rows.Close()
		if err != nil {
			slog.WarnContext(ctx, "progress summary recipient scan failed", "error", err)
			return
		}
		if len(raw) == 0 {
			return
		}
		cursor = raw[len(raw)-1].ID
		profs, err := w.profiles.DripProfilesByIDs(ctx, ids)
		if err != nil {
			slog.WarnContext(ctx, "progress summary profile lookup failed", "error", err)
			return
		}
		needVerify := make(map[string]string)
		for _, item := range raw {
			p, ok := profs[item.ID]
			if !ok || p.IsAnonymous || p.IsTest || p.AccountStatus != "active" || p.Email == "" {
				continue
			}
			if p.EmailVerifiedAt == nil {
				needVerify[item.ID] = p.Email
			}
		}
		verifiedIDs, err := w.auth.VerifiedEmailIdentityProfileIDs(ctx, needVerify)
		if err != nil {
			slog.WarnContext(ctx, "progress summary identity lookup failed", "error", err)
			return
		}
		recipients := make([]progressRecipient, 0, len(raw))
		for _, item := range raw {
			p, ok := profs[item.ID]
			if !ok || p.IsAnonymous || p.IsTest || p.AccountStatus != "active" || p.Email == "" {
				continue
			}
			if p.EmailVerifiedAt == nil && !verifiedIDs[item.ID] {
				continue
			}
			item.Email = p.Email
			recipients = append(recipients, item)
		}
		if len(recipients) > 0 {
			if err := w.enqueuePage(ctx, w.pool, now, recipients); err != nil {
				slog.WarnContext(ctx, "progress summary page enqueue failed", "error", err)
			}
		}
		if len(raw) < 200 {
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
			slog.WarnContext(ctx, "progress summary invalid timezone", "timezone", recipient.Timezone, "error", err)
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
	if w.learning == nil {
		return fmt.Errorf("progress summary learning port not configured")
	}
	statsByID, err := w.learning.LoadProgressActivityStats(ctx, unqueuedIDs, bucket.weekStart, bucket.weekEnd)
	if err != nil {
		return err
	}
	solvesByID, err := w.learning.LoadProgressSolveCounts(ctx, unqueuedIDs, bucket.weekStart, bucket.weekEnd)
	if err != nil {
		return err
	}

	// Resolve missing emails only if a direct caller omitted Email (pass() always populates it).
	var missingEmailIDs []string
	active := make([]progressRecipient, 0, len(unqueued))
	for _, r := range unqueued {
		stats := statsByID[r.ID]
		solves := solvesByID[r.ID]
		if stats.Runs+stats.Recalls+stats.Rooms+solves == 0 {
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
		if w.profiles == nil {
			return fmt.Errorf("progress summary profile port not configured")
		}
		resolvedEmails, err = w.profiles.ActiveRecipientEmailsByIDs(ctx, missingEmailIDs)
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
			slog.WarnContext(ctx, "progress summary unsubscribe URL unavailable", "profile_id", r.ID)
			continue
		}
		stats := statsByID[r.ID]
		solves := solvesByID[r.ID]
		subject := progressSummarySubject(stats.ActiveDays)
		body := fmt.Sprintf(
			"Your learning week (%s, UTC)\n\nActive days: %d\nCode runs recorded: %d\nPractice reviews: %d\nLearning introductions: %d\nVerified problems solved: %d\n\nContinue learning: %s/learn\n%s\nStop these weekly summaries: %s\n",
			rangeText,
			stats.ActiveDays, stats.Runs, stats.Recalls, stats.Rooms, solves, w.baseURL,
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
