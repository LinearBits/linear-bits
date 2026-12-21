package entitlement

import (
	"context"
	"errors"
	"os"
	"reflect"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Token spending is the only path in the service where a balance is debited and
// access is granted in the same breath, and both halves live in SQL: the debit
// in billing.meter_ledger, the unlock in billing.grants. The pure-function tests
// cannot see either. These run against a migrated database so the assertions are
// about what the ledger actually holds.

func tokenIntegrationEngine(t *testing.T) (*Engine, string, context.Context) {
	t.Helper()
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
	var ownerID string
	if err := pool.QueryRow(ctx, `
insert into public.profiles (display_name, is_anonymous)
values ('learn tokens test', false)
returning id::text`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where id = $1`, ownerID)
	})
	return NewEngine(database.NewDB(pool)), ownerID, ctx
}

func legacyPricedTokenEngine(t *testing.T) (*Engine, string, context.Context) {
	t.Helper()
	e, ownerID, ctx := tokenIntegrationEngine(t)
	actions := []string{entitlementkit.TokenActionProblemUnlock, entitlementkit.TokenActionDojoSession, entitlementkit.TokenActionCodeRun}
	if _, err := e.db.Pool().Exec(ctx,
		`update billing.token_prices set active = true where action_key = any($1)`, actions); err != nil {
		t.Fatal(err)
	}
	e.Registry.Invalidate()
	t.Cleanup(func() {
		_, _ = e.db.Pool().Exec(context.Background(),
			`update billing.token_prices set active = false where action_key = any($1)`, actions)
		e.Registry.Invalidate()
	})
	return e, ownerID, ctx
}

func freeTokenOptions(profileID string) entitlementkit.ResolveOptions {
	return entitlementkit.ResolveOptions{ProfileID: profileID, PlanID: "free"}
}

func countTokenGrants(t *testing.T, e *Engine, ctx context.Context, profileID, targetID string) int {
	t.Helper()
	pid, err := ParseUUID(profileID)
	if err != nil {
		t.Fatal(err)
	}
	var n int
	if err := e.db.Pool().QueryRow(ctx, `
select count(*) from billing.grants
where profile_id = $1 and source_kind = $2 and content_ref_id = $3 and revoked_at is null`,
		pid, GrantToken, targetID).Scan(&n); err != nil {
		t.Fatal(err)
	}
	return n
}

// The allowance is claimed by whoever reads it first in a period, so the claim
// has to be exactly once per period no matter how many readers race it, and the
// accumulated total has to stop at the cap rather than growing forever.
func TestRolloverGrantClaimsOncePerPeriodAndStopsAtTheCap(t *testing.T) {
	e, ownerID, ctx := tokenIntegrationEngine(t)

	const allowance, ceiling = 10, 30
	for _, tc := range []struct {
		period      string
		wantGranted int
		wantBalance int
		why         string
	}{
		{"month:2026-01", 10, 10, "first period credits the full allowance"},
		{"month:2026-01", 0, 10, "the same period must not credit twice"},
		{"month:2026-02", 10, 20, "an unspent allowance rolls over"},
		{"month:2026-03", 10, 30, "rollover reaches the three-period ceiling"},
		{"month:2026-04", 0, 30, "at the ceiling a period credits nothing"},
		{"month:2026-04", 0, 30, "and stays claimed"},
	} {
		granted, err := e.GrantPeriodRollover(ctx, ownerID, entitlementkit.MeterLearnTokens, allowance, ceiling, tc.period)
		if err != nil {
			t.Fatalf("%s: %v", tc.period, err)
		}
		if granted != tc.wantGranted {
			t.Fatalf("%s granted=%d want=%d (%s)", tc.period, granted, tc.wantGranted, tc.why)
		}
		balance, err := e.Balance(ctx, ownerID, entitlementkit.MeterLearnTokens, 0)
		if err != nil {
			t.Fatal(err)
		}
		if balance != tc.wantBalance {
			t.Fatalf("%s balance=%d want=%d (%s)", tc.period, balance, tc.wantBalance, tc.why)
		}
	}

	// Spending below the ceiling must reopen headroom, otherwise a capped
	// account would never be credited again.
	if _, err := e.Spend(ctx, ownerID, entitlementkit.MeterLearnTokens, 4, "test_drain", "drain-1"); err != nil {
		t.Fatal(err)
	}
	granted, err := e.GrantPeriodRollover(ctx, ownerID, entitlementkit.MeterLearnTokens, allowance, ceiling, "month:2026-05")
	if err != nil {
		t.Fatal(err)
	}
	// 26 on hand, 30 ceiling: credit the 4 that fit, not the full 10.
	if granted != 4 {
		t.Fatalf("granted=%d, want the 4 that fit under the ceiling", granted)
	}
	if balance, err := e.Balance(ctx, ownerID, entitlementkit.MeterLearnTokens, 0); err != nil || balance != 30 {
		t.Fatalf("balance=%d err=%v, want 30", balance, err)
	}
}

// An operator can set a plan's token allowance to 0. The wallet still holds
// what was banked or credited, and spends still debit it, so the state must
// report that balance rather than an empty wallet.
func TestTokenStateWithoutAllowanceReportsTheBankedBalance(t *testing.T) {
	e, ownerID, ctx := tokenIntegrationEngine(t)
	if _, _, err := e.AdjustLearnTokens(ctx, ownerID, 40, "support_credit", "credit-1"); err != nil {
		t.Fatal(err)
	}
	noAllowance := tokenTestEngine(t, 0, 0)
	e.Registry = noAllowance.Registry

	state, err := e.TokenStateFor(ctx, freeTokenOptions(ownerID))
	if err != nil {
		t.Fatal(err)
	}
	if state.Unlimited || state.Allowance != 0 || state.Balance != 40 {
		t.Fatalf("state=%+v, want allowance 0 and the banked 40", state)
	}
}

// The whole point of the feature: after a spend, the paywall must see access.
// The unlock is only real if it lands in the resolved content set, which is what
// every existing gate reads.
func TestSpendForUnlockDebitsAndOpensTheContentItPaidFor(t *testing.T) {
	e, ownerID, ctx := legacyPricedTokenEngine(t)
	opts := freeTokenOptions(ownerID)

	price, ok := e.Registry.TokenPriceFor(ctx, entitlementkit.TokenActionProblemUnlock)
	if !ok {
		t.Fatal("migration 222 must seed a problem_unlock price")
	}

	state, err := e.TokenStateFor(ctx, opts)
	if err != nil {
		t.Fatal(err)
	}
	if state.Unlimited || state.Allowance <= 0 || state.Balance != state.Allowance {
		t.Fatalf("first read = %+v, want the month's allowance claimed", state)
	}
	opening := state.Balance

	before, err := e.Resolve(ctx, opts)
	if err != nil {
		t.Fatal(err)
	}
	if before.HasContent(entitlementkit.TokenTargetProblem, "two-sum") {
		t.Fatal("the problem is unlocked before anything was spent")
	}

	spend, err := e.SpendForUnlock(ctx, opts, entitlementkit.TokenActionProblemUnlock, "two-sum")
	if err != nil {
		t.Fatal(err)
	}
	if spend.AlreadyUnlocked || spend.Unlimited {
		t.Fatalf("spend = %+v, want a fresh charge", spend)
	}
	if spend.Cost != price.Cost || spend.Balance != opening-price.Cost {
		t.Fatalf("spend = %+v, want cost %d off a balance of %d", spend, price.Cost, opening)
	}
	if spend.ExpiresAt.Before(time.Now().UTC()) {
		t.Fatalf("unlock expires at %s, already in the past", spend.ExpiresAt)
	}

	after, err := e.Resolve(ctx, opts)
	if err != nil {
		t.Fatal(err)
	}
	if !after.HasContent(entitlementkit.TokenTargetProblem, "two-sum") {
		t.Fatal("the token was charged but the problem is still gated")
	}

	unlocks, err := e.ListTokenUnlocks(ctx, ownerID)
	if err != nil {
		t.Fatal(err)
	}
	if len(unlocks) != 1 || unlocks[0].TargetID != "two-sum" ||
		unlocks[0].TargetKind != entitlementkit.TokenTargetProblem ||
		unlocks[0].ActionKey != entitlementkit.TokenActionProblemUnlock {
		t.Fatalf("unlocks = %+v, want one problem unlock", unlocks)
	}
}

// A double-clicked button, a retried request, or a reopened page must not be a
// second charge for access the account already holds.
func TestSpendForUnlockChargesOnceForTheSameTarget(t *testing.T) {
	e, ownerID, ctx := legacyPricedTokenEngine(t)
	opts := freeTokenOptions(ownerID)

	first, err := e.SpendForUnlock(ctx, opts, entitlementkit.TokenActionProblemUnlock, "two-sum")
	if err != nil {
		t.Fatal(err)
	}
	replay, err := e.SpendForUnlock(ctx, opts, entitlementkit.TokenActionProblemUnlock, "two-sum")
	if err != nil {
		t.Fatal(err)
	}
	if !replay.AlreadyUnlocked {
		t.Fatalf("replay = %+v, want it reported as already unlocked", replay)
	}
	if replay.Balance != first.Balance {
		t.Fatalf("replay balance=%d, want the first spend's %d", replay.Balance, first.Balance)
	}
	if n := countTokenGrants(t, e, ctx, ownerID, "two-sum"); n != 1 {
		t.Fatalf("%d grant rows for one unlock, want 1", n)
	}

	// A different target is a separate purchase.
	other, err := e.SpendForUnlock(ctx, opts, entitlementkit.TokenActionProblemUnlock, "valid-parentheses")
	if err != nil {
		t.Fatal(err)
	}
	if other.AlreadyUnlocked || other.Balance != first.Balance-other.Cost {
		t.Fatalf("second target = %+v, want a fresh charge", other)
	}
}

// A refused spend must leave nothing behind. A debit without its unlock takes
// tokens for nothing; an unlock without its debit gives content away.
func TestSpendForUnlockLeavesNothingBehindWhenItCannotAfford(t *testing.T) {
	e, ownerID, ctx := legacyPricedTokenEngine(t)
	opts := freeTokenOptions(ownerID)

	state, err := e.TokenStateFor(ctx, opts)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := e.Spend(ctx, ownerID, entitlementkit.MeterLearnTokens, state.Balance, "test_drain", "drain-all"); err != nil {
		t.Fatal(err)
	}

	_, err = e.SpendForUnlock(ctx, opts, entitlementkit.TokenActionDojoSession, "vim-dojo")
	if !errors.Is(err, ErrInsufficientTokens) {
		t.Fatalf("err=%v, want ErrInsufficientTokens", err)
	}
	if n := countTokenGrants(t, e, ctx, ownerID, "vim-dojo"); n != 0 {
		t.Fatalf("%d grant rows after a refused spend, want 0", n)
	}
	if balance, err := e.Balance(ctx, ownerID, entitlementkit.MeterLearnTokens, 0); err != nil || balance != 0 {
		t.Fatalf("balance=%d err=%v, want 0 and no negative drift", balance, err)
	}
	res, err := e.Resolve(ctx, opts)
	if err != nil {
		t.Fatal(err)
	}
	if res.HasContent(entitlementkit.TokenTargetDojo, "vim-dojo") {
		t.Fatal("a refused spend granted access anyway")
	}
}

// The allowance is claimed by whoever reads it first, and a single page load
// fires several reads at once (header chip, gate, catalog). If the claim were
// not atomic an account would be credited once per concurrent reader.
func TestConcurrentReadsClaimTheAllowanceExactlyOnce(t *testing.T) {
	e, ownerID, ctx := tokenIntegrationEngine(t)
	opts := freeTokenOptions(ownerID)

	const readers = 12
	var wg sync.WaitGroup
	errs := make(chan error, readers)
	for range readers {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if _, err := e.TokenStateFor(ctx, opts); err != nil {
				errs <- err
			}
		}()
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		t.Fatalf("concurrent read: %v", err)
	}

	state, err := e.TokenStateFor(ctx, opts)
	if err != nil {
		t.Fatal(err)
	}
	if state.Balance != state.Allowance {
		t.Fatalf("balance=%d after %d concurrent reads, want exactly one allowance of %d",
			state.Balance, readers, state.Allowance)
	}
}

// A double-clicked unlock button issues two spends with nothing between them.
// Exactly one may be charged, and exactly one grant may exist.
func TestConcurrentSpendsOnOneTargetChargeOnce(t *testing.T) {
	e, ownerID, ctx := legacyPricedTokenEngine(t)
	opts := freeTokenOptions(ownerID)

	opening, err := e.TokenStateFor(ctx, opts)
	if err != nil {
		t.Fatal(err)
	}
	price, ok := e.Registry.TokenPriceFor(ctx, entitlementkit.TokenActionProblemUnlock)
	if !ok {
		t.Fatal("problem_unlock must be priced")
	}

	const clicks = 6
	var wg sync.WaitGroup
	errs := make(chan error, clicks)
	for range clicks {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if _, err := e.SpendForUnlock(ctx, opts, entitlementkit.TokenActionProblemUnlock, "two-sum"); err != nil {
				errs <- err
			}
		}()
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		t.Fatalf("concurrent spend: %v", err)
	}

	balance, err := e.Balance(ctx, ownerID, entitlementkit.MeterLearnTokens, 0)
	if err != nil {
		t.Fatal(err)
	}
	if want := opening.Balance - price.Cost; balance != want {
		t.Fatalf("balance=%d after %d concurrent spends, want %d (one charge of %d)",
			balance, clicks, want, price.Cost)
	}
	if n := countTokenGrants(t, e, ctx, ownerID, "two-sum"); n != 1 {
		t.Fatalf("%d grant rows after %d concurrent spends, want 1", n, clicks)
	}
}

// The second click's transaction can start first and still take the lock last.
// The winner's grant then starts after the loser's now(), and must count anyway,
// also when the loser carries the next month's period.
func TestUnlockSeesAGrantMadeWhileItWaited(t *testing.T) {
	for name, nextPeriod := range map[string]bool{"same period": false, "next period": true} {
		t.Run(name, func(t *testing.T) {
			e, ownerID, ctx := legacyPricedTokenEngine(t)
			opts := freeTokenOptions(ownerID)
			state, err := e.TokenStateFor(ctx, opts)
			if err != nil {
				t.Fatal(err)
			}
			price, ok := e.Registry.TokenPriceFor(ctx, entitlementkit.TokenActionProblemUnlock)
			if !ok {
				t.Fatal("problem_unlock must be priced")
			}
			pid, err := ParseUUID(ownerID)
			if err != nil {
				t.Fatal(err)
			}

			loser, err := e.db.Pool().Begin(ctx)
			if err != nil {
				t.Fatal(err)
			}
			defer loser.Rollback(ctx) //nolint:errcheck
			winner, err := e.SpendForUnlock(ctx, opts, entitlementkit.TokenActionProblemUnlock, "two-sum")
			if err != nil {
				t.Fatal(err)
			}

			periodRef := state.PeriodRef
			if nextPeriod {
				periodRef += "-next"
			}
			balance, _, alreadyUnlocked, _, applied, err := debitUnlockOnTx(
				ctx, loser, pid, price, "two-sum", periodRef, TokenUnlockExpiry(time.Now().UTC()),
			)
			if err != nil {
				t.Fatalf("second click: %v", err)
			}
			if !alreadyUnlocked || applied || balance != winner.Balance {
				t.Fatalf("second click: alreadyUnlocked=%v applied=%v balance=%d, want the first unlock and balance %d",
					alreadyUnlocked, applied, balance, winner.Balance)
			}
		})
	}
}

// Historical token price rows remain visible to admins but cannot be spent.
func TestMigrationRetiresLearningTokenPrices(t *testing.T) {
	e, _, ctx := tokenIntegrationEngine(t)

	prices, err := e.Registry.TokenPricesAll(ctx)
	if err != nil {
		t.Fatal(err)
	}
	for _, action := range []string{entitlementkit.TokenActionProblemUnlock, entitlementkit.TokenActionDojoSession, entitlementkit.TokenActionCodeRun} {
		if _, ok := e.Registry.TokenPriceFor(ctx, action); ok {
			t.Fatalf("retired action %q is still spendable", action)
		}
		found := false
		for _, price := range prices {
			if price.ActionKey == action {
				found = true
				if price.Active {
					t.Fatalf("retired action %q is active in admin catalog", action)
				}
			}
		}
		if !found {
			t.Fatalf("historical price %q missing from admin catalog", action)
		}
	}

	def, ok := e.Registry.Entitlement(ctx, entitlementkit.MeterLearnTokens)
	if !ok {
		t.Fatal("learn_tokens is not in the entitlement catalog")
	}
	if def.Kind != "meter" || !def.Rollover || def.RolloverCapPeriods != 3 {
		t.Fatalf("learn_tokens def = %+v, want a rollover meter capped at 3 periods", def)
	}
}

// Deactivating a price row is the documented kill switch for that meter, so the
// admin read has to keep showing the row afterwards: the shared snapshot drops
// it (that is what takes the action off tokens), and if the admin list read the
// same snapshot the operator would have no row left to switch back on.
func TestTokenPricesAllKeepsADeactivatedRowRecoverable(t *testing.T) {
	e, _, ctx := tokenIntegrationEngine(t)

	if _, ok := e.Registry.TokenPriceFor(ctx, entitlementkit.TokenActionDebugTrace); ok {
		t.Fatal("a deactivated price is still charged")
	}
	all, err := e.Registry.TokenPricesAll(ctx)
	if err != nil {
		t.Fatal(err)
	}
	var found bool
	for _, tp := range all {
		if tp.ActionKey == entitlementkit.TokenActionDebugTrace {
			found = true
			if tp.Active {
				t.Fatalf("%s reads active after deactivation", tp.ActionKey)
			}
		} else if tp.ActionKey == entitlementkit.TokenActionProblemUnlock && tp.Active {
			t.Fatalf("%s unexpectedly reads active", tp.ActionKey)
		}
	}
	if !found {
		t.Fatalf("deactivated %s dropped out of the admin read: %+v", entitlementkit.TokenActionDebugTrace, all)
	}
}

// The usage summary is what the wallet's own copy is built from ("this month
// you opened 12 problems and ran your code 48 times"), so it has to be exactly
// the account's spend for the period: every priced action, nothing that was
// not a spend, and the moment the spending started.
func TestTokenUsageSummarisesOnlyThePeriodsPricedDebits(t *testing.T) {
	e, ownerID, ctx := legacyPricedTokenEngine(t)
	opts := freeTokenOptions(ownerID)

	state, err := e.TokenStateFor(ctx, opts)
	if err != nil {
		t.Fatal(err)
	}
	empty, err := e.TokenUsageFor(ctx, ownerID, state.PeriodRef)
	if err != nil {
		t.Fatal(err)
	}
	if empty.Spent != 0 || empty.FirstSpendAt != nil || len(empty.Actions) != 0 {
		t.Fatalf("usage before any spend = %+v, want nothing", empty)
	}

	before := time.Now().UTC().Add(-time.Second)
	if _, err := e.SpendForUnlock(ctx, opts, entitlementkit.TokenActionProblemUnlock, "two-sum"); err != nil {
		t.Fatal(err)
	}
	if _, err := e.SpendForUnlock(ctx, opts, entitlementkit.TokenActionProblemUnlock, "three-sum"); err != nil {
		t.Fatal(err)
	}
	// A retried unlock is not a second purchase and must not count as one.
	if _, err := e.SpendForUnlock(ctx, opts, entitlementkit.TokenActionProblemUnlock, "two-sum"); err != nil {
		t.Fatal(err)
	}
	run, err := e.SpendForAction(ctx, opts, entitlementkit.TokenActionCodeRun, "code_run:nonce-1")
	if err != nil {
		t.Fatal(err)
	}
	// An operator's goodwill grant moves the balance but bought nothing.
	if _, _, err := e.AdjustLearnTokens(ctx, ownerID, 25, "admin_grant", "usage-test"); err != nil {
		t.Fatal(err)
	}

	usage, err := e.TokenUsageFor(ctx, ownerID, state.PeriodRef)
	if err != nil {
		t.Fatal(err)
	}
	unlockPrice, _ := e.Registry.TokenPriceFor(ctx, entitlementkit.TokenActionProblemUnlock)
	wantSpent := 2*unlockPrice.Cost + run.Cost
	if usage.Spent != wantSpent {
		t.Fatalf("spent = %d, want %d (two unlocks and one run)", usage.Spent, wantSpent)
	}
	if usage.FirstSpendAt == nil || usage.FirstSpendAt.Before(before) ||
		usage.FirstSpendAt.After(time.Now().UTC().Add(time.Second)) {
		t.Fatalf("first_spend_at = %v, want the moment of the first debit", usage.FirstSpendAt)
	}
	counts := map[string]TokenUsageAction{}
	for _, action := range usage.Actions {
		counts[action.ActionKey] = action
	}
	if got := counts[entitlementkit.TokenActionProblemUnlock]; got.Count != 2 || got.Tokens != 2*unlockPrice.Cost {
		t.Fatalf("problem_unlock usage = %+v, want 2 purchases", got)
	}
	if got := counts[entitlementkit.TokenActionCodeRun]; got.Count != 1 || got.Tokens != run.Cost {
		t.Fatalf("code_run usage = %+v, want 1 run", got)
	}
	if len(usage.Actions) != 2 {
		t.Fatalf("actions = %+v, want only the two priced actions", usage.Actions)
	}

	wallet, err := e.TokenWalletFor(ctx, opts)
	if err != nil {
		t.Fatal(err)
	}
	now, err := e.TokenStateFor(ctx, opts)
	if err != nil {
		t.Fatal(err)
	}
	unlocks, err := e.ListTokenUnlocks(ctx, ownerID)
	if err != nil {
		t.Fatal(err)
	}
	if len(unlocks) != 2 || wallet.State != now || !reflect.DeepEqual(wallet.Unlocks, unlocks) ||
		wallet.Usage == nil || !reflect.DeepEqual(*wallet.Usage, usage) {
		t.Fatalf("wallet = %+v, want state %+v, unlocks %+v and usage %+v", wallet, now, unlocks, usage)
	}
	pro := entitlementkit.ResolveOptions{ProfileID: ownerID, PlanID: "pro", SubscriptionStatus: "active"}
	if paid, err := e.TokenWalletFor(ctx, pro); err != nil || !paid.State.Unlimited || paid.Usage != nil || len(paid.Unlocks) != 2 {
		t.Fatalf("unlimited wallet = %+v err=%v, want its unlocks and no usage", paid, err)
	}

	other, err := e.TokenUsageFor(ctx, ownerID, "month:1999-01")
	if err != nil {
		t.Fatal(err)
	}
	if other.Spent != 0 || len(other.Actions) != 0 {
		t.Fatalf("another period's usage = %+v, want nothing", other)
	}
}

// A plan-subscription sync cancelled every legacy add-on row (no subscription
// id) whose offer it did not carry, though Stripe still billed that add-on on
// its own subscription. Only a legacy row past its paid period is closed.
func TestAddonSyncKeepsLegacyRowsInsideTheirPaidPeriodPostgres(t *testing.T) {
	e, ownerID, ctx := tokenIntegrationEngine(t)
	pool := e.db.Pool()
	paid, lapsed := "legacy-paid-"+ownerID, "legacy-lapsed-"+ownerID
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from billing.subscription_items where profile_id = $1::uuid`, ownerID)
		_, _ = pool.Exec(context.Background(), `delete from billing.offers where id = any($1::text[])`, []string{paid, lapsed})
	})
	if _, err := pool.Exec(ctx, `
insert into billing.offers (id, kind, title, active) values ($1, 'addon_recurring', 'Paid', false), ($2, 'addon_recurring', 'Lapsed', false)`,
		paid, lapsed); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into billing.subscription_items (profile_id, offer_id, status, current_period_end)
values ($1::uuid, $2, 'active', now() + interval '20 days'), ($1::uuid, $3, 'active', now() - interval '20 days')`,
		ownerID, paid, lapsed); err != nil {
		t.Fatal(err)
	}
	if err := e.CancelSubscriptionItemsForStripeSubExcept(ctx, ownerID, "sub_plan", []string{"some-other-offer"}); err != nil {
		t.Fatal(err)
	}
	status := func(offer string) string {
		var s string
		if err := pool.QueryRow(ctx, `select status from billing.subscription_items where profile_id = $1::uuid and offer_id = $2`,
			ownerID, offer).Scan(&s); err != nil {
			t.Fatal(err)
		}
		return s
	}
	if got := status(paid); got != "active" {
		t.Fatalf("legacy add-on inside its paid period = %s, want active", got)
	}
	if got := status(lapsed); got != "canceled" {
		t.Fatalf("lapsed legacy add-on = %s, want canceled", got)
	}
}

// A retry after this period's unlock grant was revoked hit the existing debit
// and answered "already unlocked" with no grant behind it, so the client
// opened a target its gate refused.
func TestSpendForUnlockAfterARevokedGrantIsNotReportedUnlocked(t *testing.T) {
	e, ownerID, ctx := legacyPricedTokenEngine(t)
	opts := freeTokenOptions(ownerID)
	if _, err := e.SpendForUnlock(ctx, opts, entitlementkit.TokenActionProblemUnlock, "two-sum"); err != nil {
		t.Fatal(err)
	}
	if _, err := e.db.Pool().Exec(ctx, `
update billing.grants set revoked_at = now()
where profile_id = $1::uuid and source_kind = $2 and content_ref_id = 'two-sum'`, ownerID, GrantToken); err != nil {
		t.Fatal(err)
	}
	retry, err := e.SpendForUnlock(ctx, opts, entitlementkit.TokenActionProblemUnlock, "two-sum")
	if !errors.Is(err, ErrTokenUnlockRevoked) || retry.AlreadyUnlocked {
		t.Fatalf("retry = %+v err=%v, want ErrTokenUnlockRevoked", retry, err)
	}
}
