package admin

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

type metricsTestAuth struct{}

func (metricsTestAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return &identitykit.Profile{AdminRole: identitykit.RoleOwner}, 0, ""
}

func (metricsTestAuth) StartImpersonation(context.Context, string) error { return nil }

func TestMetricsRequiresBillingView(t *testing.T) {
	mux := http.NewServeMux()
	NewHandler(nil, nil, nil, nil, clientErrorsDenyAuth{
		p: &identitykit.Profile{
			AdminRole:    identitykit.RoleAdmin,
			AdminModules: map[string]string{identitykit.ModuleContent: identitykit.GrantManage},
		},
	}).Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/admin/metrics", nil))
	if rec.Code != http.StatusForbidden {
		t.Fatalf("content admin status = %d, want 403", rec.Code)
	}
}

func closedMetricsPool(t *testing.T) *pgxpool.Pool {
	t.Helper()
	pool, err := pgxpool.New(
		context.Background(),
		"postgres://metrics:metrics@127.0.0.1:1/metrics",
	)
	if err != nil {
		t.Fatal(err)
	}
	pool.Close()
	return pool
}

func TestMetricsReturnsUnavailableWhenCountsQueryFails(t *testing.T) {
	mux := http.NewServeMux()
	NewHandler(database.NewDB(closedMetricsPool(t)), nil, nil, nil, metricsTestAuth{}).Register(mux)
	recorder := httptest.NewRecorder()
	mux.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/api/admin/metrics", nil))

	if recorder.Code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want 503; body = %s", recorder.Code, recorder.Body.String())
	}
	if !strings.Contains(recorder.Body.String(), "metrics unavailable") {
		t.Fatalf("body = %s", recorder.Body.String())
	}
}

func TestOpsMetricsReturnsUnavailableWhenQueryFails(t *testing.T) {
	resetOpsMetricsCache()
	t.Cleanup(resetOpsMetricsCache)
	handler := NewHandler(database.NewDB(closedMetricsPool(t)), nil, nil, nil, metricsTestAuth{})
	snapshot, err := handler.opsMetrics(context.Background())
	if err == nil || snapshot != nil {
		t.Fatalf("snapshot = %+v, error = %v; want unavailable", snapshot, err)
	}
}

type fakeJobsMetrics struct {
	metrics jobcontract.DashboardMetrics
	err     error
	calls   atomic.Int64
	started chan struct{}
	release chan struct{}
}

func (f *fakeJobsMetrics) DashboardMetrics(ctx context.Context) (jobcontract.DashboardMetrics, error) {
	f.calls.Add(1)
	if f.started != nil {
		select {
		case f.started <- struct{}{}:
		default:
		}
	}
	if f.release != nil {
		select {
		case <-f.release:
		case <-ctx.Done():
			return jobcontract.DashboardMetrics{}, ctx.Err()
		}
	}
	if err := ctx.Err(); err != nil {
		return jobcontract.DashboardMetrics{}, err
	}
	return f.metrics, f.err
}

func TestJobsDashboardMetricsUnavailableWithoutTheJobsModule(t *testing.T) {
	if _, ok := (&Handler{}).nativeJobsDashboardMetrics(context.Background()); ok {
		t.Fatal("Jobs metrics unexpectedly available with Jobs not mounted")
	}
	handler := NewHandler(nil, nil, nil, nil, nil, WithJobsMetrics(&fakeJobsMetrics{err: errors.New("jobs down")}))
	if _, ok := handler.nativeJobsDashboardMetrics(context.Background()); ok {
		t.Fatal("Jobs metrics unexpectedly available when the Jobs module fails")
	}
}

func TestMetricsReportsMigrationAndSeedState(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	if err := database.SeedAchievements(ctx, pool); err != nil {
		t.Fatal(err)
	}
	if err := database.SeedJobtraceCompanies(ctx, pool, database.SeedProbes{
		CountJobtraceCompanies: func(ctx context.Context, tx pgx.Tx) (int64, error) {
			var n int64
			return n, tx.QueryRow(ctx, `select count(*)::bigint from jobs.jobtrace_companies`).Scan(&n)
		},
	}); err != nil {
		t.Fatal(err)
	}
	if err := database.SeedContent(ctx, pool); err != nil {
		t.Fatal(err)
	}

	mux := http.NewServeMux()
	// Seed health counts job sources as the boards the Jobs module reports.
	const boards = 41
	handler := NewHandler(database.NewDB(pool), nil, nil, nil, metricsTestAuth{}, WithJobsMetrics(&fakeJobsMetrics{metrics: jobcontract.DashboardMetrics{Companies: boards}}), TestOwnership(database.NewDB(pool)))
	handler.Register(mux)
	recorder := httptest.NewRecorder()
	mux.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/api/admin/metrics", nil))
	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d, body = %s", recorder.Code, recorder.Body.String())
	}
	var body struct {
		SignupsAvailable bool `json:"signupsAvailable"`
		Signups          []struct {
			Date  string `json:"date"`
			Count int    `json:"count"`
		} `json:"signups"`
		Health struct {
			Migration struct {
				AppliedVersion   string `json:"appliedVersion"`
				LatestVersion    string `json:"latestVersion"`
				PendingCount     int    `json:"pendingCount"`
				DriftedCount     int    `json:"driftedCount"`
				UnverifiedCount  int    `json:"unverifiedCount"`
				ChecksumTracking bool   `json:"checksumTracking"`
				Available        bool   `json:"available"`
			} `json:"migration"`
			Seeds struct {
				Achievements   int `json:"achievements"`
				ContentCourses int `json:"contentCourses"`
				JobSources     int `json:"jobSources"`
			} `json:"seeds"`
			SeedStatus struct {
				Available    bool `json:"available"`
				Achievements struct {
					ChecksumCurrent bool `json:"checksumCurrent"`
				} `json:"achievements"`
				Content struct {
					ChecksumCurrent bool `json:"checksumCurrent"`
				} `json:"content"`
				Jobtrace struct {
					ChecksumCurrent bool `json:"checksumCurrent"`
				} `json:"jobtrace"`
			} `json:"seedStatus"`
		} `json:"health"`
	}
	if err := json.NewDecoder(recorder.Body).Decode(&body); err != nil {
		t.Fatal(err)
	}
	if !body.SignupsAvailable || len(body.Signups) != 14 {
		t.Fatalf("signup series: available=%t days=%d", body.SignupsAvailable, len(body.Signups))
	}
	if !body.Health.Migration.Available || !body.Health.Migration.ChecksumTracking ||
		body.Health.Migration.PendingCount != 0 || body.Health.Migration.DriftedCount != 0 ||
		body.Health.Migration.UnverifiedCount != 0 {
		t.Fatalf("migration health = %+v", body.Health.Migration)
	}
	if body.Health.Migration.AppliedVersion != body.Health.Migration.LatestVersion {
		t.Fatalf("applied %q, latest %q", body.Health.Migration.AppliedVersion, body.Health.Migration.LatestVersion)
	}
	if body.Health.Seeds.Achievements == 0 || body.Health.Seeds.ContentCourses == 0 {
		t.Fatalf("seed health = %+v", body.Health.Seeds)
	}
	if body.Health.Seeds.JobSources != boards {
		t.Fatalf("job sources = %d, want the %d boards the Jobs module reports", body.Health.Seeds.JobSources, boards)
	}
	if !body.Health.SeedStatus.Available || !body.Health.SeedStatus.Achievements.ChecksumCurrent ||
		!body.Health.SeedStatus.Content.ChecksumCurrent || !body.Health.SeedStatus.Jobtrace.ChecksumCurrent {
		t.Fatalf("seed status = %+v", body.Health.SeedStatus)
	}
}

// The Jobs KPIs are what the Jobs module reports (linear-job tests its query),
// cached so the dashboard poll does not reach Jobs more than once per TTL.
func TestJobsDashboardMetricsComeFromTheJobsModule(t *testing.T) {
	stale := 12.5
	src := &fakeJobsMetrics{metrics: jobcontract.DashboardMetrics{Companies: 3, ActiveJobs: 7, Applications: 11, PollStaleMinutes: &stale}}
	handler := NewHandler(nil, nil, nil, nil, nil, WithJobsMetrics(src))
	got, ok := handler.nativeJobsDashboardMetrics(context.Background())
	if !ok || got.Companies != 3 || got.ActiveJobs != 7 || got.Applications != 11 ||
		got.PollStaleMinutes == nil || *got.PollStaleMinutes != stale {
		t.Fatalf("metrics = (%+v, %v), want what the Jobs module reported", got, ok)
	}

	canceledCtx, cancel := context.WithCancel(context.Background())
	cancel()
	// A closed tab returns promptly without poisoning the cache with ok=false.
	_, _ = handler.cachedJobsDashboardMetrics(canceledCtx)
	cached, ok := handler.cachedJobsDashboardMetrics(context.Background())
	if !ok || cached.Companies != 3 {
		t.Fatalf("cached metrics = (%+v, %v); a closed tab must not read as Jobs unreachable", cached, ok)
	}
	calls := src.calls.Load()
	if _, ok := handler.cachedJobsDashboardMetrics(context.Background()); !ok || src.calls.Load() != calls {
		t.Fatalf("second read within the TTL reached Jobs again (calls %d -> %d)", calls, src.calls.Load())
	}
}

// Regression test (F011): cachedJobsDashboardMetrics must not hold c.mu across
// a slow Jobs query and must honor caller ctx cancellation promptly.
func TestCachedJobsDashboardMetricsHonorsCallerCancelWithoutBlocking(t *testing.T) {
	src := &fakeJobsMetrics{
		metrics: jobcontract.DashboardMetrics{Companies: 5, ActiveJobs: 9, Applications: 13},
		started: make(chan struct{}, 1),
		release: make(chan struct{}),
	}
	handler := NewHandler(nil, nil, nil, nil, nil, WithJobsMetrics(src))

	reqCtx, cancelReq := context.WithCancel(context.Background())
	done := make(chan struct{})
	var gotOK bool
	go func() {
		_, gotOK = handler.cachedJobsDashboardMetrics(reqCtx)
		close(done)
	}()

	select {
	case <-src.started:
	case <-time.After(time.Second):
		t.Fatal("background load never started")
	}

	// Cancel the first caller while the Jobs query is still blocked; it must
	// return immediately rather than waiting for the 10s query timeout.
	cancelReq()
	select {
	case <-done:
	case <-time.After(time.Second):
		t.Fatal("cachedJobsDashboardMetrics blocked after caller ctx cancellation")
	}
	if gotOK {
		t.Fatal("canceled caller unexpectedly received ok=true before load completed")
	}

	// The mutex must not be held during the in-flight query.
	if !handler.jobsOverlay.mu.TryLock() {
		t.Fatal("jobsOverlay.mu remained locked during in-flight Jobs metrics query")
	}
	handler.jobsOverlay.mu.Unlock()

	// Unblock the shared flight; a subsequent live caller receives the cached
	// result without launching a second Jobs metrics query.
	close(src.release)
	got, ok := handler.cachedJobsDashboardMetrics(context.Background())
	if !ok || got.Companies != 5 || got.ActiveJobs != 9 {
		t.Fatalf("post-flight cached metrics = (%+v, %v), want Companies=5 ActiveJobs=9", got, ok)
	}
	if calls := src.calls.Load(); calls != 1 {
		t.Fatalf("DashboardMetrics calls = %d, want 1 (shared singleflight)", calls)
	}
}
