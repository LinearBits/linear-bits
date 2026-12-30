//go:build integration

package admin

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	sharedmail "github.com/LinearBits/linear-bits/shared/mail"
)

type platformReportTestAuth struct{ profile *identitykit.Profile }

func (a platformReportTestAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return a.profile, 0, ""
}

func (platformReportTestAuth) StartImpersonation(context.Context, string) error { return nil }

func platformReportInput(enabled bool, sendTime, timezone string, recipients []string) platformReportConfigInput {
	updated := time.Date(2026, 9, 5, 6, 0, 0, 0, time.UTC)
	return platformReportConfigInput{
		Enabled: &enabled, SendTime: &sendTime, Timezone: &timezone,
		Recipients: &recipients, ExpectedUpdatedAt: &updated,
	}
}

func TestPlatformReportSettingsRequireAForkOwnerSave(t *testing.T) {
	t.Setenv("APP_URL", "https://learn.fork.example")
	legacy := platformReportConfig{
		Enabled: true, SendTime: "08:00", Timezone: "Africa/Cairo",
		Recipients: []string{"reference-recipient@example.com"}, UpdatedAt: time.Now(),
	}
	cfg := effectivePlatformReportConfig(legacy, false)
	if cfg.Enabled || cfg.SendTime != "08:00" || cfg.Timezone != "UTC" || len(cfg.Recipients) != 0 {
		t.Fatalf("effective fork defaults = %+v", cfg)
	}
	if !cfg.UpdatedAt.Equal(legacy.UpdatedAt) {
		t.Fatal("fork must retain the version token for its first settings save")
	}
	if cfg := effectivePlatformReportConfig(legacy, true); !cfg.Enabled || cfg.Recipients[0] != legacy.Recipients[0] {
		t.Fatalf("owner-saved settings were not preserved: %+v", cfg)
	}
	t.Setenv("APP_URL", "https://linearbits.com/")
	if cfg := effectivePlatformReportConfig(legacy, false); !cfg.Enabled || cfg.Recipients[0] != legacy.Recipients[0] {
		t.Fatalf("legacy reference settings were not preserved: %+v", cfg)
	}
	audit := fmt.Sprint(platformReportAuditConfig(legacy))
	if strings.Contains(audit, legacy.Recipients[0]) {
		t.Fatal("audit projection exposed a report recipient")
	}
}

func TestNormalizePlatformReportInput(t *testing.T) {
	cfg, err := normalizePlatformReportInput(platformReportInput(
		true, "08:05", "Africa/Cairo",
		[]string{" Admin@LinearBits.com ", "admin@linearbits.com", "ops@linearbits.com"},
	))
	if err != nil {
		t.Fatal(err)
	}
	if got := strings.Join(cfg.Recipients, ","); got != "admin@linearbits.com,ops@linearbits.com" {
		t.Fatalf("normalized recipients = %q", got)
	}

	disabled, err := normalizePlatformReportInput(platformReportInput(false, "00:00", "UTC", []string{}))
	if err != nil || disabled.Enabled || len(disabled.Recipients) != 0 {
		t.Fatalf("disabled empty config = %+v, %v", disabled, err)
	}

	tests := []struct {
		name  string
		input platformReportConfigInput
	}{
		{"enabled without recipient", platformReportInput(true, "08:00", "Africa/Cairo", nil)},
		{"invalid time", platformReportInput(true, "8:00", "Africa/Cairo", []string{"admin@example.com"})},
		{"invalid timezone", platformReportInput(true, "08:00", "Cairo", []string{"admin@example.com"})},
		{"display name email", platformReportInput(true, "08:00", "UTC", []string{"Admin <admin@example.com>"})},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			if _, err := normalizePlatformReportInput(test.input); err == nil {
				t.Fatal("expected validation error")
			}
		})
	}

	recipients := make([]string, maxPlatformReportRecipients+1)
	for i := range recipients {
		recipients[i] = fmt.Sprintf("owner-%d@example.com", i)
	}
	if _, err := normalizePlatformReportInput(platformReportInput(true, "08:00", "UTC", recipients)); err == nil {
		t.Fatal("expected recipient cap error")
	}
}

func TestPlatformReportUsesClosedLocalDay(t *testing.T) {
	cfg := platformReportConfig{
		Enabled: true, SendTime: "08:00", Timezone: "Africa/Cairo",
		Recipients: []string{"owner@example.com"},
	}
	now := time.Date(2026, 9, 5, 6, 30, 0, 0, time.UTC)
	start, end, due, err := platformReportPeriod(now, cfg)
	if err != nil {
		t.Fatal(err)
	}
	location, _ := time.LoadLocation("Africa/Cairo")
	if got := start.In(location).Format("2006-01-02 15:04"); got != "2026-09-04 00:00" {
		t.Fatalf("period start = %s", got)
	}
	if got := end.In(location).Format("2006-01-02 15:04"); got != "2026-09-05 00:00" {
		t.Fatalf("period end = %s", got)
	}
	if got := due.In(location).Format("2006-01-02 15:04"); got != "2026-09-05 08:00" {
		t.Fatalf("due = %s", got)
	}
	next := nextPlatformReportScheduledAt(now, cfg)
	if next == nil || next.In(location).Format("2006-01-02 15:04") != "2026-09-06 08:00" {
		t.Fatalf("next schedule = %v", next)
	}
}

func TestPlatformReportPeriodUsesCalendarDaysAcrossDST(t *testing.T) {
	cfg := platformReportConfig{
		Enabled: true, SendTime: "08:00", Timezone: "America/New_York",
		Recipients: []string{"owner@example.com"},
	}
	start, end, _, err := platformReportPeriod(time.Date(2026, 11, 2, 17, 0, 0, 0, time.UTC), cfg)
	if err != nil {
		t.Fatal(err)
	}
	if got := end.Sub(start); got != 25*time.Hour {
		t.Fatalf("fall-back local day duration = %s, want 25h", got)
	}
}

func TestPlatformReportRoutesRequireOwner(t *testing.T) {
	handler := NewHandler(nil, nil, nil, nil, platformReportTestAuth{profile: &identitykit.Profile{
		AdminRole: identitykit.RoleAdmin,
		AdminModules: map[string]string{
			identitykit.ModuleConfig: identitykit.GrantManage,
		},
	}})
	mux := http.NewServeMux()
	handler.Register(mux)
	for _, test := range []struct {
		method string
		path   string
	}{
		{http.MethodGet, "/api/admin/platform-reports/daily"},
		{http.MethodPut, "/api/admin/platform-reports/daily"},
		{http.MethodPost, "/api/admin/platform-reports/daily/send"},
		{http.MethodGet, "/api/admin/platform-reports/daily/runs/1"},
	} {
		recorder := httptest.NewRecorder()
		mux.ServeHTTP(recorder, httptest.NewRequest(test.method, test.path, strings.NewReader(`{}`)))
		if recorder.Code != http.StatusForbidden {
			t.Fatalf("%s %s status = %d, want 403", test.method, test.path, recorder.Code)
		}
	}
}

func TestPlatformReportLeaseUsesPostgresSeconds(t *testing.T) {
	if !strings.Contains(claimPlatformReportDeliveryQuery, "$4 * interval '1 second'") {
		t.Fatal("delivery lease must pass numeric seconds to PostgreSQL")
	}
	if strings.Contains(claimPlatformReportDeliveryQuery, "::interval") {
		t.Fatal("delivery lease must not pass Go duration syntax as a PostgreSQL interval")
	}
	if !strings.Contains(claimPlatformReportDeliveryQuery, "lease_expires_at=now()+") ||
		!strings.Contains(claimPlatformReportDeliveryQuery, "d.recipient=any(s.recipients)") ||
		!strings.Contains(claimPlatformReportDeliveryQuery, "r.kind='manual' or (s.enabled and $5)") {
		t.Fatal("claim must use a fresh database clock and current recipient membership")
	}
}

func TestPlatformReportWorkerExcludesAndTerminalizesPolicyIneligibleRows(t *testing.T) {
	for _, want := range []string{
		"d.recipient=any(s.recipients)",
		"r.kind='manual' or (s.enabled and $2)",
	} {
		if !strings.Contains(duePlatformReportRunsQuery, want) {
			t.Errorf("due-run query missing %q", want)
		}
	}
	for _, want := range []string{
		"not (d.recipient=any(s.recipients))",
		"r.kind='scheduled' and (not s.enabled or not $2)",
		"d.status='sending' and coalesce(d.lease_expires_at",
		"d.status='sending' and d.attempts >= $1",
	} {
		if !strings.Contains(terminalizeIneligiblePlatformReportDeliveriesQuery, want) {
			t.Errorf("policy sweep missing %q", want)
		}
	}
	for _, want := range []string{
		"r.status in ('queued', 'sending', 'retrying')",
		"d.status in ('pending', 'failed') and d.attempts < $1",
		"d.attempts < $1 or coalesce(d.lease_expires_at > now(), false)",
	} {
		if !strings.Contains(reconcilePlatformReportRunsQuery, want) {
			t.Errorf("run reconciliation query missing %q", want)
		}
	}
}

func TestPlatformReportQueriesExcludeTestAndInternalSupportData(t *testing.T) {
	feedbackSrc, err := os.ReadFile("../../enterprise/feedback/admin_queries.go")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(feedbackSrc), "not f.is_internal") {
		t.Errorf("feedback admin queries missing internal ticket exclusion")
	}
	profileSrc, err := os.ReadFile("../../identity/profile/admin_queries_ops.go")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(profileSrc), "not u.is_test") || !strings.Contains(string(profileSrc), "not u.is_anonymous") {
		t.Errorf("profile admin queries missing anonymous/test exclusion")
	}
	reportSrc, err := os.ReadFile("platform_reports_metrics.go")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(reportSrc), "p.IsTest") || !strings.Contains(string(reportSrc), "p.IsAnonymous") {
		t.Errorf("platform_reports_metrics missing anonymous/test exclusion")
	}
	opsSrc, err := os.ReadFile("ops_metrics.go")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(opsSrc), "p.IsTest") || !strings.Contains(string(opsSrc), "p.IsAnonymous") {
		t.Errorf("collectOpsSnapshotCore missing anonymous/test exclusion")
	}
}

func TestPlatformReportConfigSweepTerminatesRemovedAndExpiredDeliveries(t *testing.T) {
	for _, want := range []string{
		"d.status='sending' and coalesce(d.lease_expires_at",
		"not (d.recipient=any($1::text[]))",
		"not $3 and r.kind='scheduled'",
	} {
		if !strings.Contains(cancelPlatformReportDeliveriesQuery, want) {
			t.Errorf("config sweep missing %q", want)
		}
	}
}

func TestPlatformReportEnvironmentGateAndLabels(t *testing.T) {
	for _, name := range []string{"APP_ENV", "GO_ENV", "ENVIRONMENT", "RAILWAY_ENVIRONMENT_ID", "RAILWAY_ENVIRONMENT_NAME", "PLATFORM_DAILY_REPORTS_ALLOW_NONPRODUCTION"} {
		t.Setenv(name, "")
	}
	t.Setenv("APP_ENV", "development")
	if PlatformReportAutomaticDeliveryEnabled() {
		t.Fatal("development enabled automatic reports without the QA override")
	}
	t.Setenv("PLATFORM_DAILY_REPORTS_ALLOW_NONPRODUCTION", "true")
	if !PlatformReportAutomaticDeliveryEnabled() {
		t.Fatal("explicit non-production QA override was ignored")
	}
	snapshot := platformReportSnapshot{
		GeneratedAt: time.Now(), PeriodStart: time.Now().Add(-24 * time.Hour),
		PeriodEnd: time.Now(), Timezone: "UTC",
	}
	subject, body := renderPlatformReport(snapshot)
	if !strings.HasPrefix(subject, "[NON-PRODUCTION: development]") ||
		!strings.HasPrefix(body, "[NON-PRODUCTION: development]") {
		t.Fatalf("non-production report was not labeled: %q / %q", subject, body)
	}

	t.Setenv("APP_ENV", "")
	t.Setenv("PLATFORM_DAILY_REPORTS_ALLOW_NONPRODUCTION", "")
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "development-id")
	if PlatformReportAutomaticDeliveryEnabled() {
		t.Fatal("Railway environment ID alone must not enable automatic reports")
	}
	t.Setenv("RAILWAY_ENVIRONMENT_NAME", "production")
	if !PlatformReportAutomaticDeliveryEnabled() {
		t.Fatal("explicit Railway production environment did not enable reports")
	}
	subject, body = renderPlatformReport(snapshot)
	if strings.Contains(subject, "NON-PRODUCTION") || strings.Contains(body, "NON-PRODUCTION") {
		t.Fatal("production report was incorrectly labeled non-production")
	}

	t.Setenv("APP_ENV", "production")
	t.Setenv("RAILWAY_ENVIRONMENT_NAME", "development")
	if PlatformReportAutomaticDeliveryEnabled() {
		t.Fatal("Railway development environment must override a conflicting APP_ENV=production")
	}
	subject, body = renderPlatformReport(snapshot)
	if !strings.HasPrefix(subject, "[NON-PRODUCTION: development]") ||
		!strings.HasPrefix(body, "[NON-PRODUCTION: development]") {
		t.Fatalf("conflicting Railway development environment was not labeled safely: %q / %q", subject, body)
	}

	t.Setenv("APP_ENV", "development")
	t.Setenv("RAILWAY_ENVIRONMENT_NAME", "production")
	if !PlatformReportAutomaticDeliveryEnabled() {
		t.Fatal("Railway production environment must override a conflicting APP_ENV=development")
	}
}

func TestRenderPlatformReportLabelsUnavailableAndUndefinedRates(t *testing.T) {
	snapshot := platformReportSnapshot{
		GeneratedAt: time.Date(2026, 9, 5, 8, 0, 0, 0, time.UTC),
		PeriodStart: time.Date(2026, 9, 3, 21, 0, 0, 0, time.UTC),
		PeriodEnd:   time.Date(2026, 9, 4, 21, 0, 0, 0, time.UTC),
		Timezone:    "Africa/Cairo",
		Daily: reportDailyActivity{
			Available: true, Signups: 2, PreviousSignups: 0,
		},
		Dashboard: reportDashboard{
			Available: true, UsersTotal: 10, AuditEstimated: 41,
		},
		Acquisition: &acquisitionMetrics{}, AcquisitionAvailable: true,
	}
	subject, body := renderPlatformReport(snapshot)
	if !strings.Contains(subject, "04 Sep 2026") {
		t.Fatalf("subject = %q", subject)
	}
	for _, want := range []string{
		"new activity; prior day was zero",
		"Optional Jobs footprint: Unavailable",
		"Admin audit events (estimated): approximately 41",
		"D1 retention: 0 of 0 (n/a)",
		"Revenue and customer operations: Unavailable",
		"Learner-reported accepted submissions",
	} {
		if !strings.Contains(body, want) {
			t.Fatalf("report missing %q:\n%s", want, body)
		}
	}
	if strings.Contains(body, "reference-recipient@example.com") {
		t.Fatal("report body exposed its recipient")
	}
	if strings.Contains(body, "LinearBits Daily Platform Report") {
		t.Fatal("report body repeated the subject heading")
	}
	if strings.Contains(body, "Stripe webhook processing lag") {
		t.Fatal("report mislabeled time since the last webhook as processing lag")
	}
	html := sharedmail.WrapPlainText(subject, body)
	for _, heading := range []string{
		"Executive summary</p>", "Growth &amp; accounts</p>", "Platform health</p>",
	} {
		if !strings.Contains(html, heading) {
			t.Fatalf("wrapped report did not style section %q", heading)
		}
	}
}

// TestPlatformReportSaveIsCurrentAfterSeeding: with no stored settings row, GET
// serves the defaults with a zero updatedAt. The save seeds the row first, so a
// plain timestamp comparison answered 409 to every save, forever.
func TestPlatformReportSaveIsCurrentAfterSeeding(t *testing.T) {
	stored := time.Date(2026, 9, 5, 6, 0, 0, 0, time.UTC)
	if !platformReportSaveIsCurrent(true, stored, time.Time{}) {
		t.Error("a save that seeded the row and quoted the zero version must be accepted")
	}
	if platformReportSaveIsCurrent(true, stored, stored.Add(-time.Hour)) {
		t.Error("a save quoting a real version against a just-seeded row is stale")
	}
	if !platformReportSaveIsCurrent(false, stored, stored) {
		t.Error("a save quoting the stored version must be accepted")
	}
	if platformReportSaveIsCurrent(false, stored, time.Time{}) {
		t.Error("a zero version against an existing row is a conflict")
	}
	// The seeding exemption must never reach a row someone else wrote: a save
	// that quotes an older real version is stale whether or not it seeded.
	if platformReportSaveIsCurrent(false, stored, stored.Add(-time.Second)) {
		t.Error("an older version against a newer stored row is a conflict")
	}
}

// The refund amount is USD only, so the count beside it must be of the same
// refunds; a refund in another currency is named on its own line instead.
func TestDailyReportRefundCountMatchesItsUSDAmountPostgres(t *testing.T) {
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
	// A closed day long before any real row, so the window holds only these.
	start := time.Date(2001, 2, 3, 0, 0, 0, 0, time.UTC)
	suffix := fmt.Sprint(time.Now().UnixNano())
	for _, row := range []struct {
		currency string
		cents    int
	}{{"usd", 500}, {"usd", 250}, {"inr", 90000}} {
		if _, err := pool.Exec(ctx, `
insert into billing.refunds (stripe_refund_id, amount_cents, currency, created_at)
values ($1, $2, $3, $4)`, "re_report_"+row.currency+fmt.Sprint(row.cents)+"_"+suffix, row.cents, row.currency, start.Add(12*time.Hour)); err != nil {
			t.Fatal(err)
		}
	}
	defer func() {
		_, _ = pool.Exec(context.Background(), `delete from billing.refunds where stripe_refund_id like $1`, "re_report_%_"+suffix)
	}()
	h := NewHandler(database.NewDB(pool), nil, nil, nil, nil, TestOwnership(database.NewDB(pool)))
	daily, err := h.dailyPlatformReportActivity(ctx, start, start.Add(24*time.Hour), "UTC")
	if err != nil {
		t.Fatal(err)
	}
	if daily.RefundCount != 2 || daily.RefundAmountCents != 750 || daily.NonUSDRefundCount != 1 {
		t.Fatalf("refunds = %d totaling %d, non-USD %d; want 2 totaling 750, non-USD 1",
			daily.RefundCount, daily.RefundAmountCents, daily.NonUSDRefundCount)
	}
	daily.Available = true
	_, body := renderPlatformReport(platformReportSnapshot{
		GeneratedAt: start.Add(30 * time.Hour), PeriodStart: start, PeriodEnd: start.Add(24 * time.Hour),
		Timezone: "UTC", Daily: daily,
	})
	for _, want := range []string{
		"Closed-day USD refunds: 2 totaling $7.50",
		"Closed-day refunds in other currencies (not in that total): 1",
	} {
		if !strings.Contains(body, want) {
			t.Fatalf("report missing %q:\n%s", want, body)
		}
	}
}

// Churn comes from the transition ledger in both the dashboard and the daily
// report: both read collectOpsSnapshotCore -> billing.QueryOpsTrialStats.
func TestCanceled30dCountsLedgerCancellationsInBothQueries(t *testing.T) {
	opsSrc, err := os.ReadFile("ops_metrics.go")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(opsSrc), "h.h1.Billing.QueryOpsTrialStats") {
		t.Fatal("collectOpsSnapshotCore must read billing.QueryOpsTrialStats")
	}
	reportSrc, err := os.ReadFile("platform_reports_metrics.go")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(reportSrc), "h.collectOpsSnapshotCore(ctx)") {
		t.Fatal("platformReportOpsMetrics must share collectOpsSnapshotCore")
	}
	billingSrc, err := os.ReadFile("../../commerce/billing/admin_analytics.go")
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{
		"from billing.subscription_events e",
		"e.status = 'canceled'",
		"e.previous_status not in ('incomplete', 'incomplete_expired')",
		"e.created_at > now() - interval '30 days'",
	} {
		if !strings.Contains(string(billingSrc), want) {
			t.Errorf("billing.QueryOpsTrialStats missing %q", want)
		}
	}
}

func normalizePlatformReportInput(input platformReportConfigInput) (platformReportConfig, error) {
	return normalizePlatformReportInputWithLimit(input, maxPlatformReportRecipients)
}
