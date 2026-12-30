//go:build integration

package admin

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"reflect"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

const platformReportIntegrationActorID = "73000000-0000-4000-8000-000000000230"
const platformReportIntegrationGuestID = "73000000-0000-4000-8000-000000000231"

type platformReportIntegrationAuth struct{}

func (platformReportIntegrationAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	ownerEmail := identitykit.ConfiguredPlatformAdminEmail()
	if ownerEmail == "" {
		ownerEmail = identitykit.PlatformAdminEmail
	}
	return &identitykit.Profile{
		ID:            platformReportIntegrationActorID,
		Email:         ownerEmail,
		IsAdmin:       true,
		AdminRole:     "owner",
		AccountStatus: "active",
	}, 0, ""
}

func (platformReportIntegrationAuth) StartImpersonation(context.Context, string) error {
	return nil
}

type platformReportIntegrationMailCall struct {
	Recipient      string
	IdempotencyKey string
}

type platformReportIntegrationMailer struct {
	mu            sync.Mutex
	failRemaining int
	calls         []platformReportIntegrationMailCall
}

func (m *platformReportIntegrationMailer) Available() bool { return true }

func (m *platformReportIntegrationMailer) SendPlatformReport(
	_ context.Context,
	to string,
	_, _ string,
	idempotencyKey string,
) (string, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.calls = append(m.calls, platformReportIntegrationMailCall{
		Recipient: to, IdempotencyKey: idempotencyKey,
	})
	if m.failRemaining > 0 {
		m.failRemaining--
		return "", errors.New("temporary integration delivery failure")
	}
	return fmt.Sprintf("provider-%d", len(m.calls)), nil
}

func (m *platformReportIntegrationMailer) Calls() []platformReportIntegrationMailCall {
	m.mu.Lock()
	defer m.mu.Unlock()
	return append([]platformReportIntegrationMailCall(nil), m.calls...)
}

func TestPlatformDailyReportDatabaseLifecycle(t *testing.T) {
	for _, name := range []string{"APP_ENV", "GO_ENV", "ENVIRONMENT", "RAILWAY_ENVIRONMENT_ID", "RAILWAY_ENVIRONMENT_NAME", "PLATFORM_DAILY_REPORTS_ALLOW_NONPRODUCTION"} {
		t.Setenv(name, "")
	}
	t.Setenv("APP_URL", "https://learn.fork.example")
	t.Setenv("APP_ENV", "development")
	databaseURL := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if databaseURL == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}

	var original platformReportConfig
	var originalUpdater *string
	if err := pool.QueryRow(ctx, `
select enabled, to_char(send_time, 'HH24:MI'), timezone, recipients, updated_at, updated_by::text
from platform.admin_platform_report_settings where singleton=true`).Scan(
		&original.Enabled, &original.SendTime, &original.Timezone, &original.Recipients, &original.UpdatedAt, &originalUpdater,
	); err != nil {
		t.Fatal(err)
	}

	const legacyRecipient = "legacy-report-fixture@example.test"

	cleanup := func() {
		cleanupCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		_, _ = pool.Exec(cleanupCtx, `delete from platform.admin_platform_report_runs`)
		_, _ = pool.Exec(cleanupCtx, `
update platform.admin_platform_report_settings
set enabled=$1, send_time=$2::time, timezone=$3, recipients=$4, updated_at=$5, updated_by=$6::uuid
where singleton=true`, original.Enabled, original.SendTime, original.Timezone, original.Recipients, original.UpdatedAt, originalUpdater)
		_, _ = pool.Exec(cleanupCtx, `
delete from platform.audit_logs
where actor_profile_id=$1`,
			platformReportIntegrationActorID)
		_, _ = pool.Exec(cleanupCtx, `delete from billing.accounts where user_id in ($1, $2)`, platformReportIntegrationActorID, platformReportIntegrationGuestID)
		_, _ = pool.Exec(cleanupCtx, `delete from identity.user_roles where user_id in ($1, $2)`, platformReportIntegrationActorID, platformReportIntegrationGuestID)
		_, _ = pool.Exec(cleanupCtx, `delete from identity.users where id in ($1, $2)`, platformReportIntegrationActorID, platformReportIntegrationGuestID)
	}
	cleanup()
	t.Cleanup(cleanup)

	if _, err := pool.Exec(ctx, `
update platform.admin_platform_report_settings
set enabled=true, send_time=time '08:00', timezone='UTC',
    recipients=array[$1]::text[], updated_at=now(), updated_by=null
where singleton=true`, legacyRecipient); err != nil {
		t.Fatal(err)
	}

	ownerEmail := identitykit.ConfiguredPlatformAdminEmail()
	if ownerEmail == "" {
		ownerEmail = identitykit.PlatformAdminEmail
	}
	if _, err := pool.Exec(ctx, `
insert into identity.users
  (id, email, display_name, is_anonymous, account_status, email_verified_at)
values
  ($1, $2, 'Platform Report Owner', false, 'active', now())`, platformReportIntegrationActorID, ownerEmail); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into identity.user_roles (user_id, role) values ($1, 'owner')`, platformReportIntegrationActorID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into billing.accounts (user_id, plan_id, subscription_status) values ($1, 'free', 'none')`, platformReportIntegrationActorID); err != nil {
		t.Fatal(err)
	}

	db := database.NewDB(pool)
	mailer := &platformReportIntegrationMailer{}
	handler := NewHandler(db, profile.NewRepository(db, nil), nil, nil, platformReportIntegrationAuth{}, WithPlatformReportMailer(mailer), TestOwnership(db))
	mux := http.NewServeMux()
	handler.Register(mux)
	windowStart := time.Now().UTC().Add(-5 * time.Minute)
	windowEnd := time.Now().UTC().Add(5 * time.Minute)
	beforeUpgrade, err := handler.dailyPlatformReportActivity(ctx, windowStart, windowEnd, "UTC")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into identity.users
  (id, email, display_name, is_anonymous, account_status, created_at)
values
  ($1, 'upgraded-guest@example.com', 'Upgraded Guest', true, 'active', now()-interval '180 days')`, platformReportIntegrationGuestID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `update identity.users set is_anonymous=false where id=$1`, platformReportIntegrationGuestID); err != nil {
		t.Fatal(err)
	}
	var guestCreatedAt time.Time
	var guestRegisteredAt *time.Time
	if err := pool.QueryRow(ctx, `select created_at, registered_at from identity.users where id=$1`, platformReportIntegrationGuestID).Scan(
		&guestCreatedAt, &guestRegisteredAt,
	); err != nil {
		t.Fatal(err)
	}
	if guestRegisteredAt == nil || !guestRegisteredAt.After(guestCreatedAt.Add(179*24*time.Hour)) {
		t.Fatalf("guest registration timestamps = created %s registered %v", guestCreatedAt, guestRegisteredAt)
	}
	afterUpgrade, err := handler.dailyPlatformReportActivity(ctx, windowStart, windowEnd, "UTC")
	if err != nil {
		t.Fatal(err)
	}
	if afterUpgrade.Signups != beforeUpgrade.Signups+1 {
		t.Fatalf("guest upgrade signup delta = %d, want 1", afterUpgrade.Signups-beforeUpgrade.Signups)
	}

	request := func(method, path string, body []byte, idempotencyKey string) *httptest.ResponseRecorder {
		t.Helper()
		recorder := httptest.NewRecorder()
		req := httptest.NewRequest(method, path, strings.NewReader(string(body)))
		if body != nil {
			req.Header.Set("Content-Type", "application/json")
		}
		if idempotencyKey != "" {
			req.Header.Set("Idempotency-Key", idempotencyKey)
		}
		mux.ServeHTTP(recorder, req)
		return recorder
	}
	getView := func() platformReportView {
		t.Helper()
		recorder := request(http.MethodGet, "/api/admin/platform-reports/daily", nil, "")
		if recorder.Code != http.StatusOK {
			t.Fatalf("daily report GET status=%d body=%s", recorder.Code, recorder.Body.String())
		}
		var view platformReportView
		if err := json.Unmarshal(recorder.Body.Bytes(), &view); err != nil {
			t.Fatal(err)
		}
		return view
	}
	putConfig := func(expected time.Time, enabled bool, sendTime, timezone string, recipients []string) (*httptest.ResponseRecorder, platformReportView) {
		t.Helper()
		body, err := json.Marshal(map[string]any{
			"enabled": enabled, "sendTime": sendTime, "timezone": timezone,
			"recipients": recipients, "expectedUpdatedAt": expected,
		})
		if err != nil {
			t.Fatal(err)
		}
		recorder := request(http.MethodPut, "/api/admin/platform-reports/daily", body, "")
		var view platformReportView
		if recorder.Code == http.StatusOK {
			if err := json.Unmarshal(recorder.Body.Bytes(), &view); err != nil {
				t.Fatal(err)
			}
		}
		return recorder, view
	}
	insertLedger := func(runStatus, deliveryStatus, recipient string, attempts int, leaseExpiresAt *time.Time) (int64, int64) {
		t.Helper()
		var runID, deliveryID int64
		if err := pool.QueryRow(ctx, `
with new_run as (
  insert into platform.admin_platform_report_runs
    (kind, report_period_start, report_period_end, report_timezone, status, recipient_count)
  values ('manual', now()-interval '1 day', now(), 'UTC', $1, 1)
  returning id
)
insert into platform.admin_platform_report_deliveries
  (run_id, recipient, status, attempts, next_attempt_at, lease_token, lease_expires_at, sent_at)
select id, $2, $3, $4, now()-interval '1 minute',
       case when $3='sending' then 'integration-active-lease' else '' end,
       $5,
       case when $3='sent' then now() else null end
from new_run
returning run_id, id`, runStatus, recipient, deliveryStatus, attempts, leaseExpiresAt).Scan(&runID, &deliveryID); err != nil {
			t.Fatal(err)
		}
		return runID, deliveryID
	}

	initial := getView()
	if !initial.DeliveryConfigured || initial.AutomaticDeliveryEnabled || initial.NextScheduledAt != nil || initial.LastStatus != "never" {
		t.Fatalf("initial daily report view = configured=%v automatic=%v next=%v status=%q",
			initial.DeliveryConfigured, initial.AutomaticDeliveryEnabled, initial.NextScheduledAt, initial.LastStatus)
	}
	if initial.Enabled || initial.Timezone != "UTC" || len(initial.Recipients) != 0 || initial.UpdatedAt.IsZero() {
		t.Fatal("fork exposed legacy report settings before the owner saved a configuration")
	}
	t.Setenv("APP_ENV", "production")
	scheduledAt := time.Date(2040, time.January, 2, 12, 0, 0, 0, time.UTC)
	if runID, err := handler.ensureScheduledPlatformReport(ctx, scheduledAt); err != nil || runID != 0 {
		t.Fatalf("fork scheduled a report using legacy settings: run=%d err=%v", runID, err)
	}
	unsaved := request(http.MethodPost, "/api/admin/platform-reports/daily/send", nil, "platform-report-unsaved")
	if unsaved.Code != http.StatusBadRequest {
		t.Fatalf("fork manual send with legacy settings returned %d, want 400", unsaved.Code)
	}
	legacyRunID, _ := insertLedger("queued", "pending", legacyRecipient, 0, nil)
	if delivery, err := handler.claimPlatformReportDelivery(ctx, legacyRunID); err != nil || delivery != nil {
		t.Fatal("fork could claim a delivery to the legacy recipient")
	}
	handler.runPlatformReportWorkerCycle(ctx, scheduledAt)
	legacyRun, err := handler.platformReportViewForRun(ctx, legacyRunID)
	if err != nil || legacyRun.LastStatus != "failed" || len(mailer.Calls()) != 0 {
		t.Fatalf("fork failed to retire the legacy delivery: status=%q err=%v", legacyRun.LastStatus, err)
	}
	if _, err := pool.Exec(ctx, `delete from platform.admin_platform_report_runs where id=$1`, legacyRunID); err != nil {
		t.Fatal(err)
	}
	handler.platformReportMail = nil
	unconfigured := getView()
	if unconfigured.DeliveryConfigured || !unconfigured.AutomaticDeliveryEnabled || unconfigured.NextScheduledAt != nil {
		t.Fatalf("unconfigured daily report view = configured=%v automatic=%v next=%v",
			unconfigured.DeliveryConfigured, unconfigured.AutomaticDeliveryEnabled, unconfigured.NextScheduledAt)
	}
	handler.platformReportMail = mailer
	t.Setenv("APP_ENV", "development")
	recorder, scheduledConfig := putConfig(
		initial.UpdatedAt, true, "00:00", "UTC",
		[]string{"scheduled-one@example.com", "scheduled-two@example.com"},
	)
	if recorder.Code != http.StatusOK {
		t.Fatalf("daily report PUT status=%d body=%s", recorder.Code, recorder.Body.String())
	}
	stale, _ := putConfig(
		initial.UpdatedAt, true, "00:00", "UTC", []string{"stale@example.com"},
	)
	if stale.Code != http.StatusConflict {
		t.Fatalf("stale daily report PUT status=%d body=%s", stale.Code, stale.Body.String())
	}

	type scheduleResult struct {
		id  int64
		err error
	}
	start := make(chan struct{})
	results := make(chan scheduleResult, 2)
	for range 2 {
		go func() {
			<-start
			id, err := handler.ensureScheduledPlatformReport(ctx, scheduledAt)
			results <- scheduleResult{id: id, err: err}
		}()
	}
	close(start)
	first, second := <-results, <-results
	if first.err != nil || second.err != nil {
		t.Fatalf("duplicate schedule arbitration errors = %v, %v", first.err, second.err)
	}
	if first.id == 0 || first.id != second.id {
		t.Fatalf("duplicate schedule run ids = %d, %d", first.id, second.id)
	}
	var scheduledRuns, scheduledDeliveries int
	if err := pool.QueryRow(ctx, `
select count(distinct r.id), count(d.id)
from platform.admin_platform_report_runs r
left join platform.admin_platform_report_deliveries d on d.run_id=r.id
where kind='scheduled' and scheduled_date=$1::date`, scheduledAt).Scan(
		&scheduledRuns, &scheduledDeliveries,
	); err != nil {
		t.Fatal(err)
	}
	if scheduledRuns != 1 || scheduledDeliveries != 2 {
		t.Fatalf("scheduled ledger = runs=%d deliveries=%d", scheduledRuns, scheduledDeliveries)
	}

	recorder, _ = putConfig(
		scheduledConfig.UpdatedAt, true, "00:00", "UTC", []string{"manual-success@example.com"},
	)
	if recorder.Code != http.StatusOK {
		t.Fatalf("manual config PUT status=%d body=%s", recorder.Code, recorder.Body.String())
	}
	manual := request(http.MethodPost, "/api/admin/platform-reports/daily/send", nil, "platform-report-manual-success")
	if manual.Code != http.StatusAccepted {
		t.Fatalf("manual daily report status=%d body=%s", manual.Code, manual.Body.String())
	}
	var queuedManualView platformReportView
	if err := json.Unmarshal(manual.Body.Bytes(), &queuedManualView); err != nil {
		t.Fatal(err)
	}
	if queuedManualView.RunID == nil || queuedManualView.StatusURL == "" || queuedManualView.LastStatus != "sending" {
		t.Fatalf("queued manual response = %+v", queuedManualView)
	}
	var manualRunID int64
	var manualRunStatus string
	var manualRecipientCount, manualDeliveredCount, manualLedgerCount int
	if err := pool.QueryRow(ctx, `
select r.id, r.status, r.recipient_count, r.delivered_count,
       (select count(*) from platform.admin_platform_report_deliveries d where d.run_id=r.id)
from platform.admin_platform_report_runs r
where r.kind='manual'
order by r.id desc limit 1`).Scan(
		&manualRunID, &manualRunStatus, &manualRecipientCount, &manualDeliveredCount, &manualLedgerCount,
	); err != nil {
		t.Fatal(err)
	}
	if manualRunStatus != "queued" || manualRecipientCount != 1 || manualDeliveredCount != 0 || manualLedgerCount != 1 {
		t.Fatalf("manual ledger = run=%d status=%q recipients=%d delivered=%d rows=%d",
			manualRunID, manualRunStatus, manualRecipientCount, manualDeliveredCount, manualLedgerCount)
	}
	if *queuedManualView.RunID != manualRunID {
		t.Fatalf("queued response run=%d, ledger run=%d", *queuedManualView.RunID, manualRunID)
	}
	if calls := mailer.Calls(); len(calls) != 0 {
		t.Fatalf("queued manual provider calls = %+v", calls)
	}
	if err := handler.processPlatformReportRun(ctx, manualRunID); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `
select status, delivered_count from platform.admin_platform_report_runs where id=$1`, manualRunID).Scan(
		&manualRunStatus, &manualDeliveredCount,
	); err != nil {
		t.Fatal(err)
	}
	if manualRunStatus != "sent" || manualDeliveredCount != 1 {
		t.Fatalf("processed manual ledger = status=%q delivered=%d", manualRunStatus, manualDeliveredCount)
	}
	if _, err := pool.Exec(ctx, `update platform.admin_platform_report_runs set metrics=null where id=$1`, manualRunID); err != nil {
		t.Fatal(err)
	}
	type snapshotResult struct {
		snapshot platformReportSnapshot
		err      error
	}
	snapshotStart := make(chan struct{})
	snapshotResults := make(chan snapshotResult, 2)
	for range 2 {
		go func() {
			<-snapshotStart
			snapshot, err := handler.loadOrCollectPlatformReportSnapshot(ctx, manualRunID)
			snapshotResults <- snapshotResult{snapshot: snapshot, err: err}
		}()
	}
	close(snapshotStart)
	firstSnapshot, secondSnapshot := <-snapshotResults, <-snapshotResults
	if firstSnapshot.err != nil || secondSnapshot.err != nil {
		t.Fatalf("concurrent snapshot errors = %v, %v", firstSnapshot.err, secondSnapshot.err)
	}
	if !reflect.DeepEqual(firstSnapshot.snapshot, secondSnapshot.snapshot) {
		t.Fatal("concurrent collectors did not return the one persisted snapshot")
	}
	var persistedMetrics []byte
	if err := pool.QueryRow(ctx, `select metrics from platform.admin_platform_report_runs where id=$1`, manualRunID).Scan(&persistedMetrics); err != nil {
		t.Fatal(err)
	}
	var persistedSnapshot platformReportSnapshot
	if err := json.Unmarshal(persistedMetrics, &persistedSnapshot); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(firstSnapshot.snapshot, persistedSnapshot) {
		t.Fatal("concurrent collector returned data other than the persisted snapshot")
	}
	runStatus := request(http.MethodGet, queuedManualView.StatusURL, nil, "")
	if runStatus.Code != http.StatusOK {
		t.Fatalf("exact run GET status=%d body=%s", runStatus.Code, runStatus.Body.String())
	}
	var sentManualView platformReportView
	if err := json.Unmarshal(runStatus.Body.Bytes(), &sentManualView); err != nil {
		t.Fatal(err)
	}
	if sentManualView.RunID == nil || *sentManualView.RunID != manualRunID || sentManualView.LastStatus != "sent" || sentManualView.LastDeliveredCount != 1 {
		t.Fatalf("exact sent run response = %+v", sentManualView)
	}
	if calls := mailer.Calls(); len(calls) != 1 || calls[0].Recipient != "manual-success@example.com" {
		t.Fatalf("manual provider calls = %+v", calls)
	}
	var manualRunsBeforeDuplicate int
	if err := pool.QueryRow(ctx, `select count(*) from platform.admin_platform_report_runs where kind='manual'`).Scan(&manualRunsBeforeDuplicate); err != nil {
		t.Fatal(err)
	}
	duplicateManual := request(http.MethodPost, "/api/admin/platform-reports/daily/send", nil, "platform-report-manual-success")
	if duplicateManual.Code != http.StatusAccepted {
		t.Fatalf("duplicate manual daily report status=%d body=%s", duplicateManual.Code, duplicateManual.Body.String())
	}
	if calls := mailer.Calls(); len(calls) != 1 {
		t.Fatalf("duplicate manual request provider calls = %+v", calls)
	}
	var manualRunsAfterDuplicate int
	if err := pool.QueryRow(ctx, `select count(*) from platform.admin_platform_report_runs where kind='manual'`).Scan(&manualRunsAfterDuplicate); err != nil {
		t.Fatal(err)
	}
	if manualRunsAfterDuplicate != manualRunsBeforeDuplicate {
		t.Fatalf("duplicate manual request created another run: before=%d after=%d", manualRunsBeforeDuplicate, manualRunsAfterDuplicate)
	}

	retryMailer := &platformReportIntegrationMailer{failRemaining: 1}
	handler.platformReportMail = retryMailer
	retry := request(http.MethodPost, "/api/admin/platform-reports/daily/send", nil, "platform-report-retry")
	if retry.Code != http.StatusAccepted {
		t.Fatalf("retrying manual daily report status=%d body=%s", retry.Code, retry.Body.String())
	}
	var retryRunID int64
	if err := pool.QueryRow(ctx, `
select id from platform.admin_platform_report_runs
	where kind='manual' order by id desc limit 1`).Scan(&retryRunID); err != nil {
		t.Fatal(err)
	}
	if err := handler.processPlatformReportRun(ctx, retryRunID); err == nil {
		t.Fatal("first retry run processing unexpectedly succeeded")
	}
	if _, err := pool.Exec(ctx, `
update platform.admin_platform_report_deliveries
set next_attempt_at=now()-interval '1 second'
where run_id=$1 and status='failed'`, retryRunID); err != nil {
		t.Fatal(err)
	}
	if err := handler.processPlatformReportRun(ctx, retryRunID); err != nil {
		t.Fatal(err)
	}
	retryCalls := retryMailer.Calls()
	if len(retryCalls) != 2 || retryCalls[0].IdempotencyKey == "" ||
		retryCalls[0].IdempotencyKey != retryCalls[1].IdempotencyKey {
		t.Fatalf("retry provider calls = %+v", retryCalls)
	}
	var retryStatus, retryDeliveryStatus string
	var retryDelivered, retryAttempts int
	if err := pool.QueryRow(ctx, `
select r.status, r.delivered_count, d.status, d.attempts
from platform.admin_platform_report_runs r
join platform.admin_platform_report_deliveries d on d.run_id=r.id
where r.id=$1`, retryRunID).Scan(
		&retryStatus, &retryDelivered, &retryDeliveryStatus, &retryAttempts,
	); err != nil {
		t.Fatal(err)
	}
	if retryStatus != "sent" || retryDelivered != 1 || retryDeliveryStatus != "sent" || retryAttempts != 2 {
		t.Fatalf("retry ledger = runStatus=%q delivered=%d deliveryStatus=%q attempts=%d",
			retryStatus, retryDelivered, retryDeliveryStatus, retryAttempts)
	}
	var retryUpdatedAt time.Time
	if err := pool.QueryRow(ctx, `select updated_at from platform.admin_platform_report_deliveries where run_id=$1`, retryRunID).Scan(&retryUpdatedAt); err != nil {
		t.Fatal(err)
	}
	retryView, err := handler.platformReportViewForRun(ctx, retryRunID)
	if err != nil {
		t.Fatal(err)
	}
	if retryView.LastAttemptAt == nil || !retryView.LastAttemptAt.Equal(retryUpdatedAt) {
		t.Fatalf("retry lastAttemptAt=%v, delivery updated_at=%s", retryView.LastAttemptAt, retryUpdatedAt)
	}

	var monotonicRunID int64
	if err := pool.QueryRow(ctx, `
insert into platform.admin_platform_report_runs
  (kind, report_period_start, report_period_end, report_timezone, status, recipient_count, delivered_count)
values ('manual', now()-interval '1 day', now(), 'UTC', 'sent', 1, 1)
returning id`).Scan(&monotonicRunID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into platform.admin_platform_report_deliveries
  (run_id, recipient, status, attempts, next_attempt_at, last_error)
values ($1, 'monotonic@example.com', 'failed', 1, now()-interval '1 minute', 'stale retry')`, monotonicRunID); err != nil {
		t.Fatal(err)
	}
	finalizeStart := make(chan struct{})
	finalizeResults := make(chan scheduleResult, 2)
	for range 2 {
		go func() {
			<-finalizeStart
			status, err := handler.finalizePlatformReportRun(ctx, monotonicRunID)
			result := scheduleResult{err: err}
			if status == "sent" {
				result.id = monotonicRunID
			}
			finalizeResults <- result
		}()
	}
	close(finalizeStart)
	firstFinalize, secondFinalize := <-finalizeResults, <-finalizeResults
	if firstFinalize.err != nil || secondFinalize.err != nil || firstFinalize.id == 0 || secondFinalize.id == 0 {
		t.Fatalf("concurrent finalizers = %+v, %+v", firstFinalize, secondFinalize)
	}
	var monotonicStatus string
	if err := pool.QueryRow(ctx, `select status from platform.admin_platform_report_runs where id=$1`, monotonicRunID).Scan(&monotonicStatus); err != nil {
		t.Fatal(err)
	}
	if monotonicStatus != "sent" {
		t.Fatalf("terminal run regressed to %q", monotonicStatus)
	}

	activeLease := time.Now().UTC().Add(5 * time.Minute)
	fifthRunID, fifthDeliveryID := insertLedger(
		"sending", "sending", "fifth-active@example.com", platformReportMaxAttempts, &activeLease,
	)
	type finalizeResult struct {
		status string
		err    error
	}
	fifthStart := make(chan struct{})
	fifthFinalize := make(chan finalizeResult, 1)
	fifthSend := make(chan error, 1)
	go func() {
		<-fifthStart
		status, err := handler.finalizePlatformReportRun(ctx, fifthRunID)
		fifthFinalize <- finalizeResult{status: status, err: err}
	}()
	go func() {
		<-fifthStart
		fifthSend <- handler.markPlatformReportDeliverySent(ctx, platformReportDelivery{
			ID: fifthDeliveryID, RunID: fifthRunID, Recipient: "fifth-active@example.com",
			Attempts: platformReportMaxAttempts, LeaseToken: "integration-active-lease",
		}, "provider-fifth", time.Now().UTC())
	}()
	close(fifthStart)
	concurrentFinalize, concurrentSendErr := <-fifthFinalize, <-fifthSend
	if concurrentFinalize.err != nil || concurrentSendErr != nil {
		t.Fatalf("active fifth attempt finalization = %+v, send=%v", concurrentFinalize, concurrentSendErr)
	}
	if concurrentFinalize.status != "sending" && concurrentFinalize.status != "sent" {
		t.Fatalf("active fifth attempt was prematurely terminalized as %q", concurrentFinalize.status)
	}
	if err := handler.reconcileTerminalPlatformReportRuns(ctx); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `select status from platform.admin_platform_report_runs where id=$1`, fifthRunID).Scan(&monotonicStatus); err != nil {
		t.Fatal(err)
	}
	if monotonicStatus != "sent" {
		t.Fatalf("successful fifth attempt ended %q", monotonicStatus)
	}

	crashSentRunID, _ := insertLedger("sending", "sent", "crash-sent@example.com", 1, nil)
	crashFailedRunID, _ := insertLedger("retrying", "failed", "crash-failed@example.com", platformReportMaxAttempts, nil)
	expiredLease := time.Now().UTC().Add(-time.Minute)
	expiredFifthRunID, expiredFifthDeliveryID := insertLedger(
		"sending", "sending", "fifth-expired@example.com", platformReportMaxAttempts, &expiredLease,
	)
	if err := handler.reconcileTerminalPlatformReportRuns(ctx); err != nil {
		t.Fatal(err)
	}
	for runID, want := range map[int64]string{
		crashSentRunID: "sent", crashFailedRunID: "failed", expiredFifthRunID: "failed",
	} {
		var got string
		if err := pool.QueryRow(ctx, `select status from platform.admin_platform_report_runs where id=$1`, runID).Scan(&got); err != nil {
			t.Fatal(err)
		}
		if got != want {
			t.Fatalf("reconciled run %d status=%q, want %q", runID, got, want)
		}
	}
	var expiredStatus, expiredToken string
	var expiredAttempts int
	if err := pool.QueryRow(ctx, `
select status, attempts, lease_token from platform.admin_platform_report_deliveries where id=$1`, expiredFifthDeliveryID).Scan(
		&expiredStatus, &expiredAttempts, &expiredToken,
	); err != nil {
		t.Fatal(err)
	}
	if expiredStatus != "failed" || expiredAttempts != platformReportMaxAttempts || expiredToken != "" {
		t.Fatalf("expired fifth delivery = status %q attempts %d lease %q", expiredStatus, expiredAttempts, expiredToken)
	}

	current := getView()
	recorder, removalConfig := putConfig(
		current.UpdatedAt, true, "00:00", "UTC",
		[]string{"removed-pending@example.com", "removed-expired@example.com", "kept@example.com"},
	)
	if recorder.Code != http.StatusOK {
		t.Fatalf("removal setup PUT status=%d body=%s", recorder.Code, recorder.Body.String())
	}
	removalReq := httptest.NewRequest(http.MethodPost, "/api/admin/platform-reports/daily/send", nil)
	removalReq.Header.Set("Idempotency-Key", "platform-report-removal")
	removalRunID, existing, err := handler.createPlatformReportRun(
		ctx, "manual", removalConfig.platformReportConfig,
		&identitykit.Profile{ID: platformReportIntegrationActorID}, removalReq,
		time.Now().UTC(), "", false,
	)
	if err != nil || existing {
		t.Fatalf("removal run = id=%d existing=%v err=%v", removalRunID, existing, err)
	}
	if _, err := pool.Exec(ctx, `
update platform.admin_platform_report_deliveries
set status='sending', attempts=1, lease_token='expired-integration-lease',
    lease_expires_at=now()-interval '1 minute'
where run_id=$1 and recipient='removed-expired@example.com'`, removalRunID); err != nil {
		t.Fatal(err)
	}
	recorder, _ = putConfig(
		removalConfig.UpdatedAt, true, "00:00", "UTC", []string{"kept@example.com"},
	)
	if recorder.Code != http.StatusOK {
		t.Fatalf("recipient removal PUT status=%d body=%s", recorder.Code, recorder.Body.String())
	}
	rows, err := pool.Query(ctx, `
select recipient, status, attempts, lease_token
from platform.admin_platform_report_deliveries
where run_id=$1 order by recipient`, removalRunID)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	states := map[string]struct {
		status, lease string
		attempts      int
	}{}
	for rows.Next() {
		var recipient, status, lease string
		var attempts int
		if err := rows.Scan(&recipient, &status, &attempts, &lease); err != nil {
			t.Fatal(err)
		}
		states[recipient] = struct {
			status, lease string
			attempts      int
		}{status: status, lease: lease, attempts: attempts}
	}
	if err := rows.Err(); err != nil {
		t.Fatal(err)
	}
	rows.Close()
	for _, recipient := range []string{"removed-pending@example.com", "removed-expired@example.com"} {
		state := states[recipient]
		if state.status != "failed" || state.attempts != platformReportMaxAttempts || state.lease != "" {
			t.Fatalf("removed recipient %q state = %+v", recipient, state)
		}
	}
	claimed, err := handler.claimPlatformReportDelivery(ctx, removalRunID)
	if err != nil {
		t.Fatal(err)
	}
	if claimed == nil || claimed.Recipient != "kept@example.com" {
		t.Fatalf("post-removal claim = %+v", claimed)
	}
	if err := handler.markPlatformReportDeliverySent(ctx, *claimed, "provider-kept", time.Now().UTC()); err != nil {
		t.Fatal(err)
	}
	claimed, err = handler.claimPlatformReportDelivery(ctx, removalRunID)
	if err != nil {
		t.Fatal(err)
	}
	if claimed != nil {
		t.Fatalf("removed recipient remained claimable: %+v", claimed)
	}

	current = getView()
	recorder, pauseConfig := putConfig(
		current.UpdatedAt, true, "00:00", "UTC", []string{"paused-schedule@example.com"},
	)
	if recorder.Code != http.StatusOK {
		t.Fatalf("pause setup PUT status=%d body=%s", recorder.Code, recorder.Body.String())
	}
	t.Setenv("PLATFORM_DAILY_REPORTS_ALLOW_NONPRODUCTION", "true")
	pauseRunID, err := handler.ensureScheduledPlatformReport(
		ctx, time.Date(2040, time.January, 3, 12, 0, 0, 0, time.UTC),
	)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
update platform.admin_platform_report_deliveries set next_attempt_at=now() where run_id=$1`, pauseRunID); err != nil {
		t.Fatal(err)
	}
	pausedDelivery, err := handler.claimPlatformReportDelivery(ctx, pauseRunID)
	if err != nil || pausedDelivery == nil {
		t.Fatalf("initial scheduled claim = %+v, %v", pausedDelivery, err)
	}
	recorder, _ = putConfig(
		pauseConfig.UpdatedAt, false, "00:00", "UTC", []string{"paused-schedule@example.com"},
	)
	if recorder.Code != http.StatusOK {
		t.Fatalf("pause PUT status=%d body=%s", recorder.Code, recorder.Body.String())
	}
	t.Setenv("PLATFORM_DAILY_REPORTS_ALLOW_NONPRODUCTION", "")
	if err := handler.markPlatformReportDeliveryFailed(
		ctx, *pausedDelivery, errors.New("failed after schedule was paused"), time.Now().UTC(),
	); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
update platform.admin_platform_report_deliveries set next_attempt_at=now()-interval '1 second'
where id=$1`, pausedDelivery.ID); err != nil {
		t.Fatal(err)
	}
	claimed, err = handler.claimPlatformReportDelivery(ctx, pauseRunID)
	if err != nil {
		t.Fatal(err)
	}
	if claimed != nil {
		t.Fatalf("paused scheduled delivery became claimable: %+v", claimed)
	}
	pausedManual := request(http.MethodPost, "/api/admin/platform-reports/daily/send", nil, "platform-report-paused-manual")
	if pausedManual.Code != http.StatusAccepted {
		t.Fatalf("manual while paused status=%d body=%s", pausedManual.Code, pausedManual.Body.String())
	}
	var pausedManualRunID int64
	if err := pool.QueryRow(ctx, `
select id from platform.admin_platform_report_runs where request_key like 'manual-header-%'
order by id desc limit 1`).Scan(&pausedManualRunID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
with old_runs as (
  insert into platform.admin_platform_report_runs
    (kind, scheduled_date, report_period_start, report_period_end, report_timezone, recipient_count)
  select 'scheduled', date '2050-01-01'+n, now()-interval '1 day', now(), 'UTC', 1
  from generate_series(0, 11) n
  returning id
)
insert into platform.admin_platform_report_deliveries (run_id, recipient, next_attempt_at)
select id, 'paused-schedule@example.com', now()-interval '1 minute' from old_runs`); err != nil {
		t.Fatal(err)
	}
	handler.runPlatformReportWorkerCycle(ctx, time.Now().UTC())
	var pausedManualStatus string
	if err := pool.QueryRow(ctx, `select status from platform.admin_platform_report_runs where id=$1`, pausedManualRunID).Scan(&pausedManualStatus); err != nil {
		t.Fatal(err)
	}
	if pausedManualStatus != "sent" {
		t.Fatalf("manual delivery while paused ended %q", pausedManualStatus)
	}
	var retryableScheduled int
	if err := pool.QueryRow(ctx, `
select count(*)
from platform.admin_platform_report_deliveries d
join platform.admin_platform_report_runs r on r.id=d.run_id
where r.kind='scheduled' and d.attempts<$1 and d.status<>'sent'`, platformReportMaxAttempts).Scan(&retryableScheduled); err != nil {
		t.Fatal(err)
	}
	if retryableScheduled != 0 {
		t.Fatalf("policy-ineligible scheduled deliveries still retryable = %d", retryableScheduled)
	}
	var pausedScheduleStatus string
	var pausedScheduleAttempts int
	if err := pool.QueryRow(ctx, `
select r.status, d.attempts
from platform.admin_platform_report_runs r
join platform.admin_platform_report_deliveries d on d.run_id=r.id
where r.id=$1`, pauseRunID).Scan(&pausedScheduleStatus, &pausedScheduleAttempts); err != nil {
		t.Fatal(err)
	}
	if pausedScheduleStatus != "failed" || pausedScheduleAttempts != platformReportMaxAttempts {
		t.Fatalf("paused scheduled retry = status %q attempts %d", pausedScheduleStatus, pausedScheduleAttempts)
	}
}
