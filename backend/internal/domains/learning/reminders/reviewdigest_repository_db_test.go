//go:build integration

package reminders

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
	"github.com/LinearBits/linear-bits/shared/planaccess"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// A learner who never saved reminders gets no zone back, so the client uses
// the browser's; "UTC" here was saved on first opt-in and mistimed reminders.
func TestReminderGetLeavesTheZoneEmptyWithoutARow(t *testing.T) {
	dbURL := os.Getenv("TEST_DATABASE_URL")
	if dbURL == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	const id = "54000000-0000-4000-8000-000000000001"
	_, _ = pool.Exec(ctx, `delete from public.profiles where id = $1::uuid`, id)
	if _, err := pool.Exec(ctx, `
insert into public.profiles (id, email, display_name, is_anonymous, plan_id, subscription_status)
values ($1, 'tz-default@example.com', 'TZ', false, 'free', 'none')`, id); err != nil {
		t.Fatal(err)
	}
	defer func() { _, _ = pool.Exec(ctx, `delete from public.profiles where id = $1::uuid`, id) }()

	got, err := NewReminderRepository(database.NewDB(pool)).Get(ctx, id)
	if err != nil {
		t.Fatal(err)
	}
	if got.OptedIn || got.Cadence != "daily" || got.Timezone != "" {
		t.Fatalf("default preferences = %+v, want closed daily with no zone", got)
	}
	t.Run("outbox failure rolls back the daily decision", func(t *testing.T) {
		store := &reviewDigestPostgresStore{pool: pool}
		now := time.Now().UTC()
		if _, err := store.QueueDigest(ctx, now, 2, reasonReviewsDue, notificationemail.Params{ProfileID: id}); err == nil {
			t.Fatal("invalid notification unexpectedly queued")
		}
		if decided, err := store.Decided(ctx, id, now); err != nil || decided {
			t.Fatalf("day stranded after failed outbox write: decided=%v err=%v", decided, err)
		}
	})

	t.Run("a declined enqueue records the day as skipped", func(t *testing.T) {
		store := &reviewDigestPostgresStore{pool: pool}
		day := time.Date(2026, 1, 5, 0, 0, 0, 0, time.UTC)
		queued, err := store.QueueDigest(ctx, day, 0, reasonUnfinishedRun, notificationemail.Params{
			ProfileID: id, Workspace: notificationemail.WorkspaceCandidate, Event: notificationemail.EventReviewDigest,
			DedupeKey: reviewDigestDedupeKey(day), Subject: "Finish your first run",
			Body: "body", ListUnsubscribeURL: UnsubscribeURL("https://example.com", "tok"),
		})
		if err != nil || queued {
			t.Fatalf("opted-out learner: queued=%v err=%v, want declined", queued, err)
		}
		var outcome string
		if err := pool.QueryRow(ctx, `select outcome from public.learning_reminder_digests
			where profile_id=$1::uuid and local_date=$2::date`, id, "2026-01-05").Scan(&outcome); err != nil {
			t.Fatal(err)
		}
		if outcome != "skipped" {
			t.Fatalf("ledger outcome = %q, want skipped so the first-run reminder can still go out", outcome)
		}
	})

	t.Run("pass lock leaves the application pool available", func(t *testing.T) {
		config := pool.Config()
		config.MaxConns = 1
		small, err := pgxpool.NewWithConfig(ctx, config)
		if err != nil {
			t.Fatal(err)
		}
		defer small.Close()
		limited, cancel := context.WithTimeout(ctx, time.Second)
		defer cancel()
		var queryErr error
		if err := withPassLock(limited, small, reviewDigestPassLockKey, func(ctx context.Context) { _, queryErr = small.Exec(ctx, "select 1") }); err != nil || queryErr != nil {
			t.Fatalf("pass=%v; nested query=%v", err, queryErr)
		}
	})

}

func TestReminderPreferenceTransitionsAreAudited(t *testing.T) {
	dbURL := os.Getenv("TEST_DATABASE_URL")
	if dbURL == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	const id = "54000000-0000-4000-8000-000000000002"
	_, _ = pool.Exec(ctx, `delete from public.profiles where id=$1::uuid`, id)
	if _, err := pool.Exec(ctx, `
insert into public.profiles (id,email,display_name,is_anonymous,plan_id,subscription_status)
values ($1::uuid,'reminder-audit@example.test','Reminder audit',false,'free','none')`, id); err != nil {
		t.Fatal(err)
	}
	defer func() { _, _ = pool.Exec(ctx, `delete from public.profiles where id=$1::uuid`, id) }()
	repo := NewReminderRepository(database.NewDB(pool))
	pref := ReminderPreferences{Cadence: "weekly", Timezone: "UTC"}
	for _, optedIn := range []bool{false, true, true, false, true} {
		pref.OptedIn = optedIn
		if _, err := repo.Save(ctx, id, pref); err != nil {
			t.Fatal(err)
		}
	}
	var token string
	if err := pool.QueryRow(ctx, `select unsubscribe_token from public.learning_reminder_preferences where profile_id=$1::uuid`, id).Scan(&token); err != nil {
		t.Fatal(err)
	}
	changed, err := repo.OptOutByToken(ctx, token)
	if err != nil || !changed {
		t.Fatalf("first unsubscribe changed=%v error=%v", changed, err)
	}
	changed, err = repo.OptOutByToken(ctx, token)
	if err != nil || changed {
		t.Fatalf("repeated unsubscribe changed=%v error=%v", changed, err)
	}
	var optIns, optOuts, unsubscribes int
	if err := pool.QueryRow(ctx, `
select count(*) filter (where opted_in)::int,
       count(*) filter (where not opted_in)::int,
       count(*) filter (where source='unsubscribe')::int
from public.learning_email_preference_changes
where profile_id=$1::uuid and category='review_digest'`, id).Scan(&optIns, &optOuts, &unsubscribes); err != nil {
		t.Fatal(err)
	}
	if optIns != 2 || optOuts != 2 || unsubscribes != 1 {
		t.Fatalf("reminder transitions in=%d out=%d unsubscribe=%d", optIns, optOuts, unsubscribes)
	}
}

// The delivery-time half of this rule is
// notificationemail.TestLearningEmailRequiresAVerifiedRecipientAtDelivery.
func TestReviewDigestRequiresVerifiedRecipientAtSelection(t *testing.T) {
	dbURL := os.Getenv("TEST_DATABASE_URL")
	if dbURL == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	const unverifiedID = "54000000-0000-4000-8000-000000000002"
	const verifiedID = "54000000-0000-4000-8000-000000000003"
	// A QA account is verified and opted in, yet is held out like the
	// progress summary holds it out.
	const testAccountID = "54000000-0000-4000-8000-000000000004"
	profiles := []struct {
		id       string
		email    string
		verified bool
		isTest   bool
	}{
		{unverifiedID, "review-unverified@example.com", false, false},
		{verifiedID, "review-verified@example.com", true, false},
		{testAccountID, "review-qa@example.com", true, true},
	}
	for _, profile := range profiles {
		_, _ = pool.Exec(ctx, `delete from public.profiles where id=$1::uuid`, profile.id)
		_, err := pool.Exec(ctx, `
			insert into public.profiles (
				id, email, display_name, is_anonymous, plan_id,
				subscription_status, email_verified_at, is_test
			) values ($1::uuid, $2, 'Review', false, 'free', 'none',
				case when $3::boolean then now() else null end, $4)`,
			profile.id, profile.email, profile.verified, profile.isTest,
		)
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { _, _ = pool.Exec(ctx, `delete from public.profiles where id=$1::uuid`, profile.id) })
		_, err = NewReminderRepository(database.NewDB(pool)).Save(ctx, profile.id, ReminderPreferences{
			OptedIn: true, Cadence: "daily", Timezone: "UTC",
			QuietHoursStart: "22:00", QuietHoursEnd: "07:00",
		})
		if err != nil {
			t.Fatal(err)
		}
	}

	recipients, err := (&reviewDigestPostgresStore{pool: pool}).ListRecipients(ctx,
		"54000000-0000-4000-8000-000000000001", 10)
	if err != nil {
		t.Fatal(err)
	}
	seen := make(map[string]bool, len(recipients))
	for _, recipient := range recipients {
		seen[recipient.ProfileID] = true
		// The study_time shift reads quiet hours to stay out of them.
		if recipient.ProfileID == verifiedID &&
			(recipient.QuietHoursStart != "22:00" || recipient.QuietHoursEnd != "07:00") {
			t.Fatalf("recipient quiet hours = %q-%q, want 22:00-07:00",
				recipient.QuietHoursStart, recipient.QuietHoursEnd)
		}
	}
	if seen[unverifiedID] || !seen[verifiedID] || seen[testAccountID] {
		t.Fatalf("recipient selection: unverified=%t verified=%t test=%t", seen[unverifiedID], seen[verifiedID], seen[testAccountID])
	}

}

func TestReviewDigestLibraryAccessMatchesPlanAccess(t *testing.T) {
	dbURL := os.Getenv("TEST_DATABASE_URL")
	if dbURL == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	conn, err := pgx.Connect(ctx, dbURL)
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close(ctx)

	now := time.Date(2026, 12, 6, 12, 0, 0, 0, time.UTC)
	past, future := now.Add(-time.Second), now.Add(time.Second)
	query := `select ` + reviewDigestLibraryAccess + `
		from (values ($1::text, $3::text, $4::timestamptz, $5::boolean, $6::timestamptz))
		as p(plan_id, subscription_status, current_period_end, is_admin, company_access_until)`
	for _, profile := range []struct {
		plan       string
		admin, pro bool
	}{
		{" Pro ", false, true}, {"starter", false, false}, {"free", false, false},
		{"free", true, false}, {"pro", true, true},
	} {
		for _, tc := range []struct {
			status  string
			allowed [4]bool
		}{
			{"active", [4]bool{true, true, true, true}},
			{" TRIALING ", [4]bool{true, true, true, true}},
			{"comp", [4]bool{true, false, false, true}},
			{"past_due", [4]bool{false, false, false, true}},
			{"unpaid", [4]bool{false, false, false, true}},
			{"canceled", [4]bool{}},
			{"unknown", [4]bool{}},
		} {
			for i, end := range []*time.Time{nil, &past, &now, &future} {
				// Only a company seat that has not ended yet adds access.
				for _, seat := range []*time.Time{nil, &past, &now, &future} {
					want := profile.admin || seat == &future || (profile.pro && tc.allowed[i])
					plan, status, until := planaccess.WithCompanySeat(profile.plan, tc.status, end, seat, now)
					learn := profile.admin || planaccess.EffectivePlanIDAt(plan, status, until, now) == planaccess.PlanPro
					var digest bool
					if err := conn.QueryRow(ctx, query, profile.plan, now, tc.status, end, profile.admin, seat).Scan(&digest); err != nil {
						t.Fatal(err)
					}
					if learn != want || digest != want {
						t.Errorf("profile=%+v status=%q end=%v seat=%v Learn=%t digest=%t want=%t", profile, tc.status, end, seat, learn, digest, want)
					}
				}
			}
		}
	}
}
