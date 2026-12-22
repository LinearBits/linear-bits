//go:build integration && jobs_embedded && !no_jobs

package app

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/domains/enterprise/search"
	"github.com/LinearBits/linear-bits/internal/domains/identity/people"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/credential"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

// crossAuth signs a request in as the profile its X-Test-Profile header names.
type crossAuth struct {
	mu       sync.Mutex
	profiles map[string]*identitykit.Profile
}

func (a *crossAuth) ProfileFromRequest(_ context.Context, r *http.Request) (*identitykit.Profile, int, string) {
	a.mu.Lock()
	defer a.mu.Unlock()
	p := a.profiles[r.Header.Get("X-Test-Profile")]
	if p == nil {
		return nil, http.StatusUnauthorized, "missing session"
	}
	copied := *p
	return &copied, 0, ""
}

func (a *crossAuth) IsImpersonating(context.Context) bool { return false }

type crossModuleEnv struct {
	ctx    context.Context
	pool   *pgxpool.Pool
	mux    *http.ServeMux
	events *domainevents.Bus
	hub    *jobsBridge
}

func (e *crossModuleEnv) call(t *testing.T, method, path, as string, body any) (int, map[string]any) {
	t.Helper()
	var payload []byte
	if body != nil {
		var err error
		if payload, err = json.Marshal(body); err != nil {
			t.Fatal(err)
		}
	}
	req := httptest.NewRequest(method, path, bytes.NewReader(payload))
	req.Header.Set("Content-Type", "application/json")
	if as != "" {
		req.Header.Set("X-Test-Profile", as)
	}
	rec := httptest.NewRecorder()
	e.mux.ServeHTTP(rec, req)
	out := map[string]any{}
	_ = json.Unmarshal(rec.Body.Bytes(), &out)
	return rec.Code, out
}

func (e *crossModuleEnv) erpApplication(t *testing.T, submissionID string) (id, status string, found bool) {
	t.Helper()
	err := e.pool.QueryRow(e.ctx, `
		SELECT id, status FROM job_applications
		 WHERE external_source = 'linear_jobs' AND external_id = $1`, submissionID).Scan(&id, &status)
	if database.IsNoRows(err) {
		return "", "", false
	}
	if err != nil {
		t.Fatal(err)
	}
	return id, status, true
}

func (e *crossModuleEnv) erpApplicationCount(t *testing.T, submissionID string) int {
	t.Helper()
	var n int
	if err := e.pool.QueryRow(e.ctx, `
		SELECT count(*) FROM job_applications
		 WHERE external_source = 'linear_jobs' AND external_id = $1`, submissionID).Scan(&n); err != nil {
		t.Fatal(err)
	}
	return n
}

func (e *crossModuleEnv) stage(t *testing.T, submissionID string) string {
	t.Helper()
	var stage string
	if err := e.pool.QueryRow(e.ctx, `
		select stage from linear_job.employer_application_submissions where id=$1::uuid`, submissionID).Scan(&stage); err != nil {
		t.Fatal(err)
	}
	return stage
}

// hireInERP records the hire as the ERP's hireApplicant does (an employee and
// the application hired), without the event Pad's bus would carry.
func (e *crossModuleEnv) hireInERP(t *testing.T, applicationID string) {
	t.Helper()
	var tenantID, companyID, name, email string
	if err := e.pool.QueryRow(e.ctx, `
		SELECT tenant_id::text, company_id, candidate_name, candidate_email FROM job_applications WHERE id = $1`,
		applicationID).Scan(&tenantID, &companyID, &name, &email); err != nil {
		t.Fatal(err)
	}
	employeeID := uuid.NewString()
	if _, err := e.pool.Exec(e.ctx, `
		INSERT INTO employees (id, tenant_id, company_id, full_name, first_name, email, employment_status)
		VALUES ($1, $2::uuid, $3, $4, $4, lower($5), 'active')`, employeeID, tenantID, companyID, name, email); err != nil {
		t.Fatal(err)
	}
	if _, err := e.pool.Exec(e.ctx, `
		UPDATE job_applications SET status = 'hired', employee_id = $2, hired_at = now() WHERE id = $1`,
		applicationID, employeeID); err != nil {
		t.Fatal(err)
	}
}

func waitFor(t *testing.T, what string, check func() bool) {
	t.Helper()
	deadline := time.Now().Add(30 * time.Second)
	for time.Now().Before(deadline) {
		if check() {
			return
		}
		time.Sleep(100 * time.Millisecond)
	}
	t.Fatalf("timed out waiting for %s", what)
}

// TestPeopleAndHiringAcrossLearnJobsAndERP runs People and Jobs hiring against
// the embedded ERP on one migrated and seeded database (the ERP seed's
// LinearBits tenant): a seeded member's presence, the admin directory's guard
// and grants, who may link an employer to an ERP company, and the mirror in
// both directions, including a hire whose event Pad's bus dropped.
func TestPeopleAndHiringAcrossLearnJobsAndERP(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL unset")
	}
	if os.Getenv("JWT_SECRET") == "" {
		t.Setenv("ALLOW_EPHEMERAL_JWT", "1")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 4*time.Minute)
	defer cancel()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	db := database.NewDB(pool)

	var tenantID, adminEmail, managerEmail string
	if err := pool.QueryRow(ctx, `
		SELECT t.id::text,
		       (SELECT lower(u.email) FROM users u JOIN user_roles ur ON ur.auth_user_id = u.id AND ur.deleted_at IS NULL
		         WHERE u.tenant_id = t.id AND u.linearbits_member AND u.deleted_at IS NULL AND ur.role_type = 'tenant_admin'
		         ORDER BY u.id LIMIT 1),
		       (SELECT lower(u.email) FROM users u JOIN user_roles ur ON ur.auth_user_id = u.id AND ur.deleted_at IS NULL
		         WHERE u.tenant_id = t.id AND u.linearbits_member AND u.deleted_at IS NULL AND ur.role_type = 'manager'
		         ORDER BY u.id LIMIT 1)
		  FROM tenants t WHERE t.code = 'LINEARBITS'`).Scan(&tenantID, &adminEmail, &managerEmail); err != nil {
		t.Skipf("the database holds no seeded LinearBits tenant (run the ERP seed): %v", err)
	}
	moduleRow := uuid.NewString()
	if _, err := pool.Exec(ctx, `
		INSERT INTO tenant_modules (id, tenant_id, module_code, enabled, status, created_at, updated_at)
		VALUES ($1, $2::uuid, 'recruitment', true, 'active', now(), now())`, moduleRow, tenantID); err != nil {
		t.Fatal(err)
	}

	events := domainevents.New(domainevents.Options{})
	defer events.Close(time.Second)
	erpHandler, _, err := openERPSubsystem(ctx, db, config.Config{DatabaseURL: url, ERPEnabledMode: "true"}, nil, nil, nil, events)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = erpHandler.Close(context.Background()) }()
	erpHandler.SetFeatureGate(everyFlag(true))
	if operations := erpHandler.OperationsPort(); operations == nil {
		t.Fatal("the mounted ERP does not report stopped work to the alert worker")
	} else if ops := operations.Operations(ctx); len(ops.Unavailable) != 0 {
		t.Fatalf("the ERP could not read %v", ops.Unavailable)
	}

	now := time.Now().UTC()
	member := func(email, name string) *identitykit.Profile {
		return &identitykit.Profile{ID: uuid.NewString(), Email: email, DisplayName: name, EmailVerifiedAt: &now}
	}
	admin := member(adminEmail, "Workspace Admin")
	manager := member(managerEmail, "Store Manager")
	candidate := member("candidate-"+uuid.NewString()[:8]+"@example.test", "Nour Candidate")
	second := member("candidate-"+uuid.NewString()[:8]+"@example.test", "Omar Candidate")
	stranger := member("stranger-"+uuid.NewString()[:8]+"@example.test", "No Console")
	owner := member("operator-"+uuid.NewString()[:8]+"@example.test", "Console Owner")
	usersOnly := member("support-"+uuid.NewString()[:8]+"@example.test", "Users Grant")
	editor := member("editor-"+uuid.NewString()[:8]+"@example.test", "Content Editor")
	all := []*identitykit.Profile{admin, manager, candidate, second, stranger, owner, usersOnly, editor}
	for _, p := range all {
		if _, err := pool.Exec(ctx, `
			insert into public.profiles (id, email, display_name, is_anonymous, email_verified_at)
			values ($1::uuid, $2, $3, false, now())`, p.ID, p.Email, p.DisplayName); err != nil {
			t.Fatalf("insert profile: %v", err)
		}
	}
	owner.AdminRole = identitykit.RoleOwner
	usersOnly.AdminRole = identitykit.RoleAdmin
	usersOnly.AdminModules = map[string]string{identitykit.ModuleUsers: identitykit.GrantView}
	editor.AdminRole = identitykit.RoleEditor

	var orgID string
	t.Cleanup(func() {
		c := context.Background()
		if orgID != "" {
			_, _ = pool.Exec(c, `delete from linear_job.employer_application_submissions where organization_id=$1::uuid`, orgID)
			_, _ = pool.Exec(c, `delete from linear_job.jobtrace_companies where board_token='employer:' || $1`, orgID)
			_, _ = pool.Exec(c, `delete from linear_job.employer_organizations where id=$1::uuid`, orgID)
		}
		_, _ = pool.Exec(c, `DELETE FROM job_applications WHERE tenant_id = $1::uuid AND external_source = 'linear_jobs'`, tenantID)
		_, _ = pool.Exec(c, `DELETE FROM employees WHERE tenant_id = $1::uuid AND email = ANY($2::text[])`,
			tenantID, []string{candidate.Email, second.Email})
		_, _ = pool.Exec(c, `DELETE FROM job_postings WHERE tenant_id = $1::uuid AND external_source = 'linear_jobs'`, tenantID)
		_, _ = pool.Exec(c, `DELETE FROM tenant_modules WHERE id = $1`, moduleRow)
		for _, p := range all {
			_, _ = pool.Exec(c, `delete from linear_job.resumes where owner_profile_id=$1::uuid`, p.ID)
			_, _ = pool.Exec(c, `delete from public.profiles where id=$1::uuid`, p.ID)
		}
	})

	auth := &crossAuth{profiles: map[string]*identitykit.Profile{}}
	for _, p := range all {
		auth.profiles[p.ID] = p
	}
	jobsRT, err := jobcontract.Open(jobcontract.Deps{
		Pool:     db.Pool(),
		Auth:     newJobsAuthAdapter(auth),
		Profiles: newJobsProfileStoreAdapter(profile.NewRepository(db, nil)),
	}, jobcontract.Config{})
	if err != nil {
		t.Fatalf("open jobs runtime: %v", err)
	}
	hub := newJobsBridge(jobsRT)
	hub.SetFeatureGate(everyFlag(true))
	peopleHandler := people.NewHandler(db, auth)
	searchHandler := search.NewHandler(search.NewRepository(db), auth)
	wireCrossModule(peopleHandler, searchHandler, everyFlag(true), learning.NewRepository(db), credential.NewRepository(db), hub, erpHandler, events)
	mux := http.NewServeMux()
	hub.Register(mux)
	peopleHandler.Register(mux)
	searchHandler.Register(mux)
	env := &crossModuleEnv{ctx: ctx, pool: pool, mux: mux, events: events, hub: hub}

	t.Run("a seeded LinearBits member sees their workspaces", func(t *testing.T) {
		code, body := env.call(t, http.MethodGet, "/api/people/me", admin.ID, nil)
		if code != http.StatusOK {
			t.Fatalf("people/me = %d %v", code, body)
		}
		if body["profileId"] != admin.ID || body["learn"] == nil || body["jobs"] == nil {
			t.Fatalf("people/me shape = %v", body)
		}
		erp, _ := body["erp"].(map[string]any)
		if erp["available"] != true || erp["emailVerified"] != true {
			t.Fatalf("erp = %v", erp)
		}
		workspaces, _ := erp["workspaces"].([]any)
		var linearbits map[string]any
		for _, w := range workspaces {
			if ws, _ := w.(map[string]any); ws["tenantId"] == tenantID {
				linearbits = ws
			}
		}
		if linearbits == nil || linearbits["role"] != "tenant_admin" {
			t.Fatalf("the LinearBits workspace with the member's role is listed: %v", workspaces)
		}
		if companies, _ := linearbits["companies"].([]any); len(companies) == 0 {
			t.Fatalf("companies = %v", linearbits["companies"])
		}
		if employees, _ := linearbits["employees"].([]any); len(employees) == 0 {
			t.Fatalf("the member's employee record is listed: %v", linearbits)
		}

		if code, _ := env.call(t, http.MethodGet, "/api/people/me", "", nil); code != http.StatusUnauthorized {
			t.Fatalf("anonymous people/me = %d, want 401", code)
		}
	})

	t.Run("the admin directory admits the Users grant and hides ERP without its grant", func(t *testing.T) {
		for _, tc := range []struct {
			as     string
			status int
		}{{"", http.StatusUnauthorized}, {stranger.ID, http.StatusForbidden}, {editor.ID, http.StatusForbidden}} {
			if code, body := env.call(t, http.MethodGet, "/api/admin/people?q=Workspace", tc.as, nil); code != tc.status {
				t.Fatalf("directory as %q = %d %v, want %d", tc.as, code, body, tc.status)
			}
			if code, _ := env.call(t, http.MethodGet, "/api/admin/people/"+admin.ID, tc.as, nil); code != tc.status {
				t.Fatalf("detail as %q = %d, want %d", tc.as, code, tc.status)
			}
		}

		code, body := env.call(t, http.MethodGet, "/api/admin/people?q="+admin.Email, owner.ID, nil)
		if code != http.StatusOK || body["erpVisible"] != true {
			t.Fatalf("owner directory = %d %v", code, body)
		}
		rows, _ := body["rows"].([]any)
		if len(rows) != 1 {
			t.Fatalf("rows = %v", rows)
		}
		row, _ := rows[0].(map[string]any)
		accounts, _ := row["erpAccounts"].([]any)
		if row["profileId"] != admin.ID || len(accounts) == 0 {
			t.Fatalf("the member's ERP account is joined by verified email: %v", row)
		}

		code, body = env.call(t, http.MethodGet, "/api/admin/people?q="+admin.Email, usersOnly.ID, nil)
		if code != http.StatusOK || body["erpVisible"] != false {
			t.Fatalf("users-only directory = %d %v", code, body)
		}
		rows, _ = body["rows"].([]any)
		if row, _ := rows[0].(map[string]any); row["erpAccounts"] != nil {
			t.Fatalf("ERP accounts shown without the ERP grant: %v", row)
		}

		code, body = env.call(t, http.MethodGet, "/api/admin/people/"+admin.ID, owner.ID, nil)
		if code != http.StatusOK || body["erpVisible"] != true {
			t.Fatalf("owner detail = %d %v", code, body)
		}
		var audited int
		if err := pool.QueryRow(ctx, `
			select count(*) from kernel.audit_logs
			 where actor_profile_id=$1::uuid and resource='people' and record_id=$2 and action='view'`,
			owner.ID, admin.ID).Scan(&audited); err != nil || audited != 1 {
			t.Fatalf("detail read audited %d times (err %v), want 1", audited, err)
		}
		if code, _ := env.call(t, http.MethodGet, "/api/admin/people/"+uuid.NewString(), owner.ID, nil); code != http.StatusNotFound {
			t.Fatalf("unknown person = %d, want 404", code)
		}
	})

	orgCode, orgBody := env.call(t, http.MethodPost, "/api/employer/organizations", admin.ID, map[string]any{
		"name": "Cross Module Robotics",
		"slug": "cross-module-" + uuid.NewString()[:8],
	})
	if orgCode != http.StatusCreated && orgCode != http.StatusOK {
		t.Fatalf("create org = %d %v", orgCode, orgBody)
	}
	orgObj, _ := orgBody["organization"].(map[string]any)
	orgID, _ = orgObj["id"].(string)
	if orgID == "" {
		orgID, _ = orgBody["id"].(string)
	}
	if orgID == "" {
		t.Fatalf("missing organization id in response: %v", orgBody)
	}
	if _, err := pool.Exec(ctx, `update linear_job.employer_organizations set verification_status='verified' where id=$1::uuid`, orgID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
		insert into linear_job.employer_memberships (organization_id, profile_id, role, status, joined_at)
		values ($1::uuid, $2::uuid, 'admin', 'active', now())`, orgID, manager.ID); err != nil {
		t.Fatal(err)
	}
	postCode, postBody := env.call(t, http.MethodPost, "/api/employer/organizations/"+orgID+"/jobs", admin.ID, map[string]any{
		"title": "Robotics Engineer", "location": "Cairo", "workMode": "hybrid", "employmentType": "full_time",
		"salaryCurrency": "EGP", "applicationRoute": "internal", "screeningQuestions": []any{},
		"description": "Build the fleet scheduler, the telemetry pipeline and the deploy tooling.",
	})
	if postCode != http.StatusCreated && postCode != http.StatusOK {
		t.Fatalf("create posting = %d %v", postCode, postBody)
	}
	postObj, _ := postBody["job"].(map[string]any)
	postingID, _ := postObj["id"].(string)
	if postingID == "" {
		t.Fatalf("missing posting id in response: %v", postBody)
	}
	pubCode, pubBody := env.call(t, http.MethodPost, "/api/employer/organizations/"+orgID+"/jobs/"+postingID+"/publish", admin.ID, map[string]any{})
	if pubCode != http.StatusOK {
		t.Fatalf("publish posting = %d %v", pubCode, pubBody)
	}
	published, _ := pubBody["job"].(map[string]any)
	catalogJobID, _ := published["catalogJobId"].(string)
	if catalogJobID == "" {
		t.Fatalf("published posting has no catalog job id: %v", pubBody)
	}
	posting := struct{ ID, CatalogJobID string }{ID: postingID, CatalogJobID: catalogJobID}
	var companyID string
	if err := pool.QueryRow(ctx, `
		SELECT c.id FROM companies c WHERE c.tenant_id = $1::uuid AND c.deleted_at IS NULL ORDER BY c.name LIMIT 1`,
		tenantID).Scan(&companyID); err != nil {
		t.Fatal(err)
	}
	linkPath := "/api/jobs/employer/" + orgID + "/erp-link"

	t.Run("only an organization admin who administers the ERP company may link it", func(t *testing.T) {
		code, body := env.call(t, http.MethodGet, linkPath, manager.ID, nil)
		if code != http.StatusOK || body["available"] != true {
			t.Fatalf("link status = %d %v", code, body)
		}
		if companies, _ := body["companies"].([]any); len(companies) != 0 {
			t.Fatalf("a store manager administers no ERP company: %v", companies)
		}
		if code, body := env.call(t, http.MethodPut, linkPath, manager.ID,
			map[string]string{"tenantId": tenantID, "companyId": companyID}); code != http.StatusForbidden {
			t.Fatalf("manager link = %d %v, want 403", code, body)
		}
		if code, _ := env.call(t, http.MethodPut, linkPath, candidate.ID,
			map[string]string{"tenantId": tenantID, "companyId": companyID}); code != http.StatusNotFound {
			t.Fatalf("outsider link = %d, want 404", code)
		}
		code, body = env.call(t, http.MethodGet, linkPath, admin.ID, nil)
		if companies, _ := body["companies"].([]any); code != http.StatusOK || len(companies) == 0 {
			t.Fatalf("the workspace admin is offered its companies: %d %v", code, body)
		}
		code, body = env.call(t, http.MethodPut, linkPath, admin.ID, map[string]string{"tenantId": tenantID, "companyId": companyID})
		if code != http.StatusOK {
			t.Fatalf("admin link = %d %v", code, body)
		}
		waitFor(t, "the posting mirrored by the first sync", func() bool {
			var n int
			_ = pool.QueryRow(ctx, `SELECT count(*) FROM job_postings WHERE external_source='linear_jobs' AND external_id=$1`, posting.ID).Scan(&n)
			return n == 1
		})
	})

	apply := func(t *testing.T, p *identitykit.Profile, key string) string {
		t.Helper()
		var resumeID string
		if err := pool.QueryRow(ctx, `
			insert into linear_job.resumes (owner_profile_id, title, original_filename, content_type, file_bytes, mapping)
			values ($1::uuid, 'Résumé', 'cv.pdf', 'application/pdf', '\x255044462d'::bytea, '{"text":"cv"}'::jsonb)
			returning id::text`, p.ID).Scan(&resumeID); err != nil {
			t.Fatal(err)
		}
		code, body := env.call(t, http.MethodPost, "/api/jobs/jobs/"+posting.CatalogJobID+"/apply", p.ID, map[string]any{
			"resumeId": resumeID, "answers": map[string]any{}, "consent": true,
			"consentVersion": "first-party-v1", "idempotencyKey": key,
		})
		if code != http.StatusCreated && code != http.StatusOK {
			t.Fatalf("apply = %d %v", code, body)
		}
		submission, _ := body["submission"].(map[string]any)
		id, _ := submission["id"].(string)
		return id
	}

	var submissionID, applicationID string
	t.Run("an application is mirrored once", func(t *testing.T) {
		key := uuid.NewString()
		submissionID = apply(t, candidate, key)
		waitFor(t, "the mirrored application", func() bool {
			_, status, found := env.erpApplication(t, submissionID)
			return found && status == "applied"
		})
		if again := apply(t, candidate, key); again != submissionID {
			t.Fatalf("a repeated apply made submission %s, want %s", again, submissionID)
		}
		code, body := env.call(t, http.MethodPost, linkPath+"/sync", admin.ID, nil)
		if code != http.StatusOK {
			t.Fatalf("sync now = %d %v", code, body)
		}
		if n := env.erpApplicationCount(t, submissionID); n != 1 {
			t.Fatalf("mirrored %d times, want once", n)
		}
		applicationID, _, _ = env.erpApplication(t, submissionID)
		var resumeURL string
		if err := pool.QueryRow(ctx, `SELECT COALESCE(resume_url, '') FROM job_applications WHERE id = $1`, applicationID).Scan(&resumeURL); err != nil ||
			!strings.Contains(resumeURL, submissionID) {
			t.Fatalf("the ERP application links back to the applicant: %q %v", resumeURL, err)
		}
	})

	stagePath := func(id string) string {
		return "/api/employer/organizations/" + orgID + "/applicants/" + id + "/stage"
	}

	t.Run("a stage change is mirrored", func(t *testing.T) {
		for _, step := range []struct{ stage, status string }{{"interview", "interview"}, {"offer", "offer"}} {
			if code, body := env.call(t, http.MethodPatch, stagePath(submissionID), admin.ID, map[string]string{"stage": step.stage}); code != http.StatusOK {
				t.Fatalf("stage %s = %d %v", step.stage, code, body)
			}
			waitFor(t, "ERP status "+step.status, func() bool {
				_, status, _ := env.erpApplication(t, submissionID)
				return status == step.status
			})
		}
	})

	t.Run("an ERP hire moves the applicant to hired", func(t *testing.T) {
		env.hireInERP(t, applicationID)
		domainevents.Publish(events, domainevents.ERPDomainEvent, "", domainevents.ERPDomainEventPayload{
			EventType: "entity.status_changed", TenantID: tenantID, CompanyID: companyID, EntityID: applicationID,
		})
		waitFor(t, "the Jobs applicant hired", func() bool { return env.stage(t, submissionID) == "hired" })
		var actor *string
		if err := pool.QueryRow(ctx, `
			select actor_profile_id::text from linear_job.employer_applicant_events
			 where submission_id=$1::uuid and kind='stage_changed' and to_stage='hired'`, submissionID).Scan(&actor); err != nil || actor != nil {
			t.Fatalf("the hire is recorded as the ERP's, by no team member: actor=%v err=%v", actor, err)
		}
		domainevents.Publish(events, domainevents.ERPDomainEvent, "", domainevents.ERPDomainEventPayload{
			EventType: "entity.status_changed", TenantID: tenantID, CompanyID: companyID, EntityID: applicationID,
		})
		events.Wait()
		var hires int
		if err := pool.QueryRow(ctx, `
			select count(*) from linear_job.employer_applicant_events
			 where submission_id=$1::uuid and kind='stage_changed' and to_stage='hired'`, submissionID).Scan(&hires); err != nil || hires != 1 {
			t.Fatalf("a repeated hire event moved the applicant %d times (err %v), want once", hires, err)
		}
		if _, status, _ := env.erpApplication(t, submissionID); status != "hired" {
			t.Fatalf("ERP status after the Jobs hire = %q, want hired kept", status)
		}
	})

	t.Run("the reconcile catches a hire whose event was dropped", func(t *testing.T) {
		otherID := apply(t, second, uuid.NewString())
		waitFor(t, "the second mirrored application", func() bool {
			_, _, found := env.erpApplication(t, otherID)
			return found
		})
		if code, body := env.call(t, http.MethodPatch, stagePath(otherID), admin.ID, map[string]string{"stage": "offer"}); code != http.StatusOK {
			t.Fatalf("stage offer = %d %v", code, body)
		}
		waitFor(t, "ERP status offer", func() bool {
			_, status, _ := env.erpApplication(t, otherID)
			return status == "offer"
		})
		otherApplication, _, _ := env.erpApplication(t, otherID)
		env.hireInERP(t, otherApplication)
		time.Sleep(300 * time.Millisecond)
		if stage := env.stage(t, otherID); stage != "offer" {
			t.Fatalf("stage before the reconcile = %q, want offer (no event was sent)", stage)
		}
		hub.ReconcileERPHiring(ctx)
		if stage := env.stage(t, otherID); stage != "hired" {
			t.Fatalf("stage after the reconcile = %q, want hired", stage)
		}
		var synced *time.Time
		if err := pool.QueryRow(ctx, `select last_synced_at from linear_job.employer_erp_links where employer_org_id=$1::uuid`,
			orgID).Scan(&synced); err != nil || synced == nil {
			t.Fatalf("the reconcile advanced the watermark: %v %v", synced, err)
		}
	})

	t.Run("the candidate sees their application and the team its ERP link", func(t *testing.T) {
		_, body := env.call(t, http.MethodGet, "/api/people/me", candidate.ID, nil)
		jobs, _ := body["jobs"].(map[string]any)
		if applications, _ := jobs["applications"].([]any); len(applications) != 1 {
			t.Fatalf("candidate applications = %v", jobs)
		}
		_, body = env.call(t, http.MethodGet, "/api/people/me", admin.ID, nil)
		jobs, _ = body["jobs"].(map[string]any)
		employers, _ := jobs["employers"].([]any)
		if len(employers) != 1 {
			t.Fatalf("employers = %v", jobs)
		}
		if e, _ := employers[0].(map[string]any); e["role"] != "owner" || e["erpLinked"] != true {
			t.Fatalf("employer membership = %v", e)
		}
		if code, _ := env.call(t, http.MethodDelete, linkPath, manager.ID, nil); code != http.StatusOK {
			t.Fatalf("an organization admin may unlink: %d", code)
		}
		if code, _ := env.call(t, http.MethodPost, linkPath+"/sync", admin.ID, nil); code != http.StatusConflict {
			t.Fatalf("sync without a link = %d, want 409", code)
		}
	})
}
