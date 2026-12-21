//go:build integration

package entitlement

import (
	"context"
	"errors"
	"os"
	"sync"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/jackc/pgx/v5/pgxpool"
)

// A lost response followed by a second confirm must be one grant: one grant
// row, one meter credit, one audit row. The key covers account, target and
// amount, not the free-text reason.
func TestAdminGrantReplaysTheOperationRef(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	// Closed by t.Cleanup, not defer: the profile cleanups below run after the
	// test body returns and need the pool open. Cleanups run last-in first-out.
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	newProfile := func(label string) string {
		var id string
		if err := pool.QueryRow(ctx, `
insert into public.profiles (display_name, is_anonymous)
values ($1, false)
returning id::text`, label).Scan(&id); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() {
			_, _ = pool.Exec(context.Background(), `delete from public.profiles where id = $1`, id)
		})
		return id
	}
	profileID := newProfile("admin grant replay test")
	otherID := newProfile("admin grant replay other")
	// Refs are global (unique index); scope them to this run's profile.
	ref := func(name string) string { return name + ":" + profileID }

	engine := NewEngine(database.NewDB(pool))
	audits := 0
	audit := func(context.Context, audit.Executor, AdminGrantMutation) error {
		audits++
		return nil
	}
	amount := 7
	params := func(pid, ref, reason string, n int) AdminCreateGrantParams {
		return AdminCreateGrantParams{
			ProfileID: pid, ActorProfileID: profileID, EntitlementKey: entitlementkit.MeterAIRequests,
			MeterAmount: &n, Reason: reason, OperationRef: ref,
		}
	}
	counts := func(pid string) (grants, credits int) {
		if err := pool.QueryRow(ctx, `
select (select count(*) from billing.grants where profile_id = $1 and source_kind = 'admin'),
       (select count(*) from billing.meter_ledger
        where profile_id = $1 and meter_key = $2 and reason = 'admin_grant')`,
			pid, entitlementkit.MeterAIRequests).Scan(&grants, &credits); err != nil {
			t.Fatal(err)
		}
		return grants, credits
	}

	first, err := engine.AdminCreateGrantWithAudit(ctx, params(profileID, ref("op-1"), "support goodwill", amount), audit)
	if err != nil {
		t.Fatal(err)
	}
	if first.Replayed {
		t.Fatal("first grant reported as replayed")
	}
	retry, err := engine.AdminCreateGrantWithAudit(ctx,
		params(profileID, ref("op-1"), "support goodwill (reworded)", amount), audit)
	if err != nil {
		t.Fatal(err)
	}
	if !retry.Replayed || retry.ID != first.ID || retry.MeterAmount != amount ||
		retry.Reason != "support goodwill" {
		t.Fatalf("retry=%+v, want a replay of %s for %d", retry, first.ID, amount)
	}
	if grants, credits := counts(profileID); grants != 1 || credits != 1 {
		t.Fatalf("after retry grants=%d credits=%d, want 1 and 1", grants, credits)
	}
	if audits != 1 {
		t.Fatalf("audit rows=%d, want 1", audits)
	}
	if balance, err := engine.Balance(ctx, profileID, entitlementkit.MeterAIRequests, 0); err != nil || balance != amount {
		t.Fatalf("balance=%d err=%v, want %d", balance, err, amount)
	}

	// A key pointed at different terms is refused, never answered with the
	// first grant: neither another amount nor another account.
	if _, err := engine.AdminCreateGrantWithAudit(ctx,
		params(profileID, ref("op-1"), "support goodwill", amount+1), audit); !errors.Is(err, ErrAdminGrantKeyReused) {
		t.Fatalf("different amount error=%v, want ErrAdminGrantKeyReused", err)
	}
	if _, err := engine.AdminCreateGrantWithAudit(ctx,
		params(otherID, ref("op-1"), "support goodwill", amount), audit); !errors.Is(err, ErrAdminGrantKeyReused) {
		t.Fatalf("different account error=%v, want ErrAdminGrantKeyReused", err)
	}
	if grants, credits := counts(otherID); grants != 0 || credits != 0 {
		t.Fatalf("refused reuse wrote grants=%d credits=%d", grants, credits)
	}

	// A replay still answers with the first grant after it was revoked.
	if _, err := engine.AdminRevokeGrant(ctx, first.ID, profileID, "test revoke", nil); err != nil {
		t.Fatal(err)
	}
	if again, err := engine.AdminCreateGrantWithAudit(ctx,
		params(profileID, ref("op-1"), "support goodwill", amount), audit); err != nil || !again.Replayed || again.ID != first.ID {
		t.Fatalf("replay after revoke=%+v err=%v", again, err)
	}

	// A new key is a new grant.
	if second, err := engine.AdminCreateGrantWithAudit(ctx,
		params(profileID, ref("op-2"), "support goodwill", amount), audit); err != nil || second.Replayed || second.ID == first.ID {
		t.Fatalf("new key=%+v err=%v", second, err)
	}

	// Concurrent confirms carrying one key land once. Same account: the
	// profile lock serializes them and the rest replay. Other account: the
	// unique index refuses the loser.
	const callers = 6
	type result struct {
		m   AdminGrantMutation
		err error
	}
	results := make(chan result, callers)
	var wg sync.WaitGroup
	for i := range callers {
		wg.Add(1)
		go func() {
			defer wg.Done()
			pid := profileID
			if i%2 == 1 {
				pid = otherID
			}
			m, err := engine.AdminCreateGrantWithAudit(ctx, params(pid, ref("op-race"), "race", 3), nil)
			results <- result{m, err}
		}()
	}
	wg.Wait()
	close(results)
	written, ids := 0, map[string]bool{}
	for res := range results {
		if res.err != nil {
			if !errors.Is(res.err, ErrAdminGrantKeyReused) {
				t.Errorf("concurrent create error=%v", res.err)
			}
			continue
		}
		ids[res.m.ID] = true
		if !res.m.Replayed {
			written++
		}
	}
	if written != 1 || len(ids) != 1 {
		t.Fatalf("concurrent creates wrote %d grants across ids %v, want 1", written, ids)
	}
	var raced int
	if err := pool.QueryRow(ctx, `select count(*) from billing.grants where operation_ref = $1`, ref("op-race")).Scan(&raced); err != nil {
		t.Fatal(err)
	}
	if raced != 1 {
		t.Fatalf("op-race grant rows=%d, want 1", raced)
	}
}
