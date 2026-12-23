//go:build integration

package learning

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestLearningAIFailsClosedWhenQuotaCannotBeResolved(t *testing.T) {
	provider := &learningAIProviderStub{}
	handler := newAIEnabledHandler(&coachingTestStore{}, coachingTestAuth{profile: &identitykit.Profile{
		ID: "learner-1", IsAnonymous: false,
	}})
	handler.aiGrounding = &learningAIGroundingStub{item: publishedAIGroundingItem(&content.ContentItem{
		ID: "two-sum", Title: "Two Sum",
	})}
	// An open item gate, so the 503 below can only come from the quota: without
	// it the nil-gate grounding refusal answers 503 first.
	handler.aiItemGate = stubAIItemGate{locked: false}
	handler.aiGateway = NewSafeLearningAIGateway(provider, 3)
	// A zero Engine has no registry, so every Resolve fails the way an entitlement
	// outage does. The quota must refuse rather than hand out the free-tier default.
	handler.applyEntitlementEngine(&entitlement.Engine{})
	mux := http.NewServeMux()
	handler.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodPost,
		"/api/learning/ai",
		strings.NewReader(`{
			"requestId":"request-1","optIn":true,"mode":"quiz_me","itemId":"two-sum"
		}`),
	))
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("quota failed open: status=%d body=%s", rec.Code, rec.Body.String())
	}
	if provider.calls != 0 {
		t.Fatalf("unmetered request reached the provider: calls=%d", provider.calls)
	}
}

func TestFreeSavedLearningCannotSpendHostedAIWithZeroAllowance(t *testing.T) {
	provider := &learningAIProviderStub{}
	handler := newAIEnabledHandler(&coachingTestStore{}, coachingTestAuth{profile: &identitykit.Profile{
		ID: "learner-1", PlanID: "free",
	}})
	handler.aiGateway = NewSafeLearningAIGateway(provider, 3)
	handler.applyEntitlementEngine(entitlement.NewMemoryEngine(nil, []entitlement.GrantRule{{
		SourceKind: entitlement.RuleSourcePlan, SourceID: "free",
		EntitlementKey: entitlementkit.FlagPersonalization,
	}}, map[string]entitlement.EntitlementDef{
		entitlementkit.FlagPersonalization: {Key: entitlementkit.FlagPersonalization, Kind: "flag", Active: true},
		entitlementkit.MeterAIRequests:     {Key: entitlementkit.MeterAIRequests, Kind: "meter", ResetPeriod: "day", Active: true},
	}))
	mux := http.NewServeMux()
	handler.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/learning/ai",
		strings.NewReader(`{"requestId":"zero-quota","optIn":true,"mode":"quiz_me","itemId":"two-sum"}`)))
	if rec.Code != http.StatusPaymentRequired || provider.calls != 0 {
		t.Fatalf("zero allowance: status=%d calls=%d body=%s", rec.Code, provider.calls, rec.Body.String())
	}
}

// A plan with no ai_requests rule has no coach allowance. The engine-less
// default used to stand in for the missing rule, so dropping the Free rule
// still paid for 20 LLM calls per Free account per day.
func TestAILimitWithoutAPlanRuleIsNoAllowance(t *testing.T) {
	five := 5
	engine := entitlement.NewMemoryEngine(nil, []entitlement.GrantRule{{
		SourceKind: entitlement.RuleSourcePlan, SourceID: "pro",
		EntitlementKey: entitlementkit.MeterAIRequests, Amount: &five,
	}}, map[string]entitlement.EntitlementDef{
		entitlementkit.MeterAIRequests: {Key: entitlementkit.MeterAIRequests, Kind: "meter", ResetPeriod: "day"},
	})
	h := NewHandler(nil, nil)
	h.applyEntitlementEngine(engine)
	ctx := context.Background()
	free, err := h.aiLimitForRequest(ctx, LearningAIRequest{
		OwnerID: "11111111-1111-4111-8111-111111111111", PlanID: "free",
	})
	if err != nil || free != 0 {
		t.Fatalf("free limit = %d, %v; want 0 without a rule", free, err)
	}
	pro, err := h.aiLimitForRequest(ctx, LearningAIRequest{
		OwnerID: "22222222-2222-4222-8222-222222222222", PlanID: "pro", SubscriptionStatus: "active",
	})
	if err != nil || pro != five {
		t.Fatalf("pro limit = %d, %v; want the rule's %d", pro, err, five)
	}
}

// A same-day upgrade adds the raise to the AI meter once, never a refill of
// what was spent; a same-day downgrade after spending the larger allowance
// leaves nothing on top, and a legacy day-only claim holds for the rest of
// its day.
func TestAIDailyAllowanceOnlyRaisesWithinADayPostgres(t *testing.T) {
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
	var ownerID string
	if err := pool.QueryRow(ctx, `
insert into public.profiles (display_name, is_anonymous)
values ('AI daily allowance test', false)
returning id::text`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	defer func() {
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where id = $1`, ownerID)
	}()

	engine := entitlement.NewEngine(database.NewDB(pool))
	spends := 0
	spend := func(n int) {
		t.Helper()
		for range n {
			spends++
			if res, err := engine.Spend(ctx, ownerID, entitlementkit.MeterAIRequests, 1, "test", fmt.Sprintf("spend-%d", spends)); err != nil || !res.OK {
				t.Fatalf("spend %d: res=%+v err=%v", spends, res, err)
			}
		}
	}
	grant := func(limit int, now time.Time, want int) {
		t.Helper()
		bal, err := engine.MeteredAllowance(ctx, entitlementkit.MeterAIRequests, now).Balance(ctx, ownerID, limit)
		if err != nil || bal != want {
			t.Fatalf("after grant at limit %d: balance=%d err=%v, want %d", limit, bal, err, want)
		}
	}

	day := time.Date(2026, 10, 14, 9, 0, 0, 0, time.UTC)
	grant(20, day, 20)
	spend(5)
	grant(20, day, 15)   // same limit, same day: idempotent
	grant(200, day, 195) // upgrade: the 180 raised, not a refill of the 5 spent
	spend(193)
	grant(5, day, 0)   // downgrade after spending 198: none of the 5 left
	grant(200, day, 2) // upgrading back restores only what was never spent
	grant(20, day.AddDate(0, 0, 1), 20)

	// A day claimed under the pre-limit ref keeps that claim, even for a raise.
	legacyDay := day.AddDate(0, 0, 2)
	if _, err := engine.GrantPeriod(ctx, ownerID, entitlementkit.MeterAIRequests, 20, aiDailyGrantDayRef(legacyDay)); err != nil {
		t.Fatal(err)
	}
	spend(10)
	grant(200, legacyDay, 10)
}

// Credit an operator granted or a member bought still pays for AI replies on a
// plan whose own daily allowance is 0, one reply per credit.
func TestAICreditWorksOnAZeroAllowancePlanPostgres(t *testing.T) {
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
	var ownerID string
	if err := pool.QueryRow(ctx, `
insert into public.profiles (display_name, is_anonymous)
values ('AI credit test', false)
returning id::text`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	defer func() {
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where id = $1`, ownerID)
	}()
	engine := entitlement.NewEngine(database.NewDB(pool))
	h := NewHandler(nil, nil)
	h.applyEntitlementEngine(engine)
	req := LearningAIRequest{OwnerID: ownerID, PlanID: "free"}
	if limit, err := h.aiLimitForRequest(ctx, req); err != nil || limit != 0 {
		t.Fatalf("free limit = %d, %v; want 0", limit, err)
	}
	if left, err := h.aiCreditAtZeroLimit(ctx, req); err != nil || left != 0 {
		t.Fatalf("credit before a grant = %d, %v; want 0", left, err)
	}
	if _, err := engine.Refund(ctx, ownerID, entitlementkit.MeterAIRequests, 2, "test_credit", "credit-1"); err != nil {
		t.Fatal(err)
	}
	for want := 2; want >= 0; want-- {
		left, err := h.aiCreditAtZeroLimit(ctx, req)
		if err != nil || left != want {
			t.Fatalf("credit left = %d, %v; want %d", left, err, want)
		}
		if _, err := engine.MeteredAllowance(ctx, entitlementkit.MeterAIRequests, time.Now()).
			Spend(ctx, ownerID, 0, "learning_ai", fmt.Sprintf("reply-%d", want)); err != nil {
			t.Fatal(err)
		}
	}
}

// aiDailyGrantDayRef is the day-only ref claimed before the limit joined it.
func aiDailyGrantDayRef(now time.Time) string {
	return "day:" + now.UTC().Format("2006-01-02")
}
