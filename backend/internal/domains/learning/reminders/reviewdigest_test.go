package reminders

import (
	"context"
	"errors"
	"fmt"
	"sort"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
)

type recordCall struct {
	ProfileID string
	LocalDate string
	Outcome   string
	DueCount  int
	Reason    reviewDigestReason
}

type fakeReviewDigestStore struct {
	recipients []reminderSettings
	signal     reviewSignal
	signalErr  error
	listCalls  int
	signals    int
	signalAt   time.Time

	records      []recordCall
	claimed      map[string]bool
	enqueued     []notificationemail.Params
	enqueueErr   error
	token        string
	tokenErr     error
	prunedBefore time.Time
}

func newFakeReviewDigestStore(recipients ...reminderSettings) *fakeReviewDigestStore {
	return &fakeReviewDigestStore{
		recipients: recipients,
		claimed:    map[string]bool{},
		token:      "unsubscribe-token",
	}
}

func (s *fakeReviewDigestStore) ListRecipients(
	_ context.Context,
	afterProfileID string,
	_ int,
) ([]reminderSettings, error) {
	s.listCalls++
	if afterProfileID != "" {
		return nil, nil
	}
	return s.recipients, nil
}

func (s *fakeReviewDigestStore) Signal(_ context.Context, _ string, now time.Time) (reviewSignal, error) {
	s.signals++
	s.signalAt = now
	return s.signal, s.signalErr
}

func (s *fakeReviewDigestStore) Decided(_ context.Context, profileID string, localDate time.Time) (bool, error) {
	return s.claimed[profileID+"|"+localDate.Format("2006-01-02")], nil
}

func (s *fakeReviewDigestStore) Record(
	_ context.Context,
	profileID string,
	localDate time.Time,
	outcome string,
	dueCount int,
	reason reviewDigestReason,
) (bool, error) {
	key := profileID + "|" + localDate.Format("2006-01-02")
	if s.claimed[key] {
		return false, nil
	}
	s.claimed[key] = true
	s.records = append(s.records, recordCall{
		ProfileID: profileID,
		LocalDate: localDate.Format("2006-01-02"),
		Outcome:   outcome,
		DueCount:  dueCount,
		Reason:    reason,
	})
	if outcome == "queued" && reason == reasonUnfinishedRun {
		s.signal.FirstRunReminderSent = true
	}
	return true, nil
}

func (s *fakeReviewDigestStore) QueueDigest(ctx context.Context, date time.Time, dueCount int, reason reviewDigestReason, params notificationemail.Params) (bool, error) {
	if s.enqueueErr != nil {
		return false, s.enqueueErr
	}
	if claimed, err := s.Record(ctx, params.ProfileID, date, "queued", dueCount, reason); err != nil || !claimed {
		return false, err
	}
	s.enqueued = append(s.enqueued, params)
	return true, nil
}

func (s *fakeReviewDigestStore) UnsubscribeToken(context.Context, string) (string, error) {
	return s.token, s.tokenErr
}

func (s *fakeReviewDigestStore) PruneLedger(
	_ context.Context,
	before time.Time,
	_ int,
) (int64, error) {
	s.prunedBefore = before
	return 0, nil
}

func testDigestConfig() reviewDigestConfig {
	return reviewDigestConfig{
		Enabled:       true,
		DeliveryHour:  9,
		WindowHours:   3,
		InactiveDays:  3,
		StreakMinDays: 2,
		LedgerDays:    90,
		// Two different hosts on purpose: the deployed shape is a static SPA on
		// one origin and this API on another.
		BaseURL:            "https://learn.example.com",
		UnsubscribeBaseURL: "https://api.example.com",
	}
}

func optedInDaily(id string) reminderSettings {
	return reminderSettings{ProfileID: id, OptedIn: true, Cadence: "daily", Timezone: "UTC"}
}

// 09:30 UTC: inside the 09:00-12:00 local send window, on a Wednesday.
func digestNow() time.Time {
	return time.Date(2026, time.August, 5, 9, 30, 0, 0, time.UTC)
}

func TestReviewDigestIncludesFreeAndProRecipients(t *testing.T) {
	store := newFakeReviewDigestStore(optedInDaily("profile-pro"), optedInDaily("profile-free"))
	store.signal = reviewSignal{DueCount: 3, TrackedCount: 12}

	runReviewDigestPass(t.Context(), store, testDigestConfig(), func() time.Time { return digestNow() })

	if len(store.enqueued) != 2 {
		t.Fatalf("enqueued %d digests, want one for each opted-in plan", len(store.enqueued))
	}
}

func TestReviewDigestReleaseFlagStopsTheSweep(t *testing.T) {
	store := newFakeReviewDigestStore(optedInDaily("profile-free"))
	store.signal = reviewSignal{DueCount: 3, TrackedCount: 12}
	w := &ReviewDigestWorker{
		store: store,
		cfg:   testDigestConfig(),
		flags: featureflags.StaticGate{featureflags.Memorization: false},
	}
	w.runPass(t.Context())
	if store.listCalls != 0 || len(store.enqueued) != 0 || len(store.records) != 0 {
		t.Fatalf("disabled sweep listCalls=%d enqueued=%+v records=%+v",
			store.listCalls, store.enqueued, store.records)
	}
}

func TestReviewDigestSendsOnceForDueReviews(t *testing.T) {
	store := newFakeReviewDigestStore(optedInDaily("profile-1"))
	store.signal = reviewSignal{DueCount: 3, TrackedCount: 12}
	now := digestNow()

	runReviewDigestPass(t.Context(), store, testDigestConfig(), func() time.Time { return now })

	if len(store.enqueued) != 1 {
		t.Fatalf("enqueued %d digests, want 1", len(store.enqueued))
	}
	queued := store.enqueued[0]
	if queued.Event != notificationemail.EventReviewDigest || queued.Workspace != notificationemail.WorkspaceCandidate {
		t.Fatalf("queued params = %+v", queued)
	}
	if queued.DedupeKey != "review-digest:2026-08-05" {
		t.Fatalf("dedupe key = %q", queued.DedupeKey)
	}
	if queued.Subject != "3 reviews are ready in LinearBits" {
		t.Fatalf("subject = %q", queued.Subject)
	}
	if err := notificationemail.ValidateParams(queued); err != nil {
		t.Fatalf("digest params rejected by the shared validator: %v", err)
	}
	if len(store.records) != 1 || store.records[0].Outcome != "queued" ||
		store.records[0].Reason != reasonReviewsDue {
		t.Fatalf("ledger records = %+v", store.records)
	}
}

func TestReviewDigestNeverSendsTwiceForTheSameLocalDay(t *testing.T) {
	store := newFakeReviewDigestStore(optedInDaily("profile-1"))
	store.signal = reviewSignal{DueCount: 3, TrackedCount: 12}
	cfg := testDigestConfig()
	first := digestNow()
	// A second pass 30 minutes later is still the same local day, and a third
	// stands in for a second instance racing the first.
	second := first.Add(30 * time.Minute)

	runReviewDigestPass(t.Context(), store, cfg, func() time.Time { return first })
	runReviewDigestPass(t.Context(), store, cfg, func() time.Time { return second })
	runReviewDigestPass(t.Context(), store, cfg, func() time.Time { return second })

	if len(store.enqueued) != 1 {
		t.Fatalf("enqueued %d digests across three passes, want 1", len(store.enqueued))
	}
	if len(store.records) != 1 {
		t.Fatalf("ledger rows = %+v, want exactly one claim", store.records)
	}
	// A settled day must not re-run the heavy signal query on later ticks.
	if store.signals != 1 {
		t.Fatalf("signal queries = %d across three passes, want 1", store.signals)
	}
}

func TestReviewDigestNeverSendsToAnOptedOutLearner(t *testing.T) {
	store := newFakeReviewDigestStore(
		reminderSettings{ProfileID: "profile-1", OptedIn: false, Cadence: "daily", Timezone: "UTC"},
	)
	store.signal = reviewSignal{DueCount: 9, TrackedCount: 20}
	now := digestNow()

	runReviewDigestPass(t.Context(), store, testDigestConfig(), func() time.Time { return now })

	if len(store.enqueued) != 0 {
		t.Fatalf("queued %d digests for an opted-out learner", len(store.enqueued))
	}
	if len(store.records) != 0 {
		t.Fatalf("wrote ledger rows for an opted-out learner: %+v", store.records)
	}
}

func TestReviewDigestSkipsOutsideTheLocalSendWindow(t *testing.T) {
	store := newFakeReviewDigestStore(optedInDaily("profile-1"))
	store.signal = reviewSignal{DueCount: 3, TrackedCount: 12}
	// 03:00 local — before the window opens.
	early := time.Date(2026, time.August, 5, 3, 0, 0, 0, time.UTC)

	runReviewDigestPass(t.Context(), store, testDigestConfig(), func() time.Time { return early })

	if len(store.enqueued) != 0 || len(store.records) != 0 {
		t.Fatalf("sent outside the window: enqueued=%+v records=%+v", store.enqueued, store.records)
	}
}

func TestReviewDigestWeeklyOnlyFiresOnLocalMonday(t *testing.T) {
	store := newFakeReviewDigestStore(
		reminderSettings{ProfileID: "profile-1", OptedIn: true, Cadence: "weekly", Timezone: "UTC"},
	)
	store.signal = reviewSignal{DueCount: 3, TrackedCount: 12}
	cfg := testDigestConfig()
	wednesday := digestNow()
	monday := time.Date(2026, time.August, 10, 9, 30, 0, 0, time.UTC)
	if monday.Weekday() != time.Monday {
		t.Fatalf("fixture date is %s, not Monday", monday.Weekday())
	}

	runReviewDigestPass(t.Context(), store, cfg, func() time.Time { return wednesday })
	if len(store.enqueued) != 0 {
		t.Fatalf("weekly digest fired on %s", wednesday.Weekday())
	}

	runReviewDigestPass(t.Context(), store, cfg, func() time.Time { return monday })
	if len(store.enqueued) != 1 {
		t.Fatalf("weekly digest did not fire on Monday: %+v", store.enqueued)
	}
}

func TestReviewDigestWeeklySummarySendsWithNoDueCards(t *testing.T) {
	monday := time.Date(2026, time.August, 10, 9, 30, 0, 0, time.UTC)
	recent := monday.Add(-48 * time.Hour)
	store := newFakeReviewDigestStore(reminderSettings{
		ProfileID: "profile-1", OptedIn: true, Cadence: "weekly", Timezone: "UTC",
	})
	store.signal = reviewSignal{TrackedCount: 12, LastActivityAt: &recent, HasJudgedSubmission: true}

	runReviewDigestPass(t.Context(), store, testDigestConfig(), func() time.Time { return monday })

	if len(store.enqueued) != 1 || store.records[0].Reason != reasonWeeklySummary {
		t.Fatalf("weekly summary enqueued=%+v records=%+v", store.enqueued, store.records)
	}
	if store.enqueued[0].Subject != "Your weekly LinearBits practice summary" ||
		!strings.Contains(store.enqueued[0].Body, "Synced review queue: 12 problems") ||
		!strings.Contains(store.enqueued[0].Body, "Due now: 0 problems") {
		t.Fatalf("weekly summary copy=%+v", store.enqueued[0])
	}
}

func TestReviewDigestSendsUnfinishedFirstRunReminderOnlyOnce(t *testing.T) {
	now := digestNow()
	created := now.Add(-25 * time.Hour)
	store := newFakeReviewDigestStore(optedInDaily("profile-1"))
	store.signal = reviewSignal{AccountCreatedAt: created}
	cfg := testDigestConfig()

	runReviewDigestPass(t.Context(), store, cfg, func() time.Time { return now })
	if len(store.enqueued) != 1 || store.records[0].Reason != reasonUnfinishedRun {
		t.Fatalf("first-run reminder enqueued=%+v records=%+v", store.enqueued, store.records)
	}
	if !strings.Contains(store.enqueued[0].Body, "No code run with a result has been saved") {
		t.Fatalf("first-run copy=%q", store.enqueued[0].Body)
	}

	nextDay := now.Add(24 * time.Hour)
	runReviewDigestPass(t.Context(), store, cfg, func() time.Time { return nextDay })
	if len(store.enqueued) != 1 {
		t.Fatalf("first-run reminder repeated: %+v", store.enqueued)
	}
}

func TestReviewDigestDefaultInactivityWindowIsSevenDays(t *testing.T) {
	t.Setenv("LEARN_REVIEW_REMINDER_INACTIVE_DAYS", "")
	if got := reviewDigestConfigFromEnv("https://learn.example.com").InactiveDays; got != 7 {
		t.Fatalf("InactiveDays=%d want 7", got)
	}
}

func TestReviewDigestUsesLearnerTimezoneForTheWindowAndLedgerDate(t *testing.T) {
	store := newFakeReviewDigestStore(
		reminderSettings{
			ProfileID: "profile-1", OptedIn: true, Cadence: "daily", Timezone: "Pacific/Auckland",
		},
	)
	store.signal = reviewSignal{DueCount: 1, TrackedCount: 4}
	// 22:00 UTC on the 4th is 10:00 on the 5th in Auckland: inside the window,
	// and a different calendar day from the UTC one.
	now := time.Date(2026, time.August, 4, 22, 0, 0, 0, time.UTC)

	runReviewDigestPass(t.Context(), store, testDigestConfig(), func() time.Time { return now })

	if len(store.enqueued) != 1 {
		t.Fatalf("enqueued %d digests, want 1", len(store.enqueued))
	}
	if store.records[0].LocalDate != "2026-08-05" {
		t.Fatalf("ledger local date = %q, want the learner's local day", store.records[0].LocalDate)
	}
	if store.enqueued[0].DedupeKey != "review-digest:2026-08-05" {
		t.Fatalf("dedupe key = %q", store.enqueued[0].DedupeKey)
	}
}

func TestReviewDigestRecordsSkipWithoutSendingWhenThereIsNothingToSay(t *testing.T) {
	recent := digestNow().Add(-2 * time.Hour)
	store := newFakeReviewDigestStore(optedInDaily("profile-1"))
	store.signal = reviewSignal{DueCount: 0, TrackedCount: 12, LastActivityAt: &recent}
	now := digestNow()

	runReviewDigestPass(t.Context(), store, testDigestConfig(), func() time.Time { return now })

	if len(store.enqueued) != 0 {
		t.Fatalf("queued a digest with nothing due and recent activity: %+v", store.enqueued)
	}
	if len(store.records) != 1 || store.records[0].Outcome != "skipped" ||
		store.records[0].Reason != reasonNothing {
		t.Fatalf("ledger records = %+v", store.records)
	}
}

func TestReviewDigestNeverInventsACountForAnUnsyncedLearner(t *testing.T) {
	store := newFakeReviewDigestStore(optedInDaily("profile-1"))
	// No review rows and no attempt history: the server has nothing to report,
	// and client-only FSRS state is not something it can see.
	store.signal = reviewSignal{}
	now := digestNow()

	runReviewDigestPass(t.Context(), store, testDigestConfig(), func() time.Time { return now })

	if len(store.enqueued) != 0 {
		t.Fatalf("mailed a learner with no synced state: %+v", store.enqueued)
	}
	if len(store.records) != 1 || store.records[0].Reason != reasonNoSyncedProgress {
		t.Fatalf("ledger records = %+v", store.records)
	}
}

func TestReviewDigestFallsBackToInactivityWhenNothingIsDue(t *testing.T) {
	stale := digestNow().Add(-10 * 24 * time.Hour)
	store := newFakeReviewDigestStore(optedInDaily("profile-1"))
	store.signal = reviewSignal{DueCount: 0, TrackedCount: 6, LastActivityAt: &stale}
	now := digestNow()

	runReviewDigestPass(t.Context(), store, testDigestConfig(), func() time.Time { return now })

	if len(store.enqueued) != 1 {
		t.Fatalf("enqueued %d digests, want 1", len(store.enqueued))
	}
	if store.records[0].Reason != reasonInactive || store.records[0].DueCount != 0 {
		t.Fatalf("ledger record = %+v", store.records[0])
	}
	body := store.enqueued[0].Body
	if !strings.Contains(body, "Last synced practice: 10 days ago.") {
		t.Fatalf("inactivity body = %q", body)
	}
	if strings.Contains(strings.ToLower(store.enqueued[0].Subject), "due") {
		t.Fatalf("inactivity subject claims reviews are due: %q", store.enqueued[0].Subject)
	}
}

func TestReviewDigestBodyCarriesUnsubscribeLinkAndSyncCaveat(t *testing.T) {
	store := newFakeReviewDigestStore(optedInDaily("profile-1"))
	store.signal = reviewSignal{DueCount: 1, TrackedCount: 3}
	now := digestNow()

	runReviewDigestPass(t.Context(), store, testDigestConfig(), func() time.Time { return now })

	body := store.enqueued[0].Body
	// The API's own origin, not the SPA's: the SPA host answers /api/* with a
	// flat 404, so a link built from BaseURL is a dead opt-out button.
	want := "https://api.example.com/api/learning-reminders/unsubscribe?token=unsubscribe-token"
	if !strings.Contains(body, want) {
		t.Fatalf("body is missing the unsubscribe link:\n%s", body)
	}
	if got := store.enqueued[0].ListUnsubscribeURL; got != want {
		t.Fatalf("persisted list unsubscribe URL = %q, want %q", got, want)
	}
	if strings.Contains(body, "https://learn.example.com/api/") {
		t.Fatalf("unsubscribe link points at the SPA host, which serves no API:\n%s", body)
	}
	// The read-side deep link still goes to the app.
	if !strings.Contains(body, "https://learn.example.com/learn") {
		t.Fatalf("body does not link back into the app:\n%s", body)
	}
	if !strings.Contains(body, "synced to your account") {
		t.Fatalf("body does not disclose that the count only covers synced practice:\n%s", body)
	}
	if !strings.Contains(body, "Due now: 1 problem.") {
		t.Fatalf("singular copy = %q", body)
	}
}

func TestReviewDigestCopyMatrixIsProfessionalAndTruthful(t *testing.T) {
	now := digestNow()
	lastPractice := now.Add(-48 * time.Hour)
	oneDayAgo := now.Add(-24 * time.Hour)
	const appURL = "https://learn.example.com"
	const unsubscribeURL = "https://api.example.com/api/learning-reminders/unsubscribe?token=opaque"

	tests := []struct {
		name        string
		signal      reviewSignal
		reason      reviewDigestReason
		wantSubject string
		wantBody    []string
		notBody     []string
	}{
		{
			name:        "one review due",
			signal:      reviewSignal{DueCount: 1, TrackedCount: 3},
			reason:      reasonReviewsDue,
			wantSubject: "1 review is ready in LinearBits",
			wantBody:    []string{"Your review queue is ready.", "Due now: 1 problem."},
		},
		{
			name:        "many reviews due",
			signal:      reviewSignal{DueCount: 7, TrackedCount: 9},
			reason:      reasonReviewsDue,
			wantSubject: "7 reviews are ready in LinearBits",
			wantBody:    []string{"Due now: 7 problems."},
		},
		{
			name:        "weekly summary without synced reviews",
			signal:      reviewSignal{},
			reason:      reasonWeeklySummary,
			wantSubject: "Your weekly LinearBits practice summary",
			wantBody:    []string{"No review problems are synced to your account yet.", "Due now: 0 problems."},
		},
		{
			name:        "weekly summary with one review",
			signal:      reviewSignal{TrackedCount: 1, LastActivityAt: &oneDayAgo},
			reason:      reasonWeeklySummary,
			wantSubject: "Your weekly LinearBits practice summary",
			wantBody:    []string{"Synced review queue: 1 problem.", "Due now: 0 problems.", "Last synced practice: 1 day ago."},
		},
		{
			name:        "weekly summary",
			signal:      reviewSignal{TrackedCount: 12, LastActivityAt: &lastPractice},
			reason:      reasonWeeklySummary,
			wantSubject: "Your weekly LinearBits practice summary",
			wantBody: []string{
				"Here is your weekly practice snapshot.",
				"Synced review queue: 12 problems.",
				"Due now: 0 problems.",
				"Last synced practice: 2 days ago.",
			},
		},
		{
			name:        "unfinished first run",
			signal:      reviewSignal{},
			reason:      reasonUnfinishedRun,
			wantSubject: "Start your first saved practice in LinearBits",
			wantBody:    []string{"Your first saved practice is waiting.", "No code run with a result has been saved to your account yet."},
			notBody:     []string{"Free problems"},
		},
		{
			name:        "inactive",
			signal:      reviewSignal{LastActivityAt: &lastPractice},
			reason:      reasonInactive,
			wantSubject: "Your LinearBits practice is ready when you are",
			wantBody:    []string{"Your saved practice is ready when you are.", "Last synced practice: 2 days ago."},
			notBody:     []string{"has been quiet", "have not practised"},
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if got := reviewDigestSubject(tc.signal, tc.reason); got != tc.wantSubject {
				t.Fatalf("subject = %q, want %q", got, tc.wantSubject)
			}
			body := reviewDigestBody(tc.signal, tc.reason, now, appURL, unsubscribeURL)
			for _, want := range append(tc.wantBody, []string{
				"Prepare for interviews by explaining your approach, testing edge cases, and comparing time and space complexity.",
				"Continue in LinearBits:\n" + appURL + "/learn",
				"Only practice synced to your account is included.",
				"— LinearBits",
				"review reminders are turned on for your account",
				"no sign-in required",
				unsubscribeURL,
			}...) {
				if !strings.Contains(body, want) {
					t.Errorf("body missing %q:\n%s", want, body)
				}
			}
			for _, forbidden := range tc.notBody {
				if strings.Contains(body, forbidden) {
					t.Errorf("body contains obsolete copy %q:\n%s", forbidden, body)
				}
			}
		})
	}
}

func TestReviewDigestReleasesTheClaimWhenEnqueueFails(t *testing.T) {
	store := newFakeReviewDigestStore(optedInDaily("profile-1"))
	store.signal = reviewSignal{DueCount: 2, TrackedCount: 5}
	store.enqueueErr = errors.New("outbox unavailable")
	cfg := testDigestConfig()
	now := digestNow()

	runReviewDigestPass(t.Context(), store, cfg, func() time.Time { return now })
	if len(store.claimed) != 0 {
		t.Fatalf("failed enqueue did not release the claim: %+v", store.claimed)
	}

	// The released day is retryable on the next pass.
	store.enqueueErr = nil
	runReviewDigestPass(t.Context(), store, cfg, func() time.Time { return now })
	if len(store.enqueued) != 1 {
		t.Fatalf("retry after release enqueued %d digests, want 1", len(store.enqueued))
	}
}

func TestReviewDigestWithoutAnUnsubscribeTokenDoesNotSend(t *testing.T) {
	store := newFakeReviewDigestStore(optedInDaily("profile-1"))
	store.signal = reviewSignal{DueCount: 4, TrackedCount: 9}
	store.token = ""

	runReviewDigestPass(t.Context(), store, testDigestConfig(), func() time.Time { return digestNow() })

	if len(store.enqueued) != 0 {
		t.Fatalf("sent mail with no working unsubscribe link: %+v", store.enqueued)
	}
	if len(store.claimed) != 0 {
		t.Fatalf("claim was not released for a later retry: %+v", store.claimed)
	}
}

func TestReviewDigestWindowNeverCrossesLocalMidnight(t *testing.T) {
	t.Setenv("LEARN_REVIEW_REMINDER_HOUR", "22")
	t.Setenv("LEARN_REVIEW_REMINDER_WINDOW_HOURS", "6")

	cfg := reviewDigestConfigFromEnv("https://learn.example.com")

	if cfg.DeliveryHour+cfg.WindowHours > 24 {
		t.Fatalf("window %d:00-%d:00 crosses local midnight",
			cfg.DeliveryHour, cfg.DeliveryHour+cfg.WindowHours)
	}
	// withinSendWindow does not wrap, so an unclamped 22:00 + 6h would have
	// matched no local hour at all and silently stopped every reminder.
	if !withinSendWindow(time.Date(2026, time.August, 5, 22, 30, 0, 0, time.UTC), cfg) {
		t.Fatalf("22:30 local is outside the configured window %+v", cfg)
	}
	if withinSendWindow(time.Date(2026, time.August, 6, 1, 30, 0, 0, time.UTC), cfg) {
		t.Fatalf("01:30 local is a different local day and must not send: %+v", cfg)
	}
}

func TestReviewDigestPrunesItsOwnLedger(t *testing.T) {
	store := newFakeReviewDigestStore()
	now := digestNow()

	runReviewDigestPass(t.Context(), store, testDigestConfig(), func() time.Time { return now })

	want := now.AddDate(0, 0, -90)
	if !store.prunedBefore.Equal(want) {
		t.Fatalf("ledger pruned before %s, want %s", store.prunedBefore, want)
	}
}

// stubRow / stubDB give the preference resolver a DBTX without a live Postgres.
// Query deliberately fails: a review digest that reaches the jobs preference
// table instead of the learning opt-in table must break the test loudly.
type stubRow struct {
	values []any
	err    error
}

func (r stubRow) Scan(dest ...any) error {
	if r.err != nil {
		return r.err
	}
	for i, target := range dest {
		if i >= len(r.values) {
			return errors.New("stub row: not enough values")
		}
		switch typed := target.(type) {
		case *bool:
			*typed = r.values[i].(bool)
		case *string:
			*typed = r.values[i].(string)
		default:
			return errors.New("stub row: unsupported destination")
		}
	}
	return nil
}

type stubDB struct{ row stubRow }

func (d stubDB) Exec(context.Context, string, ...any) (pgconn.CommandTag, error) {
	return pgconn.CommandTag{}, errors.New("stub db: Exec not expected")
}

func (d stubDB) Query(context.Context, string, ...any) (pgx.Rows, error) {
	return nil, errors.New("stub db: review digests must not read the jobs preference table")
}

func (d stubDB) QueryRow(context.Context, string, ...any) pgx.Row { return d.row }

func TestResolveDeliveryPreferenceFailsClosedForReviewDigests(t *testing.T) {
	params := notificationemail.Params{
		ProfileID: "profile-1",
		Workspace: notificationemail.WorkspaceCandidate,
		Event:     notificationemail.EventReviewDigest,
	}

	for _, tc := range []struct {
		name        string
		row         stubRow
		wantEnabled bool
		wantCadence string
	}{
		{
			name:        "no opt-in row at all",
			row:         stubRow{err: pgx.ErrNoRows},
			wantCadence: "off",
		},
		{
			name:        "row exists but the learner unsubscribed",
			row:         stubRow{values: []any{false, "daily", "Europe/Berlin", "", ""}},
			wantCadence: "off",
		},
		{
			name:        "opted in",
			row:         stubRow{values: []any{true, "weekly", "Europe/Berlin", "22:00", "07:00"}},
			wantEnabled: true,
			wantCadence: "weekly",
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			preference, ok, err := Preferences{}.Preference(t.Context(), stubDB{row: tc.row}, params.ProfileID, params.Event)
			if err != nil || !ok {
				t.Fatal(err)
			}
			if preference.Enabled != tc.wantEnabled || preference.Cadence != tc.wantCadence {
				t.Fatalf("preference = %+v", preference)
			}
		})
	}
}

func TestUnsubscribeURLEscapesTheToken(t *testing.T) {
	got := UnsubscribeURL("https://api.example.com/", "a b&c")
	want := "https://api.example.com/api/learning-reminders/unsubscribe?token=a+b%26c"
	if got != want {
		t.Fatalf("unsubscribe url = %q, want %q", got, want)
	}
}

// The app base URL and the API base URL are two different hosts in every
// deployment. Resolving the unsubscribe link from the app one produced a link
// to the static SPA server, which answers /api/* with "No API is mounted on
// this origin".
func TestReviewDigestResolvesTheUnsubscribeHostFromTheAPIOrigin(t *testing.T) {
	t.Setenv("API_PUBLIC_URL", "https://api.example.com")

	cfg := reviewDigestConfigFromEnv("https://learn.example.com")

	if cfg.BaseURL != "https://learn.example.com" {
		t.Fatalf("app base url = %q", cfg.BaseURL)
	}
	if cfg.UnsubscribeBaseURL != "https://api.example.com" {
		t.Fatalf("unsubscribe base url = %q, want the API origin", cfg.UnsubscribeBaseURL)
	}
}

// An email nobody can switch off is worse than a missed reminder, so a
// deployment that cannot build a working unsubscribe link sends nothing.
func TestReviewDigestDoesNotSendWithoutAnAPIOrigin(t *testing.T) {
	store := newFakeReviewDigestStore(optedInDaily("profile-1"))
	store.signal = reviewSignal{DueCount: 3, TrackedCount: 12}
	cfg := testDigestConfig()
	cfg.UnsubscribeBaseURL = ""

	runReviewDigestPass(t.Context(), store, cfg, digestNow)

	if len(store.enqueued) != 0 {
		t.Fatalf("queued mail with no unsubscribe link: %+v", store.enqueued)
	}
	if len(store.records) != 0 {
		t.Fatalf("claimed ledger rows for a pass that cannot send: %+v", store.records)
	}
}

// A Free learner's reviews never sync, but their activity days do: a streak
// through yesterday with nothing today is worth a nudge, ahead of the
// no-synced-progress exit — and never when today is already covered.
func TestReviewDigestNudgesAStreakAtRiskBeforeGivingUpOnUnsyncedState(t *testing.T) {
	store := newFakeReviewDigestStore(optedInDaily("profile-1"))
	store.signal = reviewSignal{StreakThroughYesterday: 3}
	now := digestNow()

	runReviewDigestPass(t.Context(), store, testDigestConfig(), func() time.Time { return now })

	if len(store.enqueued) != 1 || store.records[0].Reason != reasonStreakAtRisk {
		t.Fatalf("records = %+v enqueued = %d", store.records, len(store.enqueued))
	}
	if !strings.Contains(store.enqueued[0].Subject, "3-day streak") {
		t.Fatalf("subject = %q", store.enqueued[0].Subject)
	}
}

func TestReviewDigestStaysQuietWhenTodayAlreadyHasActivityOrTheStreakIsShort(t *testing.T) {
	for name, signal := range map[string]reviewSignal{
		"active today": {StreakThroughYesterday: 5, ActiveToday: true},
		"one day":      {StreakThroughYesterday: 1},
	} {
		store := newFakeReviewDigestStore(optedInDaily("profile-1"))
		store.signal = signal
		now := digestNow()
		runReviewDigestPass(t.Context(), store, testDigestConfig(), func() time.Time { return now })
		if len(store.enqueued) != 0 {
			t.Fatalf("%s: mailed a streak nudge: %+v", name, store.enqueued)
		}
	}
}

func TestActivityStreakReadsNewestFirstDays(t *testing.T) {
	now := time.Date(2026, 10, 15, 21, 0, 0, 0, time.UTC)
	day := func(d int) time.Time { return now.AddDate(0, 0, -d) }
	through, today := activityStreak([]time.Time{day(0), day(1), day(2), day(4)}, now)
	if through != 2 || !today {
		t.Fatalf("through=%d today=%v, want 2 and true", through, today)
	}
	through, today = activityStreak([]time.Time{day(1), day(2), day(3)}, now)
	if through != 3 || today {
		t.Fatalf("through=%d today=%v, want 3 and false", through, today)
	}
	through, today = activityStreak([]time.Time{day(2)}, now)
	if through != 0 || today {
		t.Fatalf("a gap yesterday is no streak: through=%d today=%v", through, today)
	}
}

// A learner seven hours west of UTC practised at 18:00 on each of the last
// three evenings. At 09:00 their time, last night's run sits on today's UTC
// date: on UTC days the nudge read them as active today and stayed quiet.
func TestActivityStreakCountsTheLearnersLocalDays(t *testing.T) {
	loc := time.FixedZone("UTC-7", -7*3600)
	now := time.Date(2026, 10, 15, 9, 0, 0, 0, loc)
	evening := func(daysAgo int) time.Time {
		return time.Date(2026, 10, 15-daysAgo, 18, 0, 0, 0, loc)
	}
	stamps := []time.Time{evening(1), evening(1), evening(2), evening(2), evening(3), evening(3)}
	through, today := activityStreak(stamps, now)
	if through != 3 || today {
		t.Fatalf("through=%d today=%v, want 3 and false", through, today)
	}
	// One UTC row spanning last evening (first_at) and this morning (last_at)
	// is two local days, not one.
	through, today = activityStreak([]time.Time{evening(1), now.Add(-time.Hour)}, now)
	if through != 1 || !today {
		t.Fatalf("through=%d today=%v, want 1 and true", through, today)
	}
}

func TestReviewDigestReadsTheSignalOnTheLearnersClock(t *testing.T) {
	recipient := optedInDaily("profile-la")
	recipient.Timezone = "America/Los_Angeles"
	store := newFakeReviewDigestStore(recipient)
	store.signal = reviewSignal{DueCount: 1, TrackedCount: 1}
	// 16:30 UTC is 09:30 in Los Angeles (PDT), inside the send window.
	now := time.Date(2026, time.August, 5, 16, 30, 0, 0, time.UTC)

	runReviewDigestPass(t.Context(), store, testDigestConfig(), func() time.Time { return now })

	if store.signals != 1 || store.signalAt.Location().String() != "America/Los_Angeles" ||
		!store.signalAt.Equal(now) {
		t.Fatalf("signal read at %v (%d calls), want %v in America/Los_Angeles",
			store.signalAt, store.signals, now)
	}
}

// pagedReviewDigestStore pages its recipients by profile id like the Postgres
// store does, so a pass can run out of page budget before the list ends.
type pagedReviewDigestStore struct {
	*fakeReviewDigestStore
	afters []string
}

func (s *pagedReviewDigestStore) ListRecipients(
	_ context.Context,
	afterProfileID string,
	limit int,
) ([]reminderSettings, error) {
	s.afters = append(s.afters, afterProfileID)
	start := sort.Search(len(s.recipients), func(i int) bool {
		return s.recipients[i].ProfileID > afterProfileID
	})
	end := min(start+limit, len(s.recipients))
	return s.recipients[start:end], nil
}

func TestReviewDigestPassesResumeWhereThePageBudgetRanOut(t *testing.T) {
	total := reviewDigestMaxPages*reviewDigestPageSize + 5
	recipients := make([]reminderSettings, total)
	for i := range recipients {
		recipients[i] = optedInDaily(fmt.Sprintf("profile-%06d", i))
	}
	store := &pagedReviewDigestStore{fakeReviewDigestStore: newFakeReviewDigestStore(recipients...)}
	// Outside every recipient's window: the test is about who is reached.
	cfg := testDigestConfig()
	cfg.DeliveryHour = 20
	w := &ReviewDigestWorker{store: store, cfg: cfg}

	w.runPass(t.Context())
	budgetEnd := recipients[reviewDigestMaxPages*reviewDigestPageSize-1].ProfileID
	if len(store.afters) != reviewDigestMaxPages || w.cursor != budgetEnd {
		t.Fatalf("first pass listed %d pages and stopped at %q, want %d and %q",
			len(store.afters), w.cursor, reviewDigestMaxPages, budgetEnd)
	}

	store.afters = nil
	w.runPass(t.Context())
	if len(store.afters) != 1 || store.afters[0] != budgetEnd || w.cursor != "" {
		t.Fatalf("second pass listed after %v and left cursor %q, want one page after %q and a reset",
			store.afters, w.cursor, budgetEnd)
	}

	store.afters = nil
	w.runPass(t.Context())
	if len(store.afters) == 0 || store.afters[0] != "" {
		t.Fatalf("third pass did not start over from the first id: %v", store.afters)
	}
}

// The practice day is named on the learner's calendar, not by elapsed hours.
func TestPracticeAgeCountsCalendarDays(t *testing.T) {
	loc := time.FixedZone("local", -5*3600)
	now := time.Date(2026, 11, 26, 9, 0, 0, 0, loc)
	for _, tc := range []struct {
		at   time.Time
		want string
	}{
		{time.Date(2026, 11, 26, 7, 0, 0, 0, loc), "today"},
		{time.Date(2026, 11, 25, 23, 0, 0, 0, loc), "1 day ago"},
		{time.Date(2026, 11, 23, 20, 0, 0, 0, loc), "3 days ago"},
		{time.Date(2026, 11, 26, 3, 0, 0, 0, time.UTC), "1 day ago"},
	} {
		at := tc.at
		if got := practiceAge(&at, now); got != tc.want {
			t.Fatalf("practiceAge(%v) = %q, want %q", tc.at, got, tc.want)
		}
	}
}
