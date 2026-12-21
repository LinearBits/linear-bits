//go:build integration && jobs_embedded && !no_jobs

package app

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/dbtest"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
	"github.com/jackc/pgx/v5/pgxpool"
)

// The real billing engine and seeded catalog cap how many jobs Free adds a day,
// return a place an add did not use, and lift the cap on Pro.
func TestJobsDailyLimitUsesTheBillingCatalog(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("TEST_DATABASE_URL unset")
	}
	ctx := context.Background()
	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil || !strings.Contains(strings.ToLower(cfg.ConnConfig.Database), "test") {
		t.Fatal("requires a disposable test database")
	}
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal("test database unavailable")
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	db := database.NewDB(pool)
	member := dbtest.EngagementProfile(t, ctx, pool, "free", false)
	profiles := newJobsProfileStoreAdapter(profile.NewRepository(db, nil))
	session := mcpConsentSession{}
	if session.member, err = profiles.ProfileByID(ctx, member); err != nil || session.member == nil {
		t.Fatalf("member: %v", err)
	}
	engine := entitlement.NewEngine(db)
	open := func(auth jobcontract.Authenticator) *http.ServeMux {
		t.Helper()
		runtime, err := jobcontract.Open(jobcontract.Deps{
			Pool: pool, Profiles: profiles, Auth: auth, Entitlements: newJobsEntitlementAdapter(engine),
		}, jobcontract.Config{})
		if err != nil {
			t.Fatal(err)
		}
		hub := newJobsBridge(runtime)
		hub.SetFeatureGate(featureflags.StaticGate{featureflags.Jobs: true, featureflags.JobsCustomers: true})
		mux := http.NewServeMux()
		hub.Register(mux)
		return mux
	}
	mux := open(session)
	call := func(method, path, token string, body map[string]any) (int, map[string]any) {
		t.Helper()
		raw, _ := json.Marshal(body)
		req := httptest.NewRequest(method, path, strings.NewReader(string(raw)))
		req.Header.Set("Content-Type", "application/json")
		if token != "" {
			req.Header.Set("Authorization", "Bearer "+token)
		}
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		out := map[string]any{}
		_ = json.Unmarshal(rec.Body.Bytes(), &out)
		return rec.Code, out
	}
	const manual, capture = "/api/jobs/applications/manual", "/api/extension/v1/applications/by-url"
	add := func(n int) (int, map[string]any) {
		return call(http.MethodPost, manual, "", map[string]any{
			"title": fmt.Sprintf("Engineer %d", n), "company": fmt.Sprintf("Company %d", n), "url": fmt.Sprintf("https://careers.example.com/jobs/%d", n),
		})
	}
	for n := 1; n <= 19; n++ {
		if code, body := add(n); code != http.StatusCreated {
			t.Fatalf("job %d: %d %v", n, code, body)
		}
	}
	// The posting is already tracked: nothing is added, so no place is used.
	for range 3 {
		if code, body := call(http.MethodPost, manual, "", map[string]any{
			"title": "Someone else", "company": "Elsewhere", "url": "https://careers.example.com/jobs/1", "separate": true,
		}); code != http.StatusConflict {
			t.Fatalf("tracked posting: %d %v", code, body)
		}
	}

	token := "ljx_daily-limit-" + member
	hash := sha256.Sum256([]byte(token))
	if _, err := pool.Exec(ctx, `
		insert into linear_job.jobtrace_extension_tokens (profile_id, name, token_hash, token_prefix, scopes, expires_at)
		values ($1::uuid, 'Daily limit', $2, 'ljx_daily', '{applications:read,applications:write}', now() + interval '1 hour')`,
		member, hex.EncodeToString(hash[:])); err != nil {
		t.Fatal(err)
	}
	captured := func(n int) (int, map[string]any) {
		return call(http.MethodPut, capture, token, map[string]any{
			"url": fmt.Sprintf("https://boards.example.net/jobs/%d", n), "title": fmt.Sprintf("Captured %d", n), "company": "Initech", "status": "saved",
		})
	}
	// The last place, taken and given back twice, is still one place.
	for n := range 2 {
		code, body := captured(n)
		if code != http.StatusOK {
			t.Fatalf("capture %d: %d %v", n, code, body)
		}
		if code, refused := add(90 + n); code != http.StatusPaymentRequired {
			t.Fatalf("add with the day full: %d %v", code, refused)
		}
		application, _ := body["application"].(map[string]any)
		if code, body := call(http.MethodPatch, fmt.Sprintf("/api/extension/v1/applications/%s", application["id"]), token, map[string]any{"undoCapture": true}); code != http.StatusOK {
			t.Fatalf("undo: %d %v", code, body)
		}
	}
	if code, body := add(20); code != http.StatusCreated {
		t.Fatalf("job 20: %d %v", code, body)
	}

	code, body := add(21)
	if code != http.StatusPaymentRequired || body["reason"] != "usage_limit_reached" || body["key"] != "tracked_jobs" ||
		body["limit"] != float64(20) || body["min_plan"] != "pro" || body["resets_at"] == nil {
		t.Fatalf("job 21: %d %v", code, body)
	}
	if message, _ := body["error"].(string); message != "You have added or applied to 20 jobs today, the most your plan allows. Upgrade to Pro to add more." {
		t.Fatalf("message = %q", message)
	}
	if code, body := captured(9); code != http.StatusPaymentRequired {
		t.Fatalf("capture past the limit: %d %v", code, body)
	}

	if _, err := pool.Exec(ctx, `update public.profiles set plan_id = 'pro', subscription_status = 'active', current_period_end = now() + interval '30 days' where id = $1::uuid`, member); err != nil {
		t.Fatal(err)
	}
	if session.member, err = profiles.ProfileByID(ctx, member); err != nil {
		t.Fatal(err)
	}
	mux = open(session)
	for n := 21; n <= 45; n++ {
		if code, body := add(n); code != http.StatusCreated {
			t.Fatalf("Pro job %d: %d %v", n, code, body)
		}
	}
}
