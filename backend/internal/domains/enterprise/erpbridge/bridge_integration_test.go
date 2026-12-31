//go:build integration && erp_embedded && !no_erp && !no_learn

package erpbridge

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	erp "github.com/LinearBits/linear-erp/erp"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/domains/learning/credential"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	erpcontract "github.com/LinearBits/linear-bits/shared/erpcontract"
)

// These tests run the bridge against the embedded ERP on TEST_DATABASE_URL: a
// database migrated with scripts/migrate-db.sh and seeded with the ERP's
// development seed (the LINEARBITS tenant and its LinearBits Platform company).

var (
	itOnce    sync.Once
	itRuntime *erp.Runtime
	itPool    *pgxpool.Pool
	itErr     error
)

func TestMain(m *testing.M) {
	code := m.Run()
	if itRuntime != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		_ = itRuntime.Close(ctx)
		cancel()
	}
	if itPool != nil {
		itPool.Close()
	}
	os.Exit(code)
}

// openBridgeRuntime opens one ERP runtime for the test binary: the ERP keeps
// its entity services in process-wide registries.
func openBridgeRuntime(t *testing.T) (*erp.Runtime, *pgxpool.Pool) {
	t.Helper()
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	itOnce.Do(func() {
		key := make([]byte, 32)
		rand.Read(key)
		if itErr = os.Setenv("APP_ENCRYPTION_KEY", hex.EncodeToString(key)); itErr != nil {
			return
		}
		if itErr = os.Setenv("JWT_SECRET", rand.Text()+rand.Text()); itErr != nil {
			return
		}
		ctx := context.Background()
		var poolConfig *pgxpool.Config
		poolConfig, itErr = pgxpool.ParseConfig(dsn)
		if itErr != nil {
			return
		}
		if poolConfig.ConnConfig.RuntimeParams["search_path"] == "" {
			poolConfig.ConnConfig.RuntimeParams["search_path"] = "erp, " + database.DefaultSearchPath
		}
		itPool, itErr = pgxpool.NewWithConfig(ctx, poolConfig)
		if itErr != nil {
			return
		}
		itRuntime, itErr = erp.Open(ctx, erp.Options{
			AppEnv: "development", DatabaseURL: dsn, OwnerDatabaseURL: dsn, SharedDBPool: nil,
		})
	})
	if itErr != nil {
		t.Fatalf("open ERP runtime: %v", itErr)
	}
	return itRuntime, itPool
}

const (
	linearBitsTenant  = "3fe04af4-c111-55e1-950d-90b8d9fd3534"
	linearBitsCompany = "fbb8b0b1-551b-52a7-b6e1-e3bb41a8ece5"
)

func requireLinearBitsBundle(ctx context.Context, t *testing.T, pool *pgxpool.Pool) {
	t.Helper()
	var n int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM companies WHERE tenant_id = $1::uuid AND code IN ('TOTSY-JOY', 'LB-PLATFORM')`, linearBitsTenant).Scan(&n); err != nil {
		t.Fatal(err)
	}
	if n != 2 {
		t.Skip("TEST_DATABASE_URL holds no seeded LINEARBITS bundle; seed it with backend/erp/cmd/seed")
	}
}

func newProfile(ctx context.Context, t *testing.T, pool *pgxpool.Pool) (string, string) {
	t.Helper()
	email := "bridge-" + strings.ToLower(uuid.NewString()[:8]) + "@example.com"
	var id string
	if err := pool.QueryRow(ctx, `
		INSERT INTO identity.users (display_name, email, email_verified_at) VALUES ('Bridge Member', $1, now())
		RETURNING id::text`, email).Scan(&id); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _, _ = pool.Exec(context.Background(), `DELETE FROM identity.users WHERE id = $1::uuid`, id) })
	return id, email
}

func TestFirstWorkspaceHTTPProvisioningIsAtomicAndRetryable(t *testing.T) {
	runtime, pool := openBridgeRuntime(t)
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	profileID, email := newProfile(ctx, t, pool)
	now := time.Now()
	sessions := stubSessions{profile: &identitykit.Profile{
		ID: profileID, Email: email, DisplayName: "Workspace owner", EmailVerifiedAt: &now,
	}}
	handler := NewHandlerWithRepo(runtime, nil, sessions, WithFeatureGate(stubGate{featureflags.Erp: true, featureflags.ErpSelfServeWorkspaces: true}))
	mux := http.NewServeMux()
	handler.Register(mux)
	server := httptest.NewServer(mux)
	t.Cleanup(server.Close)

	host := "first-workspace-" + uuid.NewString()[:8]
	post := func(body string) (int, erp.ProvisionWorkspaceResult, error) {
		var response struct {
			Workspace erp.ProvisionWorkspaceResult `json:"workspace"`
		}
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, server.URL+"/api/erp/workspaces", strings.NewReader(body))
		if err != nil {
			return 0, response.Workspace, err
		}
		req.Header.Set("Content-Type", "application/json")
		res, err := server.Client().Do(req)
		if err != nil {
			return 0, response.Workspace, err
		}
		defer res.Body.Close()
		err = json.NewDecoder(res.Body).Decode(&response)
		return res.StatusCode, response.Workspace, err
	}
	body := fmt.Sprintf(`{"storeName":"Cairo workspace","host":%q,"country":"EG"}`, host)
	type result struct {
		status    int
		workspace erp.ProvisionWorkspaceResult
		err       error
	}
	const submissions = 8
	start := make(chan struct{})
	results := make(chan result, submissions)
	for range submissions {
		go func() {
			<-start
			status, workspace, err := post(body)
			results <- result{status, workspace, err}
		}()
	}
	close(start)
	var first erp.ProvisionWorkspaceResult
	for i := range submissions {
		res := <-results
		if res.err != nil || res.status != http.StatusCreated || res.workspace.TenantID == "" || res.workspace.CompanyID == "" || res.workspace.ERPUserID == "" {
			t.Errorf("submission %d: %+v, want a provisioned workspace", i, res)
			continue
		}
		if first.TenantID == "" {
			first = res.workspace
		}
		if res.workspace != first {
			t.Errorf("submission %d returned %+v, want %+v", i, res.workspace, first)
		}
	}
	if t.Failed() {
		return
	}

	var memberCount, warehouseCount, registerCount, varianceAccountCount, taxRuleCount int
	var owner, kind, currency, timezone, country string
	var taxInclusive bool
	err := pool.QueryRow(ctx, `
		SELECT t.owner_profile_id::text, t.tenant_type, c.currency, c.timezone, c.country, c.prices_include_tax,
		       (SELECT count(*) FROM workspace_members WHERE lower(email) = $3 AND deleted_at IS NULL),
		       (SELECT count(*) FROM warehouses WHERE tenant_id = t.id AND company_id = c.id),
		       (SELECT count(*) FROM registers WHERE tenant_id = t.id AND company_id = c.id),
		       (SELECT count(*) FROM posting_accounts p JOIN chart_of_accounts a ON a.id = p.account_id
		         WHERE p.tenant_id = t.id AND p.company_id = c.id AND p.symbol = 'purchase_price_variance'
		           AND a.tenant_id = t.id AND a.company_id = c.id AND a.is_active),
		       (SELECT count(*) FROM tax_rules WHERE tenant_id = t.id AND company_id = c.id AND rate = 14)
		  FROM tenants t JOIN companies c ON c.tenant_id = t.id
		 WHERE t.id = $1::uuid AND c.id = $2`, first.TenantID, first.CompanyID, email).
		Scan(&owner, &kind, &currency, &timezone, &country, &taxInclusive, &memberCount, &warehouseCount, &registerCount, &varianceAccountCount, &taxRuleCount)
	if err != nil || owner != profileID || kind != "organization" || currency != "EGP" || timezone != "Africa/Cairo" || country != "Egypt" ||
		!taxInclusive || memberCount != 1 || warehouseCount != 1 || registerCount != 1 || varianceAccountCount != 1 || taxRuleCount != 1 {
		t.Fatalf("first workspace defaults: owner=%q kind=%q currency=%q timezone=%q country=%q tax inclusive=%t members=%d warehouses=%d registers=%d variance accounts=%d VAT rules=%d, err=%v",
			owner, kind, currency, timezone, country, taxInclusive, memberCount, warehouseCount, registerCount, varianceAccountCount, taxRuleCount, err)
	}

	list, err := server.Client().Get(server.URL + "/api/erp/workspaces")
	if err != nil {
		t.Fatal(err)
	}
	defer list.Body.Close()
	var directory struct {
		Workspaces          []workspaceDTO `json:"workspaces"`
		CanCreateWorkspace  *bool          `json:"canCreateWorkspace"`
		OwnedWorkspaceCount *int           `json:"ownedWorkspaceCount"`
		MaxOwnedWorkspaces  *int           `json:"maxOwnedWorkspaces"`
	}
	if err := json.NewDecoder(list.Body).Decode(&directory); err != nil || list.StatusCode != http.StatusOK || len(directory.Workspaces) != 1 || directory.CanCreateWorkspace == nil || !*directory.CanCreateWorkspace || directory.OwnedWorkspaceCount == nil || *directory.OwnedWorkspaceCount != 1 || directory.MaxOwnedWorkspaces == nil || *directory.MaxOwnedWorkspaces < 2 {
		t.Fatalf("workspace directory status %d, response %+v, err %v", list.StatusCode, directory, err)
	}
	if ws := directory.Workspaces[0]; ws.TenantID != first.TenantID || ws.DefaultCompanyID != first.CompanyID || ws.Role != "tenant_admin" || ws.LinkSource != workspaceLinkSource(true) {
		t.Fatalf("workspace directory entry = %+v, want linked admin workspace %+v", ws, first)
	}
	// Subdomain host-context resolves the newly created workspace from its host label.
	hostReq, err := http.NewRequestWithContext(ctx, http.MethodGet, server.URL+"/api/erp/host-context", nil)
	if err != nil {
		t.Fatal(err)
	}
	hostReq.Host = host + ".localhost:5173"
	hostRes, err := server.Client().Do(hostReq)
	if err != nil {
		t.Fatal(err)
	}
	defer hostRes.Body.Close()
	var hostCtx struct {
		Matched  bool   `json:"matched"`
		TenantID string `json:"tenantId"`
		Host     string `json:"host"`
	}
	if err := json.NewDecoder(hostRes.Body).Decode(&hostCtx); err != nil || hostRes.StatusCode != http.StatusOK || !hostCtx.Matched || hostCtx.TenantID != first.TenantID || hostCtx.Host != host {
		t.Fatalf("host-context status %d, response %+v, err %v", hostRes.StatusCode, hostCtx, err)
	}
	// Company-level host aliases inside the same tenant resolve to their own company IDs.
	secondHostSlug := "branch-two-" + uuid.NewString()[:8]
	if _, err := pool.Exec(ctx, `UPDATE companies SET settings = jsonb_set(COALESCE(settings, '{}'::jsonb), '{host}', to_jsonb($2::text)) WHERE id = $1`, first.CompanyID, secondHostSlug); err != nil {
		t.Fatal(err)
	}
	coHostReq, err := http.NewRequestWithContext(ctx, http.MethodGet, server.URL+"/api/erp/host-context", nil)
	if err != nil {
		t.Fatal(err)
	}
	coHostReq.Host = secondHostSlug + ".localhost:5173"
	coHostRes, err := server.Client().Do(coHostReq)
	if err != nil {
		t.Fatal(err)
	}
	defer coHostRes.Body.Close()
	var coHostCtx struct {
		Matched   bool   `json:"matched"`
		TenantID  string `json:"tenantId"`
		CompanyID string `json:"companyId"`
		Host      string `json:"host"`
	}
	if err := json.NewDecoder(coHostRes.Body).Decode(&coHostCtx); err != nil || coHostRes.StatusCode != http.StatusOK || !coHostCtx.Matched || coHostCtx.TenantID != first.TenantID || coHostCtx.CompanyID != first.CompanyID || coHostCtx.Host != secondHostSlug {
		t.Fatalf("company host-context status %d, response %+v, err %v", coHostRes.StatusCode, coHostCtx, err)
	}
	// A workspace made before profile ownership was part of provisioning can
	// safely be claimed by its original creator on a retry.
	if _, err := pool.Exec(ctx, `UPDATE tenants SET owner_profile_id = NULL WHERE id = $1::uuid`, first.TenantID); err != nil {
		t.Fatal(err)
	}
	status, replay, err := post(body)
	if err != nil || status != http.StatusCreated || replay != first {
		t.Fatalf("retry of existing workspace: status %d, workspace %+v, err %v", status, replay, err)
	}
	if err := pool.QueryRow(ctx, `SELECT owner_profile_id::text FROM tenants WHERE id = $1::uuid`, first.TenantID).Scan(&owner); err != nil || owner != profileID {
		t.Fatalf("replayed workspace owner = %q, err %v, want %q", owner, err, profileID)
	}
	for _, invalid := range []string{`"currency":"ZZZ"`, `"timezone":"Local"`} {
		body := fmt.Sprintf(`{"storeName":"Cairo workspace","host":%q,"country":"EG",%s}`, host, invalid)
		status, _, err := post(body)
		if err != nil || status != http.StatusUnprocessableEntity {
			t.Fatalf("POST with %s: status %d, err %v, want 422", invalid, status, err)
		}
	}
	// Multi-workspace ownership: a verified member can create a second workspace
	// up to the configured cap, and is blocked with 409 once the cap is reached.
	runtime.SetMaxOwnedWorkspaces(2)
	t.Cleanup(func() { runtime.SetMaxOwnedWorkspaces(5) })

	secondHost := host + "-second"
	status, second, err := post(strings.Replace(body, host, secondHost, 1))
	if err != nil || status != http.StatusCreated || second.TenantID == "" || second.TenantID == first.TenantID || second.ERPUserID == first.ERPUserID {
		t.Fatalf("second workspace: status %d, workspace %+v, err %v", status, second, err)
	}
	status, _, err = post(strings.Replace(body, host, host+"-third", 1))
	if err != nil || status != http.StatusConflict {
		t.Fatalf("third workspace over cap(2): status %d, err %v, want 409", status, err)
	}
}

// employLinked makes the member an employee of Totsy Joy with a linked ERP
// account, and turns training on for the tenant.
func employLinked(ctx context.Context, t *testing.T, pool *pgxpool.Pool, profileID, email string) string {
	t.Helper()
	userID, employeeID := uuid.NewString(), uuid.NewString()
	for _, stmt := range []struct {
		sql  string
		args []any
	}{
		{`INSERT INTO employees (id, tenant_id, company_id, first_name, last_name, email, employment_status, hire_date)
		  VALUES ($1, $2::uuid, $3, 'Bridge', 'Member', $4, 'active', current_date)`, []any{employeeID, linearBitsTenant, linearBitsCompany, email}},
		{`INSERT INTO workspace_members (id, tenant_id, email, full_name, status, linearbits_member, user_id, employee_id, created_at, updated_at)
		  VALUES ($1, $2::uuid, $3, 'Bridge Member', 'active', true, $4::uuid, $5, now(), now())`, []any{userID, linearBitsTenant, email, profileID, employeeID}},
		{`UPDATE tenant_modules SET enabled = true WHERE tenant_id = $1::uuid AND module_code = 'training'`, []any{linearBitsTenant}},
		{`INSERT INTO tenant_modules (id, tenant_id, company_id, module_id, module_code, enabled, status, subscription_type, raw_payload)
		  SELECT $2, $1::uuid, NULL, m.id, m.code, true, 'active', 'included', '{}' FROM modules m
		   WHERE m.code = 'training' AND NOT EXISTS (SELECT 1 FROM tenant_modules WHERE tenant_id = $1::uuid AND module_code = 'training')`, []any{linearBitsTenant, uuid.NewString()}},
	} {
		if _, err := pool.Exec(ctx, stmt.sql, stmt.args...); err != nil {
			t.Fatalf("%s: %v", strings.Fields(stmt.sql)[0], err)
		}
	}
	return employeeID
}

func assignLearnCourse(ctx context.Context, t *testing.T, pool *pgxpool.Pool, employeeID, learnID string, enrolled time.Time) string {
	t.Helper()
	courseID, enrollmentID := uuid.NewString(), uuid.NewString()
	if _, err := pool.Exec(ctx, `
		INSERT INTO training_courses (id, tenant_id, company_id, course_code, name, status, course_type)
		VALUES ($1, $2::uuid, $3, $4, $4, 'active', 'skills')`, courseID, linearBitsTenant, linearBitsCompany, erp.LearnCourseCode(learnID)); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
		INSERT INTO training_enrollments (id, tenant_id, company_id, employee_id, course_id, enrolled_at, status)
		VALUES ($1, $2::uuid, $3, $4, $5, $6, 'assigned')`, enrollmentID, linearBitsTenant, linearBitsCompany, employeeID, courseID, enrolled.Format(time.DateOnly)); err != nil {
		t.Fatal(err)
	}
	return enrollmentID
}

func enrollmentStatus(ctx context.Context, t *testing.T, pool *pgxpool.Pool, id string) string {
	t.Helper()
	var status string
	if err := pool.QueryRow(ctx, `SELECT status FROM training_enrollments WHERE id = $1`, id).Scan(&status); err != nil {
		t.Fatal(err)
	}
	return status
}

func TestLearnCatchUpCompletesAssignedTrainingAfterADroppedEvent(t *testing.T) {
	rt, pool := openBridgeRuntime(t)
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()
	requireLinearBitsBundle(ctx, t, pool)
	profileID, email := newProfile(ctx, t, pool)
	employeeID := employLinked(ctx, t, pool, profileID, email)
	learnID := "bridge-it-" + uuid.NewString()[:8]
	enrollment := assignLearnCourse(ctx, t, pool, employeeID, learnID, time.Now().AddDate(0, 0, -7))

	// Learn records the completion; its course.completed event never arrives.
	if _, err := pool.Exec(ctx, `
		INSERT INTO learn.course_enrollments (profile_id, course_id, enrolled_at, progress, completed_at, updated_at)
		VALUES ($1::uuid, $2, now() - interval '3 days', 1, now() - interval '1 hour', now())`, profileID, learnID); err != nil {
		t.Fatal(err)
	}
	if got := enrollmentStatus(ctx, t, pool, enrollment); got != "assigned" {
		t.Fatalf("before the catch-up the enrolment is %s", got)
	}

	sync := newLearnSync(rt, NewRepository(database.NewDB(pool), WithRepoOwnershipPorts(testERPBridgeOwnershipPorts(pool))))
	if _, err := sync.catchUp(ctx); err != nil {
		t.Fatal(err)
	}
	if got := enrollmentStatus(ctx, t, pool, enrollment); got != "completed" {
		t.Fatalf("after the catch-up the enrolment is %s, want completed", got)
	}

	// Assigned after the member finished it, long before the watermark: the
	// assignment pass completes it.
	older := "bridge-it-old-" + uuid.NewString()[:8]
	if _, err := pool.Exec(ctx, `
		INSERT INTO learn.course_enrollments (profile_id, course_id, enrolled_at, progress, completed_at, updated_at)
		VALUES ($1::uuid, $2, now() - interval '90 days', 1, now() - interval '60 days', now() - interval '60 days')`, profileID, older); err != nil {
		t.Fatal(err)
	}
	late := assignLearnCourse(ctx, t, pool, employeeID, older, time.Now())
	if _, err := sync.catchUp(ctx); err != nil {
		t.Fatal(err)
	}
	if got := enrollmentStatus(ctx, t, pool, late); got != "assigned" {
		t.Fatalf("the watermark pass should not see an old change, got %s", got)
	}
	if _, err := sync.reconcile(ctx); err != nil {
		t.Fatal(err)
	}
	if got := enrollmentStatus(ctx, t, pool, late); got != "completed" {
		t.Fatalf("after the assignment pass the late enrolment is %s, want completed", got)
	}
}

func TestRevenuePosterBooksBillingPurchasesInThePlatformCompany(t *testing.T) {
	rt, pool := openBridgeRuntime(t)
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()
	requireLinearBitsBundle(ctx, t, pool)
	profileID, _ := newProfile(ctx, t, pool)
	session := "cs_test_bridge_" + uuid.NewString()[:12]
	var since time.Time
	if err := pool.QueryRow(ctx, `
		INSERT INTO billing.purchases (profile_id, offer_id, stripe_session_id, amount_cents, status)
		VALUES ($1::uuid, 'pack_50', $2, 500, 'completed') RETURNING created_at`, profileID, session).Scan(&since); err != nil {
		t.Fatal(err)
	}
	repo := NewRepository(database.NewDB(pool), WithRepoOwnershipPorts(testERPBridgeOwnershipPorts(pool)))

	// Without the company the poster idles and spends nothing.
	idle := newRevenuePoster(rt, repo, RevenuePosterConfig{Enabled: true, TenantCode: "LINEARBITS", CompanyCode: "NO-SUCH-CO", Since: since})
	if n, err := idle.tick(ctx); err != nil || n != 0 {
		t.Fatalf("idle tick = %d, %v", n, err)
	}
	var queued int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM billing.erp_revenue_postings WHERE stripe_object_id = $1`, session).Scan(&queued); err != nil || queued != 0 {
		t.Fatalf("an idle poster queued %d rows (%v)", queued, err)
	}

	poster := newRevenuePoster(rt, repo, RevenuePosterConfig{Enabled: true, TenantCode: "LINEARBITS", CompanyCode: "LB-PLATFORM", Since: since})
	if n, err := poster.tick(ctx); err != nil || n != 1 {
		t.Fatalf("tick = %d, %v; want the purchase booked", n, err)
	}
	var invoiceID, number string
	var posted *time.Time
	if err := pool.QueryRow(ctx, `
		SELECT erp_invoice_id, erp_invoice_number, posted_at FROM billing.erp_revenue_postings
		 WHERE stripe_object_id = $1 AND kind = 'charge'`, session).Scan(&invoiceID, &number, &posted); err != nil {
		t.Fatal(err)
	}
	if posted == nil || number == "" {
		t.Fatalf("ledger row not marked posted: %q %v", number, posted)
	}
	var status, company string
	var total float64
	if err := pool.QueryRow(ctx, `SELECT status, company_id, total FROM invoices WHERE id = $1`, invoiceID).Scan(&status, &company, &total); err != nil {
		t.Fatal(err)
	}
	if status != "paid" || total != 5 {
		t.Fatalf("invoice %s total %v, want paid 5", status, total)
	}
	var platform string
	if err := pool.QueryRow(ctx, `SELECT id FROM companies WHERE tenant_id = $1::uuid AND code = 'LB-PLATFORM'`, linearBitsTenant).Scan(&platform); err != nil || company != platform {
		t.Fatalf("booked in %s, want the platform company %s (%v)", company, platform, err)
	}

	if n, err := poster.tick(ctx); err != nil || n != 0 {
		t.Fatalf("second tick = %d, %v; want nothing new", n, err)
	}

	if _, err := pool.Exec(ctx, `UPDATE billing.purchases SET status = 'refunded' WHERE stripe_session_id = $1`, session); err != nil {
		t.Fatal(err)
	}
	if n, err := poster.tick(ctx); err != nil || n != 1 {
		t.Fatalf("refund tick = %d, %v", n, err)
	}
	var noteType string
	if err := pool.QueryRow(ctx, `
		SELECT i.invoice_type FROM billing.erp_revenue_postings l JOIN invoices i ON i.id = l.erp_invoice_id
		 WHERE l.stripe_object_id = $1 AND l.kind = 'refund'`, session).Scan(&noteType); err != nil || noteType != "credit_note" {
		t.Fatalf("refund booked as %q (%v), want a credit note", noteType, err)
	}
	var invoices int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM invoices WHERE external_ref IN ($1, $2)`, session, erp.RefundExternalRef(session)).Scan(&invoices); err != nil || invoices != 2 {
		t.Fatalf("%d documents for the purchase (%v), want the invoice and its credit note", invoices, err)
	}
}

func testERPBridgeOwnershipPorts(pool *pgxpool.Pool) OwnershipPorts {
	db := database.NewDB(pool)
	return OwnershipPorts{
		Profiles:    testBridgeProfileAdapter{repo: profile.NewRepository(db, nil)},
		Offers:      testBridgeOfferAdapter{pool: pool},
		Purchases:   testBridgePurchaseAdapter{pool: pool},
		Enrollments: testBridgeEnrollmentAdapter{repo: learning.NewRepository(db)},
		Catalog:     testBridgeCatalogAdapter{repo: content.NewRepository(db)},
		Credentials: testBridgeCredentialAdapter{repo: credential.NewRepository(db)},
	}
}

type testBridgeProfileAdapter struct{ repo *profile.Repository }

func (a testBridgeProfileAdapter) EmailStatus(ctx context.Context, profileID string) (string, bool, bool, error) {
	return a.repo.ProfileEmailStatus(ctx, profileID)
}
func (a testBridgeProfileAdapter) ContactsByIDs(ctx context.Context, ids []string) (map[string]ProfileContact, error) {
	rows, err := a.repo.ProfileContactsByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	out := make(map[string]ProfileContact, len(rows))
	for id, c := range rows {
		out[id] = ProfileContact{Email: c.Email, DisplayName: c.DisplayName}
	}
	return out, nil
}

type testBridgeOfferAdapter struct{ pool *pgxpool.Pool }

func (a testBridgeOfferAdapter) OffersMetadataByIDs(ctx context.Context, ids []string) (map[string]OfferMeta, error) {
	rows, err := billing.OffersMetadataByIDs(ctx, a.pool, ids)
	if err != nil {
		return nil, err
	}
	out := make(map[string]OfferMeta, len(rows))
	for id, m := range rows {
		out[id] = OfferMeta{Currency: m.Currency, Title: m.Title}
	}
	return out, nil
}

type testBridgePurchaseAdapter struct{ pool *pgxpool.Pool }

func (a testBridgePurchaseAdapter) ListPurchasesSince(ctx context.Context, since time.Time) ([]PurchaseRevenueRow, error) {
	rows, err := entitlement.ListPurchasesSince(ctx, a.pool, since)
	if err != nil {
		return nil, err
	}
	out := make([]PurchaseRevenueRow, len(rows))
	for i, r := range rows {
		out[i] = PurchaseRevenueRow{StripeSessionID: r.StripeSessionID, OfferID: r.OfferID, ProfileID: r.ProfileID, AmountCents: r.AmountCents, Status: r.Status, CreatedAt: r.CreatedAt}
	}
	return out, nil
}
func (a testBridgePurchaseAdapter) ListPurchasesBySessions(ctx context.Context, sessions []string) (map[string]PurchaseRevenueRow, error) {
	rows, err := entitlement.ListPurchasesBySessions(ctx, a.pool, sessions)
	if err != nil {
		return nil, err
	}
	out := make(map[string]PurchaseRevenueRow, len(rows))
	for k, r := range rows {
		out[k] = PurchaseRevenueRow{StripeSessionID: r.StripeSessionID, OfferID: r.OfferID, ProfileID: r.ProfileID, AmountCents: r.AmountCents, Status: r.Status, CreatedAt: r.CreatedAt}
	}
	return out, nil
}

type testBridgeEnrollmentAdapter struct{ repo *learning.Repository }

func (a testBridgeEnrollmentAdapter) ProgressOf(ctx context.Context, profileID, courseID string) (*LearnProgress, error) {
	p, err := a.repo.EnrollmentProgressOf(ctx, profileID, courseID)
	if err != nil || p == nil {
		return nil, err
	}
	return &LearnProgress{ProfileID: p.ProfileID, CourseID: p.CourseID, EnrolledAt: p.EnrolledAt, CompletedAt: p.CompletedAt, UpdatedAt: p.UpdatedAt}, nil
}
func (a testBridgeEnrollmentAdapter) ProgressChangedAfter(ctx context.Context, profileIDs []string, afterUpdatedAt time.Time, afterProfileID, afterCourseID string, limit int) ([]LearnProgress, error) {
	rows, err := a.repo.EnrollmentProgressChangedAfter(ctx, profileIDs, afterUpdatedAt, afterProfileID, afterCourseID, limit)
	if err != nil {
		return nil, err
	}
	out := make([]LearnProgress, len(rows))
	for i, p := range rows {
		out[i] = LearnProgress{ProfileID: p.ProfileID, CourseID: p.CourseID, EnrolledAt: p.EnrolledAt, CompletedAt: p.CompletedAt, UpdatedAt: p.UpdatedAt}
	}
	return out, nil
}
func (a testBridgeEnrollmentAdapter) ProgressFor(ctx context.Context, profileIDs, courseIDs []string) ([]LearnProgress, error) {
	rows, err := a.repo.EnrollmentProgressFor(ctx, profileIDs, courseIDs)
	if err != nil {
		return nil, err
	}
	out := make([]LearnProgress, len(rows))
	for i, p := range rows {
		out[i] = LearnProgress{ProfileID: p.ProfileID, CourseID: p.CourseID, EnrolledAt: p.EnrolledAt, CompletedAt: p.CompletedAt, UpdatedAt: p.UpdatedAt}
	}
	return out, nil
}

type testBridgeCatalogAdapter struct{ repo *content.Repository }

func (a testBridgeCatalogAdapter) LearnCatalogCourses(ctx context.Context, ids []string) ([]erpcontract.LearnCatalogCourse, error) {
	rows, err := a.repo.LearnCatalogCourses(ctx, ids)
	if err != nil {
		return nil, err
	}
	out := make([]erpcontract.LearnCatalogCourse, len(rows))
	for i, c := range rows {
		out[i] = erpcontract.LearnCatalogCourse{ID: c.ID, Title: c.Title, Summary: c.Summary, TopicCount: c.TopicCount, ItemCount: c.ItemCount, EstimatedHours: c.EstimatedHours}
	}
	return out, nil
}
func (a testBridgeCatalogAdapter) CourseTitlesByIDs(ctx context.Context, ids []string) (map[string]string, error) {
	return a.repo.CourseTitlesByIDs(ctx, ids)
}

type testBridgeCredentialAdapter struct{ repo *credential.Repository }

func (a testBridgeCredentialAdapter) CredentialByID(ctx context.Context, id string) (*CredentialRow, error) {
	c, err := a.repo.ERPCredentialByID(ctx, id)
	if err != nil || c == nil {
		return nil, err
	}
	return &CredentialRow{CredentialID: c.CredentialID, ProfileID: c.ProfileID, SubjectKind: c.SubjectKind, SubjectID: c.SubjectID, EvidenceTitle: c.EvidenceTitle, PublicSlug: c.PublicSlug, Status: c.Status, IssuedAt: c.IssuedAt, RevokedAt: c.RevokedAt}, nil
}
func (a testBridgeCredentialAdapter) CredentialsForProfilesPage(ctx context.Context, profileIDs []string, afterIssuedAt time.Time, afterID string, limit int) ([]CredentialRow, error) {
	rows, err := a.repo.ERPCredentialsForProfilesPage(ctx, profileIDs, afterIssuedAt, afterID, limit)
	if err != nil {
		return nil, err
	}
	out := make([]CredentialRow, len(rows))
	for i, c := range rows {
		out[i] = CredentialRow{CredentialID: c.CredentialID, ProfileID: c.ProfileID, SubjectKind: c.SubjectKind, SubjectID: c.SubjectID, EvidenceTitle: c.EvidenceTitle, PublicSlug: c.PublicSlug, Status: c.Status, IssuedAt: c.IssuedAt, RevokedAt: c.RevokedAt}
	}
	return out, nil
}
