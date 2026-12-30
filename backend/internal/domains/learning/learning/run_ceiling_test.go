//go:build integration

package learning

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func postCeilingRunToken(t *testing.T, h *Handler, auth memoryRoomBookAuth, nonce string) *httptest.ResponseRecorder {
	t.Helper()
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/learning/run-token",
		strings.NewReader(`{"action":"run","nonce":"`+nonce+`"}`)))
	return rec
}

func ceilingHandler(auth memoryRoomBookAuth, store RunMintStore, perUser, global int) *Handler {
	h := NewHandler(nil, auth)
	h.applyEntitlementEngine(codeExecutionTestEngine(true))
	h.ConfigureRunnerSessionSecret("test-secret-0123456789")
	h.ConfigureRunCeiling(store, perUser, global)
	return h
}

func TestRunCeilingPerUserAnswers429WithReset(t *testing.T) {
	store := NewMemoryRunMintStore()
	h := ceilingHandler(proAuth(), store, 2, 0)
	for i, nonce := range []string{"a1b2c3d4e5f60711", "a1b2c3d4e5f60712"} {
		if rec := postCeilingRunToken(t, h, proAuth(), nonce); rec.Code != http.StatusOK {
			t.Fatalf("run %d status=%d body=%s", i+1, rec.Code, rec.Body.String())
		}
	}
	rec := postCeilingRunToken(t, h, proAuth(), "a1b2c3d4e5f60713")
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("third run status=%d body=%s", rec.Code, rec.Body.String())
	}
	body := rec.Body.String()
	for _, want := range []string{`"reason":"run_ceiling"`, `"scope":"user"`, `"resets_at"`} {
		if !strings.Contains(body, want) {
			t.Fatalf("body %s lacks %s", body, want)
		}
	}
	if strings.Contains(body, `"token"`) {
		t.Fatal("a refused run must not carry a token")
	}
	if rec.Header().Get("Retry-After") == "" {
		t.Fatal("429 must carry Retry-After")
	}
}

func TestRunTokenAccountMismatchDoesNotSpendTheRunCeiling(t *testing.T) {
	store := NewMemoryRunMintStore()
	h := ceilingHandler(proAuth(), store, 1, 0)
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/learning/run-token",
		strings.NewReader(`{"action":"run","nonce":"a1b2c3d4e5f60711","expected_profile_id":"another-account"}`)))
	if rec.Code != http.StatusPreconditionFailed {
		t.Fatalf("mismatched account status=%d body=%s, want 412", rec.Code, rec.Body.String())
	}
	if strings.Contains(rec.Body.String(), `"token"`) {
		t.Fatal("a mismatch must not mint a runner token")
	}
	if valid := postCeilingRunToken(t, h, proAuth(), "a1b2c3d4e5f60712"); valid.Code != http.StatusOK {
		t.Fatalf("valid run after mismatch status=%d body=%s", valid.Code, valid.Body.String())
	}
}

func TestRunCeilingGlobalIsSharedAcrossAccounts(t *testing.T) {
	store := NewMemoryRunMintStore()
	h := ceilingHandler(proAuth(), store, 0, 2)
	if rec := postCeilingRunToken(t, h, proAuth(), "a1b2c3d4e5f60711"); rec.Code != http.StatusOK {
		t.Fatalf("pro run status=%d", rec.Code)
	}
	// A second account shares the same day line. Its attempt is admitted by
	// the ceiling and then refused by the plan gate (402): nothing executes,
	// so the slot it held goes back to the line.
	h2 := ceilingHandler(freeAuth(), store, 0, 2)
	if rec := postCeilingRunToken(t, h2, freeAuth(), "a1b2c3d4e5f60712"); rec.Code != http.StatusPaymentRequired {
		t.Fatalf("free run status=%d body=%s", rec.Code, rec.Body.String())
	}
	if rec := postCeilingRunToken(t, h, proAuth(), "a1b2c3d4e5f60713"); rec.Code != http.StatusOK {
		t.Fatalf("a refused attempt kept its slot: status=%d body=%s", rec.Code, rec.Body.String())
	}
	rec := postCeilingRunToken(t, h, proAuth(), "a1b2c3d4e5f60714")
	if rec.Code != http.StatusTooManyRequests || !strings.Contains(rec.Body.String(), `"scope":"global"`) {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

// Hammering Run past the plan's 402 must not spend the ceiling: a Free
// account at the per-user line would otherwise lock itself out of the runs a
// later upgrade buys, and a handful of them could drain the global line.
func TestRunCeilingRefusedAttemptsLeaveTheLineUntouched(t *testing.T) {
	store := NewMemoryRunMintStore()
	h := ceilingHandler(freeAuth(), store, 1, 1)
	for _, nonce := range []string{"a1b2c3d4e5f60711", "a1b2c3d4e5f60712", "a1b2c3d4e5f60713"} {
		if rec := postCeilingRunToken(t, h, freeAuth(), nonce); rec.Code != http.StatusPaymentRequired {
			t.Fatalf("free run status=%d body=%s", rec.Code, rec.Body.String())
		}
	}
	verdict, err := store.RecordRunMint(context.Background(), "probe", time.Now().UTC(), 0, 1)
	if err != nil || !verdict.Allowed || verdict.GlobalCount != 0 {
		t.Fatalf("refused attempts left %+v (err %v) on the line", verdict, err)
	}
}

func TestRunCeilingIgnoresGuestsAndFailsOpenWithoutAStore(t *testing.T) {
	h := ceilingHandler(guestAuth(), NewMemoryRunMintStore(), 1, 1)
	rec := postCeilingRunToken(t, h, guestAuth(), "a1b2c3d4e5f60711")
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("guest status=%d body=%s", rec.Code, rec.Body.String())
	}
	unarmed := ceilingHandler(proAuth(), nil, 1, 1)
	for _, nonce := range []string{"a1b2c3d4e5f60711", "a1b2c3d4e5f60712", "a1b2c3d4e5f60713"} {
		if rec := postCeilingRunToken(t, unarmed, proAuth(), nonce); rec.Code != http.StatusOK {
			t.Fatalf("unarmed ceiling refused: %d", rec.Code)
		}
	}
}

type unavailableRunMintStore struct {
	RunMintStore
}

func (unavailableRunMintStore) RecordRunMint(context.Context, string, time.Time, int, int) (RunMintVerdict, error) {
	return RunMintVerdict{}, errors.New("accounting unavailable")
}

func TestRunCeilingAccountingFailureDoesNotMint(t *testing.T) {
	for _, action := range []string{"run", "debug"} {
		t.Run(action, func(t *testing.T) {
			h := ceilingHandler(proAuth(), unavailableRunMintStore{}, 500, 5000)
			mux := http.NewServeMux()
			h.Register(mux)
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/learning/run-token",
				strings.NewReader(`{"action":"`+action+`","nonce":"a1b2c3d4e5f60711"}`)))
			if rec.Code != http.StatusServiceUnavailable {
				t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
			}
			if strings.Contains(rec.Body.String(), `"token"`) || rec.Header().Get("Retry-After") == "" {
				t.Fatalf("accounting outage must return a retryable refusal without a token: %s", rec.Body.String())
			}
		})
	}
}

func TestMemoryRunMintStoreRollsOverAtUTCMidnight(t *testing.T) {
	store := NewMemoryRunMintStore()
	day := time.Date(2026, 10, 15, 23, 59, 0, 0, time.UTC)
	ctx := context.Background()
	if v, _ := store.RecordRunMint(ctx, "p", day, 1, 0); !v.Allowed {
		t.Fatal("first mint refused")
	}
	if v, _ := store.RecordRunMint(ctx, "p", day, 1, 0); v.Allowed || v.Scope != "user" || v.UserCount != 1 {
		t.Fatalf("second mint %+v", v)
	}
	if v, _ := store.RecordRunMint(ctx, "p", day.Add(2*time.Minute), 1, 0); !v.Allowed {
		t.Fatal("next UTC day must start fresh")
	}
}

func TestRunCeilingLimitsAreAtomicPostgres(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	config, err := pgxpool.ParseConfig(url)
	if err != nil {
		t.Fatal(err)
	}
	config.MaxConns = 8
	if config.ConnConfig.RuntimeParams == nil {
		config.ConnConfig.RuntimeParams = map[string]string{}
	}
	config.ConnConfig.RuntimeParams["application_name"] = "run_ceiling_atomic_test"
	pool, err := pgxpool.NewWithConfig(ctx, config)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	const accounts = 8
	ids := make([]string, accounts)
	for i := range ids {
		if err := pool.QueryRow(ctx, `
insert into identity.users (display_name, is_anonymous)
values ('run ceiling concurrency test', false)
returning id::text`).Scan(&ids[i]); err != nil {
			t.Fatal(err)
		}
		defer func(id string) {
			_ = eraseLearningTestAccount(context.Background(), pool, id)
		}(ids[i])
	}
	store := NewRunMintStore(database.NewDB(pool))
	day := time.Date(2199, 1, 1, 0, 0, 0, 0, time.UTC)
	secondDay := day.AddDate(0, 0, 1)
	cleanDays := func() {
		_, _ = pool.Exec(context.Background(), `delete from learn.run_token_mint_days where day in ($1, $2)`, day, secondDay)
		_, _ = pool.Exec(context.Background(), `delete from learn.run_token_mints where day in ($1, $2)`, day, secondDay)
	}
	cleanDays()
	t.Cleanup(cleanDays)
	start := make(chan struct{})
	results := make(chan RunMintVerdict, accounts)
	errors := make(chan error, accounts)
	var group sync.WaitGroup
	for _, id := range ids {
		group.Add(1)
		go func(id string) {
			defer group.Done()
			<-start
			verdict, err := store.RecordRunMint(ctx, id, day, 0, 1)
			results <- verdict
			errors <- err
		}(id)
	}
	close(start)
	group.Wait()
	close(results)
	close(errors)
	allowed := 0
	for err := range errors {
		if err != nil {
			t.Fatal(err)
		}
	}
	for verdict := range results {
		if verdict.Allowed {
			allowed++
		}
	}
	if allowed != 1 {
		t.Fatalf("global limit 1 admitted %d concurrent accounts", allowed)
	}

	// Hold the account's row while two requests read the same pre-update count.
	// The second request must recheck after the first commits.
	_, err = pool.Exec(ctx, `insert into learn.run_token_mints (profile_id, day, count) values ($1, $2, 0)`, ids[0], secondDay)
	if err != nil {
		t.Fatal(err)
	}
	blocker, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer blocker.Rollback(ctx) //nolint:errcheck
	var heldCount int
	if err := blocker.QueryRow(ctx, `select count from learn.run_token_mints where profile_id = $1 and day = $2 for update`, ids[0], secondDay).Scan(&heldCount); err != nil {
		t.Fatal(err)
	}
	start = make(chan struct{})
	results = make(chan RunMintVerdict, 2)
	errors = make(chan error, 2)
	for range 2 {
		group.Add(1)
		go func() {
			defer group.Done()
			<-start
			verdict, err := store.RecordRunMint(ctx, ids[0], secondDay, 1, 0)
			results <- verdict
			errors <- err
		}()
	}
	close(start)
	deadline := time.Now().Add(5 * time.Second)
	for {
		var blocked int
		err := pool.QueryRow(ctx, `
select count(*) from pg_stat_activity
where datname = current_database() and application_name = 'run_ceiling_atomic_test'
  and wait_event_type = 'Lock'`).Scan(&blocked)
		if err != nil {
			t.Fatal(err)
		}
		if blocked >= 2 {
			break
		}
		if time.Now().After(deadline) {
			t.Fatalf("only %d requests reached the held mint row", blocked)
		}
		time.Sleep(10 * time.Millisecond)
	}
	if err := blocker.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	group.Wait()
	close(results)
	close(errors)
	allowed = 0
	for err := range errors {
		if err != nil {
			t.Fatal(err)
		}
	}
	for verdict := range results {
		if verdict.Allowed {
			allowed++
		}
	}
	if allowed != 1 {
		t.Fatalf("per-user limit 1 admitted %d concurrent requests", allowed)
	}
}

// Regression test (F014): PostgresRunMintStore queries must read/increment/
// release the O(1) daily total in learn.run_token_mint_days without scanning
// all per-user rows with SUM(count).
func TestPostgresRunMintQueriesUseAtomicDailyCounter(t *testing.T) {
	admit := strings.ToLower(admitRunMintQuery)
	if strings.Contains(admit, "sum(") {
		t.Fatalf("admitRunMintQuery still performs SUM scan:\n%s", admitRunMintQuery)
	}
	for _, want := range []string{"from learn.run_token_mint_days", "into learn.run_token_mint_days"} {
		if !strings.Contains(admit, want) {
			t.Fatalf("admitRunMintQuery missing %q:\n%s", want, admitRunMintQuery)
		}
	}
	if !strings.Contains(strings.ToLower(releaseRunMintQuery), "learn.run_token_mint_days") {
		t.Fatalf("releaseRunMintQuery does not decrement learn.run_token_mint_days:\n%s", releaseRunMintQuery)
	}
}

func TestRunMintReconcileDueOncePerInterval(t *testing.T) {
	s := &PostgresRunMintStore{}
	now := time.Date(2026, 12, 14, 10, 0, 0, 0, time.UTC)
	if _, due := s.reconcileDue(now); !due {
		t.Fatal("first mint should reconcile")
	}
	if _, due := s.reconcileDue(now.Add(runMintReconcileInterval - time.Second)); due {
		t.Fatal("reconcile repeated inside the interval")
	}
	if _, due := s.reconcileDue(now.Add(runMintReconcileInterval)); !due {
		t.Fatal("reconcile not due after the interval")
	}
}

func TestReconcileRunMintDayQueryNeverLowersDayTotal(t *testing.T) {
	q := strings.ToLower(reconcileRunMintDayQuery)
	for _, want := range []string{"from learn.run_token_mints", "greatest(learn.run_token_mint_days.count, excluded.count)"} {
		if !strings.Contains(q, want) {
			t.Fatalf("reconcileRunMintDayQuery missing %q:\n%s", want, reconcileRunMintDayQuery)
		}
	}
}
