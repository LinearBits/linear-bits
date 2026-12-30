package learning

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// memoryRunQuotaMeter is the hermetic stand-in for the engine's Postgres meter:
// one balance per owner per UTC day, debits deduplicated by ref exactly as
// billing.meter_ledger does.
type memoryRunQuotaMeter struct {
	mu      sync.Mutex
	balance map[string]int
	spent   map[string]time.Time
	// fail makes every call error, standing in for a database outage.
	fail bool
}

func newMemoryRunQuotaMeter() *memoryRunQuotaMeter {
	return &memoryRunQuotaMeter{balance: map[string]int{}, spent: map[string]time.Time{}}
}

func (m *memoryRunQuotaMeter) key(ownerID string, now time.Time) string {
	return ownerID + "|" + runDailyGrantDayRef(now)
}

func (m *memoryRunQuotaMeter) claim(ownerID string, limit int, now time.Time) string {
	k := m.key(ownerID, now)
	if _, ok := m.balance[k]; !ok {
		m.balance[k] = limit
	}
	return k
}

func (m *memoryRunQuotaMeter) remaining(_ context.Context, ownerID string, limit int, now time.Time) (int, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.fail {
		return 0, fmt.Errorf("meter down")
	}
	return m.balance[m.claim(ownerID, limit, now)], nil
}

func (m *memoryRunQuotaMeter) spend(_ context.Context, ownerID string, limit int, now time.Time, ref string) (runQuotaSpend, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.fail {
		return runQuotaSpend{}, fmt.Errorf("meter down")
	}
	k := m.claim(ownerID, limit, now)
	chargeKey := ownerID + "|" + ref
	if chargedAt, replayed := m.spent[chargeKey]; replayed {
		return runQuotaSpend{Remaining: m.balance[k], Allowed: true, ChargedAt: chargedAt, Replayed: true}, nil
	}
	if m.balance[k] <= 0 {
		return runQuotaSpend{}, nil
	}
	m.balance[k]--
	m.spent[chargeKey] = now
	return runQuotaSpend{Remaining: m.balance[k], Allowed: true, ChargedAt: now}, nil
}

// quotaTestEngine is codeExecutionTestEngine plus the migration-279 allowance:
// Free holds `free` runs a day, Pro is unlimited.
func quotaTestEngine(free int) *entitlement.Engine {
	defs := tokenEntitlementDefs()
	defs[entitlementkit.FlagPersonalization] = entitlement.EntitlementDef{
		Key: entitlementkit.FlagPersonalization, Kind: "flag", Active: true,
	}
	defs[entitlementkit.FlagCodeExecution] = entitlement.EntitlementDef{
		Key: entitlementkit.FlagCodeExecution, Kind: "flag", Active: true,
	}
	defs[entitlementkit.MeterSandboxRuns] = entitlement.EntitlementDef{
		Key: entitlementkit.MeterSandboxRuns, Kind: "meter", Unit: "run", ResetPeriod: "day", Active: true,
	}
	rules := append(tokenGrantRules(),
		entitlement.GrantRule{
			SourceKind: entitlement.RuleSourcePlan, SourceID: "pro",
			EntitlementKey: entitlementkit.FlagPersonalization,
		},
		entitlement.GrantRule{
			SourceKind: entitlement.RuleSourcePlan, SourceID: "pro",
			EntitlementKey: entitlementkit.FlagCodeExecution,
		},
		entitlement.GrantRule{
			SourceKind: entitlement.RuleSourcePlan, SourceID: "free",
			EntitlementKey: entitlementkit.MeterSandboxRuns, Amount: &free,
		},
		entitlement.GrantRule{
			SourceKind: entitlement.RuleSourcePlan, SourceID: "pro",
			EntitlementKey: entitlementkit.MeterSandboxRuns,
		},
	)
	return entitlement.NewMemoryEngine(nil, rules, defs)
}
func quotaMux(t *testing.T, auth memoryRoomBookAuth, engine *entitlement.Engine, meter runQuotaMeter) http.Handler {
	t.Helper()
	h := NewHandler(nil, auth)
	h.applyEntitlementEngine(engine)
	h.runQuota = meter
	h.ConfigureRunnerSessionSecret("test-secret-0123456789")
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

func postQuotaRunToken(mux http.Handler, action, nonce string) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/learning/run-token",
		strings.NewReader(`{"action":"`+action+`","nonce":"`+nonce+`"}`)))
	return rec
}

func getRunQuota(mux http.Handler) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/learning/run-quota", nil))
	return rec
}

func decodeBody(t *testing.T, rec *httptest.ResponseRecorder) map[string]any {
	t.Helper()
	var body map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode %q: %v", rec.Body.String(), err)
	}
	return body
}

func quotaOf(t *testing.T, body map[string]any) map[string]any {
	t.Helper()
	quota, ok := body["quota"].(map[string]any)
	if !ok {
		t.Fatalf("no quota in %v", body)
	}
	return quota
}

// A Free member's Run spends one of the day's allowance and gets a token; the
// response says how many are left so the client paints it at once.
func TestFreeRunSpendsOneDailyRunAndMints(t *testing.T) {
	mux := quotaMux(t, freeAuth(), quotaTestEngine(3), newMemoryRunQuotaMeter())

	rec := postQuotaRunToken(mux, "run", "a1b2c3d4e5f60718")
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	body := decodeBody(t, rec)
	if _, ok := body["token"].(string); !ok {
		t.Fatalf("no token in %v", body)
	}
	quota := quotaOf(t, body)
	if quota["limit"] != float64(3) || quota["remaining"] != float64(2) || quota["unlimited"] != false {
		t.Fatalf("quota = %v, want 2 of 3 left", quota)
	}
	if _, ok := quota["resets_at"].(string); !ok {
		t.Fatalf("quota carries no reset time: %v", quota)
	}
}

func TestProProblemRunTokenRefusesFreeBeforeSpendingAllowance(t *testing.T) {
	const problemID = "imp-24-number-of-islands"
	meter := newMemoryRunQuotaMeter()
	freeHandler := NewHandler(nil, freeAuth())
	freeHandler.applyEntitlementEngine(quotaTestEngine(3))
	freeHandler.runQuota = meter
	freeHandler.problemGate = &recordingGate{locked: map[string]bool{problemID: true}}
	freeHandler.ConfigureRunnerSessionSecret("test-secret-0123456789")
	freeMux := http.NewServeMux()
	freeHandler.Register(freeMux)

	rec := httptest.NewRecorder()
	freeMux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/learning/run-token",
		strings.NewReader(`{"action":"run","nonce":"a1b2c3d4e5f60718","problem_id":"`+problemID+`"}`)))
	if rec.Code != http.StatusPaymentRequired {
		t.Fatalf("Free Pro-problem run status=%d body=%s, want 402", rec.Code, rec.Body.String())
	}
	denial := decodeBody(t, rec)
	if denial["reason"] != "pro_required" || denial["feature"] != entitlementkit.FlagPremiumContent || denial["token"] != nil {
		t.Fatalf("Free Pro-problem denial = %v", denial)
	}
	quota := decodeBody(t, getRunQuota(freeMux))
	if quota["remaining"] != float64(3) {
		t.Fatalf("locked Pro problem spent Free allowance: %v", quota)
	}

	proHandler := NewHandler(nil, proAuth())
	proHandler.applyEntitlementEngine(quotaTestEngine(3))
	proHandler.problemGate = &recordingGate{locked: map[string]bool{problemID: false}}
	proHandler.ConfigureRunnerSessionSecret("test-secret-0123456789")
	proMux := http.NewServeMux()
	proHandler.Register(proMux)
	pro := httptest.NewRecorder()
	proMux.ServeHTTP(pro, httptest.NewRequest(http.MethodPost, "/api/learning/run-token",
		strings.NewReader(`{"action":"run","nonce":"a1b2c3d4e5f60718","problem_id":"`+problemID+`"}`)))
	if pro.Code != http.StatusOK || decodeBody(t, pro)["token"] == nil {
		t.Fatalf("Pro problem run status=%d body=%s, want token", pro.Code, pro.Body.String())
	}
}

// A Free account with no debug grant still receives the Pro prompt.
func TestFreeDebugTraceWithoutGrantStaysProOnly(t *testing.T) {
	meter := newMemoryRunQuotaMeter()
	mux := quotaMux(t, freeAuth(), quotaTestEngine(3), meter)

	rec := postQuotaRunToken(mux, "debug", "a1b2c3d4e5f60718")
	if rec.Code != http.StatusPaymentRequired ||
		!strings.Contains(rec.Body.String(), `"reason":"pro_required"`) ||
		strings.Contains(rec.Body.String(), `"token":`) {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(meter.spent) != 0 {
		t.Fatalf("a refused debug trace spent from the run allowance: %v", meter.spent)
	}
}

// The day's last run is followed by a 402 that names the allowance and when
// it refills, and nothing was minted for it.
func TestFreeRunQuotaExhaustedAnswers402WithReset(t *testing.T) {
	mux := quotaMux(t, freeAuth(), quotaTestEngine(2), newMemoryRunQuotaMeter())

	for i, nonce := range []string{"aaaaaaaaaaaaaaaa", "bbbbbbbbbbbbbbbb"} {
		if rec := postQuotaRunToken(mux, "run", nonce); rec.Code != http.StatusOK {
			t.Fatalf("run %d status=%d body=%s", i+1, rec.Code, rec.Body.String())
		}
	}
	rec := postQuotaRunToken(mux, "run", "cccccccccccccccc")
	if rec.Code != http.StatusPaymentRequired {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	body := decodeBody(t, rec)
	if body["reason"] != "usage_limit_reached" || body["key"] != "sandbox_runs" || body["min_plan"] != "pro" ||
		body["limit"] != float64(2) || body["remaining"] != float64(0) {
		t.Fatalf("body = %v", body)
	}
	resetsAt, err := time.Parse(time.RFC3339Nano, body["resets_at"].(string))
	if err != nil {
		t.Fatalf("resets_at %v: %v", body["resets_at"], err)
	}
	if resetsAt.Hour() != 0 || resetsAt.Minute() != 0 || !resetsAt.After(time.Now()) {
		t.Fatalf("resets_at = %s, want the next UTC midnight", resetsAt)
	}
	if _, ok := body["token"]; ok {
		t.Fatalf("a refused run was minted: %v", body)
	}
}

// A retry of a run that never reached the sandbox presents the same nonce and
// is free; only a fresh nonce pays again.
func TestSameNonceRetryDoesNotSpendTwice(t *testing.T) {
	mux := quotaMux(t, freeAuth(), quotaTestEngine(5), newMemoryRunQuotaMeter())

	first := decodeBody(t, postQuotaRunToken(mux, "run", "a1b2c3d4e5f60718"))
	retry := decodeBody(t, postQuotaRunToken(mux, "run", "a1b2c3d4e5f60718"))
	fresh := decodeBody(t, postQuotaRunToken(mux, "run", "ffffffffffffffff"))
	if quotaOf(t, first)["remaining"] != float64(4) || quotaOf(t, retry)["remaining"] != float64(4) {
		t.Fatalf("retry spent again: first=%v retry=%v", first, retry)
	}
	if quotaOf(t, fresh)["remaining"] != float64(3) {
		t.Fatalf("fresh nonce did not spend: %v", fresh)
	}
	if first["expires_at"] != retry["expires_at"] || first["token"] != retry["token"] || retry["replayed"] != true {
		t.Fatalf("retry must return the original single-use token: first=%v retry=%v", first, retry)
	}
}

func TestFreeRunNonceCannotMintAfterOriginalTokenExpires(t *testing.T) {
	meter := newMemoryRunQuotaMeter()
	mux := quotaMux(t, freeAuth(), quotaTestEngine(5), meter)
	nonce := "a1b2c3d4e5f60718"
	first := postQuotaRunToken(mux, "run", nonce)
	if first.Code != http.StatusOK {
		t.Fatalf("first run: %d %s", first.Code, first.Body.String())
	}
	meter.mu.Lock()
	for key := range meter.spent {
		meter.spent[key] = time.Now().UTC().Add(-runTokenTTL - time.Second)
	}
	meter.mu.Unlock()
	retry := postQuotaRunToken(mux, "run", nonce)
	if retry.Code != http.StatusConflict || !strings.Contains(retry.Body.String(), `"reason":"run_token_expired"`) {
		t.Fatalf("expired retry minted a token: %d %s", retry.Code, retry.Body.String())
	}
}

// Pro never touches the allowance: unlimited runs, traces, and no quota block.
func TestProRunsAreUnlimitedAndUnmetered(t *testing.T) {
	meter := newMemoryRunQuotaMeter()
	mux := quotaMux(t, proAuth(), quotaTestEngine(1), meter)
	for _, action := range []string{"run", "debug"} {
		rec := postQuotaRunToken(mux, action, "a1b2c3d4e5f60718")
		body := decodeBody(t, rec)
		if rec.Code != http.StatusOK || body["unlimited"] != true {
			t.Fatalf("%s status=%d body=%s", action, rec.Code, rec.Body.String())
		}
		if _, ok := body["quota"]; ok {
			t.Fatalf("%s carried a quota block for an unlimited plan: %v", action, body)
		}
	}
	if len(meter.balance) != 0 {
		t.Fatalf("pro claimed a daily allowance: %v", meter.balance)
	}
}

// A catalog with no sandbox_runs rule (a rolling deploy ahead of migration
// 279) is not an allowance of zero: the pre-279 Pro prompt stands.
func TestFreeRunWithoutAnAllowanceRuleStaysProRequired(t *testing.T) {
	mux := quotaMux(t, freeAuth(), codeExecutionTestEngine(true), newMemoryRunQuotaMeter())
	rec := postQuotaRunToken(mux, "run", "a1b2c3d4e5f60718")
	if rec.Code != http.StatusPaymentRequired ||
		!strings.Contains(rec.Body.String(), `"reason":"pro_required"`) {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	quota := getRunQuota(mux)
	if quota.Code != http.StatusPaymentRequired {
		t.Fatalf("quota status=%d body=%s", quota.Code, quota.Body.String())
	}
}

// A meter outage must neither mint a free run nor wall the learner: 503.
func TestFreeRunMeterOutageAnswers503(t *testing.T) {
	meter := newMemoryRunQuotaMeter()
	meter.fail = true
	mux := quotaMux(t, freeAuth(), quotaTestEngine(3), meter)
	rec := postQuotaRunToken(mux, "run", "a1b2c3d4e5f60718")
	if rec.Code != http.StatusServiceUnavailable || strings.Contains(rec.Body.String(), `"token":`) {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

// GET /api/learning/run-quota paints the Run button before the first click
// and never spends.
func TestRunQuotaEndpointReportsRemainingWithoutSpending(t *testing.T) {
	meter := newMemoryRunQuotaMeter()
	mux := quotaMux(t, freeAuth(), quotaTestEngine(3), meter)

	guest := getRunQuota(quotaMux(t, guestAuth(), quotaTestEngine(3), newMemoryRunQuotaMeter()))
	if guest.Code != http.StatusUnauthorized ||
		!strings.Contains(guest.Body.String(), `"reason":"sign_in_required"`) {
		t.Fatalf("guest status=%d body=%s", guest.Code, guest.Body.String())
	}

	before := decodeBody(t, getRunQuota(mux))
	if before["unlimited"] != false || before["limit"] != float64(3) ||
		before["remaining"] != float64(3) || before["debug_allowed"] != false {
		t.Fatalf("before = %v", before)
	}
	postQuotaRunToken(mux, "run", "a1b2c3d4e5f60718")
	after := decodeBody(t, getRunQuota(mux))
	if after["remaining"] != float64(2) {
		t.Fatalf("after one run = %v", after)
	}
	if len(meter.spent) != 1 {
		t.Fatalf("the quota read spent from the allowance: %v", meter.spent)
	}

	pro := decodeBody(t, getRunQuota(quotaMux(t, proAuth(), quotaTestEngine(3), newMemoryRunQuotaMeter())))
	if pro["unlimited"] != true || pro["debug_allowed"] != true {
		t.Fatalf("pro = %v", pro)
	}
}

func TestRunQuotaRejectsAChangedCookieAccount(t *testing.T) {
	for _, active := range []bool{true, false} {
		engine := codeExecutionTestEngine(false)
		if active {
			engine = quotaTestEngine(3)
		}
		mux := quotaMux(t, freeAuth(), engine, newMemoryRunQuotaMeter())
		read := func(expectedID string) *httptest.ResponseRecorder {
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet,
				"/api/learning/run-quota?expected_profile_id="+expectedID, nil))
			return rec
		}
		if rec := read("another-account"); rec.Code != http.StatusPreconditionFailed {
			t.Fatalf("active=%t mismatch status=%d body=%s, want 412", active, rec.Code, rec.Body.String())
		}
		if rec := read(freeAuth().profile.ID); rec.Code != http.StatusOK {
			t.Fatalf("active=%t own quota status=%d body=%s", active, rec.Code, rec.Body.String())
		}
	}
}

// Deactivating code_execution reopens runs for everyone, quota included.
func TestRunQuotaEndpointIsUnlimitedWhenRunsAreNotGated(t *testing.T) {
	rec := getRunQuota(quotaMux(t, guestAuth(), codeExecutionTestEngine(false), newMemoryRunQuotaMeter()))
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"unlimited":true`) {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

// The engine meter against a real Postgres: the day's allowance is claimed
// once, a same-day upgrade adds the raise, a spent-out day refuses, and the
// next UTC day starts fresh. Mirrors TestAIDailyAllowanceOnlyRaisesWithinADayPostgres.
func TestRunDailyAllowanceClaimsOncePerDayPostgres(t *testing.T) {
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
insert into identity.users (display_name, is_anonymous)
values ('run daily allowance test', false)
returning id::text`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	defer func() {
		_, _ = pool.Exec(context.Background(), `delete from identity.users where id = $1`, ownerID)
	}()

	meter := engineRunQuotaMeter{e: TestEngine(database.NewDB(pool))}
	day := time.Date(2026, 10, 15, 9, 0, 0, 0, time.UTC)

	if got, err := meter.remaining(ctx, ownerID, 2, day); err != nil || got != 2 {
		t.Fatalf("first read: got=%d err=%v", got, err)
	}
	var firstCharge time.Time
	for i, ref := range []string{"run:a", "run:b"} {
		if spend, err := meter.spend(ctx, ownerID, 2, day, ref); err != nil || !spend.Allowed || spend.ChargedAt.IsZero() || spend.Replayed {
			t.Fatalf("spend %d: receipt=%+v err=%v", i+1, spend, err)
		} else if i == 0 {
			firstCharge = spend.ChargedAt
		}
	}
	if spend, err := meter.spend(ctx, ownerID, 2, day, "run:c"); err != nil || spend.Allowed {
		t.Fatalf("third spend should refuse: receipt=%+v err=%v", spend, err)
	}
	if spend, err := meter.spend(ctx, ownerID, 2, day, "run:a"); err != nil || !spend.Allowed || !spend.Replayed || spend.Remaining != 0 || !spend.ChargedAt.Equal(firstCharge) {
		t.Fatalf("replay of a paid ref should be free: receipt=%+v err=%v", spend, err)
	}
	// A same-day raise adds the difference, once: the two runs spent stay spent.
	if got, err := meter.remaining(ctx, ownerID, 5, day.Add(time.Hour)); err != nil || got != 3 {
		t.Fatalf("after raise to 5: got=%d err=%v", got, err)
	}
	// A same-day downgrade takes back what is left of the larger allowance.
	if got, err := meter.remaining(ctx, ownerID, 4, day.Add(2*time.Hour)); err != nil || got != 2 {
		t.Fatalf("after downgrade to 4: got=%d err=%v", got, err)
	}
	if spend, err := meter.spend(ctx, ownerID, 4, day.Add(3*time.Hour), "run:d"); err != nil || !spend.Allowed {
		t.Fatalf("spend after raise: receipt=%+v err=%v", spend, err)
	}
	// The next UTC day claims the limit, not what is left of the raised one.
	if got, err := meter.remaining(ctx, ownerID, 2, day.Add(24*time.Hour)); err != nil || got != 2 {
		t.Fatalf("next day with a leftover: got=%d err=%v", got, err)
	}
	for _, ref := range []string{"run:e", "run:f"} {
		if spend, err := meter.spend(ctx, ownerID, 2, day.Add(24*time.Hour), ref); err != nil || !spend.Allowed {
			t.Fatalf("drain %s: receipt=%+v err=%v", ref, spend, err)
		}
	}
	if got, err := meter.remaining(ctx, ownerID, 2, day.Add(48*time.Hour)); err != nil || got != 2 {
		t.Fatalf("day after a drained day: got=%d err=%v", got, err)
	}
}

func TestProZeroDebugAllowanceWithUnmeteredRuns(t *testing.T) {
	defs := tokenEntitlementDefs()
	defs[entitlementkit.FlagPersonalization] = entitlement.EntitlementDef{
		Key: entitlementkit.FlagPersonalization, Kind: "flag", Active: true,
	}
	defs[entitlementkit.FlagCodeExecution] = entitlement.EntitlementDef{
		Key: entitlementkit.FlagCodeExecution, Kind: "flag", Active: true,
	}
	defs[entitlementkit.MeterDebugTraces] = entitlement.EntitlementDef{
		Key: entitlementkit.MeterDebugTraces, Kind: "meter", ResetPeriod: "day", Active: true,
	}
	zero := 0
	rules := append(tokenGrantRules(),
		entitlement.GrantRule{
			SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagCodeExecution,
		},
		entitlement.GrantRule{
			SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.MeterDebugTraces, Amount: &zero,
		},
	)
	engine := entitlement.NewMemoryEngine(nil, rules, defs)
	mux := quotaMux(t, proAuth(), engine, newMemoryRunQuotaMeter())

	rec := postQuotaRunToken(mux, "debug", "1111111111111111")
	body := decodeBody(t, rec)
	if rec.Code != http.StatusPaymentRequired || body["reason"] != entitlementkit.ReasonUsageLimitReached ||
		body["key"] != entitlementkit.MeterDebugTraces || body["limit"] != float64(0) || body["token"] != nil {
		t.Errorf("Pro debug with a configured zero allowance: status=%d reason=%v limit=%v", rec.Code, body["reason"], body["limit"])
	}

	rec = getRunQuota(mux)
	body = decodeBody(t, rec)
	if rec.Code != http.StatusOK || body["unlimited"] != true || body["debug_allowed"] != false {
		t.Fatalf("Pro quota with unmetered runs and disabled debug: status=%d body=%v", rec.Code, body)
	}
}

func TestHostedRunAndDebugAllowancesByPlanPostgres(t *testing.T) {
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
	engine := TestEngine(database.NewDB(pool))
	makeMux := func(auth memoryRoomBookAuth) http.Handler {
		t.Helper()
		var ownerID string
		if err := pool.QueryRow(ctx, `
insert into identity.users (display_name, is_anonymous)
values ('hosted runner allowance test', false)
returning id::text`).Scan(&ownerID); err != nil {
			t.Fatal(err)
		}
		if _, err := pool.Exec(ctx, `
insert into billing.accounts (user_id, plan_id, subscription_status)
values ($1::uuid, $2, $3)`, ownerID, auth.profile.PlanID, auth.profile.SubscriptionStatus); err != nil {
			t.Fatal(err)
		}
		auth.profile.ID = ownerID
		t.Cleanup(func() {
			_, _ = pool.Exec(context.Background(), `delete from billing.accounts where user_id = $1::uuid`, ownerID)
			_, _ = pool.Exec(context.Background(), `delete from identity.users where id = $1`, ownerID)
		})
		return quotaMux(t, auth, engine, engineRunQuotaMeter{e: engine})
	}

	const debugNonce = "1111111111111111"
	freeMux := makeMux(freeAuth())
	// Free gets a 3-run daily taste of hosted runs (migration
	// 20261122021735_free_hosted_run_taste) and no hosted debug traces.
	freeQuota := decodeBody(t, getRunQuota(freeMux))
	if freeQuota["debug_allowed"] != false || freeQuota["limit"] != float64(3) || freeQuota["remaining"] != float64(3) {
		t.Fatalf("initial Free quota = %v", freeQuota)
	}
	freeDebug := postQuotaRunToken(freeMux, "debug", debugNonce)
	if body := decodeBody(t, freeDebug); freeDebug.Code != http.StatusPaymentRequired || body["reason"] != "pro_required" || body["token"] != nil {
		t.Fatalf("Free debug status=%d reason=%v", freeDebug.Code, body["reason"])
	}
	for i, nonce := range []string{"3333333333333331", "3333333333333332", "3333333333333333"} {
		rec := postQuotaRunToken(freeMux, "run", nonce)
		body := decodeBody(t, rec)
		if rec.Code != http.StatusOK || body["token"] == nil || quotaOf(t, body)["remaining"] != float64(2-i) {
			t.Fatalf("Free run %d status=%d body=%v", i+1, rec.Code, body)
		}
	}
	spent := postQuotaRunToken(freeMux, "run", "3333333333333334")
	if body := decodeBody(t, spent); spent.Code != http.StatusPaymentRequired || body["reason"] != entitlementkit.ReasonUsageLimitReached ||
		body["limit"] != float64(3) || body["token"] != nil {
		t.Fatalf("Free fourth run status=%d body=%v", spent.Code, body)
	}

	pro := proAuth()
	proMux := makeMux(pro)
	proQuota := decodeBody(t, getRunQuota(proMux))
	if proQuota["debug_allowed"] != true || proQuota["limit"] != float64(100) || proQuota["remaining"] != float64(100) {
		t.Fatalf("initial Pro quota = %v", proQuota)
	}
	first := postQuotaRunToken(proMux, "debug", debugNonce)
	firstBody := decodeBody(t, first)
	if first.Code != http.StatusOK || firstBody["token"] == nil {
		t.Fatalf("Pro debug status=%d reason=%v", first.Code, firstBody["reason"])
	}
	retry := postQuotaRunToken(proMux, "debug", debugNonce)
	retryBody := decodeBody(t, retry)
	if retry.Code != http.StatusOK || retryBody["replayed"] != true || retryBody["token"] != firstBody["token"] {
		t.Fatalf("Pro debug retry status=%d replayed=%v", retry.Code, retryBody["replayed"])
	}
	debug, known, err := engine.AllowanceFor(ctx, tokenResolveOptions(pro.profile), entitlementkit.MeterDebugTraces, time.Now())
	if err != nil || !known || debug.Limit != 200 || debug.Remaining != 199 {
		t.Fatalf("Pro debug allowance after retry = %+v, known=%v, err=%v", debug, known, err)
	}
	if after := decodeBody(t, getRunQuota(proMux)); after["remaining"] != float64(100) {
		t.Fatalf("Pro debug spent sandbox runs: %v", after)
	}
	run := postQuotaRunToken(proMux, "run", "2222222222222222")
	if run.Code != http.StatusOK || quotaOf(t, decodeBody(t, run))["remaining"] != float64(99) {
		t.Fatalf("Pro run did not spend exactly one sandbox action: status=%d", run.Code)
	}
}

func TestTieredRunQuotaProAndFree(t *testing.T) {
	freeRuns := 5
	proRuns := 500
	meter := newMemoryRunQuotaMeter()
	engine := tieredQuotaTestEngine(freeRuns, proRuns)

	// Free account: reports limit 5, remaining 5, debug allowed
	freeMux := quotaMux(t, freeAuth(), engine, meter)
	freeBody := decodeBody(t, getRunQuota(freeMux))
	if freeBody["unlimited"] != false || freeBody["limit"] != float64(5) || freeBody["remaining"] != float64(5) {
		t.Fatalf("free initial quota = %v", freeBody)
	}
	if freeBody["debug_allowed"] != true {
		t.Fatalf("free initial debug_allowed should be true (3 taster traces)")
	}

	// Pro account: reports limit 500, remaining 500
	proMeter := newMemoryRunQuotaMeter()
	proMux := quotaMux(t, proAuth(), engine, proMeter)
	proBody := decodeBody(t, getRunQuota(proMux))
	if proBody["unlimited"] != false || proBody["limit"] != float64(500) || proBody["remaining"] != float64(500) {
		t.Fatalf("pro initial quota = %v", proBody)
	}
	if proBody["debug_allowed"] != true {
		t.Fatalf("pro debug_allowed should be true")
	}

	// Spending from Pro quota
	rec := postQuotaRunToken(proMux, "run", "1111222233334444")
	if rec.Code != http.StatusOK {
		t.Fatalf("pro run failed: code=%d body=%s", rec.Code, rec.Body.String())
	}
	proAfter := decodeBody(t, getRunQuota(proMux))
	if proAfter["remaining"] != float64(499) {
		t.Fatalf("pro after 1 run: %v", proAfter)
	}
}

func tieredQuotaTestEngine(freeRuns, proRuns int) *entitlement.Engine {
	defs := tokenEntitlementDefs()
	defs[entitlementkit.FlagPersonalization] = entitlement.EntitlementDef{
		Key: entitlementkit.FlagPersonalization, Kind: "flag", Active: true,
	}
	defs[entitlementkit.FlagCodeExecution] = entitlement.EntitlementDef{
		Key: entitlementkit.FlagCodeExecution, Kind: "flag", Active: true,
	}
	defs[entitlementkit.MeterSandboxRuns] = entitlement.EntitlementDef{
		Key: entitlementkit.MeterSandboxRuns, Kind: "meter", Unit: "run", ResetPeriod: "day", Active: true,
	}
	defs[entitlementkit.MeterDebugTraces] = entitlement.EntitlementDef{
		Key: entitlementkit.MeterDebugTraces, Kind: "meter", Unit: "trace", ResetPeriod: "day", Active: true,
	}
	freeDebug := 3
	proDebug := 200
	rules := append(tokenGrantRules(),
		entitlement.GrantRule{
			SourceKind: entitlement.RuleSourcePlan, SourceID: "pro",
			EntitlementKey: entitlementkit.FlagPersonalization,
		},
		entitlement.GrantRule{
			SourceKind: entitlement.RuleSourcePlan, SourceID: "pro",
			EntitlementKey: entitlementkit.FlagCodeExecution,
		},
		entitlement.GrantRule{
			SourceKind: entitlement.RuleSourcePlan, SourceID: "free",
			EntitlementKey: entitlementkit.MeterSandboxRuns, Amount: &freeRuns,
		},
		entitlement.GrantRule{
			SourceKind: entitlement.RuleSourcePlan, SourceID: "pro",
			EntitlementKey: entitlementkit.MeterSandboxRuns, Amount: &proRuns,
		},
		entitlement.GrantRule{
			SourceKind: entitlement.RuleSourcePlan, SourceID: "free",
			EntitlementKey: entitlementkit.MeterDebugTraces, Amount: &freeDebug,
		},
		entitlement.GrantRule{
			SourceKind: entitlement.RuleSourcePlan, SourceID: "pro",
			EntitlementKey: entitlementkit.MeterDebugTraces, Amount: &proDebug,
		},
	)
	return entitlement.NewMemoryEngine(nil, rules, defs)
}

// runDailyGrantDayRef is the day-period claim prefix, the same ref
// entitlement.AllowancePeriodRef builds for "day".
func runDailyGrantDayRef(now time.Time) string {
	return "day:" + now.UTC().Format("2006-01-02")
}
