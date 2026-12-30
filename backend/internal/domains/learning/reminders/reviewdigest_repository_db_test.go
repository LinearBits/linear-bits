//go:build integration

package reminders

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
)

// A learner who never saved reminders gets no zone back, so the client uses
// the browser's; "UTC" here was saved on first opt-in and mistimed reminders.
func TestReminderGetLeavesTheZoneEmptyWithoutARow(t *testing.T) {
	dbURL := os.Getenv("TEST_DATABASE_URL")
	if dbURL == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := withTestRecipients()
	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	const id = "54000000-0000-4000-8000-000000000001"
	cleanReminderProfile(ctx, pool, id)
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous)
values ($1, 'tz-default@example.com', 'TZ', false)`, id); err != nil {
		t.Fatal(err)
	}
	defer func() { cleanReminderProfile(context.Background(), pool, id) }()

	got, err := newOwnedReminderRepository(pool).Get(ctx, id)
	if err != nil {
		t.Fatal(err)
	}
	if got.OptedIn || got.Cadence != "daily" || got.Timezone != "" {
		t.Fatalf("default preferences = %+v, want closed daily with no zone", got)
	}
	t.Run("outbox failure rolls back the daily decision", func(t *testing.T) {
		store := newOwnedDigestStore(pool)
		now := time.Now().UTC()
		if _, err := store.QueueDigest(ctx, now, 2, reasonReviewsDue, notificationemail.Params{ProfileID: id}); err == nil {
			t.Fatal("invalid notification unexpectedly queued")
		}
		if decided, err := store.Decided(ctx, id, now); err != nil || decided {
			t.Fatalf("day stranded after failed outbox write: decided=%v err=%v", decided, err)
		}
	})

	t.Run("a declined enqueue records the day as skipped", func(t *testing.T) {
		store := newOwnedDigestStore(pool)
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
		if err := pool.QueryRow(ctx, `select outcome from learn.learning_reminder_digests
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
	ctx := withTestRecipients()
	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	const id = "54000000-0000-4000-8000-000000000002"
	cleanReminderProfile(ctx, pool, id)
	if _, err := pool.Exec(ctx, `
insert into identity.users (id,email,display_name,is_anonymous)
values ($1::uuid,'reminder-audit@example.test','Reminder audit',false)`, id); err != nil {
		t.Fatal(err)
	}
	defer func() { cleanReminderProfile(context.Background(), pool, id) }()
	repo := newOwnedReminderRepository(pool)
	pref := ReminderPreferences{Cadence: "weekly", Timezone: "UTC"}
	for _, optedIn := range []bool{false, true, true, false, true} {
		pref.OptedIn = optedIn
		if _, err := repo.Save(ctx, id, pref); err != nil {
			t.Fatal(err)
		}
	}
	var token string
	if err := pool.QueryRow(ctx, `select unsubscribe_token from learn.learning_reminder_preferences where profile_id=$1::uuid`, id).Scan(&token); err != nil {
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
from learn.learning_email_preference_changes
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
	ctx := withTestRecipients()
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
		cleanReminderProfile(ctx, pool, profile.id)
		_, err := pool.Exec(ctx, `
			insert into identity.users (
				id, email, display_name, is_anonymous,
				email_verified_at, is_test
			) values ($1::uuid, $2, 'Review', false,
				case when $3::boolean then now() else null end, $4)`,
			profile.id, profile.email, profile.verified, profile.isTest,
		)
		if err != nil {
			t.Fatal(err)
		}
		profileID := profile.id
		t.Cleanup(func() { cleanReminderProfile(context.Background(), pool, profileID) })
		_, err = newOwnedReminderRepository(pool).Save(ctx, profile.id, ReminderPreferences{
			OptedIn: true, Cadence: "daily", Timezone: "UTC",
			QuietHoursStart: "22:00", QuietHoursEnd: "07:00",
		})
		if err != nil {
			t.Fatal(err)
		}
	}

	recipients, err := newOwnedDigestStore(pool).ListRecipients(ctx,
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

func cleanReminderProfile(ctx context.Context, pool *pgxpool.Pool, id string) {
	_, _ = pool.Exec(ctx, `delete from learn.learning_reminder_digests where profile_id=$1::uuid`, id)
	_, _ = pool.Exec(ctx, `delete from learn.learning_email_preference_changes where profile_id=$1::uuid`, id)
	_, _ = pool.Exec(ctx, `delete from learn.learning_reminder_preferences where profile_id=$1::uuid`, id)
	_, _ = pool.Exec(ctx, `delete from learn.learning_engagement_email_preferences where profile_id=$1::uuid`, id)
	_, _ = pool.Exec(ctx, `delete from identity.users where id=$1::uuid`, id)
}
