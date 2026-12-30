package reminders

import (
	"context"
	"log/slog"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
	"github.com/LinearBits/linear-bits/shared/telemetry"
)

const (
	reviewDigestTick = 15 * time.Minute
	// Recipients are paged by profile_id so one pass cannot be starved by a
	// large opt-in list and no learner is skipped by an offset shifting under it.
	reviewDigestPageSize = 200
	reviewDigestMaxPages = 100
	// Ledger rows older than this are pruned in bounded batches.
	reviewDigestPruneBatch = 2_000
)

// reviewDigestConfig is the deployment-tunable half of the scheduler.
type reviewDigestConfig struct {
	Enabled bool
	// DeliveryHour is the learner's LOCAL hour the digest may first go out.
	DeliveryHour int
	// WindowHours is how long after DeliveryHour the pass will still send. A
	// restart or a missed tick must not silently cost a learner their digest,
	// but nothing should arrive at midnight either.
	WindowHours int
	// InactiveDays is how long without synced practice counts as "quiet".
	InactiveDays int
	// StreakMinDays is the shortest streak worth a nudge; 0 disables it.
	StreakMinDays int
	LedgerDays    int
	// BaseURL is the SPA origin. It is what "pick up where you left off" links to.
	BaseURL string
	// UnsubscribeBaseURL is the API's OWN public origin, and it is deliberately
	// not BaseURL: the unsubscribe page is HTML this service renders, and the SPA
	// host serves no /api/* at all (it answers "No API is mounted on this
	// origin"). Building the link from BaseURL sends every reminder email's only
	// opt-out button to a 404 on the frontend.
	UnsubscribeBaseURL string
}

func reviewDigestConfigFromEnv(baseURL string) reviewDigestConfig {
	cfg := reviewDigestConfig{
		Enabled:       envFlag("LEARN_REVIEW_REMINDERS_ENABLED", true),
		DeliveryHour:  config.Int("LEARN_REVIEW_REMINDER_HOUR", notificationemail.DeliveryHour, 0, 23),
		WindowHours:   config.Int("LEARN_REVIEW_REMINDER_WINDOW_HOURS", 3, 1, 12),
		InactiveDays:  config.Int("LEARN_REVIEW_REMINDER_INACTIVE_DAYS", 7, 1, 90),
		StreakMinDays: config.Int("LEARN_REVIEW_REMINDER_STREAK_MIN_DAYS", 2, 0, 365),
		LedgerDays:    config.Int("LEARN_REVIEW_REMINDER_LEDGER_DAYS", 90, 7, 730),
		BaseURL:       strings.TrimSpace(baseURL),
		// Same variable the OAuth callbacks resolve their own origin from, so the
		// two cannot drift: internal/auth/{google,github}.go.
		UnsubscribeBaseURL: config.LoadOrigins().APIPublicURL,
	}
	if cfg.BaseURL == "" {
		cfg.BaseURL = strings.TrimSpace(firstNonEmptyEnv("APP_URL", "PUBLIC_APP_URL", "APP_BASE_URL"))
	}
	// The window is a half-open range of local hours and must not cross local
	// midnight: withinSendWindow does not wrap, so an unclamped 22:00 + 3h would
	// match no hour at all and switch reminders off for everybody. Clamping to
	// the end of the local day keeps a late delivery hour usable.
	if cfg.DeliveryHour+cfg.WindowHours > 24 {
		cfg.WindowHours = 24 - cfg.DeliveryHour
	}
	return cfg
}

// reviewDigestStore is the persistence seam. The Postgres implementation is
// below; tests drive the pass through a fake so the "never twice" and
// "never without opt-in" properties are asserted on the decision logic itself.
type reviewDigestStore interface {
	ListRecipients(ctx context.Context, afterProfileID string, limit int) ([]reminderSettings, error)
	// Signal reads the learner's state at now; now carries the learner's
	// location, whose calendar the activity streak is counted on.
	Signal(ctx context.Context, profileID string, now time.Time) (reviewSignal, error)
	// Decided reports whether the (profile, local date) slot already has a
	// ledger row, so a learner whose day is settled costs no Signal query.
	Decided(ctx context.Context, profileID string, localDate time.Time) (bool, error)
	// Record claims the (profile, local date) slot. It reports false when the
	// row already exists — that is the multi-instance guard and the once-per-day
	// guard in one statement.
	Record(
		ctx context.Context,
		profileID string,
		localDate time.Time,
		outcome string,
		dueCount int,
		reason reviewDigestReason,
	) (bool, error)
	QueueDigest(ctx context.Context, date time.Time, dueCount int, reason reviewDigestReason, params notificationemail.Params) (bool, error)
	UnsubscribeToken(ctx context.Context, profileID string) (string, error)
	PruneLedger(ctx context.Context, before time.Time, limit int) (int64, error)
}

// ReviewDigestWorker mails opted-in learners when their synced review queue has
// due cards, or when their synced practice has gone quiet. It sends through the
// same outbox, worker, retry ladder and provider idempotency key as every other
// notification email in this service.
type ReviewDigestWorker struct {
	store reviewDigestStore
	cfg   reviewDigestConfig
	flags featureflags.Gate
	// ml times digests and gates the streak nudge (reviewdigest_ml.go); nil
	// keeps the default schedule for everyone.
	ml *reviewDigestAdvisor
	// cursor is where the next pass resumes when the last one ran out of pages
	// before the end of the recipient list; "" starts from the first id.
	cursor string
}

// ReviewDigestOption configures optional dependencies on a ReviewDigestWorker.
type ReviewDigestOption func(*ReviewDigestWorker)

// WithWorkerFeatureGate wires the release flag gate for the review digest worker.
func WithWorkerFeatureGate(flags featureflags.Gate) ReviewDigestOption {
	return func(w *ReviewDigestWorker) { w.flags = flags }
}

// WithFreePracticeItemLoader wires prep's published free-practice item list into
// the review digest access filter so reminders avoids reading prep tables directly.
func WithFreePracticeItemLoader(fn func(context.Context) ([]string, error)) ReviewDigestOption {
	return func(w *ReviewDigestWorker) {
		if pg, ok := w.store.(*reviewDigestPostgresStore); ok {
			pg.loadFreeItemIDs = fn
		}
	}
}

func (w *ReviewDigestWorker) runPass(ctx context.Context) {
	if !featureflags.Enabled(ctx, w.flags, featureflags.Memorization) {
		return
	}
	pass := func(ctx context.Context) {
		w.cursor = runReviewDigestPassFrom(ctx, w.store, w.cfg, time.Now, w.ml, w.cursor)
	}
	// One replica per tick: the ledger already prevents double sends, the lock
	// keeps the other replicas from repeating the same scan.
	if pg, ok := w.store.(*reviewDigestPostgresStore); ok {
		if err := pg.withPassLock(ctx, pass); err != nil {
			telemetry.Failure(ctx, "notification.review_digest", err, "stage", "pass_lock")
		}
		return
	}
	pass(ctx)
}

// NewReviewDigestWorker returns nil when the feature is switched off, matching
// NewWorker: the caller's nil check is the only guard the start path needs.
func NewReviewDigestWorker(pool *pgxpool.Pool, baseURL string, opts ...ReviewDigestOption) *ReviewDigestWorker {
	cfg := reviewDigestConfigFromEnv(baseURL)
	if pool == nil || !cfg.Enabled {
		return nil
	}
	w := &ReviewDigestWorker{store: &reviewDigestPostgresStore{pool: pool}, cfg: cfg}
	for _, opt := range opts {
		if opt != nil {
			opt(w)
		}
	}
	return w
}

func (w *ReviewDigestWorker) Run(ctx context.Context) {
	if w == nil || w.store == nil {
		return
	}
	// runReviewDigestPass refuses to send without an unsubscribe host; checking
	// here too means a misconfigured deployment says so once and does not spin a
	// 15-minute ticker that can never do anything.
	if w.cfg.UnsubscribeBaseURL == "" {
		telemetry.Event(ctx, "worker.review_digest.lifecycle",
			"state", "disabled", "reason", "no_api_public_url")
		slog.WarnContext(ctx, "notificationemail: review digest worker not started — "+
			"API_PUBLIC_URL is unset, so no working unsubscribe link can be built")
		return
	}
	telemetry.Event(ctx, "worker.review_digest.lifecycle", "state", "started")
	slog.InfoContext(ctx, "notificationemail: review digest worker started",
		"hour", w.cfg.DeliveryHour, "windowHours", w.cfg.WindowHours)
	w.runPass(ctx)
	ticker := time.NewTicker(reviewDigestTick)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			telemetry.Event(ctx, "worker.review_digest.lifecycle", "state", "stopped")
			slog.InfoContext(ctx, "notificationemail: review digest worker stopped")
			return
		case <-ticker.C:
			w.runPass(ctx)
		}
	}
}

func runReviewDigestPass(
	ctx context.Context,
	store reviewDigestStore,
	cfg reviewDigestConfig,
	now func() time.Time,
) {
	runReviewDigestPassWith(ctx, store, cfg, now, nil)
}

// runReviewDigestPassWith is one sweep from the first recipient; advisor may
// be nil (default schedule).
func runReviewDigestPassWith(
	ctx context.Context,
	store reviewDigestStore,
	cfg reviewDigestConfig,
	now func() time.Time,
	advisor *reviewDigestAdvisor,
) {
	runReviewDigestPassFrom(ctx, store, cfg, now, advisor, "")
}

// runReviewDigestPassFrom sweeps at most reviewDigestMaxPages pages after
// cursor and returns where the next pass should start: the last recipient it
// reached, or "" once the list is exhausted. Restarting every pass at the first
// id meant a learner past the page budget was never reached at all.
func runReviewDigestPassFrom(
	ctx context.Context,
	store reviewDigestStore,
	cfg reviewDigestConfig,
	now func() time.Time,
	advisor *reviewDigestAdvisor,
	cursor string,
) string {
	// Every digest carries a working unsubscribe link or it does not go out at
	// all — the same rule deliverReviewDigestInWithDecided applies to a missing
	// token. Without the API's own origin there is no link to build, so nothing
	// is claimed and nothing is queued.
	if cfg.UnsubscribeBaseURL == "" {
		telemetry.Failure(ctx, "notification.review_digest", nil,
			"stage", "unsubscribe_base_url", "reason", "no_api_public_url")
		return cursor
	}
	ml := advisor.beginPass(now().UTC())
	defer ml.logSummary(ctx)
	locations := map[string]*time.Location{}
	batchStore, hasBatchDecided := store.(reviewDigestBatchDecidedStore)
	for page := 0; page < reviewDigestMaxPages; page++ {
		recipients, err := store.ListRecipients(ctx, cursor, reviewDigestPageSize)
		if err != nil {
			telemetry.Failure(ctx, "notification.review_digest", err, "stage", "list_recipients")
			return cursor
		}
		var decidedMap map[reviewDigestDecidedKey]bool
		if hasBatchDecided && len(recipients) > 0 {
			passNow := now().UTC()
			keys := make([]reviewDigestDecidedKey, 0, len(recipients))
			for _, recipient := range recipients {
				window, err := reviewDigestWindowAt(recipient, passNow, cfg, locations, ml)
				if err == nil && window.skip == "" {
					keys = append(keys, window.key)
				}
			}
			if len(keys) > 0 {
				if batchRes, batchErr := batchStore.DecidedBatch(ctx, keys); batchErr == nil {
					decidedMap = batchRes
				} else {
					telemetry.Failure(ctx, "notification.review_digest", batchErr, "stage", "decided_batch")
				}
			}
		}
		for _, recipient := range recipients {
			if ctx.Err() != nil {
				return cursor
			}
			deliverReviewDigestInWithDecided(ctx, store, cfg, recipient, now().UTC(), locations, ml, decidedMap)
			cursor = recipient.ProfileID
		}
		if len(recipients) < reviewDigestPageSize {
			cursor = ""
			break
		}
	}
	pruneReviewDigestLedger(ctx, store, cfg, now().UTC())
	return cursor
}

type reviewDigestDecidedKey struct {
	profileID string
	localDate string
}

type reviewDigestBatchDecidedStore interface {
	DecidedBatch(ctx context.Context, keys []reviewDigestDecidedKey) (map[reviewDigestDecidedKey]bool, error)
}

type reviewDigestWindow struct {
	localNow, localDate time.Time
	key                 reviewDigestDecidedKey
	skip                string
}

func reviewDigestWindowAt(
	recipient reminderSettings,
	now time.Time,
	cfg reviewDigestConfig,
	locations map[string]*time.Location,
	ml *reviewDigestMLPass,
) (reviewDigestWindow, error) {
	if !recipient.OptedIn {
		return reviewDigestWindow{skip: "opted_out"}, nil
	}
	tz := strings.TrimSpace(recipient.Timezone)
	location, cached := locations[tz]
	if !cached {
		var err error
		location, err = notificationemail.LoadLocation(tz)
		if err != nil {
			return reviewDigestWindow{}, err
		}
		if locations != nil {
			locations[tz] = location
		}
	}
	localNow := now.In(location)
	localDate := time.Date(localNow.Year(), localNow.Month(), localNow.Day(), 0, 0, 0, 0, location)
	window := reviewDigestWindow{
		localNow:  localNow,
		localDate: localDate,
		key:       reviewDigestDecidedKey{profileID: recipient.ProfileID, localDate: localDate.Format(time.DateOnly)},
	}
	switch {
	case !withinSendWindow(localNow, cfg):
		window.skip = "outside_window"
	case recipient.Cadence == "weekly" && localNow.Weekday() != time.Monday:
		window.skip = "not_monday"
	case ml.waiting(recipient.ProfileID, localDate, localNow):
		window.skip = "held"
	}
	return window, nil
}

// deliverReviewDigestInWithDecided sends one recipient's digest. locations is
// a per-pass timezone memo (nil disables it): LoadLocation re-reads tzdata on
// every call. ml is the pass's timing advice (nil for the default schedule).
// decidedMap is the pass's batched decided lookup (nil asks the store).
func deliverReviewDigestInWithDecided(
	ctx context.Context,
	store reviewDigestStore,
	cfg reviewDigestConfig,
	recipient reminderSettings,
	now time.Time,
	locations map[string]*time.Location,
	ml *reviewDigestMLPass,
	decidedMap map[reviewDigestDecidedKey]bool,
) {
	// Re-check opt-in and timing at delivery even if a batch lookup already ran.
	window, err := reviewDigestWindowAt(recipient, now, cfg, locations, ml)
	if err != nil {
		telemetry.Failure(ctx, "notification.review_digest", err, "stage", "timezone", "timezone", recipient.Timezone)
		return
	}
	if window.skip != "" {
		if window.skip == "held" {
			ml.held++
		}
		return
	}
	localNow, localDate := window.localNow, window.localDate

	// Record's conflict guard still decides races; this only spares the heavy
	// Signal query for a learner an earlier tick (or replica) already handled.
	var decided bool
	if decidedMap != nil {
		decided = decidedMap[window.key]
	} else {
		var err error
		decided, err = store.Decided(ctx, recipient.ProfileID, localDate)
		if err != nil {
			telemetry.Failure(ctx, "notification.review_digest", err, "stage", "decided")
			return
		}
	}
	if decided {
		return
	}

	// localNow, not now: the streak fields are counted on its location's
	// calendar, so a run last night is not "today" for a learner west of UTC.
	signal, err := store.Signal(ctx, recipient.ProfileID, localNow)
	if err != nil {
		telemetry.Failure(ctx, "notification.review_digest", err, "stage", "signal")
		return
	}
	reason, send := reviewDigestDecision(signal, localNow, cfg, recipient.Cadence)
	if !send {
		if _, err := store.Record(ctx, recipient.ProfileID, localDate, "skipped", 0, reason); err != nil {
			telemetry.Failure(ctx, "notification.review_digest", err, "stage", "record_skip")
		}
		return
	}
	// study_time may hold the digest for a later hour of the same window. Only
	// a mail that would go out now is ever held, and holding writes nothing.
	if ml.hold(ctx, recipient, localDate, localNow, cfg) {
		return
	}

	token, err := store.UnsubscribeToken(ctx, recipient.ProfileID)
	if err != nil || strings.TrimSpace(token) == "" {
		// Without a working unsubscribe link the mail does not go out. An email
		// a learner cannot stop is worse than a missed reminder.
		telemetry.Failure(ctx, "notification.review_digest", err, "stage", "unsubscribe_token")
		return
	}

	unsubscribeURL := UnsubscribeURL(cfg.UnsubscribeBaseURL, token)
	queued, err := store.QueueDigest(ctx, localDate, signal.DueCount, reason, notificationemail.Params{
		ProfileID:          recipient.ProfileID,
		Workspace:          notificationemail.WorkspaceCandidate,
		Event:              notificationemail.EventReviewDigest,
		DedupeKey:          reviewDigestDedupeKey(localDate),
		Subject:            reviewDigestSubject(signal, reason),
		ListUnsubscribeURL: unsubscribeURL,
		Body: reviewDigestBody(
			signal, reason, localNow, cfg.BaseURL, unsubscribeURL,
		),
	})
	if err != nil {
		telemetry.Failure(ctx, "notification.review_digest", err, "stage", "enqueue")
		return
	}
	telemetry.Event(ctx, "notification.review_digest",
		"outcome", "queued", "queued", queued,
		"reason", string(reason), "dueCount", signal.DueCount,
		"cadence", recipient.Cadence)
}

func reviewDigestDecision(
	signal reviewSignal,
	localNow time.Time,
	cfg reviewDigestConfig,
	cadence string,
) (reviewDigestReason, bool) {
	if !signal.HasJudgedSubmission && !signal.FirstRunReminderSent &&
		!signal.AccountCreatedAt.IsZero() &&
		localNow.Sub(signal.AccountCreatedAt.In(localNow.Location())) >= 24*time.Hour {
		return reasonUnfinishedRun, true
	}
	if signal.DueCount > 0 {
		return reasonReviewsDue, true
	}
	if cadence == "weekly" {
		return reasonWeeklySummary, true
	}
	// Before the no-synced-progress exit: a Free learner's reviews never sync,
	// but their activity days do, and a streak on the line is worth a line.
	if cfg.StreakMinDays > 0 && !signal.ActiveToday &&
		signal.StreakThroughYesterday >= cfg.StreakMinDays {
		return reasonStreakAtRisk, true
	}
	if signal.TrackedCount == 0 && signal.LastActivityAt == nil {
		return reasonNoSyncedProgress, false
	}
	if daysSince(signal.LastActivityAt, localNow) >= cfg.InactiveDays {
		return reasonInactive, true
	}
	return reasonNothing, false
}

func withinSendWindow(localNow time.Time, cfg reviewDigestConfig) bool {
	hour := localNow.Hour()
	return hour >= cfg.DeliveryHour && hour < cfg.DeliveryHour+cfg.WindowHours
}

func pruneReviewDigestLedger(
	ctx context.Context,
	store reviewDigestStore,
	cfg reviewDigestConfig,
	now time.Time,
) {
	before := now.AddDate(0, 0, -cfg.LedgerDays)
	removed, err := store.PruneLedger(ctx, before, reviewDigestPruneBatch)
	if err != nil {
		telemetry.Failure(ctx, "notification.review_digest", err, "stage", "prune_ledger")
		return
	}
	if removed > 0 {
		telemetry.Event(ctx, "notification.review_digest", "outcome", "ledger_pruned", "rows", removed)
	}
}
