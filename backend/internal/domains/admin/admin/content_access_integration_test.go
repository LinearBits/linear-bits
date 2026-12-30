//go:build integration

package admin_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type contentAccessFixtureProblem struct {
	ID            string   `json:"id"`
	IsPro         bool     `json:"isPro"`
	EffectivePro  bool     `json:"effectivePro"`
	InheritedFrom []string `json:"inheritedFrom"`
	Requirement   *struct {
		Kind string `json:"kind"`
	} `json:"requirement"`
	Placements []struct {
		ItemID   string `json:"itemId"`
		CourseID string `json:"courseId"`
		Gate     string `json:"gate"`
	} `json:"placements"`
}

type contentAccessFixtureSnapshot struct {
	Courses []struct {
		ID            string `json:"id"`
		IsPro         bool   `json:"isPro"`
		TotalProblems int    `json:"totalProblems"`
		ProProblems   int    `json:"proProblems"`
	} `json:"courses"`
	Problems []contentAccessFixtureProblem `json:"problems"`
}

// Round trip against a migrated database: course Pro locks every placement in
// it, a row the lens does not own is refused without a partial write, unknown
// ids are named, and one audit entry records before/after and the reason.
//
// It writes only rows prefixed zz-ca- (plus one actor profile and its audit
// rows) and removes them again. It does not run migrations: point
// TEST_DATABASE_URL at an already-migrated database.
func TestContentAccessRoundTrip(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	// Cleanups run last-in first-out after the test returns, so the pool must
	// be registered first: a deferred Close would run before the row cleanup
	// and leave the fixture behind.
	t.Cleanup(pool.Close)

	const actorID = "52000000-0000-4000-8000-000000000ca1"
	ownerEmail := identitykit.ConfiguredPlatformAdminEmail()
	if ownerEmail == "" {
		ownerEmail = identitykit.PlatformAdminEmail
	}
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from billing.paywalls where ref_id like 'zz-ca-%'`)
		_, _ = pool.Exec(ctx, `delete from learn.items where id like 'zz-ca-%'`)
		_, _ = pool.Exec(ctx, `delete from learn.topics where id like 'zz-ca-%'`)
		_, _ = pool.Exec(ctx, `delete from learn.courses where id like 'zz-ca-%'`)
		_, _ = pool.Exec(ctx, `delete from learn.problems where id like 'zz-ca-%'`)
		_, _ = pool.Exec(ctx, `delete from platform.audit_logs where actor_profile_id = $1`, actorID)
		_, _ = pool.Exec(ctx, `delete from billing.accounts where user_id = $1`, actorID)
		_, _ = pool.Exec(ctx, `delete from identity.user_roles where user_id = $1`, actorID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id = $1`, actorID)
	}
	cleanup()
	t.Cleanup(cleanup)

	mustExec := func(sql string, args ...any) {
		t.Helper()
		if _, err := pool.Exec(ctx, sql, args...); err != nil {
			t.Fatalf("%s: %v", sql, err)
		}
	}
	mustExec(`
insert into identity.users (id, email, display_name, is_anonymous, email_verified_at)
values ($1, $2, 'Content Access Admin', false, now())`, actorID, ownerEmail)
	mustExec(`insert into identity.user_roles (user_id, role) values ($1, 'owner')`, actorID)
	mustExec(`insert into billing.accounts (user_id, plan_id, subscription_status) values ($1, 'free', 'none')`, actorID)
	mustExec(`insert into learn.courses (id, title, sort_order) values
  ('zz-ca-course-a', 'ZZ Course A', 9000), ('zz-ca-course-b', 'ZZ Course B', 9001)`)
	mustExec(`insert into learn.topics (id, course_id, title) values ('zz-ca-topic-a', 'zz-ca-course-a', 'ZZ Topic')`)
	mustExec(`insert into learn.problems (id, title, difficulty) values
  ('zz-ca-p1', 'ZZ One', 'Easy'), ('zz-ca-p2', 'ZZ Two', 'Hard'), ('zz-ca-p3', 'ZZ Three', 'Medium')`)
	// Published placements: the view counts only what the live catalog serves.
	mustExec(`insert into learn.items (id, course_id, topic_id, problem_id, kind, title, sort_order, published_at) values
  ('zz-ca-i1', 'zz-ca-course-a', 'zz-ca-topic-a', 'zz-ca-p1', 'problem', 'ZZ One', 1, now()),
  ('zz-ca-i2', 'zz-ca-course-b', null, 'zz-ca-p1', 'problem', 'ZZ One again', 1, now()),
  ('zz-ca-i3', 'zz-ca-course-a', 'zz-ca-topic-a', 'zz-ca-p2', 'problem', 'ZZ Two', 2, now()),
  ('zz-ca-i4', 'zz-ca-course-b', null, 'zz-ca-p3', 'problem', 'ZZ Three', 2, now())`)
	// A row this lens does not own: no requirement left (only admins open it).
	mustExec(`insert into billing.paywalls (ref_type, ref_id, required_entitlement, preview)
values ('problem', 'zz-ca-p3', null, false)`)

	db := database.NewDB(pool)
	mux := http.NewServeMux()
	h := admin.NewHandler(db, profile.NewRepository(db, nil, app.ProfileAccountOptions(db)...), app.NewBillingRepository(db), nil,
		billingOverrideAuth{actor: &identitykit.Profile{
			ID: actorID, Email: ownerEmail, IsAdmin: true, AdminRole: "owner",
		}}, admin.WithEntitlementEngine(app.NewEntitlementEngine(db)), app.AdminOwnership(db))
	h.Register(mux)

	call := func(t *testing.T, method, body string) (int, string) {
		t.Helper()
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(method, "/api/admin/learn/content-access", strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		mux.ServeHTTP(rec, req)
		return rec.Code, rec.Body.String()
	}
	load := func(t *testing.T) (contentAccessFixtureSnapshot, map[string]contentAccessFixtureProblem) {
		t.Helper()
		code, body := call(t, http.MethodGet, "")
		if code != http.StatusOK {
			t.Fatalf("GET status=%d body=%s", code, body)
		}
		var snap contentAccessFixtureSnapshot
		if err := json.Unmarshal([]byte(body), &snap); err != nil {
			t.Fatal(err)
		}
		byID := map[string]contentAccessFixtureProblem{}
		for _, p := range snap.Problems {
			byID[p.ID] = p
		}
		return snap, byID
	}

	_, problems := load(t)
	if p := problems["zz-ca-p1"]; len(p.Placements) != 2 || p.EffectivePro || p.IsPro {
		t.Fatalf("p1 before = %+v", p)
	}
	// A row with no requirement left is reported but does not wall a signed-in
	// member (accountHoldsProblem only stops at an entitlement wall).
	if p := problems["zz-ca-p3"]; p.Requirement == nil || p.Requirement.Kind != "locked" || p.EffectivePro || p.IsPro {
		t.Fatalf("p3 before = %+v", p)
	}

	// Course A to Pro: both of its problems inherit, p1's course-B placement does not.
	if code, body := call(t, http.MethodPut,
		`{"courses":[{"courseId":"zz-ca-course-a","isPro":true}],"reason":"Course A launches as Pro"}`); code != http.StatusOK ||
		!strings.Contains(body, `"changed":1`) {
		t.Fatalf("PUT course pro status=%d body=%s", code, body)
	}
	snap, problems := load(t)
	p1 := problems["zz-ca-p1"]
	if !p1.EffectivePro || p1.IsPro || len(p1.InheritedFrom) != 1 || p1.InheritedFrom[0] != "zz-ca-course-a" {
		t.Fatalf("p1 after course pro = %+v", p1)
	}
	for _, pl := range p1.Placements {
		want := map[string]string{"zz-ca-course-a": "course", "zz-ca-course-b": ""}[pl.CourseID]
		if pl.Gate != want {
			t.Errorf("p1 placement %s gate = %q, want %q", pl.ItemID, pl.Gate, want)
		}
	}
	if !problems["zz-ca-p2"].EffectivePro {
		t.Errorf("p2 should inherit course A's paywall")
	}
	for _, c := range snap.Courses {
		if c.ID == "zz-ca-course-a" && (!c.IsPro || c.TotalProblems != 2 || c.ProProblems != 2) {
			t.Errorf("course a = %+v", c)
		}
		if c.ID == "zz-ca-course-b" && (c.IsPro || c.TotalProblems != 2 || c.ProProblems != 1) {
			// p1 is Pro through course A (decided per problem, so its course-B
			// placement is Pro too); p3's requirement-less row walls no member.
			t.Errorf("course b = %+v", c)
		}
	}

	// A batch that touches a row the lens does not own fails whole.
	code, body := call(t, http.MethodPut,
		`{"courses":[{"courseId":"zz-ca-course-a","isPro":false}],"problems":[{"problemId":"zz-ca-p3","isPro":false}],"reason":"try"}`)
	if code != http.StatusConflict || !strings.Contains(body, "zz-ca-p3") {
		t.Fatalf("PUT on a non-plan row status=%d body=%s", code, body)
	}
	var rows int
	if err := pool.QueryRow(ctx, `select count(*) from billing.paywalls
where (ref_type, ref_id) in (('course', 'zz-ca-course-a'), ('problem', 'zz-ca-p3'))`).Scan(&rows); err != nil {
		t.Fatal(err)
	}
	if rows != 2 {
		t.Fatalf("a refused batch changed %d rows, want both kept", 2-rows)
	}

	code, body = call(t, http.MethodPut,
		`{"problems":[{"problemId":"zz-ca-nope","isPro":true},{"problemId":"zz-ca-p2","isPro":true}],"reason":"typo"}`)
	if code != http.StatusBadRequest || !strings.Contains(body, "zz-ca-nope") || strings.Contains(body, "zz-ca-p2") {
		t.Fatalf("PUT unknown id status=%d body=%s", code, body)
	}

	if code, body := call(t, http.MethodPut,
		`{"courses":[{"courseId":"zz-ca-course-a","isPro":false}],"problems":[{"problemId":"zz-ca-p2","isPro":true}],"reason":"Move Pro to p2 only"}`); code != http.StatusOK ||
		!strings.Contains(body, `"changed":2`) {
		t.Fatalf("PUT mixed status=%d body=%s", code, body)
	}
	_, problems = load(t)
	if p := problems["zz-ca-p1"]; p.EffectivePro {
		t.Errorf("p1 after course free = %+v", p)
	}
	if p := problems["zz-ca-p2"]; !p.IsPro || !p.EffectivePro || len(p.InheritedFrom) != 0 {
		t.Errorf("p2 after own pro = %+v", p)
	}

	var summary, before, after string
	if err := pool.QueryRow(ctx, `
select summary, before_json::text, after_json::text from platform.audit_logs
where actor_profile_id = $1 and action = 'billing.content_access_update'
order by created_at desc limit 1`, actorID).Scan(&summary, &before, &after); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(summary, "Move Pro to p2 only") {
		t.Errorf("summary = %q, want the reason", summary)
	}
	var beforeDoc, afterDoc map[string]map[string]string
	if err := json.Unmarshal([]byte(before), &beforeDoc); err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal([]byte(after), &afterDoc); err != nil {
		t.Fatal(err)
	}
	if beforeDoc["courses"]["zz-ca-course-a"] != "pro" || afterDoc["courses"]["zz-ca-course-a"] != "free" ||
		beforeDoc["problems"]["zz-ca-p2"] != "free" || afterDoc["problems"]["zz-ca-p2"] != "pro" {
		t.Errorf("audit before=%s after=%s", before, after)
	}
	var audits int
	if err := pool.QueryRow(ctx, `select count(*) from platform.audit_logs
where actor_profile_id = $1 and action = 'billing.content_access_update'`, actorID).Scan(&audits); err != nil {
		t.Fatal(err)
	}
	if audits != 2 {
		t.Errorf("audit entries = %d, want one per successful save (2)", audits)
	}
}
