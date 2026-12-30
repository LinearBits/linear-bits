//go:build integration

package engagement

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing/billingtest"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile/profiletest"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func TestEngagementEligibilityAndSessionsAgainstPostgres(t *testing.T) {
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
	freeID := profiletest.EngagementProfile(t, ctx, pool, false)
	billingtest.SeedAccountPlan(t, ctx, pool, freeID, "free")
	proID := profiletest.EngagementProfile(t, ctx, pool, false)
	billingtest.SeedAccountPlan(t, ctx, pool, proID, "pro")
	// Free and Pro both include scheduling (migration 20261218022800), so a plan
	// without it stands in for the accounts eligibility must leave out.
	const lockedPlan = "engagement-no-scheduling"
	if _, err := pool.Exec(ctx, `
insert into billing.plan_catalog (id,name,features) values ($1,'No scheduling','{problem_scenes}')`, lockedPlan); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if _, err := pool.Exec(context.Background(), `delete from billing.plan_catalog where id=$1`, lockedPlan); err != nil {
			t.Error(err)
		}
	})
	lockedID := profiletest.EngagementProfile(t, ctx, pool, false)
	billingtest.SeedAccountPlan(t, ctx, pool, lockedID, "free")
	start := time.Now().UTC().Add(24 * time.Hour).Truncate(time.Second)
	w := engagementWindow{From: start, To: start.Add(time.Hour)}
	var eventIDs []string
	for _, x := range []struct{ profileID, planID, name string }{
		{freeID, "free", "screen_view"}, {proID, "pro", "screen_view"},
		{freeID, "free", "schedule_viewed"}, {proID, "pro", "schedule_viewed"},
		{freeID, "free", "room_opened"}, {proID, "pro", "room_opened"},
		{lockedID, lockedPlan, "schedule_viewed"}, {lockedID, lockedPlan, "room_opened"},
	} {
		var id string
		err = pool.QueryRow(ctx, `
insert into platform.product_engagement_events
  (id,profile_id,session_id,name,section,plan_id_at_event,created_at)
values (gen_random_uuid(),$1::uuid,gen_random_uuid(),$2,'test',$3,$4)
returning id::text`, x.profileID, x.name, x.planID, start.Add(time.Minute)).Scan(&id)
		if err != nil {
			t.Fatal(err)
		}
		eventIDs = append(eventIDs, id)
	}
	defer func() {
		cleanup, done := context.WithTimeout(context.Background(), 5*time.Second)
		defer done()
		_, _ = pool.Exec(cleanup, `delete from platform.product_engagement_events where id::text=any($1::text[])`, eventIDs)
	}()
	h := &Handler{db: database.NewDB(pool), ports: testOwnershipPorts(pool)}
	out := engagementReport{}
	if err := h.queryEngagementFeatureEligibility(ctx, w, &out); err != nil {
		t.Fatal(err)
	}
	eligible := map[string]engagementFeatureCount{}
	for _, x := range out.Features {
		eligible[x.Name] = x
	}
	if x := eligible["schedule_viewed"]; x.EligibleUsers != 2 || x.EligibleAdopters != 2 {
		t.Fatalf("scheduling eligibility = %+v, want the free and pro accounts only", x)
	}
	if x := eligible["room_opened"]; x.EligibleUsers != 3 || x.EligibleAdopters != 3 {
		t.Fatalf("room eligibility = %+v, want all three accounts", x)
	}
	var sessionIDs []string
	for i := 0; i < 2; i++ {
		var id string
		err = pool.QueryRow(ctx, `
insert into collab.interview_sessions
  (owner_profile_id,guest_token,purpose,status,created_at,ended_at)
values ($1::uuid,gen_random_uuid()::text,'study','ended',$2,$3)
returning id::text`, freeID, start.Add(time.Duration(i)*time.Minute), start.Add(30*time.Minute+time.Duration(i)*time.Minute)).Scan(&id)
		if err != nil {
			t.Fatal(err)
		}
		sessionIDs = append(sessionIDs, id)
		for _, member := range []string{freeID, proID} {
			_, err = pool.Exec(ctx, `
insert into collab.interview_participants
  (session_id,profile_id,admission_status,first_joined_at)
values ($1::uuid,$2::uuid,'approved',$3)`, id, member, start.Add(2*time.Minute+time.Duration(i)*time.Minute))
			if err != nil {
				t.Fatal(err)
			}
		}
	}
	defer func() {
		cleanup, done := context.WithTimeout(context.Background(), 5*time.Second)
		defer done()
		_, _ = pool.Exec(cleanup, `delete from collab.interview_sessions where id::text=any($1::text[])`, sessionIDs)
	}()
	if err := h.queryEngagementSessions(ctx, w, &out); err != nil {
		t.Fatal(err)
	}
	if out.Collaboration.Created != 2 || out.Collaboration.Ended != 2 ||
		out.Collaboration.SessionsJoined != 2 || out.Collaboration.UniqueParticipants != 2 ||
		out.Collaboration.SessionsWithTwoOrMore != 2 || out.Collaboration.RepeatParticipants != 2 ||
		out.Collaboration.AverageEndedMinutes != 30 {
		t.Fatalf("unexpected study metrics: %+v", out.Collaboration)
	}
}

func TestGuestOnboardingAgainstPostgres(t *testing.T) {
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
	guestID := profiletest.EngagementProfile(t, ctx, pool, true)
	billingtest.SeedAccountPlan(t, ctx, pool, guestID, "free")
	h := &Handler{db: database.NewDB(pool), auth: engagementTestAuth{profileID: guestID, anonymous: true}, ports: testOwnershipPorts(pool)}
	var sessionID string
	if err := pool.QueryRow(ctx, `select gen_random_uuid()::text`).Scan(&sessionID); err != nil {
		t.Fatal(err)
	}
	var templateID string
	if err := pool.QueryRow(ctx, `select id from learn.plan_templates where published_at is not null and archived_at is null limit 1`).Scan(&templateID); err != nil {
		t.Fatal(err)
	}
	var ids []string
	defer func() {
		cleanup, done := context.WithTimeout(context.Background(), 5*time.Second)
		defer done()
		_, _ = pool.Exec(cleanup, `delete from platform.product_engagement_events where id::text=any($1::text[])`, ids)
	}()
	for _, x := range []struct{ name, action, planID string }{
		{"onboarding_step_view", "room", ""},
		{"onboarding_room_complete", "", ""},
		{"onboarding_step_view", "done", ""},
		{"plan_template_viewed", "impression", templateID},
	} {
		var id string
		if err := pool.QueryRow(ctx, `select gen_random_uuid()::text`).Scan(&id); err != nil {
			t.Fatal(err)
		}
		ids = append(ids, id)
		body, _ := json.Marshal(engagementEventInput{ID: id, SessionID: sessionID, Name: x.name, Action: x.action, PlanID: x.planID})
		r := httptest.NewRequest(http.MethodPost, "https://learn.example.test/api/engagement/events", strings.NewReader(string(body)))
		r.Header.Set("Origin", "https://learn.example.test")
		r.Header.Set("Content-Type", "application/json")
		r.Header.Set("X-Analytics-Consent", "granted")
		response := httptest.NewRecorder()
		h.handleRecordEngagement(response, r)
		if response.Code != http.StatusNoContent {
			t.Fatalf("guest onboarding event %s: %d %s", x.name, response.Code, response.Body.String())
		}
		time.Sleep(time.Millisecond)
	}
	window := engagementWindow{From: time.Now().UTC().Add(-time.Minute), To: time.Now().UTC().Add(time.Minute)}
	out := engagementReport{}
	if err := h.queryEngagementJourneys(ctx, window, &out); err != nil {
		t.Fatal(err)
	}
	if len(out.Funnel) < 3 || out.Funnel[0].Users < 1 || out.Funnel[1].Users < 1 || out.Funnel[2].Users < 1 {
		t.Fatalf("guest onboarding missing from actual-step funnel: %+v", out.Funnel)
	}
	w := window
	w.PlanID = templateID
	if err := h.queryEngagementPlans(ctx, w, &out); err != nil {
		t.Fatal(err)
	}
	if len(out.Plans) != 1 || out.Plans[0].Views < 1 || out.Plans[0].Viewers < 1 {
		t.Fatalf("guest template impression missing from plan report: %+v", out.Plans)
	}
}

func TestEngagementReportAuthorizationAndJSONAgainstPostgres(t *testing.T) {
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
	request := httptest.NewRequest(http.MethodGet, "/api/admin/engagement?period=weekly", nil)
	for _, check := range []struct {
		modules map[string]string
		want    int
	}{
		{map[string]string{}, http.StatusForbidden},
		{map[string]string{"analytics": "view"}, http.StatusOK},
	} {
		h := &Handler{db: database.NewDB(pool), auth: engagementTestAuth{
			profileID: profileID, adminRole: "admin", adminModules: check.modules,
		}, ports: testOwnershipPorts(pool)}
		response := httptest.NewRecorder()
		h.handleEngagementReport(response, request)
		if response.Code != check.want {
			t.Fatalf("grants=%v status=%d body=%s", check.modules, response.Code, response.Body.String())
		}
		if check.want != http.StatusOK {
			continue
		}
		var report engagementReport
		if err := json.Unmarshal(response.Body.Bytes(), &report); err != nil {
			t.Fatal(err)
		}
		if report.Sections == nil || report.NavigationPaths == nil || report.Rooms == nil || report.Plans == nil || report.Email.Categories == nil {
			t.Fatalf("report omitted array contract: %+v", report)
		}
	}
}

func TestSchedulingCountsDueAndReturningBookingsAgainstPostgres(t *testing.T) {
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
	freeID := profiletest.EngagementProfile(t, ctx, pool, false)
	billingtest.SeedAccountPlan(t, ctx, pool, freeID, "free")
	proID := profiletest.EngagementProfile(t, ctx, pool, false)
	billingtest.SeedAccountPlan(t, ctx, pool, proID, "pro")
	var eventTypeID string
	if err := pool.QueryRow(ctx, `insert into collab.calendly_event_types (public_token) values (gen_random_uuid()::text) returning id::text`).Scan(&eventTypeID); err != nil {
		t.Fatal(err)
	}
	defer func() {
		cleanup, done := context.WithTimeout(context.Background(), 5*time.Second)
		defer done()
		_, _ = pool.Exec(cleanup, `delete from collab.calendly_event_types where id=$1::uuid`, eventTypeID)
	}()
	now := time.Now().UTC().Truncate(time.Second)
	w := engagementWindow{From: now.Add(-2 * time.Hour), To: now.Add(2 * time.Hour)}
	for _, booking := range []struct {
		booker, status                 string
		created, starts, ends, updated time.Time
	}{
		{freeID, "completed", now.Add(-4 * time.Hour), now.Add(-3 * time.Hour), now.Add(-150 * time.Minute), now.Add(-140 * time.Minute)},
		{freeID, "completed", now.Add(-90 * time.Minute), now.Add(-70 * time.Minute), now.Add(-40 * time.Minute), now.Add(-35 * time.Minute)},
		{proID, "no_show", now.Add(-60 * time.Minute), now.Add(-50 * time.Minute), now.Add(-20 * time.Minute), now.Add(-15 * time.Minute)},
		{proID, "canceled", now.Add(-30 * time.Minute), now.Add(30 * time.Minute), now.Add(60 * time.Minute), now.Add(-10 * time.Minute)},
		{freeID, "confirmed", now.Add(-20 * time.Minute), now.Add(30 * time.Minute), now.Add(60 * time.Minute), now.Add(-20 * time.Minute)},
	} {
		_, err := pool.Exec(ctx, `
insert into collab.appointments
  (booking_origin,event_type_id,booker_profile_id,manage_token,status,created_at,appointment_start,appointment_end,updated_at)
values ('calendly',$1::uuid,$2::uuid,gen_random_uuid()::text,$3,$4,$5,$6,$7)`,
			eventTypeID, booking.booker, booking.status, booking.created, booking.starts, booking.ends, booking.updated)
		if err != nil {
			t.Fatal(err)
		}
	}
	h := &Handler{db: database.NewDB(pool), ports: testOwnershipPorts(pool)}
	got, err := h.queryEngagementScheduling(ctx, w)
	if err != nil {
		t.Fatal(err)
	}
	if got.BookingsCreated != 4 || got.BookingsCompleted != 1 || got.BookingsDue != 2 ||
		got.BookingsCanceled != 1 || got.NoShows != 1 || got.UpcomingConfirmed != 1 ||
		got.UniqueKnownBookers != 2 || got.ReturningKnownBookers != 1 {
		t.Fatalf("unexpected scheduling metrics: %+v", got)
	}
}

func TestPatternCatalogFallbackAgainstPostgres(t *testing.T) {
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
	start := time.Now().UTC().Add(24 * time.Hour).Truncate(time.Second)
	w := engagementWindow{From: start, To: start.Add(time.Hour), PreviousFrom: start.Add(-time.Hour), PreviousTo: start, Pattern: "two-pointers"}
	var eventID string
	if err := pool.QueryRow(ctx, `
insert into platform.product_engagement_events
  (id,profile_id,session_id,name,problem_id,created_at)
values (gen_random_uuid(),$1::uuid,gen_random_uuid(),'problem_opened','two-sum-sorted',$2)
returning id::text`, profileID, start.Add(time.Minute)).Scan(&eventID); err != nil {
		t.Fatal(err)
	}
	defer func() {
		cleanup, done := context.WithTimeout(context.Background(), 5*time.Second)
		defer done()
		_, _ = pool.Exec(cleanup, `delete from platform.product_engagement_events where id=$1::uuid`, eventID)
	}()
	h := &Handler{db: database.NewDB(pool), ports: testOwnershipPorts(pool)}
	report, err := h.queryEngagementReport(ctx, w)
	if err != nil {
		t.Fatal(err)
	}
	foundProblem, foundPattern, foundRoom := false, false, false
	for _, problem := range report.Problems {
		if problem.ID == "two-sum-sorted" && problem.Opens == 1 {
			foundProblem = true
		}
	}
	for _, pattern := range report.Patterns {
		if pattern.ID == "two-pointers" && pattern.Opens == 1 {
			foundPattern = true
		}
	}
	for _, room := range report.Rooms {
		if room.ID == "two-sum-sorted" && room.Visits == 0 {
			foundRoom = true
		}
	}
	if !foundProblem || !foundPattern || !foundRoom {
		t.Fatalf("catalog pattern missing problem, open, or zero-visit room: problem=%v pattern=%v room=%v", foundProblem, foundPattern, foundRoom)
	}
	if !validEngagementSlug("2-coloring", 80) {
		t.Fatal("numeric-leading canonical pattern is invalid")
	}
}
