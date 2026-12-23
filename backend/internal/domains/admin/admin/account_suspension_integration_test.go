//go:build integration

package admin

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5/pgxpool"
)

const (
	accountStatusActorID  = "10000000-0000-4000-8000-000000000173"
	accountStatusTargetID = "20000000-0000-4000-8000-000000000173"
)

type accountStatusTestAuth struct{}

func (accountStatusTestAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return &identitykit.Profile{
		ID: accountStatusActorID, Email: "suspension-admin@example.com",
		IsAdmin: true, AdminRole: "owner", AccountStatus: "active",
	}, 0, ""
}

func (accountStatusTestAuth) StartImpersonation(context.Context, string) error { return nil }

func TestAccountStatusReportsUnavailableDatabase(t *testing.T) {
	db := closedTestDB()
	mux := http.NewServeMux()
	NewHandler(db, nil, nil, nil, accountStatusTestAuth{}, TestOwnership(db)).Register(mux)
	for action, message := range map[string]string{
		"suspend":    "account lookup failed",
		"reactivate": "account status update failed",
	} {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPost,
			"/api/admin/users/"+accountStatusTargetID+"/"+action,
			strings.NewReader(`{"reason":"Security review"}`))
		mux.ServeHTTP(rec, req)
		if rec.Code != http.StatusInternalServerError || !strings.Contains(rec.Body.String(), message) {
			t.Errorf("%s status = %d, body = %s", action, rec.Code, rec.Body.String())
		}
	}
}

func TestAccountSuspensionLifecycleIntegration(t *testing.T) {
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
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from kernel.audit_logs where actor_profile_id in ($1::uuid, $2::uuid) or record_id in ($1::text, $2::text)`, accountStatusActorID, accountStatusTargetID)
		_, _ = pool.Exec(ctx, `delete from public.profiles where id in ($1, $2)`, accountStatusActorID, accountStatusTargetID)
	}
	cleanup()
	t.Cleanup(cleanup)

	_, err = pool.Exec(ctx, `
insert into public.profiles
  (id, email, display_name, personal_room_code, is_anonymous, is_admin, admin_role,
   plan_id, subscription_status, account_status)
values
  ($1, 'suspension-admin@example.com', 'Suspension Admin', 'SUS173', false, true, 'admin', 'free', 'none', 'active'),
  ($2, 'suspension-target@example.com', 'Suspension Target', 'TGT173', false, false, null, 'pro', 'active', 'active')`,
		accountStatusActorID, accountStatusTargetID)
	if err != nil {
		t.Fatal(err)
	}
	_, err = pool.Exec(ctx, `
insert into public.password_reset_tokens (profile_id, token_hash, expires_at)
values ($1, 'suspension-reset-token-173', now() + interval '1 hour')`, accountStatusTargetID)
	if err != nil {
		t.Fatal(err)
	}

	mux := http.NewServeMux()
	handler := NewHandler(
		database.NewDB(pool), profile.NewRepository(database.NewDB(pool), nil), nil, nil, accountStatusTestAuth{},
		TestOwnership(database.NewDB(pool)),
	)
	handler.Register(mux)
	request := func(path, body string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPost, path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		mux.ServeHTTP(rec, req)
		return rec
	}

	rec := request("/api/admin/users/"+accountStatusTargetID+"/suspend", `{"reason":"Confirmed account takeover"}`)
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("suspend without billing status = %d, body = %s", rec.Code, rec.Body.String())
	}
	closure := &recordingClosureBilling{}
	handler.closureBilling = closure
	rec = request("/api/admin/users/"+accountStatusTargetID+"/suspend", `{"reason":"Confirmed account takeover"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("suspend status = %d, body = %s", rec.Code, rec.Body.String())
	}
	if len(closure.suspended) != 1 || closure.suspended[0] != accountStatusTargetID {
		t.Fatalf("billing cancellation calls = %v", closure.suspended)
	}
	var status, reason, planID, subscriptionStatus string
	var epoch int
	var suspendedAt *time.Time
	if err := pool.QueryRow(ctx, `
select account_status, suspension_reason, suspended_at, session_epoch, plan_id, subscription_status
from public.profiles where id = $1`, accountStatusTargetID).Scan(
		&status, &reason, &suspendedAt, &epoch, &planID, &subscriptionStatus,
	); err != nil {
		t.Fatal(err)
	}
	if status != "suspended" || reason != "Confirmed account takeover" || suspendedAt == nil || epoch != 1 {
		t.Fatalf("suspended row = status %q reason %q at %v epoch %d", status, reason, suspendedAt, epoch)
	}
	if planID != "pro" || subscriptionStatus != "active" {
		t.Fatalf("suspension changed billing: plan=%q status=%q", planID, subscriptionStatus)
	}
	var resetUsed bool
	if err := pool.QueryRow(ctx, `select used_at is not null from public.password_reset_tokens where token_hash = 'suspension-reset-token-173'`).Scan(&resetUsed); err != nil || !resetUsed {
		t.Fatalf("reset token invalidated = %v, error = %v", resetUsed, err)
	}

	rec = request("/api/admin/users/"+accountStatusTargetID+"/reactivate", `{"reason":"Identity verified"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("reactivate status = %d, body = %s", rec.Code, rec.Body.String())
	}
	var reasonCleared, atCleared bool
	if err := pool.QueryRow(ctx, `
select account_status, session_epoch, suspension_reason is null, suspended_at is null,
       plan_id, subscription_status
from public.profiles where id = $1`, accountStatusTargetID).Scan(
		&status, &epoch, &reasonCleared, &atCleared, &planID, &subscriptionStatus,
	); err != nil {
		t.Fatal(err)
	}
	if status != "active" || epoch != 2 || !reasonCleared || !atCleared || planID != "pro" || subscriptionStatus != "active" {
		t.Fatalf("reactivated row = status %q epoch %d reasonCleared=%v atCleared=%v plan=%q billing=%q", status, epoch, reasonCleared, atCleared, planID, subscriptionStatus)
	}
	var auditCount int
	if err := pool.QueryRow(ctx, `
select count(*) from kernel.audit_logs
where actor_profile_id = $1 and record_id = $2
  and action in ('account_suspend', 'account_reactivate')`, accountStatusActorID, accountStatusTargetID).Scan(&auditCount); err != nil {
		t.Fatal(err)
	}
	if auditCount != 2 {
		t.Fatalf("account lifecycle audit rows = %d, want 2", auditCount)
	}

	if rec := request("/api/admin/users/"+accountStatusTargetID+"/suspend", `{"reason":""}`); rec.Code != http.StatusBadRequest {
		t.Fatalf("blank reason status = %d, want 400", rec.Code)
	}
	if rec := request("/api/admin/users/"+accountStatusActorID+"/suspend", `{"reason":"self"}`); rec.Code != http.StatusConflict {
		t.Fatalf("self suspension status = %d, want 409", rec.Code)
	}

	rows, err := pool.Query(ctx, `
update public.profiles
set account_status = 'suspended'
where id not in ($1, $2)
  and account_status = 'active'
  and is_anonymous = false
  and case coalesce(admin_role, '')
        when 'owner' then true
        when 'admin' then true
        when 'support' then false
        when 'editor' then false
        else is_admin
      end
returning id::text`, accountStatusActorID, accountStatusTargetID)
	if err != nil {
		t.Fatal(err)
	}
	var temporarilySuspendedAdmins []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			rows.Close()
			t.Fatal(err)
		}
		temporarilySuspendedAdmins = append(temporarilySuspendedAdmins, id)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		t.Fatal(err)
	}
	rows.Close()
	t.Cleanup(func() {
		for _, id := range temporarilySuspendedAdmins {
			_, _ = pool.Exec(context.Background(), `update public.profiles set account_status = 'active' where id = $1`, id)
		}
	})

	_, err = pool.Exec(ctx, `update public.profiles set account_status = 'suspended' where id = $1`, accountStatusActorID)
	if err == nil {
		_, err = pool.Exec(ctx, `update public.profiles set is_admin = true, admin_role = 'admin' where id = $1`, accountStatusTargetID)
	}
	if err != nil {
		t.Fatal(err)
	}
	rec = request("/api/admin/users/"+accountStatusTargetID+"/suspend", `{"reason":"would remove last active admin"}`)
	if rec.Code != http.StatusConflict {
		t.Fatalf("last-admin suspension status = %d, body = %s", rec.Code, rec.Body.String())
	}
}

const (
	rankSupportID   = "10000000-0000-4000-8000-000000000190"
	rankOwnerID     = "20000000-0000-4000-8000-000000000190"
	rankAdminID     = "30000000-0000-4000-8000-000000000190"
	rankOperatorID  = "40000000-0000-4000-8000-000000000190"
	rankSecondAdmin = "50000000-0000-4000-8000-000000000190"
)

// rankTestAuth answers with whichever operator the test last chose.
type rankTestAuth struct{ as *identitykit.Profile }

func (a *rankTestAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return a.as, 0, ""
}

func (a *rankTestAuth) StartImpersonation(context.Context, string) error { return nil }

// recordingClosureBilling stands in for Stripe and remembers who it was asked to stop billing.
type recordingClosureBilling struct{ suspended []string }

func (c *recordingClosureBilling) CancelForAccountClosure(context.Context, string) (bool, error) {
	return false, nil
}

func (c *recordingClosureBilling) CancelForAccountSuspension(_ context.Context, id string) (bool, error) {
	c.suspended = append(c.suspended, id)
	return true, nil
}

func rankFixture(t *testing.T) (context.Context, *pgxpool.Pool) {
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
	ids := []string{rankSupportID, rankOwnerID, rankAdminID, rankOperatorID, rankSecondAdmin}
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from kernel.audit_logs where actor_profile_id = any($1::uuid[]) or record_id = any($2::text[])`, ids, ids)
		_, _ = pool.Exec(ctx, `delete from public.profiles where id = any($1::uuid[])`, ids)
	}
	cleanup()
	t.Cleanup(cleanup)
	return ctx, pool
}

func insertRankProfile(ctx context.Context, t *testing.T, pool *pgxpool.Pool, id, room, role, plan, status string) {
	t.Helper()
	isAdmin := role == identitykit.RoleOwner || role == identitykit.RoleAdmin
	email := room + "@example.com"
	if role == identitykit.RoleOwner {
		email = identitykit.PlatformAdminEmail
	}
	var roleArg any
	if role != "" {
		roleArg = role
	}
	if _, err := pool.Exec(ctx, `
insert into public.profiles
  (id, email, display_name, personal_room_code, is_anonymous, is_admin, admin_role,
   plan_id, subscription_status, account_status)
values ($1, $2, $3, $4, false, $5, $6, $7, $8, 'active')`,
		id, email, "Rank "+room, room, isAdmin, roleArg, plan, status); err != nil {
		t.Fatal(err)
	}
}

// A refused change must leave the money alone. Stripe used to be cancelled
// before any check ran, so a support operator who was refused still cancelled
// the owner's subscription.
func TestRefusedAccountChangesNeverReachBillingIntegration(t *testing.T) {
	ctx, pool := rankFixture(t)
	insertRankProfile(ctx, t, pool, rankSupportID, "RNK190S", identitykit.RoleSupport, "free", "none")
	insertRankProfile(ctx, t, pool, rankOwnerID, "RNK190O", identitykit.RoleOwner, "pro", "active")
	insertRankProfile(ctx, t, pool, rankAdminID, "RNK190A", identitykit.RoleAdmin, "pro", "active")

	auth := &rankTestAuth{as: &identitykit.Profile{ID: rankSupportID, AdminRole: identitykit.RoleSupport}}
	closure := &recordingClosureBilling{}
	handler := NewHandler(database.NewDB(pool), profile.NewRepository(database.NewDB(pool), nil), nil, nil, auth, WithClosureBilling(closure), TestOwnership(database.NewDB(pool)))
	mux := http.NewServeMux()
	handler.Register(mux)
	post := func(path, body string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPost, path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		mux.ServeHTTP(rec, req)
		return rec
	}
	state := func(id string) (status string, epoch int) {
		if err := pool.QueryRow(ctx, `select account_status, session_epoch from public.profiles where id = $1`, id).Scan(&status, &epoch); err != nil {
			t.Fatal(err)
		}
		return status, epoch
	}

	// Support may not touch the tiers above it, in either direction or by sign-out.
	for _, target := range []string{rankOwnerID, rankAdminID} {
		if rec := post("/api/admin/users/"+target+"/suspend", `{"reason":"not mine to do"}`); rec.Code != http.StatusForbidden {
			t.Errorf("support suspending %s = %d, want 403; body=%s", target, rec.Code, rec.Body.String())
		}
		if rec := post("/api/admin/users/"+target+"/force-logout", `{}`); rec.Code != http.StatusForbidden {
			t.Errorf("support signing out %s = %d, want 403; body=%s", target, rec.Code, rec.Body.String())
		}
		if status, epoch := state(target); status != "active" || epoch != 0 {
			t.Errorf("%s was changed by a refused request: status=%s epoch=%d", target, status, epoch)
		}
	}
	if len(closure.suspended) != 0 {
		t.Fatalf("billing was asked to stop %v for requests that were refused", closure.suspended)
	}

	// An owner keeps the reach: the same sign-out is fine.
	auth.as = &identitykit.Profile{ID: rankOwnerID, AdminRole: identitykit.RoleOwner, IsAdmin: true}
	if rec := post("/api/admin/users/"+rankAdminID+"/force-logout", `{}`); rec.Code != http.StatusOK {
		t.Fatalf("owner signing out an admin = %d, want 200; body=%s", rec.Code, rec.Body.String())
	}
	if _, epoch := state(rankAdminID); epoch != 1 {
		t.Fatalf("session epoch = %d, want 1 after the sign-out", epoch)
	}
}

// The last-admin guard has to run before billing is touched, not after. The
// comment on the old order called a refusal after the cancel "the rare race",
// but suspending the only active admin who also pays was refused every time,
// after their subscription had already been cancelled.
func TestLastAdminRefusalDoesNotCancelTheirSubscriptionIntegration(t *testing.T) {
	ctx, pool := rankFixture(t)
	// The operator is an owner in the session but not an admin row, so the
	// target below is the only active full admin once the others are set aside.
	insertRankProfile(ctx, t, pool, rankOperatorID, "RNK190P", "", "free", "none")
	insertRankProfile(ctx, t, pool, rankAdminID, "RNK190A", identitykit.RoleAdmin, "pro", "active")

	rows, err := pool.Query(ctx, `
update public.profiles
set account_status = 'suspended'
where id <> all($1::uuid[])
  and account_status = 'active'
  and is_anonymous = false
  and case coalesce(admin_role, '')
        when 'owner' then true
        when 'admin' then true
        when 'support' then false
        when 'editor' then false
        else is_admin
      end
returning id::text`, []string{rankOperatorID, rankAdminID, rankSecondAdmin})
	if err != nil {
		t.Fatal(err)
	}
	var setAside []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			rows.Close()
			t.Fatal(err)
		}
		setAside = append(setAside, id)
	}
	rows.Close()
	t.Cleanup(func() {
		for _, id := range setAside {
			_, _ = pool.Exec(context.Background(), `update public.profiles set account_status = 'active' where id = $1`, id)
		}
	})

	auth := &rankTestAuth{as: &identitykit.Profile{ID: rankOperatorID, AdminRole: identitykit.RoleOwner, IsAdmin: true}}
	closure := &recordingClosureBilling{}
	handler := NewHandler(database.NewDB(pool), profile.NewRepository(database.NewDB(pool), nil), nil, nil, auth, WithClosureBilling(closure), TestOwnership(database.NewDB(pool)))
	mux := http.NewServeMux()
	handler.Register(mux)
	suspend := func(id string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPost, "/api/admin/users/"+id+"/suspend", strings.NewReader(`{"reason":"last admin check"}`))
		req.Header.Set("Content-Type", "application/json")
		mux.ServeHTTP(rec, req)
		return rec
	}

	if rec := suspend(rankAdminID); rec.Code != http.StatusConflict {
		t.Fatalf("suspending the last admin = %d, want 409; body=%s", rec.Code, rec.Body.String())
	}
	if len(closure.suspended) != 0 {
		t.Fatalf("the last admin's subscription was cancelled (%v) for a suspension that was refused", closure.suspended)
	}

	// With another admin standing the same request goes through and does stop billing.
	insertRankProfile(ctx, t, pool, rankSecondAdmin, "RNK190B", identitykit.RoleAdmin, "free", "none")
	if rec := suspend(rankAdminID); rec.Code != http.StatusOK {
		t.Fatalf("suspending one of two admins = %d, want 200; body=%s", rec.Code, rec.Body.String())
	}
	if len(closure.suspended) != 1 || closure.suspended[0] != rankAdminID {
		t.Fatalf("billing was asked to stop %v, want exactly [%s]", closure.suspended, rankAdminID)
	}
}

// cancelingClosureBilling stops the billing, then ends the request that asked
// for it — the operator closing the tab, or the route deadline a slow Stripe
// answer used up.
type cancelingClosureBilling struct {
	cancelRequest context.CancelFunc
}

func (c *cancelingClosureBilling) CancelForAccountClosure(context.Context, string) (bool, error) {
	c.cancelRequest()
	return true, nil
}

func (c *cancelingClosureBilling) CancelForAccountSuspension(context.Context, string) (bool, error) {
	c.cancelRequest()
	return true, nil
}

// Once Stripe has stopped billing, the suspension and its audit row have to
// land: abandoned on the request's context, the account stayed active with its
// subscription gone and nothing recording why.
func TestSuspensionCompletesAfterBillingStopsEvenIfTheRequestEndsIntegration(t *testing.T) {
	ctx, pool := rankFixture(t)
	insertRankProfile(ctx, t, pool, rankOwnerID, "RNK190O", identitykit.RoleOwner, "free", "none")
	insertRankProfile(ctx, t, pool, rankOperatorID, "RNK190P", "", "pro", "active")

	auth := &rankTestAuth{as: &identitykit.Profile{ID: rankOwnerID, AdminRole: identitykit.RoleOwner, IsAdmin: true}}
	reqCtx, cancelReq := context.WithCancel(context.Background())
	defer cancelReq()
	handler := NewHandler(database.NewDB(pool), profile.NewRepository(database.NewDB(pool), nil), nil, nil, auth, WithClosureBilling(&cancelingClosureBilling{cancelRequest: cancelReq}), TestOwnership(database.NewDB(pool)))
	mux := http.NewServeMux()
	handler.Register(mux)

	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/api/admin/users/"+rankOperatorID+"/suspend",
		strings.NewReader(`{"reason":"chargeback abuse"}`)).WithContext(reqCtx)
	req.Header.Set("Content-Type", "application/json")
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("suspend = %d, want 200; body=%s", rec.Code, rec.Body.String())
	}
	var status string
	var audited int
	if err := pool.QueryRow(ctx, `select account_status from public.profiles where id = $1`, rankOperatorID).Scan(&status); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `select count(*) from kernel.audit_logs where record_id = $1 and action = 'account_suspend'`, rankOperatorID).Scan(&audited); err != nil {
		t.Fatal(err)
	}
	if status != "suspended" || audited != 1 {
		t.Fatalf("status=%s audit rows=%d, want suspended with one audit row", status, audited)
	}
}
