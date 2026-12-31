//go:build integration && !no_learn

package retention

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/app/privacyplan"
	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/admin/engagement"
	"github.com/LinearBits/linear-bits/internal/domains/career/calendly"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/games"
	"github.com/LinearBits/linear-bits/internal/domains/learning/problemcanvas"
	"github.com/LinearBits/linear-bits/internal/domains/learning/reminders"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
	"github.com/LinearBits/linear-bits/internal/platform/privacy"
)

// Runs the real SQL: finished rows past their window go, everything else stays.
func TestPassDeletesOnlyFinishedRowsPastTheirWindowPostgres(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	var profileID string
	if err := pool.QueryRow(ctx, `insert into identity.users (display_name, email)
values ('Retention test', 'retention-' || gen_random_uuid()::text || '@example.test') returning id::text`).Scan(&profileID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from platform.notification_email_outbox where profile_id=$1::uuid`, profileID)
		_, _ = pool.Exec(context.Background(), `delete from learn.problem_canvas_versions where profile_id=$1::uuid`, profileID)
		_, _ = pool.Exec(context.Background(), `delete from learn.problem_canvases where profile_id=$1::uuid`, profileID)
		_, _ = pool.Exec(context.Background(), `delete from identity.users where id=$1::uuid`, profileID)
	})

	old, recent := time.Now().Add(-400*24*time.Hour), time.Now().Add(-1*time.Hour)
	// password_reset_tokens: (hash, expires, used, created)
	rows := []struct {
		hash          string
		expires       time.Time
		used, created *time.Time
		gone          bool
	}{
		{"t-used-old", time.Now().Add(time.Hour), &old, &old, true},
		{"t-expired-old", old, nil, &old, true},
		{"t-live-old", time.Now().Add(24 * time.Hour), nil, &old, false}, // still usable: never touched
		{"t-used-recent", time.Now().Add(time.Hour), &recent, &recent, false},
	}
	for _, r := range rows {
		if _, err := pool.Exec(ctx, `
insert into identity.password_reset_tokens (profile_id, token_hash, expires_at, used_at, created_at)
values ($1::uuid, $2, $3, $4, $5)`, profileID, "retention-"+r.hash, r.expires, r.used, r.created); err != nil {
			t.Fatal(err)
		}
	}
	// notification_email_outbox: one delivered long ago, one queued long ago.
	insertMail := func(key string, delivered *time.Time) {
		t.Helper()
		if _, err := pool.Exec(ctx, `
insert into platform.notification_email_outbox
  (profile_id, workspace, event, dedupe_key, to_address, subject, body_text, cadence, delivered_at)
values ($1::uuid, 'candidate', 'retention-test', $2, 'a@example.test', 's', 'b', 'immediate', $3)`,
			profileID, key, delivered); err != nil {
			t.Fatal(err)
		}
	}
	insertMail("retention-delivered-old", &old)
	insertMail("retention-queued-old", nil)

	const canvas = "retention-test-study-canvas"
	if _, err := pool.Exec(ctx, `insert into learn.problem_canvases (profile_id, item_id, doc)
values ($1::uuid, $2, decode('03', 'hex'))`, profileID, canvas); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into learn.problem_canvas_versions
  (profile_id, item_id, canvas_updated_at, captured_at, doc)
values ($1::uuid, $2, now() - interval '92 days', now() - interval '91 days', decode('01', 'hex')),
       ($1::uuid, $2, now() - interval '89 days', now() - interval '31 days', decode('02', 'hex'))`, profileID, canvas); err != nil {
		t.Fatal(err)
	}

	plan := testPrivacyPlan(t)
	s := NewSweeperWithAlerts(database.NewDB(pool), func(ctx context.Context, db *database.DB, cutoff time.Time, limit int) (int64, error) {
		return profile.PurgeAbandonedGuests(ctx, db.Pool(), plan, admin.GuestPurgeFailureStore{}, cutoff, limit,
			profile.WithGuestAuthExclusionSQL(auth.AbandonedGuestAuthExclusionSQL))
	}, nil,
		AuthTokenTarget("password_reset_tokens", auth.PurgePasswordResetTokens),
		AuthTokenTarget("email_activation_tokens", auth.PurgeEmailActivationTokens),
		AuthTokenTarget("daily_challenge_attempts", games.PurgeDailyChallengeAttempts),
		OutboxTarget("notification_email_outbox", notificationemail.PurgeFinishedOutbox),
		OutboxTarget("calendly_booking_outbox", calendly.PurgeFinishedBookingOutbox),
		EngagementTarget(engagement.PurgeProductEngagementEvents),
		OutboxTarget("learning_email_preference_changes", reminders.PurgeEmailPreferenceChanges),
		OutboxTarget("admin_feedback_digest_deliveries", engagement.PurgeFeedbackDigestDeliveries),
		OutboxTarget("admin_product_update_campaigns", engagement.PurgeProductUpdateCampaigns),
		ProblemCanvasVersionsTarget(problemcanvas.PurgeVersions),
	)
	s.pause = func(context.Context, time.Duration) {}
	s.Pass(ctx)

	for _, r := range rows {
		var n int
		_ = pool.QueryRow(ctx, `select count(*) from identity.password_reset_tokens where token_hash=$1`, "retention-"+r.hash).Scan(&n)
		if (n == 0) != r.gone {
			t.Errorf("token %s: present=%v, want gone=%v", r.hash, n == 1, r.gone)
		}
	}
	for key, wantGone := range map[string]bool{"retention-delivered-old": true, "retention-queued-old": false} {
		var n int
		_ = pool.QueryRow(ctx, `select count(*) from platform.notification_email_outbox where dedupe_key=$1`, key).Scan(&n)
		if (n == 0) != wantGone {
			t.Errorf("mail %s: present=%v, want gone=%v", key, n == 1, wantGone)
		}
	}
	var versions []int
	if err := pool.QueryRow(ctx, `select array_agg(get_byte(doc,0) order by captured_at)
from learn.problem_canvas_versions where profile_id=$1::uuid and item_id=$2`, profileID, canvas).Scan(&versions); err != nil {
		t.Fatal(err)
	}
	if len(versions) != 1 || versions[0] != 2 {
		t.Errorf("retained canvas versions = %v, want only the unexpired version", versions)
	}
	var current int
	if err := pool.QueryRow(ctx, `select get_byte(doc,0) from learn.problem_canvases
where profile_id=$1::uuid and item_id=$2`, profileID, canvas).Scan(&current); err != nil || current != 3 {
		t.Fatalf("current canvas = %d, %v, want original document", current, err)
	}
}

// Runs the real guest purge: only a plain guest nobody can reach again goes.
// The seeded rows are dated 2001 so they are the oldest candidates and the
// batch reaches them before any other guest in the database.
func TestGuestPurgeRemovesOnlyAbandonedGuestsPostgres(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	old := time.Date(2001, 1, 1, 0, 0, 0, 0, time.UTC)
	seed := func(name, extra string, created time.Time) string {
		t.Helper()
		status, suspendedAt := "active", (*time.Time)(nil)
		if name == "tombstone" {
			status, suspendedAt = "suspended", &created
		}
		var id string
		if err := pool.QueryRow(ctx, `insert into identity.users
  (display_name, is_anonymous, account_status, suspended_at, created_at, updated_at)
values ($1, true, $3, $4, $2, $2) returning id::text`, "retention-guest-"+name, created, status, suspendedAt).Scan(&id); err != nil {
			t.Fatal(err)
		}
		if extra != "" {
			if _, err := pool.Exec(ctx, extra, id); err != nil {
				t.Fatal(err)
			}
		}
		t.Cleanup(func() { _, _ = pool.Exec(context.Background(), `delete from identity.users where id=$1::uuid`, id) })
		return id
	}
	cases := []struct {
		id   string
		gone bool
	}{
		{seed("abandoned", "", old), true},
		{seed("recent", "", time.Now()), false},
		{seed("linked", `insert into identity.auth_identities (profile_id, provider, provider_subject)
values ($1::uuid, 'google', 'retention-' || gen_random_uuid()::text)`, old), false},
		// An erased account is an anonymous, suspended row kept on purpose.
		{seed("tombstone", "", old), false},
	}
	if _, err := profile.PurgeAbandonedGuests(ctx, pool, testPrivacyPlan(t), admin.GuestPurgeFailureStore{}, time.Now().Add(-90*24*time.Hour), 100,
		profile.WithGuestAuthExclusionSQL(auth.AbandonedGuestAuthExclusionSQL)); err != nil {
		t.Fatal(err)
	}
	for i, c := range cases {
		var n int
		_ = pool.QueryRow(ctx, `select count(*) from identity.users where id=$1::uuid`, c.id).Scan(&n)
		if (n == 0) != c.gone {
			t.Errorf("case %d: present=%v, want gone=%v", i, n == 1, c.gone)
		}
	}
}

// testPrivacyPlan is the account-data plan internal/app registers.
func testPrivacyPlan(t *testing.T) *privacy.Registry {
	t.Helper()
	jobs, err := profile.JobsPrivacyPlan()
	if err != nil {
		t.Fatal(err)
	}
	plan, err := privacyplan.Registry(profile.PrivacyPlan(), jobs, profile.ExtensionPrivacyPlans()...)
	if err != nil {
		t.Fatal(err)
	}
	return plan
}
