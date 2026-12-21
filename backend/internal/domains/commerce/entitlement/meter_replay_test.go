//go:build integration

package entitlement

import (
	"context"
	"errors"
	"os"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestSpendReplayAfterUsingFinalCreditStillSucceeds(t *testing.T) {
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
values ('meter replay test', false)
returning id::text`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	defer func() { _, _ = pool.Exec(context.Background(), `delete from public.profiles where id = $1`, ownerID) }()

	engine := NewEngine(database.NewDB(pool))
	if balance, err := engine.Balance(ctx, ownerID, entitlementkit.MeterAIRequests, 1); err != nil || balance != 1 {
		t.Fatalf("initial balance=%d err=%v", balance, err)
	}
	first, err := engine.Spend(ctx, ownerID, entitlementkit.MeterAIRequests, 1, "test", "same-request")
	if err != nil || !first.OK || first.Balance != 0 {
		t.Fatalf("first spend=%+v err=%v", first, err)
	}
	replay, err := engine.Spend(ctx, ownerID, entitlementkit.MeterAIRequests, 1, "test", "same-request")
	if err != nil || !replay.OK || replay.Balance != 0 {
		t.Fatalf("replay=%+v err=%v", replay, err)
	}
}

func TestAdjustCreditsWithAuditRollsBackAndDoesNotReauditReplay(t *testing.T) {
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
values ('atomic credit audit test', false)
returning id::text`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	defer func() { _, _ = pool.Exec(context.Background(), `delete from public.profiles where id = $1`, ownerID) }()

	engine := NewEngine(database.NewDB(pool))
	if balance, err := engine.Balance(ctx, ownerID, entitlementkit.MeterJobApplies, 10); err != nil || balance != 10 {
		t.Fatalf("initial balance=%d err=%v", balance, err)
	}
	auditFailure := errors.New("audit unavailable")
	if _, _, err := engine.AdjustCreditsWithAudit(
		ctx, ownerID, 5, "support", "atomic-credit", 10,
		func(context.Context, pgx.Tx, int) error { return auditFailure },
	); !errors.Is(err, auditFailure) {
		t.Fatalf("audit failure=%v", err)
	}
	if balance, err := engine.Balance(ctx, ownerID, entitlementkit.MeterJobApplies, 10); err != nil || balance != 10 {
		t.Fatalf("balance after rollback=%d err=%v", balance, err)
	}

	auditCalls := 0
	audit := func(context.Context, pgx.Tx, int) error {
		auditCalls++
		return nil
	}
	if balance, ok, err := engine.AdjustCreditsWithAudit(
		ctx, ownerID, 5, "support", "atomic-credit", 10, audit,
	); err != nil || !ok || balance != 15 {
		t.Fatalf("first adjustment balance=%d ok=%v err=%v", balance, ok, err)
	}
	if balance, ok, err := engine.AdjustCreditsWithAudit(
		ctx, ownerID, 5, "support", "atomic-credit", 10, audit,
	); err != nil || !ok || balance != 15 {
		t.Fatalf("replay balance=%d ok=%v err=%v", balance, ok, err)
	}
	if auditCalls != 1 {
		t.Fatalf("audit calls=%d, want 1", auditCalls)
	}
}

func TestAdjustLearnTokensWithAuditRollsBackAndAuditsOnlyNewMovements(t *testing.T) {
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
values ('atomic token audit test', false)
returning id::text`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	defer func() {
		_, _ = pool.Exec(context.Background(), `delete from billing.meter_ledger where profile_id = $1`, ownerID)
		_, _ = pool.Exec(context.Background(), `delete from billing.meter_balances where profile_id = $1`, ownerID)
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where id = $1`, ownerID)
	}()

	engine := NewEngine(database.NewDB(pool))
	balanceOf := func() int {
		t.Helper()
		balance, err := engine.Balance(ctx, ownerID, entitlementkit.MeterLearnTokens, 0)
		if err != nil {
			t.Fatal(err)
		}
		return balance
	}

	// A failed audit write takes the movement back with it.
	auditFailure := errors.New("audit unavailable")
	if _, _, err := engine.AdjustLearnTokensWithAudit(
		ctx, ownerID, 5, "admin_adjust:support", "atomic-token",
		func(context.Context, audit.Executor, int) error { return auditFailure },
	); !errors.Is(err, auditFailure) {
		t.Fatalf("audit failure=%v", err)
	}
	if balance := balanceOf(); balance != 0 {
		t.Fatalf("balance after rollback=%d, want the untouched 0", balance)
	}

	var audited []int
	auditFn := func(_ context.Context, _ audit.Executor, balance int) error {
		audited = append(audited, balance)
		return nil
	}
	if balance, ok, err := engine.AdjustLearnTokensWithAudit(
		ctx, ownerID, 5, "admin_adjust:support", "atomic-token", auditFn,
	); err != nil || !ok || balance != 5 {
		t.Fatalf("first adjustment balance=%d ok=%v err=%v", balance, ok, err)
	}
	// The same reference again is a replay: accepted, nothing moves, nothing new to record.
	if balance, ok, err := engine.AdjustLearnTokensWithAudit(
		ctx, ownerID, 5, "admin_adjust:support", "atomic-token", auditFn,
	); err != nil || !ok || balance != 5 {
		t.Fatalf("replay balance=%d ok=%v err=%v", balance, ok, err)
	}
	// The operator reworded the note before retrying a lost response: the
	// console keeps the key, so this is still the same correction.
	if balance, ok, err := engine.AdjustLearnTokensWithAudit(
		ctx, ownerID, 5, "admin_adjust:support, reworded", "atomic-token", auditFn,
	); err != nil || !ok || balance != 5 {
		t.Fatalf("reworded replay balance=%d ok=%v err=%v, want 5 with nothing applied", balance, ok, err)
	}
	var rows int
	if err := pool.QueryRow(ctx, `
select count(*) from billing.meter_ledger
where profile_id = $1 and meter_key = $2 and ref_id = 'atomic-token'`, ownerID, entitlementkit.MeterLearnTokens).Scan(&rows); err != nil || rows != 1 {
		t.Fatalf("ledger rows for the key=%d err=%v, want 1", rows, err)
	}
	// A debit the wallet cannot cover is rejected, and a rejection is not a movement.
	if balance, ok, err := engine.AdjustLearnTokensWithAudit(
		ctx, ownerID, -100, "admin_adjust:overdraw", "atomic-overdraw", auditFn,
	); err != nil || ok || balance != 5 {
		t.Fatalf("overdraw balance=%d ok=%v err=%v, want a rejection at 5", balance, ok, err)
	}
	if len(audited) != 1 || audited[0] != 5 {
		t.Fatalf("audit calls=%v, want exactly one, with the new balance 5", audited)
	}
}

// A period whose balance already met the target is still claimed, so spending
// afterwards does not earn a second top-up inside the same period.
func TestGrantPeriodClaimsPeriodWhenAlreadyAtTarget(t *testing.T) {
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
values ('period grant claim test', false)
returning id::text`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	defer func() { _, _ = pool.Exec(context.Background(), `delete from public.profiles where id = $1`, ownerID) }()

	engine := NewEngine(database.NewDB(pool))
	const limit = 3
	if balance, err := engine.Balance(ctx, ownerID, entitlementkit.MeterAIRequests, limit); err != nil || balance != limit {
		t.Fatalf("seeded balance=%d err=%v", balance, err)
	}
	today := "day:2026-10-14:3"
	if granted, err := engine.GrantPeriod(ctx, ownerID, entitlementkit.MeterAIRequests, limit, today); err != nil || granted {
		t.Fatalf("grant at target granted=%v err=%v", granted, err)
	}
	if res, err := engine.Spend(ctx, ownerID, entitlementkit.MeterAIRequests, 1, "test", "req-1"); err != nil || !res.OK || res.Balance != limit-1 {
		t.Fatalf("spend=%+v err=%v", res, err)
	}
	if granted, err := engine.GrantPeriod(ctx, ownerID, entitlementkit.MeterAIRequests, limit, today); err != nil || granted {
		t.Fatalf("second grant in period granted=%v err=%v", granted, err)
	}
	if balance, err := engine.Balance(ctx, ownerID, entitlementkit.MeterAIRequests, 0); err != nil || balance != limit-1 {
		t.Fatalf("balance after re-grant=%d err=%v, want %d", balance, err, limit-1)
	}
	var rows, delta int
	if err := pool.QueryRow(ctx, `
select count(*), coalesce(sum(delta), 0) from billing.meter_ledger
where profile_id = $1::uuid and meter_key = $2 and reason = 'period_grant' and ref_id = $3`,
		ownerID, entitlementkit.MeterAIRequests, today).Scan(&rows, &delta); err != nil {
		t.Fatal(err)
	}
	if rows != 1 || delta != 0 {
		t.Fatalf("period ledger rows=%d delta=%d, want one zero-delta claim", rows, delta)
	}

	if granted, err := engine.GrantPeriod(ctx, ownerID, entitlementkit.MeterAIRequests, limit, "day:2026-10-15:3"); err != nil || !granted {
		t.Fatalf("next period granted=%v err=%v", granted, err)
	}
	if balance, err := engine.Balance(ctx, ownerID, entitlementkit.MeterAIRequests, 0); err != nil || balance != limit {
		t.Fatalf("next period balance=%d err=%v, want %d", balance, err, limit)
	}
}

func TestReasonCategoryStopsAtTheFirstColon(t *testing.T) {
	for _, tc := range []struct {
		reason, category string
		prefix           bool
	}{
		{"admin_adjust:refund failed run", "admin_adjust:", true},
		{"admin_adjust:note: with colons", "admin_adjust:", true},
		{"support", "support", false},
		{"", "", false},
	} {
		category, prefix := reasonCategory(tc.reason)
		if category != tc.category || prefix != tc.prefix {
			t.Fatalf("reasonCategory(%q) = %q, %v; want %q, %v", tc.reason, category, prefix, tc.category, tc.prefix)
		}
	}
}
