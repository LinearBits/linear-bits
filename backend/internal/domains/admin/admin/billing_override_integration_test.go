package admin_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/domains/learning/prep"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5/pgxpool"
)

type billingOverrideAuth struct {
	actor      *identitykit.Profile
	invalidate func(string)
}

func (a billingOverrideAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return a.actor, 0, ""
}

func (billingOverrideAuth) StartImpersonation(context.Context, string) error { return nil }

func (billingOverrideAuth) IsImpersonating(context.Context) bool { return false }

func (a billingOverrideAuth) InvalidateAuthCache(profileID string) {
	if a.invalidate != nil {
		a.invalidate(profileID)
	}
}

type billingTargetAuth struct {
	profiles      *profile.Repository
	profileID     string
	cached        *identitykit.Profile
	invalidations int
}

func (a *billingTargetAuth) ProfileFromRequest(
	ctx context.Context,
	_ *http.Request,
) (*identitykit.Profile, int, string) {
	if a.cached == nil {
		p, err := a.profiles.ProfileByID(ctx, a.profileID)
		if err != nil {
			return nil, http.StatusInternalServerError, "database error"
		}
		if p == nil {
			return nil, http.StatusUnauthorized, "missing session"
		}
		a.cached = p
	}
	return a.cached, 0, ""
}

func (a *billingTargetAuth) InvalidateAuthCache(profileID string) {
	if profileID == a.profileID {
		a.cached = nil
		a.invalidations++
	}
}

type billingBoundaryGate struct {
	premiumItemID    string
	premiumProblemID string
}

func (g billingBoundaryGate) lockedForProfile(p *identitykit.Profile, id, premiumID string) bool {
	pro := p != nil && billing.EffectivePlanIDAt(
		p.PlanID, p.SubscriptionStatus, p.CurrentPeriodEnd, time.Now().UTC(),
	) == billing.PlanPro
	return id == premiumID && !pro && (p == nil || !p.IsAdmin)
}

func (g billingBoundaryGate) ItemsLockedForProfileIDs(
	_ context.Context,
	p *identitykit.Profile,
	ids []string,
) map[string]bool {
	locked := make(map[string]bool, len(ids))
	for _, id := range ids {
		locked[id] = g.lockedForProfile(p, id, g.premiumItemID)
	}
	return locked
}

func (g billingBoundaryGate) ProblemLockedForProfile(
	_ context.Context,
	p *identitykit.Profile,
	problemID string,
) bool {
	return g.lockedForProfile(p, problemID, g.premiumProblemID)
}

func (g billingBoundaryGate) ProblemsLockedForProfile(
	_ context.Context,
	p *identitykit.Profile,
	ids []string,
) map[string]bool {
	locked := make(map[string]bool, len(ids))
	for _, id := range ids {
		locked[id] = g.lockedForProfile(p, id, g.premiumProblemID)
	}
	return locked
}

func TestBillingOverridesAndAuditCommitTogether(t *testing.T) {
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
	if err := database.SeedContent(ctx, pool); err != nil {
		t.Fatal(err)
	}

	const actorID = "52000000-0000-4000-8000-000000000178"
	const targetID = "52000000-0000-4000-8000-000000000179"
	const missingActorID = "not-a-uuid"
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from platform.audit_logs where actor_profile_id = $1 or record_id = $2`, actorID, targetID)
		_, _ = pool.Exec(ctx, `delete from learn.prep_plans where owner_profile_id in ($1, $2)`, actorID, targetID)
		_, _ = pool.Exec(ctx, `delete from learn.review_schedule where profile_id in ($1, $2)`, actorID, targetID)
		_, _ = pool.Exec(ctx, `delete from learn.problem_attempts where profile_id in ($1, $2)`, actorID, targetID)
		_, _ = pool.Exec(ctx, `delete from billing.subscription_events where profile_id in ($1, $2)`, actorID, targetID)
		_, _ = pool.Exec(ctx, `delete from billing.accounts where user_id in ($1, $2)`, actorID, targetID)
		_, _ = pool.Exec(ctx, `delete from identity.user_roles where user_id in ($1, $2)`, actorID, targetID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id in ($1, $2)`, actorID, targetID)
	}
	cleanup()
	t.Cleanup(cleanup)
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous)
values
  ($1, 'billing-admin@example.com', 'Billing Admin', false),
  ($2, 'billing-target@example.com', 'Billing Target', false)`,
		actorID, targetID,
	); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into identity.user_roles (user_id, role) values ($1, 'admin')`, actorID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into billing.accounts (user_id, plan_id, subscription_status)
values ($1, 'free', 'none'), ($2, 'free', 'none')`, actorID, targetID); err != nil {
		t.Fatal(err)
	}
	db := database.NewDB(pool)
	profiles := profile.NewRepository(db, nil, app.ProfileAccountOptions(db)...)
	billingRepo := app.NewBillingRepository(db)
	engine := app.NewEntitlementEngine(db)
	request := func(handler http.Handler, method, path, body, requestID string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(method, path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-Request-ID", requestID)
		handler.ServeHTTP(rec, req)
		return rec
	}
	newMux := func(actor *identitykit.Profile, invalidate func(string)) *http.ServeMux {
		mux := http.NewServeMux()
		h := admin.NewHandler(db, profiles, billingRepo, nil, billingOverrideAuth{
			actor: actor, invalidate: invalidate,
		}, admin.WithEntitlementEngine(engine), app.AdminOwnership(db))
		h.Register(mux)
		return mux
	}
	patchBody := `{"plan_id":"pro","subscription_status":"active"}`

	rollback := request(newMux(&identitykit.Profile{
		ID: missingActorID, Email: "missing@example.com", AdminRole: "owner",
	}, nil), http.MethodPatch, "/api/admin/users/"+targetID+"/billing", patchBody, "billing-rollback-178")
	if rollback.Code != http.StatusInternalServerError {
		t.Fatalf("rollback status=%d body=%s", rollback.Code, rollback.Body.String())
	}
	state, err := billingRepo.GetByProfileID(ctx, targetID)
	if err != nil || state == nil || state.PlanID != "free" || state.SubscriptionStatus != "none" {
		t.Fatalf("state after audit rollback=%+v err=%v", state, err)
	}

	actor := &identitykit.Profile{
		ID: actorID, Email: "billing-admin@example.com", IsAdmin: true, AdminRole: "owner",
	}
	mux := newMux(actor, nil)
	patched := request(mux, http.MethodPatch, "/api/admin/users/"+targetID+"/billing", patchBody, "billing-patch-178")
	if patched.Code != http.StatusOK {
		t.Fatalf("patch status=%d body=%s", patched.Code, patched.Body.String())
	}
	targetAuth := &billingTargetAuth{profiles: profiles, profileID: targetID}
	mux = newMux(actor, targetAuth.InvalidateAuthCache)

	const premiumItemID = "prep-arrays-find-duplicate-and-missing"
	gate := billingBoundaryGate{premiumItemID: premiumItemID, premiumProblemID: "two-sum-sorted"}
	prepHandler := prep.NewHandler(
		prep.NewRepository(db),
		targetAuth,
		prep.WithFeatureGate(featureflags.StaticGate{featureflags.Plans: true}),
		prep.WithItemAccessGate(gate),
	)
	prepMux := http.NewServeMux()
	prepHandler.Register(prepMux)
	created := request(prepMux, http.MethodPost, "/api/prep-plans",
		`{"origin":"generated","title":"Immediate downgrade","itemIds":["`+premiumItemID+`"]}`,
		"prep-create-178")
	if created.Code != http.StatusOK {
		t.Fatalf("prep create status=%d body=%s", created.Code, created.Body.String())
	}
	var plan prep.PrepPlan
	if err := json.Unmarshal(created.Body.Bytes(), &plan); err != nil {
		t.Fatal(err)
	}
	completed := request(prepMux, http.MethodPut, "/api/prep-plans/"+plan.ID,
		`{"completedItems":["`+premiumItemID+`"]}`, "prep-complete-178")
	if completed.Code != http.StatusOK {
		t.Fatalf("prep complete status=%d body=%s", completed.Code, completed.Body.String())
	}

	learningHandler := learning.NewHandler(
		app.NewLearningRepository(db),
		targetAuth,
		learning.WithFeatureGate(featureflags.StaticGate{featureflags.Scenes: true}),
		learning.WithEntitlementEngine(engine),
		learning.WithProblemGate(gate),
	)
	learningMux := http.NewServeMux()
	learningHandler.Register(learningMux)
	roomBefore := request(learningMux, http.MethodGet,
		"/api/learn/memory-rooms/two-sum-sorted", "", "room-before-178")
	if roomBefore.Code != http.StatusOK {
		t.Fatalf("room before downgrade status=%d body=%s", roomBefore.Code, roomBefore.Body.String())
	}
	gradeBefore := request(learningMux, http.MethodPost, "/api/reviews/grade",
		`{"problemId":"two-sum-sorted","rating":3,"reps":1}`, "grade-before-178")
	if gradeBefore.Code != http.StatusOK {
		t.Fatalf("grade before downgrade status=%d body=%s", gradeBefore.Code, gradeBefore.Body.String())
	}

	cleared := request(mux, http.MethodPost, "/api/admin/users/"+targetID+"/billing/clear", "", "billing-clear-178")
	if cleared.Code != http.StatusNoContent {
		t.Fatalf("clear status=%d body=%s", cleared.Code, cleared.Body.String())
	}
	if targetAuth.invalidations != 1 {
		t.Fatalf("target auth invalidations=%d want 1", targetAuth.invalidations)
	}
	roomAfter := request(learningMux, http.MethodGet,
		"/api/learn/memory-rooms/two-sum-sorted", "", "room-after-178")
	if roomAfter.Code != http.StatusOK {
		t.Fatalf("room after downgrade status=%d body=%s", roomAfter.Code, roomAfter.Body.String())
	}
	gradeAfter := request(learningMux, http.MethodPost, "/api/reviews/grade",
		`{"problemId":"two-sum-sorted","rating":3,"reps":1}`, "grade-after-178")
	if gradeAfter.Code != http.StatusPaymentRequired {
		t.Fatalf("grade after downgrade status=%d body=%s", gradeAfter.Code, gradeAfter.Body.String())
	}
	projected := request(prepMux, http.MethodGet, "/api/prep-plans/"+plan.ID, "", "prep-read-178")
	if projected.Code != http.StatusOK {
		t.Fatalf("prep read status=%d body=%s", projected.Code, projected.Body.String())
	}
	var downgraded prep.PrepPlan
	if err := json.Unmarshal(projected.Body.Bytes(), &downgraded); err != nil {
		t.Fatal(err)
	}
	// A downgrade does not remove the item from the plan — GET keeps a plan's
	// whole membership visible and marks the now-inaccessible item locked
	// instead of hiding it (the same "keep locked steps in plans instead of
	// hiding them" contract templates follow).
	if len(downgraded.Items) != 1 || downgraded.Items[0].ItemID != premiumItemID || !downgraded.Items[0].Locked {
		t.Fatalf("downgrade must keep the premium item present and locked, got=%+v", downgraded.Items)
	}
	preservedWrite := request(prepMux, http.MethodPut, "/api/prep-plans/"+plan.ID,
		`{"completedItems":["`+premiumItemID+`"]}`, "prep-preserved-178")
	if preservedWrite.Code != http.StatusOK {
		t.Fatalf("prep progress preservation after downgrade status=%d body=%s", preservedWrite.Code, preservedWrite.Body.String())
	}
	var completedRows, reviewRows int
	if err := pool.QueryRow(ctx, `
select count(*) from learn.prep_plan_items
where plan_id = $1::uuid and item_id = $2 and completed`, plan.ID, premiumItemID).Scan(&completedRows); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `
select count(*) from learn.review_schedule
where profile_id = $1::uuid and problem_id = 'two-sum-sorted'`, targetID).Scan(&reviewRows); err != nil {
		t.Fatal(err)
	}
	if completedRows != 1 || reviewRows != 1 {
		t.Fatalf("downgrade deleted learner state: completed=%d reviews=%d", completedRows, reviewRows)
	}
	state, err = billingRepo.GetByProfileID(ctx, targetID)
	if err != nil || state == nil || state.PlanID != "free" || state.SubscriptionStatus != "none" || state.CurrentPeriodEnd != nil {
		t.Fatalf("cleared state=%+v err=%v", state, err)
	}
	var auditRows int
	if err := pool.QueryRow(ctx, `
select count(*) from platform.audit_logs
where actor_profile_id = $1 and record_id = $2 and action = 'billing_change'
  and before_json is not null and after_json is not null
  and metadata->>'request_id' in ('billing-patch-178', 'billing-clear-178')`, actorID, targetID).Scan(&auditRows); err != nil || auditRows != 2 {
		t.Fatalf("audit rows=%d err=%v", auditRows, err)
	}
}
