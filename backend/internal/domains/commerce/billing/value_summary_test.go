package billing

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"regexp"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type valueSummaryFakeStore struct {
	noopBillingStore
	metrics BillingValueMetrics
}

func (s valueSummaryFakeStore) QueryBillingValueMetrics(_ context.Context, _ string) (BillingValueMetrics, error) {
	return s.metrics, nil
}

func TestBuildBillingPlanComparisonBreakEvenMath(t *testing.T) {
	t.Parallel()
	comp := buildBillingPlanComparison(1700, 7900, "usd")
	if comp.AnnualSavingsCents != 1700*12-7900 {
		t.Fatalf("AnnualSavingsCents = %d, want %d", comp.AnnualSavingsCents, 1700*12-7900)
	}
	if comp.BreakEvenMonths != 5 {
		t.Fatalf("BreakEvenMonths = %d, want 5", comp.BreakEvenMonths)
	}
	if comp.SavingsPct <= 50 {
		t.Fatalf("expected >50%% annual savings, got %d%%", comp.SavingsPct)
	}
}

// A member with no activity yet sees what Pro adds over Free, never a retired
// claim: the library and Memory Rooms are free, and unlock tokens are gone.
func TestBuildValueHighlightsWithoutActivityStatesCurrentProPolicy(t *testing.T) {
	t.Parallel()
	got := buildValueHighlights(BillingValueMetrics{})
	if len(got) != 1 || got[0] != noActivityValueHighlight {
		t.Fatalf("highlights = %q, want the no-activity line", got)
	}
	retired := regexp.MustCompile(`(?i)cloud sync across|memory rooms|full (problem )?library|complete library|tokens?\b|premium`)
	if retired.MatchString(got[0]) {
		t.Fatalf("no-activity highlight carries a retired claim: %q", got[0])
	}
	if !regexp.MustCompile(`saves your progress, notes, and plans to your account`).MatchString(got[0]) {
		t.Fatalf("no-activity highlight should lead with account saving: %q", got[0])
	}
}

func TestBillingValueSummaryEndpoint(t *testing.T) {
	t.Parallel()
	store := valueSummaryFakeStore{
		metrics: BillingValueMetrics{
			TrackedApplications: 12,
			InterviewingCount:   3,
			ResumesCount:        2,
			SolvedProblems:      35,
			MasteredProblems:    19,
			DueReviews:          7,
			MistakeJournalCount: 4,
			ActiveDays30:        16,
		},
	}

	// Guest is rejected with 401.
	guestHandler := NewHandler(store, addonTestAuth{p: nil}, config.Config{})
	guestMux := http.NewServeMux()
	guestHandler.Register(guestMux)
	guestRec := httptest.NewRecorder()
	guestMux.ServeHTTP(guestRec, httptest.NewRequest(http.MethodGet, "/api/billing/value-summary", nil))
	if guestRec.Code != http.StatusUnauthorized {
		t.Fatalf("guest status = %d, want 401", guestRec.Code)
	}

	// Signed-in user receives personalized workspace metrics & catalog annual pricing math.
	signedIn := &identitykit.Profile{ID: "profile-1", IsAnonymous: false}
	h := NewHandler(store, addonTestAuth{p: signedIn}, config.Config{})
	WithEngine(entitlement.NewMemoryEngineWithPlans([]entitlement.Plan{
		{
			ID:         PlanPro,
			Name:       "Pro",
			PriceCents: 1700,
			Currency:   "usd",
			Visible:    true,
			Active:     true,
		},
	}))(h)
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/billing/value-summary", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d: %s", rec.Code, rec.Body.String())
	}
	var decoded struct {
		PlanID     string                `json:"planId"`
		Metrics    BillingValueMetrics   `json:"metrics"`
		Pricing    BillingPlanComparison `json:"pricing"`
		Highlights []string              `json:"highlights"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &decoded); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if decoded.Metrics.SolvedProblems != 35 || decoded.Metrics.TrackedApplications != 12 {
		t.Fatalf("unexpected metrics: %+v", decoded.Metrics)
	}
	if len(decoded.Highlights) < 3 {
		t.Fatalf("expected highlights populated from user activity, got %+v", decoded.Highlights)
	}
}

func TestBillingValueStreakCountsDaysNotAnswers(t *testing.T) {
	repo, pool, profileID := billingIntegrationRepository(t)
	ctx := context.Background()
	if _, err := pool.Exec(ctx, `insert into public.learning_activity_days(profile_id,day,kind)
 select $1::uuid, current_date - n, kind from unnest(array[0,1,2,5]) n cross join unnest(array['run','recall']) kind`, profileID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into public.learning_activity_days(profile_id,day,kind) values ($1,current_date+1,'run')`, profileID); err != nil {
		t.Fatal(err)
	}
	metrics, err := repo.QueryBillingValueMetrics(ctx, profileID)
	if err != nil || metrics.BestStreakDays != 3 || metrics.ActiveDays30 != 4 {
		t.Fatalf("metrics=%+v err=%v", metrics, err)
	}
}

type fakeJobsProgress struct {
	progress JobsProgress
	err      error
}

func (f fakeJobsProgress) JobsProgress(context.Context, string) (JobsProgress, error) {
	return f.progress, f.err
}

// The Jobs half comes from the Jobs module, not linear_job queries here; a
// failure there fails the summary rather than reporting zero applications.
func TestBillingValueSummaryTakesJobsProgressFromTheJobsModule(t *testing.T) {
	t.Parallel()
	signedIn := &identitykit.Profile{ID: "profile-1", IsAnonymous: false}
	serve := func(source JobsProgressSource) *httptest.ResponseRecorder {
		h := NewHandler(valueSummaryFakeStore{metrics: BillingValueMetrics{SolvedProblems: 4}}, addonTestAuth{p: signedIn}, config.Config{})
		WithJobsProgress(source)(h)
		mux := http.NewServeMux()
		h.Register(mux)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/billing/value-summary", nil))
		return rec
	}
	rec := serve(fakeJobsProgress{progress: JobsProgress{TrackedApplications: 9, Interviewing: 2, Offers: 1, Resumes: 3}})
	var decoded struct {
		Metrics BillingValueMetrics `json:"metrics"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &decoded); err != nil || rec.Code != http.StatusOK {
		t.Fatalf("status %d, decode %v: %s", rec.Code, err, rec.Body.String())
	}
	if m := decoded.Metrics; m.TrackedApplications != 9 || m.InterviewingCount != 2 || m.OffersCount != 1 ||
		m.ResumesCount != 3 || m.SolvedProblems != 4 {
		t.Fatalf("metrics = %+v", m)
	}
	if rec := serve(fakeJobsProgress{err: context.DeadlineExceeded}); rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("a failed Jobs read answered %d, want 503", rec.Code)
	}
}
