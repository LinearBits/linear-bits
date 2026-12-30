package reminders

import (
	"context"
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
)

func TestProgressSummarySubjectCountsDaysGrammatically(t *testing.T) {
	for days, want := range map[int]string{
		1: "Your LinearBits week: 1 active day",
		3: "Your LinearBits week: 3 active days",
	} {
		if got := progressSummarySubject(days); got != want {
			t.Errorf("progressSummarySubject(%d) = %q, want %q", days, got, want)
		}
	}
}

// 09:00 Monday in Auckland (UTC+13) is 20:00 Sunday UTC, four hours before the
// UTC week the summary counts has ended; the pass waits for it to end.
func TestProgressSummaryWaitsForTheCountedWeekToEnd(t *testing.T) {
	w := &ProgressSummaryWorker{}
	now := time.Date(2026, 11, 29, 20, 30, 0, 0, time.UTC)
	if err := w.enqueueFor(context.Background(), now, progressRecipient{ID: "p", Timezone: "Pacific/Auckland"}); err != nil {
		t.Fatalf("enqueueFor before the UTC week ended = %v, want a quiet skip", err)
	}
	if w.quiet != nil {
		t.Fatal("the pass read the week before it ended")
	}
}

func TestOnlyPossibleDeliveryHoursScanAllSummaryRecipients(t *testing.T) {
	monday := time.Date(2026, 12, 7, 0, 0, 0, 0, time.UTC)
	for _, tc := range []struct {
		delta time.Duration
		open  bool
	}{{-time.Nanosecond, false}, {0, true}, {36*time.Hour - time.Nanosecond, true}, {36 * time.Hour, false}, {96 * time.Hour, false}} {
		if got := progressSummaryWindow(monday.Add(tc.delta)); got != tc.open {
			t.Errorf("UTC Monday offset %v open %v", tc.delta, got)
		}
	}
}

type fakeProgressRows struct {
	pgx.Rows
	rows [][]any
	idx  int
}

func (r *fakeProgressRows) Next() bool {
	if r.idx >= len(r.rows) {
		return false
	}
	r.idx++
	return true
}

func (r *fakeProgressRows) Scan(dest ...any) error {
	row := r.rows[r.idx-1]
	for i := range dest {
		switch d := dest[i].(type) {
		case *string:
			*d = row[i].(string)
		case *int:
			*d = row[i].(int)
		default:
			return fmt.Errorf("unsupported scan target %T", d)
		}
	}
	return nil
}

func (r *fakeProgressRows) Close()     {}
func (r *fakeProgressRows) Err() error { return nil }

type fakeProgressDB struct {
	queryCalls  int
	execCalls   int
	queuedIDs   []string
	activity    [][]any
	solves      [][]any
	insertedIDs []string
}

func (db *fakeProgressDB) Query(_ context.Context, sql string, _ ...any) (pgx.Rows, error) {
	db.queryCalls++
	lower := strings.ToLower(sql)
	switch {
	case strings.Contains(lower, "platform.notification_email_outbox"):
		rows := make([][]any, 0, len(db.queuedIDs))
		for _, id := range db.queuedIDs {
			rows = append(rows, []any{id})
		}
		return &fakeProgressRows{rows: rows}, nil
	case strings.Contains(lower, "learn.learning_activity_days"):
		return &fakeProgressRows{rows: db.activity}, nil
	case strings.Contains(lower, "learn.learning_run_challenges"):
		return &fakeProgressRows{rows: db.solves}, nil
	default:
		return nil, fmt.Errorf("unexpected query: %s", sql)
	}
}

func (db *fakeProgressDB) Exec(_ context.Context, sql string, args ...any) (pgconn.CommandTag, error) {
	db.execCalls++
	if !strings.Contains(strings.ToLower(sql), "from unnest(") {
		return pgconn.CommandTag{}, fmt.Errorf("expected bulk unnest insert, got: %s", sql)
	}
	ids := args[0].([]string)
	db.insertedIDs = append(db.insertedIDs, ids...)
	return pgconn.NewCommandTag(fmt.Sprintf("INSERT 0 %d", len(ids))), nil
}

func (db *fakeProgressDB) QueryRow(context.Context, string, ...any) pgx.Row {
	panic("unexpected per-recipient QueryRow in batched progress summary worker")
}

// Regression test (F010): a multi-recipient page runs 3 batched queries + 1 bulk
// EnqueueResolvedBatch insert, caches both quiet and queued profiles for the
// week, and executes 0 queries on a repeat pass.
type fakeProgressLearningPort struct {
	activityCalls int
	solveCalls    int
	activity      map[string]ProgressActivityStat
	solves        map[string]int
}

func (f *fakeProgressLearningPort) LoadProgressActivityStats(_ context.Context, _ []string, _, _ time.Time) (map[string]ProgressActivityStat, error) {
	f.activityCalls++
	return f.activity, nil
}
func (f *fakeProgressLearningPort) LoadProgressSolveCounts(_ context.Context, _ []string, _, _ time.Time) (map[string]int, error) {
	f.solveCalls++
	return f.solves, nil
}
func (f *fakeProgressLearningPort) LoadDigestLearnerSignals(context.Context, string, time.Time) (LearnerSignals, error) {
	return LearnerSignals{}, nil
}

type fakeProgressRecipientPort struct{}

func (fakeProgressRecipientPort) ResolveEmail(context.Context, notificationemail.DBTX, string) (string, bool, error) {
	return "", false, nil
}
func (fakeProgressRecipientPort) FilterEligibleIDs(_ context.Context, _ notificationemail.DBTX, ids []string) (map[string]bool, error) {
	out := make(map[string]bool, len(ids))
	for _, id := range ids {
		out[id] = true
	}
	return out, nil
}
func (fakeProgressRecipientPort) CheckEligibility(context.Context, notificationemail.DBTX, string, string) (notificationemail.RecipientStatus, error) {
	return notificationemail.RecipientStatus{}, nil
}
func (fakeProgressRecipientPort) HasVerifiedEmailIdentity(context.Context, notificationemail.DBTX, string, string) (bool, error) {
	return false, nil
}

func TestProgressSummaryBatchesPageQueriesAndCachesHandledRecipients(t *testing.T) {
	t.Setenv("API_PUBLIC_URL", "https://api.example.test")
	ctx := notificationemail.ContextWithRecipientPort(context.Background(), fakeProgressRecipientPort{})
	db := &fakeProgressDB{
		queuedIDs: []string{"already-queued"},
	}
	learningPort := &fakeProgressLearningPort{
		activity: map[string]ProgressActivityStat{
			"active-1": {Runs: 3, Recalls: 1, Rooms: 0, ActiveDays: 2},
			"active-2": {Runs: 0, Recalls: 2, Rooms: 1, ActiveDays: 1},
		},
		solves: map[string]int{
			"active-1": 1,
		},
	}
	w := &ProgressSummaryWorker{baseURL: "https://learn.example.test", learning: learningPort}
	now := time.Date(2026, time.October, 26, 10, 0, 0, 0, time.UTC)
	page := []progressRecipient{
		{ID: "already-queued", Email: "q@example.test", Timezone: "UTC", Token: "tok-q"},
		{ID: "active-1", Email: "a1@example.test", Timezone: "UTC", Token: "tok-a1"},
		{ID: "active-2", Email: "a2@example.test", Timezone: "UTC", Token: "tok-a2"},
		{ID: "quiet-1", Email: "quiet@example.test", Timezone: "UTC", Token: "tok-quiet"},
	}
	if err := w.enqueuePage(ctx, db, now, page); err != nil {
		t.Fatalf("enqueuePage: %v", err)
	}
	if db.queryCalls != 1 || learningPort.activityCalls != 1 || learningPort.solveCalls != 1 || db.execCalls != 1 {
		t.Fatalf("calls = (db.query=%d, activity=%d, solves=%d, db.exec=%d), want (1, 1, 1, 1)", db.queryCalls, learningPort.activityCalls, learningPort.solveCalls, db.execCalls)
	}
	if len(db.insertedIDs) != 2 || db.insertedIDs[0] != "active-1" || db.insertedIDs[1] != "active-2" {
		t.Fatalf("insertedIDs = %v, want [active-1 active-2]", db.insertedIDs)
	}
	if !w.quiet["quiet-1"] || w.quiet["active-1"] || w.quiet["already-queued"] {
		t.Fatalf("quiet = %v, want only quiet-1", w.quiet)
	}
	if !w.queued["already-queued"] || !w.queued["active-1"] || !w.queued["active-2"] {
		t.Fatalf("queued = %v, want already-queued, active-1, active-2", w.queued)
	}

	// Second hourly pass on the same Monday hits 0 DB queries for the whole page.
	if err := w.enqueuePage(ctx, db, now.Add(time.Hour), page); err != nil {
		t.Fatalf("second enqueuePage: %v", err)
	}
	if db.queryCalls != 1 || learningPort.activityCalls != 1 || learningPort.solveCalls != 1 || db.execCalls != 1 {
		t.Fatalf("second pass calls = (db.query=%d, activity=%d, solves=%d, db.exec=%d), want no additional queries", db.queryCalls, learningPort.activityCalls, learningPort.solveCalls, db.execCalls)
	}
}
