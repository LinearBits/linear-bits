//go:build integration

package reminders

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing/billingtest"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile/profiletest"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type engagementPreferenceTestAuth struct{ profileID string }

func (a engagementPreferenceTestAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return &identitykit.Profile{ID: a.profileID}, 0, ""
}

func TestEngagementPreferenceTransitionsAgainstPostgres(t *testing.T) {
	url := os.Getenv("ENGAGEMENT_TEST_DATABASE_URL")
	if url == "" {
		t.Skip("set ENGAGEMENT_TEST_DATABASE_URL to an isolated migrated database")
	}
	ctx, cancel := context.WithTimeout(withTestRecipients(), 30*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	profileID := profiletest.EngagementProfile(t, ctx, pool, false)
	billingtest.SeedAccountPlan(t, ctx, pool, profileID, "free")
	defer func() {
		cleanupCtx, done := context.WithTimeout(context.Background(), 5*time.Second)
		defer done()
		_, _ = pool.Exec(cleanupCtx, `delete from learn.learning_email_preference_changes where profile_id=$1::uuid`, profileID)
		_, _ = pool.Exec(cleanupCtx, `delete from learn.learning_engagement_email_preferences where profile_id=$1::uuid`, profileID)
	}()
	h := NewEngagementEmailHandler(pool, engagementPreferenceTestAuth{profileID: profileID}, true)
	for _, enabled := range []bool{true, true, false} {
		body := `{"productUpdates":false,"progressSummary":false,"timezone":"UTC"}`
		if enabled {
			body = `{"productUpdates":true,"progressSummary":false,"timezone":"UTC"}`
		}
		r := httptest.NewRequest(http.MethodPut, "https://learn.example.test/api/learning-email/preferences", strings.NewReader(body))
		r.Header.Set("Origin", "https://learn.example.test")
		w := httptest.NewRecorder()
		h.handlePut(w, r)
		if w.Code != http.StatusOK {
			t.Fatalf("preference update status=%d body=%s", w.Code, w.Body.String())
		}
	}
	var optIns, optOuts int
	err = pool.QueryRow(ctx, `
select count(*) filter (where opted_in)::int, count(*) filter (where not opted_in)::int
from learn.learning_email_preference_changes
where profile_id=$1::uuid and category='product_updates'`, profileID).Scan(&optIns, &optOuts)
	if err != nil || optIns != 1 || optOuts != 1 {
		t.Fatalf("preference transitions opt-ins=%d opt-outs=%d error=%v", optIns, optOuts, err)
	}
}

func TestProgressSummaryAndOptOutAgainstPostgres(t *testing.T) {
	url := os.Getenv("ENGAGEMENT_TEST_DATABASE_URL")
	if url == "" {
		t.Skip("set ENGAGEMENT_TEST_DATABASE_URL to an isolated migrated database")
	}
	t.Setenv("API_PUBLIC_URL", "https://api.example.test")
	ctx, cancel := context.WithTimeout(withTestRecipients(), 30*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	profileID := profiletest.EngagementProfile(t, ctx, pool, false)
	billingtest.SeedAccountPlan(t, ctx, pool, profileID, "free")
	var token string
	err = pool.QueryRow(ctx, `
insert into learn.learning_engagement_email_preferences
  (profile_id, progress_summary, timezone, unsubscribe_token)
values ($1::uuid, true, 'America/Chicago', gen_random_uuid()::text)
returning unsubscribe_token`, profileID).Scan(&token)
	if err != nil {
		t.Fatal(err)
	}
	defer func() {
		cleanupCtx, done := context.WithTimeout(context.Background(), 5*time.Second)
		defer done()
		_, _ = pool.Exec(cleanupCtx, `delete from learn.learning_email_preference_changes where profile_id=$1::uuid and source='unsubscribe'`, profileID)
		_, _ = pool.Exec(cleanupCtx, `delete from platform.notification_email_outbox where profile_id=$1::uuid and event='progress_summary' and dedupe_key='progress-summary:2026-10-19'`, profileID)
		_, _ = pool.Exec(cleanupCtx, `delete from learn.learning_activity_days where profile_id=$1::uuid and day=date '2026-10-20' and kind='run'`, profileID)
		_, _ = pool.Exec(cleanupCtx, `delete from learn.learning_engagement_email_preferences where profile_id=$1::uuid`, profileID)
	}()
	_, err = pool.Exec(ctx, `
insert into learn.learning_activity_days (profile_id, day, kind, first_at, count)
values ($1::uuid, date '2026-10-20', 'run', timestamptz '2026-10-20 15:00:00+00', 2)`, profileID)
	if err != nil {
		t.Fatal(err)
	}
	worker := newOwnedSummaryWorker(pool)
	if worker == nil {
		t.Fatal("progress summary worker unavailable")
	}
	now := time.Date(2026, time.October, 26, 16, 0, 0, 0, time.UTC)
	if err := worker.enqueueFor(ctx, now, progressRecipient{ID: profileID, Timezone: "America/Chicago", Token: token}); err != nil {
		t.Fatal(err)
	}
	var body string
	err = pool.QueryRow(ctx, `
select body_text from platform.notification_email_outbox
where profile_id=$1::uuid and event='progress_summary' and dedupe_key='progress-summary:2026-10-19'`, profileID).Scan(&body)
	if err != nil || !strings.Contains(body, "Code runs recorded: 2") || !strings.Contains(body, "UTC") {
		t.Fatalf("summary body=%q error=%v", body, err)
	}
	handler := NewEngagementEmailHandler(pool, nil, true)
	changed, err := handler.optOutByToken(ctx, token)
	if err != nil || !changed {
		t.Fatalf("opt-out changed=%t error=%v", changed, err)
	}
	var progress bool
	err = pool.QueryRow(ctx, `select progress_summary from learn.learning_engagement_email_preferences where profile_id=$1::uuid`, profileID).Scan(&progress)
	if err != nil || progress {
		t.Fatalf("progress opt-in=%t error=%v", progress, err)
	}
	var optOuts int
	err = pool.QueryRow(ctx, `
select count(*)::int from learn.learning_email_preference_changes
where profile_id=$1::uuid and category='progress_summary' and not opted_in and source='unsubscribe'`, profileID).Scan(&optOuts)
	if err != nil || optOuts != 1 {
		t.Fatalf("progress opt-out audit rows=%d error=%v", optOuts, err)
	}
}

// A pass pages recipients by uuid and sends to the active learner; a quiet
// week is remembered, so later passes that Monday skip its aggregates.
func TestProgressSummaryPassRemembersQuietWeeksAgainstPostgres(t *testing.T) {
	url := os.Getenv("ENGAGEMENT_TEST_DATABASE_URL")
	if url == "" {
		t.Skip("set ENGAGEMENT_TEST_DATABASE_URL to an isolated migrated database")
	}
	t.Setenv("API_PUBLIC_URL", "https://api.example.test")
	ctx, cancel := context.WithTimeout(withTestRecipients(), 30*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	newRecipient := func(name string) string {
		t.Helper()
		var id string
		if err := pool.QueryRow(ctx, `
insert into identity.users (display_name, email, email_verified_at, is_anonymous)
values ($1, $1 || '-' || gen_random_uuid()::text || '@example.test', now(), false) returning id::text`, name).Scan(&id); err != nil {
			t.Fatal(err)
		}
		if _, err := pool.Exec(ctx, `
insert into learn.learning_engagement_email_preferences (profile_id, progress_summary, timezone, unsubscribe_token)
values ($1::uuid, true, 'UTC', gen_random_uuid()::text)`, id); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() {
			cleanupCtx, done := context.WithTimeout(context.Background(), 5*time.Second)
			defer done()
			_, _ = pool.Exec(cleanupCtx, `delete from platform.notification_email_outbox where profile_id=$1::uuid`, id)
			_, _ = pool.Exec(cleanupCtx, `delete from learn.learning_activity_days where profile_id=$1::uuid`, id)
			_, _ = pool.Exec(cleanupCtx, `delete from learn.learning_engagement_email_preferences where profile_id=$1::uuid`, id)
			_, _ = pool.Exec(cleanupCtx, `delete from identity.users where id=$1::uuid`, id)
		})
		return id
	}
	active := newRecipient("progress-active")
	quiet := newRecipient("progress-quiet")
	if _, err := pool.Exec(ctx, `
insert into learn.learning_activity_days (profile_id, day, kind, first_at, count)
values ($1::uuid, date '2026-10-20', 'run', timestamptz '2026-10-20 15:00:00+00', 1)`, active); err != nil {
		t.Fatal(err)
	}
	worker := newOwnedSummaryWorker(pool)
	if worker == nil {
		t.Fatal("progress summary worker unavailable")
	}
	worker.pass(ctx, time.Date(2026, time.October, 26, 10, 0, 0, 0, time.UTC))
	var subject string
	if err := pool.QueryRow(ctx, `
select subject from platform.notification_email_outbox
where profile_id=$1::uuid and event='progress_summary' and dedupe_key='progress-summary:2026-10-19'`, active).Scan(&subject); err != nil {
		t.Fatalf("active learner not queued: %v", err)
	}
	if subject != "Your LinearBits week: 1 active day" {
		t.Fatalf("subject = %q", subject)
	}
	if !worker.quiet[quiet] || worker.quiet[active] {
		t.Fatalf("quiet set = %v; want only the learner with nothing to report", worker.quiet)
	}
}
