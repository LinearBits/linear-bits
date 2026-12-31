//go:build integration && !no_learn

package engagement

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/app/mailrecipients"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing/billingtest"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile/profiletest"
	"github.com/LinearBits/linear-bits/internal/domains/learning/reminders"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
)

func TestEngagementReportAgainstPostgres(t *testing.T) {
	url := os.Getenv("ENGAGEMENT_TEST_DATABASE_URL")
	if url == "" {
		t.Skip("set ENGAGEMENT_TEST_DATABASE_URL to an isolated migrated database")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	profileID := profiletest.EngagementProfile(t, ctx, pool, false)
	billingtest.SeedAccountPlan(t, ctx, pool, profileID, "free")
	var eventID, sessionID string
	err = pool.QueryRow(ctx, `select gen_random_uuid()::text, gen_random_uuid()::text`).Scan(&eventID, &sessionID)
	if err != nil {
		t.Fatal(err)
	}
	h := &Handler{db: database.NewDB(pool), auth: engagementTestAuth{profileID: profileID}, ports: testOwnershipPorts(pool)}
	input, _ := json.Marshal(engagementEventInput{
		ID: eventID, SessionID: sessionID, Name: "explanation_requested", Feature: "code_explanation",
		Action: "open", ProblemID: "admin-smoke-problem", Pattern: "arrays",
	})
	for i := 0; i < 2; i++ {
		r := httptest.NewRequest(http.MethodPost, "https://learn.example.test/api/engagement/events", strings.NewReader(string(input)))
		r.Header.Set("Origin", "https://learn.example.test")
		r.Header.Set("Content-Type", "application/json")
		r.Header.Set("X-Analytics-Consent", "granted")
		response := httptest.NewRecorder()
		h.handleRecordEngagement(response, r)
		if response.Code != http.StatusNoContent {
			t.Fatalf("event ingestion status %d: %s", response.Code, response.Body.String())
		}
	}
	var ingested int
	err = pool.QueryRow(ctx, `select count(*) from platform.product_engagement_events where id=$1::uuid`, eventID).Scan(&ingested)
	if err != nil || ingested != 1 {
		t.Fatalf("event deduplication count=%d error=%v", ingested, err)
	}
	for _, test := range []struct{ origin, consent string }{
		{"https://learn.example.test", ""},
		{"https://other.example.test", "granted"},
	} {
		r := httptest.NewRequest(http.MethodPost, "https://learn.example.test/api/engagement/events", strings.NewReader(string(input)))
		r.Header.Set("Origin", test.origin)
		r.Header.Set("Content-Type", "application/json")
		r.Header.Set("X-Analytics-Consent", test.consent)
		response := httptest.NewRecorder()
		h.handleRecordEngagement(response, r)
		if response.Code != http.StatusForbidden {
			t.Fatalf("consent/origin gate returned %d", response.Code)
		}
	}
	eventIDs := []string{eventID}
	for _, action := range []string{"course", "lesson"} {
		var id string
		err = pool.QueryRow(ctx, `
insert into platform.product_engagement_events
  (id, profile_id, session_id, name, feature, action, problem_id)
values (gen_random_uuid(), $1::uuid, gen_random_uuid(), 'library_viewed', 'library', $2, 'admin-smoke-problem')
returning id::text`, profileID, action).Scan(&id)
		if err != nil {
			t.Fatal(err)
		}
		eventIDs = append(eventIDs, id)
	}
	defer func() {
		cleanupCtx, done := context.WithTimeout(context.Background(), 5*time.Second)
		defer done()
		if _, err := pool.Exec(cleanupCtx, `delete from platform.product_engagement_events where id::text=any($1::text[])`, eventIDs); err != nil {
			t.Errorf("clean engagement fixture: %v", err)
		}
	}()
	now := time.Now().UTC()
	request := httptest.NewRequest("GET", "/api/admin/engagement?period=weekly&problem=admin-smoke-problem", nil)
	window, err := parseEngagementWindow(request, now)
	if err != nil {
		t.Fatal(err)
	}
	report, err := h.queryEngagementReport(ctx, window)
	if err != nil {
		t.Fatal(err)
	}
	if report.Overview.ActiveUsers < 1 || len(report.Daily) != 7 && len(report.Daily) != 8 {
		t.Fatalf("unexpected report overview: %+v, days=%d", report.Overview, len(report.Daily))
	}
	if len(report.Email.Categories) != 3 {
		t.Fatalf("optional email categories missing: %+v", report.Email)
	}
	found := false
	for _, event := range report.Events {
		if event.Name == "explanation_requested" && event.Feature == "code_explanation" && event.Uses >= 1 {
			found = true
		}
	}
	if !found {
		t.Fatalf("filtered event missing from report: %+v", report.Events)
	}
	rollupFound := false
	for _, feature := range report.Features {
		if feature.Name == "library_viewed" && feature.Action == "*" && feature.Uses == 2 && feature.Users == 1 {
			rollupFound = true
		}
	}
	if !rollupFound {
		t.Fatalf("library rollup missing from report: %+v", report.Features)
	}
	var unvisitedRoom string
	err = pool.QueryRow(ctx, `
select s.item_id from learn.memory_room_specs s join learn.items i on i.id=s.item_id
where i.published_at is not null and i.archived_at is null
  and not exists (select 1 from platform.product_engagement_events e
    where e.problem_id=s.item_id and e.name='room_opened')
limit 1`).Scan(&unvisitedRoom)
	if err != nil {
		t.Fatal(err)
	}
	roomWindow := window
	roomWindow.ProblemID, roomWindow.Pattern = unvisitedRoom, ""
	roomReport, err := h.queryEngagementReport(ctx, roomWindow)
	if err != nil || len(roomReport.Rooms) != 1 || roomReport.Rooms[0].ID != unvisitedRoom || roomReport.Rooms[0].Visits != 0 {
		t.Fatalf("published zero-visit room missing: rooms=%+v error=%v", roomReport.Rooms, err)
	}
	digestSettings, err := h.feedbackDigestSettings(ctx)
	if err != nil || digestSettings.WeeklyEnabled || digestSettings.MonthlyEnabled {
		t.Fatalf("unexpected feedback digest defaults: %+v error=%v", digestSettings, err)
	}
	period := digestPeriod{Kind: "weekly", Start: window.From, End: window.To}
	for i := 0; i < 2; i++ {
		if err := h.ensureFeedbackDigest(ctx, period, []string{"admin-smoke@example.test"}); err != nil {
			t.Fatal(err)
		}
	}
	defer func() {
		cleanupCtx, done := context.WithTimeout(context.Background(), 5*time.Second)
		defer done()
		_, _ = pool.Exec(cleanupCtx, `delete from platform.admin_feedback_digest_deliveries where period='weekly' and period_end=$1 and recipient='admin-smoke@example.test'`, period.End)
	}()
	var deliveryCount int
	err = pool.QueryRow(ctx, `select count(*) from platform.admin_feedback_digest_deliveries where period='weekly' and period_end=$1 and recipient='admin-smoke@example.test'`, period.End).Scan(&deliveryCount)
	if err != nil || deliveryCount != 1 {
		t.Fatalf("digest delivery count=%d error=%v", deliveryCount, err)
	}
}

func TestFeedbackAnalysisAgainstPostgres(t *testing.T) {
	url := os.Getenv("ENGAGEMENT_TEST_DATABASE_URL")
	if url == "" {
		t.Skip("set ENGAGEMENT_TEST_DATABASE_URL to an isolated migrated database")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	ids := []string{}
	for _, severity := range []string{"high", "medium"} {
		var id string
		err = pool.QueryRow(ctx, `
insert into platform.feedback_tickets
  (status,priority,reference,kind,severity,subject,description,target_type,target_id)
values ('new','normal','ADM-'||gen_random_uuid()::text,'bug',$1,'Memory room is slow','The room takes too long to load','problem','admin-feedback-smoke')
returning id::text`, severity).Scan(&id)
		if err != nil {
			t.Fatal(err)
		}
		ids = append(ids, id)
	}
	defer func() {
		cleanupCtx, done := context.WithTimeout(context.Background(), 5*time.Second)
		defer done()
		if _, err := pool.Exec(cleanupCtx, `delete from platform.feedback_tickets where id=any($1::text[])`, ids); err != nil {
			t.Errorf("clean feedback fixture: %v", err)
		}
	}()
	now := time.Now().UTC()
	window := engagementWindow{From: now.Add(-7 * 24 * time.Hour), To: now, PreviousFrom: now.Add(-14 * 24 * time.Hour), ProblemID: "admin-feedback-smoke"}
	h := &Handler{db: database.NewDB(pool), ports: testOwnershipPorts(pool)}
	analysis, err := h.queryFeedbackAnalysis(ctx, window)
	if err != nil {
		t.Fatal(err)
	}
	if analysis.Total != 2 || len(analysis.Themes) == 0 || analysis.Themes[0].Label != "Performance" ||
		len(analysis.Actions) != 1 || analysis.Actions[0].Category != "Memory Rooms" {
		t.Fatalf("unexpected feedback analysis: %+v", analysis)
	}
	_, body := renderFeedbackDigest(digestPeriod{Kind: "weekly", Start: window.From, End: window.To}, analysis, "https://learn.example.test")
	if !strings.Contains(body, "Prioritized action plan") || !strings.Contains(body, "https://learn.example.test/admin/feedback?open=") {
		t.Fatalf("digest omitted action details or record links: %s", body)
	}
}

type engagementTestAuth struct {
	profileID    string
	anonymous    bool
	adminRole    string
	adminModules map[string]string
}

func (a engagementTestAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return &identitykit.Profile{ID: a.profileID, IsAnonymous: a.anonymous,
		AdminRole: a.adminRole, AdminModules: a.adminModules}, 0, ""
}

func (engagementTestAuth) StartImpersonation(context.Context, string) error {
	return fmt.Errorf("unavailable")
}

func TestProductUpdatePreparationAgainstPostgres(t *testing.T) {
	url := os.Getenv("ENGAGEMENT_TEST_DATABASE_URL")
	if url == "" {
		t.Skip("set ENGAGEMENT_TEST_DATABASE_URL to an isolated migrated database")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	ctx = notificationemail.ContextWithRecipientPort(ctx, mailrecipients.Port{})
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	profileID := profiletest.EngagementProfile(t, ctx, pool, false)
	billingtest.SeedAccountPlan(t, ctx, pool, profileID, "free")
	_, err = pool.Exec(ctx, `
insert into learn.learning_engagement_email_preferences
  (profile_id, product_updates, unsubscribe_token)
values ($1::uuid, true, gen_random_uuid()::text)`, profileID)
	if err != nil {
		t.Fatal(err)
	}
	defer func() {
		cleanupCtx, done := context.WithTimeout(context.Background(), 5*time.Second)
		defer done()
		_, _ = pool.Exec(cleanupCtx, `delete from learn.learning_engagement_email_preferences where profile_id=$1::uuid`, profileID)
	}()
	h := NewHandler(
		database.NewDB(pool), nil,
		WithProductUpdateOrigins("", "https://api.example.test"),
		WithProductUpdateDeliveryReady(true),
		WithOwnershipPorts(testOwnershipPorts(pool)),
	)
	view, err := h.productUpdateView(ctx)
	if err != nil || view.EligibleRecipients < 1 {
		t.Fatalf("eligible recipients=%d error=%v", view.EligibleRecipients, err)
	}
	var campaignID string
	err = pool.QueryRow(ctx, `
insert into platform.admin_product_update_campaigns (id, subject, body)
values (gen_random_uuid(), 'Learning update', 'An update for opted-in learners.')
returning id::text`).Scan(&campaignID)
	if err != nil {
		t.Fatal(err)
	}
	defer func() {
		cleanupCtx, done := context.WithTimeout(context.Background(), 5*time.Second)
		defer done()
		_, _ = pool.Exec(cleanupCtx, `delete from platform.notification_email_outbox where event='product_updates' and dedupe_key='product-update:'||$1`, campaignID)
		_, _ = pool.Exec(cleanupCtx, `delete from platform.admin_product_update_campaigns where id=$1::uuid`, campaignID)
	}()
	claim, err := h.claimProductCampaign(ctx)
	if err != nil || claim.ID != campaignID {
		t.Fatalf("campaign claim=%+v error=%v", claim, err)
	}
	if err := h.prepareProductCampaign(ctx, claim); err != nil {
		t.Fatal(err)
	}
	var status string
	var queued int
	err = pool.QueryRow(ctx, `select status from platform.admin_product_update_campaigns where id=$1::uuid`, campaignID).Scan(&status)
	if err != nil || status != "prepared" {
		t.Fatalf("campaign status=%s error=%v", status, err)
	}
	err = pool.QueryRow(ctx, `select count(*) from platform.notification_email_outbox where profile_id=$1::uuid and event='product_updates' and dedupe_key='product-update:'||$2`, profileID, campaignID).Scan(&queued)
	if err != nil || queued != 1 {
		t.Fatalf("queued=%d error=%v", queued, err)
	}
	_, err = pool.Exec(ctx, `update learn.learning_engagement_email_preferences set product_updates=false where profile_id=$1::uuid`, profileID)
	if err != nil {
		t.Fatal(err)
	}
	var token string
	err = pool.QueryRow(ctx, `select unsubscribe_token from learn.learning_engagement_email_preferences where profile_id=$1::uuid`, profileID).Scan(&token)
	if err != nil {
		t.Fatal(err)
	}
	enqueued, err := notificationemail.Enqueue(ctx, pool, notificationemail.Params{
		ProfileID: profileID, Workspace: notificationemail.WorkspaceCandidate,
		Event: notificationemail.EventProductUpdates, DedupeKey: "post-opt-out:" + campaignID,
		Subject: "Learning update", Body: "Should not send",
		ListUnsubscribeURL: "https://api.example.test/api/learning-email/unsubscribe?token=" + token,
	}, reminders.Preferences{})
	if err != nil || enqueued {
		t.Fatalf("post-opt-out enqueue=%t error=%v", enqueued, err)
	}
}
