//go:build integration

package entitlement

import (
	"context"
	"errors"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestAdminGrantRejectsAmountBeyondMeterRange(t *testing.T) {
	amount := MaxMeterBalance + 1
	_, err := (&Engine{}).AdminCreateGrantWithAudit(context.Background(), AdminCreateGrantParams{
		ProfileID: "11111111-1111-4111-8111-111111111111", EntitlementKey: entitlementkit.MeterAIRequests,
		MeterAmount: &amount, Reason: "support",
	}, nil)
	if !errors.Is(err, ErrAdminGrantInvalid) {
		t.Fatalf("error=%v, want invalid grant", err)
	}
}

func TestAdminGrantLifecycleIsAtomicAndExactlyOnce(t *testing.T) {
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
	var profileID string
	if err := pool.QueryRow(ctx, `
insert into public.profiles (display_name, is_anonymous)
values ('admin grant lifecycle test', false)
returning id::text`).Scan(&profileID); err != nil {
		t.Fatal(err)
	}
	defer func() {
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where id = $1`, profileID)
	}()

	engine := NewEngine(database.NewDB(pool))
	rollbackAmount := 3
	_, err = engine.AdminCreateGrantWithAudit(ctx, AdminCreateGrantParams{
		ProfileID: profileID, ActorProfileID: profileID, EntitlementKey: entitlementkit.MeterAIRequests,
		MeterAmount: &rollbackAmount, Reason: "rollback-create",
	}, func(context.Context, audit.Executor, AdminGrantMutation) error { return errors.New("audit unavailable") })
	if err == nil {
		t.Fatal("create succeeded after audit failure")
	}
	var rollbackRows int
	if err := pool.QueryRow(ctx, `
select count(*) from billing.grants where profile_id = $1 and source_id = 'rollback-create'`, profileID).Scan(&rollbackRows); err != nil {
		t.Fatal(err)
	}
	if rollbackRows != 0 {
		t.Fatalf("audit failure left %d grant rows", rollbackRows)
	}

	amount := 10
	created, err := engine.AdminCreateGrantWithAudit(ctx, AdminCreateGrantParams{
		ProfileID: profileID, ActorProfileID: profileID, EntitlementKey: entitlementkit.MeterAIRequests,
		MeterAmount: &amount, Reason: "manual support credit",
	}, nil)
	if err != nil {
		t.Fatal(err)
	}
	var operationRef string
	if err := pool.QueryRow(ctx, `
select ref_id from billing.meter_ledger
where profile_id = $1 and meter_key = $2 and reason = 'admin_grant'`,
		profileID, entitlementkit.MeterAIRequests).Scan(&operationRef); err != nil {
		t.Fatal(err)
	}
	if want := adminGrantOperationRef(created.ID); operationRef != want {
		t.Fatalf("meter operation ref=%q, want %q", operationRef, want)
	}

	_, err = engine.AdminRevokeGrant(ctx, created.ID, profileID, "rollback revoke",
		func(context.Context, audit.Executor, AdminGrantMutation) error { return errors.New("audit unavailable") })
	if err == nil {
		t.Fatal("revoke succeeded after audit failure")
	}
	var stillActive bool
	if err := pool.QueryRow(ctx, `select revoked_at is null from billing.grants where id = $1`, created.ID).Scan(&stillActive); err != nil {
		t.Fatal(err)
	}
	if !stillActive {
		t.Fatal("audit failure did not roll back revocation")
	}
	if balance, err := engine.Balance(ctx, profileID, entitlementkit.MeterAIRequests, 0); err != nil || balance != amount {
		t.Fatalf("balance after rolled-back revoke=%d err=%v", balance, err)
	}
	tooLarge := MaxMeterBalance
	_, err = engine.AdminCreateGrantWithAudit(ctx, AdminCreateGrantParams{
		ProfileID: profileID, ActorProfileID: profileID, EntitlementKey: entitlementkit.MeterAIRequests,
		MeterAmount: &tooLarge, Reason: "overflow-create",
	}, nil)
	if !errors.Is(err, ErrAdminGrantInvalid) {
		t.Fatalf("overflowing grant error=%v, want invalid grant", err)
	}
	if balance, err := engine.Balance(ctx, profileID, entitlementkit.MeterAIRequests, 0); err != nil || balance != amount {
		t.Fatalf("balance after overflowing grant=%d err=%v", balance, err)
	}
	var overflowRows int
	if err := pool.QueryRow(ctx, `
select count(*) from billing.grants where profile_id = $1 and source_id = 'overflow-create'`, profileID).Scan(&overflowRows); err != nil {
		t.Fatal(err)
	}
	if overflowRows != 0 {
		t.Fatalf("overflowing grant left %d grant rows", overflowRows)
	}

	options := entitlementkit.ResolveOptions{ProfileID: profileID}
	if _, err := engine.Resolve(ctx, options); err != nil {
		t.Fatal(err)
	}
	if _, _, cached := engine.cachedResolve(options); !cached {
		t.Fatal("expected a cached resolve before the revoke")
	}
	const callers = 6
	errs := make(chan error, callers)
	var wg sync.WaitGroup
	for range callers {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, revokeErr := engine.AdminRevokeGrant(ctx, created.ID, profileID, "duplicate operator click", nil)
			errs <- revokeErr
		}()
	}
	wg.Wait()
	close(errs)
	succeeded := 0
	for revokeErr := range errs {
		if revokeErr == nil {
			succeeded++
			continue
		}
		if !errors.Is(revokeErr, ErrAdminGrantNotActive) {
			t.Errorf("concurrent revoke error=%v", revokeErr)
		}
	}
	if succeeded != 1 {
		t.Fatalf("successful revokes=%d, want 1", succeeded)
	}
	var reversalRows, reversed int
	if err := pool.QueryRow(ctx, `
select count(*), coalesce(-sum(delta), 0)::int
from billing.meter_ledger
where profile_id = $1 and meter_key = $2 and reason = 'admin_grant_revoke'
  and ref_id = $3`, profileID, entitlementkit.MeterAIRequests, operationRef).Scan(&reversalRows, &reversed); err != nil {
		t.Fatal(err)
	}
	if reversalRows != 1 || reversed != amount {
		t.Fatalf("reversal rows=%d amount=%d, want 1/%d", reversalRows, reversed, amount)
	}
	if _, _, cached := engine.cachedResolve(options); cached {
		t.Fatal("revoke did not invalidate resolve cache")
	}

	var purchaseID string
	if err := pool.QueryRow(ctx, `
insert into billing.grants (profile_id, source_kind, source_id, entitlement_key)
values ($1, 'purchase', 'test-purchase', $2)
returning id::text`, profileID, entitlementkit.FlagPremiumContent).Scan(&purchaseID); err != nil {
		t.Fatal(err)
	}
	if _, err := engine.AdminRevokeGrant(ctx, purchaseID, profileID, "must reject", nil); !errors.Is(err, ErrAdminGrantWrongSource) {
		t.Fatalf("purchase revoke error=%v, want ErrAdminGrantWrongSource", err)
	}
}

// An admin meter grant that expires stops being spendable: what is left of it
// is reversed once, the first time the allowance is claimed after expiry. The
// expiring grant is spent first, so a run spent from it is not taken a second
// time out of the plan's own allowance.
func TestExpiredAdminMeterGrantIsReversedOncePostgres(t *testing.T) {
	e, ownerID, ctx := tokenIntegrationEngine(t)
	opts := freeTokenOptions(ownerID)
	now := time.Now().UTC()
	if _, _, err := e.AllowanceFor(ctx, opts, entitlementkit.MeterSandboxRuns, now); err != nil {
		t.Fatal(err)
	}
	amount := 100
	expires := now.Add(7 * 24 * time.Hour)
	grant, err := e.AdminCreateGrantWithAudit(ctx, AdminCreateGrantParams{
		ProfileID: ownerID, EntitlementKey: entitlementkit.MeterSandboxRuns, MeterAmount: &amount,
		Reason: "support week", ExpiresAt: &expires,
	}, nil)
	if err != nil {
		t.Fatal(err)
	}
	a, known, err := e.AllowanceFor(ctx, opts, entitlementkit.MeterSandboxRuns, now)
	if err != nil || !known || a.Remaining != a.Limit+amount {
		t.Fatalf("before expiry = %+v known=%v err=%v", a, known, err)
	}
	if _, allowed, _, err := e.SpendAllowance(ctx, opts, entitlementkit.MeterSandboxRuns, 1, "test", "run:1", now); err != nil || !allowed {
		t.Fatalf("spend allowed=%v err=%v", allowed, err)
	}
	if _, err := e.db.Pool().Exec(ctx,
		`update billing.grants set expires_at = now() - interval '1 second' where id = $1::uuid`, grant.ID); err != nil {
		t.Fatal(err)
	}
	for range 2 {
		a, known, err = e.AllowanceFor(ctx, opts, entitlementkit.MeterSandboxRuns, now)
		if err != nil || !known || a.Remaining != a.Limit {
			t.Fatalf("after expiry = %+v known=%v err=%v, want the plan allowance left whole "+
				"(the run was spent from the grant)", a, known, err)
		}
	}
	var reversals int
	if err := e.db.Pool().QueryRow(ctx, `
select count(*) from billing.meter_ledger
where profile_id = $1::uuid and meter_key = $2 and reason = 'admin_grant_revoke' and ref_id = $3`,
		ownerID, entitlementkit.MeterSandboxRuns, adminGrantOperationRef(grant.ID)).Scan(&reversals); err != nil {
		t.Fatal(err)
	}
	if reversals != 1 {
		t.Fatalf("reversal rows=%d, want 1", reversals)
	}
	if _, err := e.AdminRevokeGrant(ctx, grant.ID, "", "late revoke", nil); !errors.Is(err, ErrAdminGrantNotActive) {
		t.Fatalf("revoking the expired grant err=%v, want ErrAdminGrantNotActive", err)
	}
}

// The token wallet rolls over, so taking back the whole expired grant charged
// the member twice for what they had spent from it: the second time out of
// their own allowance. Only the unspent remainder goes.
func TestExpiredAdminTokenGrantTakesBackOnlyTheUnspentRemainderPostgres(t *testing.T) {
	e, ownerID, ctx := tokenIntegrationEngine(t)
	opts := freeTokenOptions(ownerID)
	before, err := e.TokenStateFor(ctx, opts)
	if err != nil {
		t.Fatal(err)
	}
	if before.Unlimited || before.Balance <= 0 {
		t.Fatalf("free wallet = %+v, want a positive balance to spend from", before)
	}
	amount := 300
	expires := time.Now().UTC().Add(7 * 24 * time.Hour)
	grant, err := e.AdminCreateGrantWithAudit(ctx, AdminCreateGrantParams{
		ProfileID: ownerID, EntitlementKey: entitlementkit.MeterLearnTokens, MeterAmount: &amount,
		Reason: "support credit", ExpiresAt: &expires,
	}, nil)
	if err != nil {
		t.Fatal(err)
	}
	if res, err := e.Spend(ctx, ownerID, entitlementkit.MeterLearnTokens, 250, "test_spend", "spend:1"); err != nil || !res.OK {
		t.Fatalf("spend = %+v err=%v", res, err)
	}
	if _, err := e.db.Pool().Exec(ctx,
		`update billing.grants set expires_at = now() - interval '1 second' where id = $1::uuid`, grant.ID); err != nil {
		t.Fatal(err)
	}
	after, err := e.TokenStateFor(ctx, opts)
	if err != nil {
		t.Fatal(err)
	}
	if after.Balance != before.Balance {
		t.Fatalf("balance after expiry = %d, want %d: 250 of the 300 were spent, only the "+
			"remaining 50 may be taken back", after.Balance, before.Balance)
	}
}

type fakeAdminGrantRows struct {
	ids []string
	idx int
}

func (r *fakeAdminGrantRows) Close()                                       {}
func (r *fakeAdminGrantRows) Err() error                                   { return nil }
func (r *fakeAdminGrantRows) CommandTag() pgconn.CommandTag                { return pgconn.CommandTag{} }
func (r *fakeAdminGrantRows) FieldDescriptions() []pgconn.FieldDescription { return nil }
func (r *fakeAdminGrantRows) Next() bool {
	if r.idx >= len(r.ids) {
		return false
	}
	r.idx++
	return true
}
func (r *fakeAdminGrantRows) Scan(dest ...any) error {
	id := r.ids[r.idx-1]
	*(dest[0].(*string)) = id
	*(dest[1].(*string)) = ""
	*(dest[2].(*string)) = ""
	return nil
}
func (r *fakeAdminGrantRows) Values() ([]any, error) { return nil, nil }
func (r *fakeAdminGrantRows) RawValues() [][]byte    { return nil }
func (r *fakeAdminGrantRows) TypeMap() *pgtype.Map   { return pgtype.NewMap() }
func (r *fakeAdminGrantRows) Conn() *pgx.Conn        { return nil }

type captureAdminGrantQuerier struct {
	sql  string
	args []any
	ids  []string
}

func (q *captureAdminGrantQuerier) Query(_ context.Context, sql string, args ...any) (pgx.Rows, error) {
	q.sql = sql
	q.args = args
	return &fakeAdminGrantRows{ids: q.ids}, nil
}

func TestAdminCreateContentGrantWithReplaceQueriesPriorContentGrantsForRevocation(t *testing.T) {
	pid, err := ParseUUID("11111111-1111-4111-8111-111111111111")
	if err != nil {
		t.Fatal(err)
	}
	q := &captureAdminGrantQuerier{ids: []string{"prior-content-grant-1"}}
	replaced, err := queryPriorAdminGrantsForReplace(context.Background(), q, nil, nil, pid, AdminCreateGrantParams{
		ProfileID:      "11111111-1111-4111-8111-111111111111",
		ContentRefType: "problem",
		ContentRefID:   "two-sum",
		Replace:        true,
	}, true)
	if err != nil {
		t.Fatal(err)
	}
	if len(replaced) != 1 || replaced[0].ID != "prior-content-grant-1" {
		t.Fatalf("replaced = %+v, want [prior-content-grant-1]", replaced)
	}
	if !strings.Contains(q.sql, "g.content_ref_type = $3 and g.content_ref_id = $4") || !strings.Contains(q.sql, "for update of g") {
		t.Fatalf("unexpected replace query SQL: %s", q.sql)
	}
	if len(q.args) != 4 || q.args[2] != "problem" || q.args[3] != "two-sum" {
		t.Fatalf("unexpected replace query args: %#v", q.args)
	}
}
