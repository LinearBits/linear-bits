package admin

import (
	"context"
	"os"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// The page reads only claims whose invitee has activated, so idle claims ahead
// of an activated one cost no page budget: one page of one claim pays it. The
// idle claims stay pending and are paid once their invitee studies.
func TestRewardDueReadsOnlyActivatedClaims(t *testing.T) {
	pool := referralTestPool(t)
	ctx := context.Background()
	const referrer = "53000000-0000-4000-8000-000000000100"
	claimants := []string{
		"53000000-0000-4000-8000-000000000101",
		"53000000-0000-4000-8000-000000000102",
		"53000000-0000-4000-8000-000000000103",
		"53000000-0000-4000-8000-000000000104", // the one who studied
	}
	seedReferralClaims(t, pool, referrer, claimants, claimants[3])

	worker := NewReferralRewardWorker(pool, nil, TestReferralOwnership(database.NewDB(pool)))
	worker.pageSize, worker.maxPages = 1, 1
	if n, err := worker.RewardDue(ctx); err != nil || n != 1 {
		t.Fatalf("RewardDue paid %d (err %v), want the activated claim behind the idle ones", n, err)
	}
	var pending int
	if err := pool.QueryRow(ctx, `
select count(*) from platform.comp_invitations
where referrer_profile_id = $1::uuid and referrer_rewarded_at is null`, referrer).Scan(&pending); err != nil {
		t.Fatal(err)
	}
	if pending != 3 {
		t.Fatalf("pending idle claims = %d, want 3 left pending", pending)
	}
	if _, err := pool.Exec(ctx, `
insert into learn.problem_attempts (id, profile_id, problem_id, kind, correct)
values (gen_random_uuid(), $1, 'two-sum-sorted', 'recall', true)`, claimants[0]); err != nil {
		t.Fatal(err)
	}
	if n, err := NewReferralRewardWorker(pool, nil, TestReferralOwnership(database.NewDB(pool))).RewardDue(ctx); err != nil || n != 1 {
		t.Fatalf("RewardDue paid %d (err %v) after an idle invitee studied, want 1", n, err)
	}
}

// seedReferralClaims inserts a referrer and its claimants, oldest claim first,
// with only the listed claimants activated. Rows are cleaned on test end.
func seedReferralClaims(t *testing.T, pool *pgxpool.Pool, referrer string, claimants []string, activated ...string) {
	t.Helper()
	ctx := context.Background()
	ids := append([]string{referrer}, claimants...)
	clean := func() {
		_, _ = pool.Exec(ctx, `delete from platform.comp_invitations where redeemed_by_profile_id = any($1::uuid[]) or referrer_profile_id = any($1::uuid[])`, ids)
		_, _ = pool.Exec(ctx, `delete from learn.problem_attempts where profile_id = any($1::uuid[])`, ids)
		_, _ = pool.Exec(ctx, `delete from platform.referral_codes where profile_id = any($1::uuid[])`, ids)
		_, _ = pool.Exec(ctx, `delete from billing.accounts where user_id = any($1::uuid[])`, ids)
		_, _ = pool.Exec(ctx, `delete from identity.users where id = any($1::uuid[])`, ids)
	}
	clean()
	t.Cleanup(clean)
	for _, id := range ids {
		if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous, email_verified_at)
values ($1, $2, 'P', false, now())`, id, "seed-"+id+"@example.com"); err != nil {
			t.Fatal(err)
		}
		if _, err := pool.Exec(ctx, `
insert into billing.accounts (user_id, plan_id, subscription_status)
values ($1, 'free', 'none')`, id); err != nil {
			t.Fatal(err)
		}
	}
	for i, id := range claimants {
		if _, err := pool.Exec(ctx, `
insert into platform.comp_invitations
  (email, duration, expires_at, redeemed_at, redeemed_by_profile_id, source, referrer_profile_id)
values ($1, 'week', now() + interval '7 days', now() - make_interval(hours => $2), $3, 'referral', $4)`,
			"claim-"+id+"@example.com", len(claimants)+10-i, id, referrer); err != nil {
			t.Fatal(err)
		}
	}
	for _, id := range activated {
		if _, err := pool.Exec(ctx, `
insert into learn.problem_attempts (id, profile_id, problem_id, kind, correct)
values (gen_random_uuid(), $1, 'two-sum-sorted', 'recall', true)`, id); err != nil {
			t.Fatal(err)
		}
	}
}

func referralTestPool(t *testing.T) *pgxpool.Pool {
	t.Helper()
	dbURL := os.Getenv("TEST_DATABASE_URL")
	if dbURL == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	pool, err := pgxpool.New(context.Background(), dbURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(context.Background(), pool); err != nil {
		t.Fatal(err)
	}
	return pool
}

// Activated claims a pass cannot pay (the referrer is Stripe-billed) stay
// pending and oldest. More of them than one pass reads used to starve the
// queue for good: every tick restarted at the oldest claim and stopped at the
// page budget, so a payable claim behind them was never reached. The next pass
// resumes.
func TestRewardDueResumesWhereThePreviousPassStopped(t *testing.T) {
	pool := referralTestPool(t)
	ctx := context.Background()
	const billed = "53000000-0000-4000-8000-000000000540"
	billedClaimants := []string{
		"53000000-0000-4000-8000-000000000541",
		"53000000-0000-4000-8000-000000000542",
		"53000000-0000-4000-8000-000000000543",
	}
	seedReferralClaims(t, pool, billed, billedClaimants, billedClaimants...)
	if _, err := pool.Exec(ctx, `
update billing.accounts set stripe_subscription_id = 'sub_resume_test', subscription_status = 'active'
where user_id = $1::uuid`, billed); err != nil {
		t.Fatal(err)
	}
	const referrer = "53000000-0000-4000-8000-000000000545"
	claimant := "53000000-0000-4000-8000-000000000546"
	seedReferralClaims(t, pool, referrer, []string{claimant}, claimant)
	if _, err := pool.Exec(ctx, `
update platform.comp_invitations set redeemed_at = now() - interval '1 hour'
where redeemed_by_profile_id = $1::uuid`, claimant); err != nil {
		t.Fatal(err)
	}

	worker := NewReferralRewardWorker(pool, nil, TestReferralOwnership(database.NewDB(pool)))
	worker.pageSize, worker.maxPages = 1, 2
	if n, err := worker.RewardDue(ctx); err != nil || n != 0 {
		t.Fatalf("first pass paid %d (err %v); its budget ends before the payable claim", n, err)
	}
	if n, err := worker.RewardDue(ctx); err != nil || n != 1 {
		t.Fatalf("second pass paid %d (err %v), want the payable claim the first pass did not reach", n, err)
	}
}

// Disabling a code for fraud refused new claims, but the claims already made
// kept paying the referrer weeks and milestones up to the cap. They are held
// while the code is disabled (or the account suspended) and paid once it is
// enabled again.
func TestRewardDueHoldsClaimsOfADisabledCodeOrSuspendedReferrer(t *testing.T) {
	pool := referralTestPool(t)
	ctx := context.Background()
	const referrer = "53000000-0000-4000-8000-000000000710"
	claimant := "53000000-0000-4000-8000-000000000711"
	seedReferralClaims(t, pool, referrer, []string{claimant}, claimant)
	if _, err := pool.Exec(ctx, `
insert into platform.referral_codes (profile_id, code, disabled_at, disabled_reason)
values ($1, 'FRAUD071', now(), 'sock puppets')`, referrer); err != nil {
		t.Fatal(err)
	}

	worker := NewReferralRewardWorker(pool, nil, TestReferralOwnership(database.NewDB(pool)))
	if n, err := worker.RewardDue(ctx); err != nil || n != 0 {
		t.Fatalf("paid %d (err %v) for a claim on a disabled code", n, err)
	}
	if _, err := pool.Exec(ctx, `update platform.referral_codes set disabled_at = null where profile_id = $1`, referrer); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `update identity.users set account_status = 'suspended' where id = $1`, referrer); err != nil {
		t.Fatal(err)
	}
	if n, err := worker.RewardDue(ctx); err != nil || n != 0 {
		t.Fatalf("paid %d (err %v) to a suspended referrer", n, err)
	}
	if _, err := pool.Exec(ctx, `update identity.users set account_status = 'active' where id = $1`, referrer); err != nil {
		t.Fatal(err)
	}
	if n, err := worker.RewardDue(ctx); err != nil || n != 1 {
		t.Fatalf("paid %d (err %v) once the hold lifted, want the held reward", n, err)
	}
}
