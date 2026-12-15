//go:build erp_embedded && !no_erp && jobs_embedded && !no_jobs

package app

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	erp "github.com/LinearBits/linear-erp/erp"
	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/erpbridge"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/notifications"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/search"
	"github.com/LinearBits/linear-bits/internal/domains/identity/people"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/credential"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

type continuityAuth struct {
	profiles map[string]*identitykit.Profile
}

func (a *continuityAuth) ProfileFromRequest(_ context.Context, r *http.Request) (*identitykit.Profile, int, string) {
	p := a.profiles[r.Header.Get("X-Test-Profile")]
	if p == nil {
		return nil, http.StatusUnauthorized, "missing session"
	}
	copied := *p
	return &copied, 0, ""
}

func (a *continuityAuth) IsImpersonating(context.Context) bool             { return false }
func (a *continuityAuth) StartImpersonation(context.Context, string) error { return nil }

type allFlagsOn struct{}

func (allFlagsOn) FeatureEnabled(context.Context, featureflags.Key) bool { return true }

// TestEnterpriseContinuityEndToEnd exercises all five unified enterprise
// continuity pillars against a live migrated PostgreSQL database:
//  1. Unified Global Search across Learn, Collab, Knowledge, Support, Bookings, Jobs, People, and RLS-scoped ERP entities
//  2. Unified Notification & Activity Center (domainevents -> kernel.notifications + read/preferences API)
//  3. Career + Learn + HR lifecycle (Learn credential -> people.employee_certifications sync + GET /api/erp/certifications + GET /api/people/me)
//  4. Unified Admin Control Plane (GET /api/admin/audit?source=... + GET /api/admin/billing/unified-ledger + GET /api/erp/admin/overview tenantSummary)
func TestEnterpriseContinuityEndToEnd(t *testing.T) {
	dsn := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if dsn == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	key := make([]byte, 32)
	rand.Read(key)
	t.Setenv("APP_ENCRYPTION_KEY", hex.EncodeToString(key))
	t.Setenv("JWT_SECRET", rand.Text()+rand.Text())
	if os.Getenv("PLATFORM_ADMIN_EMAIL") == "" {
		t.Setenv("PLATFORM_ADMIN_EMAIL", "admin@linearbits.com")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()

	t.Setenv("DATABASE_URL", dsn)
	db, err := database.Open(ctx, config.Load().Database)
	if err != nil {
		t.Fatalf("database.Open: %v", err)
	}
	t.Cleanup(db.Close)

	events := domainevents.New(domainevents.Options{})
	defer events.Close(2 * time.Second)

	erpRT, err := erp.Open(ctx, erp.Options{
		AppEnv:       "development",
		DatabaseURL:  dsn,
		SharedDBPool: db.Pool(),
	})
	if err != nil {
		t.Fatalf("erp.Open: %v", err)
	}
	defer func() { _ = erpRT.Close(context.Background()) }()

	now := time.Now().UTC()
	suffix := uuid.NewString()[:8]
	memberID := uuid.NewString()
	memberEmail := "continuity-" + suffix + "@example.test"
	ownerID := uuid.NewString()
	ownerEmail := "owner-continuity-" + suffix + "@linearbits.com"
	tenantID := uuid.NewString()
	companyID := "comp-" + suffix
	erpUserID := "erpu-" + suffix
	employeeID := "emp-" + suffix
	customerID := "cust-" + suffix
	productID := "prod-" + suffix
	ticketID := "tkt-" + suffix
	bookingID := "bkg-" + suffix
	docID := "doc-" + suffix
	boardID := uuid.NewString()
	resumeID := uuid.NewString()
	credEvidenceID := uuid.NewString()
	credID := uuid.NewString()
	uniqueToken := "QuasarEnterprise" + suffix

	member := &identitykit.Profile{
		ID:              memberID,
		Email:           memberEmail,
		DisplayName:     "Ada " + uniqueToken,
		EmailVerifiedAt: &now,
	}
	owner := &identitykit.Profile{
		ID:              ownerID,
		Email:           ownerEmail,
		DisplayName:     "Platform Owner",
		EmailVerifiedAt: &now,
		AdminRole:       identitykit.RoleOwner,
	}
	auth := &continuityAuth{
		profiles: map[string]*identitykit.Profile{
			"member": member,
			"owner":  owner,
		},
	}

	// Seed clean test entities under bypass RLS, with full teardown on cleanup.
	err = database.WithBypassRLSTx(ctx, db, func(tx pgx.Tx) error {
		// Profiles (auto-trigger provisions personal_tenant_id on insert!)
		for _, p := range []*identitykit.Profile{member, owner} {
			if _, err := tx.Exec(ctx, `
				INSERT INTO public.profiles (id, email, display_name, is_anonymous, email_verified_at)
				VALUES ($1::uuid, $2, $3, false, now())`, p.ID, p.Email, p.DisplayName); err != nil {
				return err
			}
		}

		// Organization tenant + company + ERP user + role + linked employee + customer + product
		if _, err := tx.Exec(ctx, `
			INSERT INTO kernel.tenants (id, name, code, tenant_type, owner_profile_id, is_active)
			VALUES ($1::uuid, $2, $3, 'organization', $4::uuid, true)`,
			tenantID, "Acme "+uniqueToken, "ACME_"+strings.ToUpper(suffix), memberID); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO kernel.companies (id, tenant_id, name, code, currency, is_active)
			VALUES ($1, $2::uuid, $3, $4, 'USD', true)`,
			companyID, tenantID, "Acme Corp", "ACME"); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO kernel.users (id, tenant_id, email, full_name, status, linearbits_member, pad_profile_id)
			VALUES ($1, $2::uuid, $3, $4, 'active', true, $5::uuid)`,
			erpUserID, tenantID, memberEmail, member.DisplayName, memberID); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO kernel.user_roles (id, tenant_id, company_id, auth_user_id, role_type, is_active)
			VALUES ($1, $2::uuid, $3, $4, 'tenant_admin', true)`,
			"ur-"+suffix, tenantID, companyID, erpUserID); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO people.employees (id, tenant_id, company_id, user_id, profile_id, first_name, last_name, full_name, email, employment_status)
			VALUES ($1, $2::uuid, $3, $4, $5::uuid, 'Ada', 'Lovelace', $6, $7, 'active')`,
			employeeID, tenantID, companyID, erpUserID, memberID, "Ada "+uniqueToken, memberEmail); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO crm_ops.customers (id, tenant_id, company_id, customer_code, full_name, email, status)
			VALUES ($1, $2::uuid, $3, $4, $5, $6, 'active')`,
			customerID, tenantID, companyID, "CUST-"+suffix, "Helios "+uniqueToken+" Client", "helios@example.test"); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO commerce.products (id, tenant_id, company_id, name, sku, price)
			VALUES ($1, $2::uuid, $3, $4, $5, 199.00)`,
			productID, tenantID, companyID, "Photon "+uniqueToken+" Widget", "SKU-"+suffix); err != nil {
			return err
		}

		// Unified Pad + ERP domain records searchable via /api/search
		if _, err := tx.Exec(ctx, `
			INSERT INTO crm_ops.collab_boards (id, tenant_id, company_id, owner_profile_id, board_kind, title)
			VALUES ($1::uuid, kernel.system_tenant_id(), kernel.system_company_id(), $2::uuid, 'canvas', $3)`,
			boardID, memberID, "Architecture "+uniqueToken+" Board"); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO crm_ops.documents (id, tenant_id, company_id, doc_kind, is_public, slug, title, summary, status)
			VALUES ($1, kernel.system_tenant_id(), kernel.system_company_id(), 'studio_article', true, $2, $3, $4, 'published')`,
			docID, "guide-"+suffix, "Playbook "+uniqueToken, "Enterprise guide"); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO crm_ops.tickets (id, tenant_id, company_id, ticket_origin, reporter_profile_id, subject, description, status, reference)
			VALUES ($1, kernel.system_tenant_id(), kernel.system_company_id(), 'product_feedback', $2::uuid, $3, 'Support detail', 'open', $4)`,
			ticketID, memberID, "Support "+uniqueToken+" Issue", "SUP-"+strings.ToUpper(suffix)); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO crm_ops.appointments (id, tenant_id, company_id, booking_origin, owner_profile_id, name, invitee_name, invitee_email, status, appointment_start, appointment_end)
			VALUES ($1, kernel.system_tenant_id(), kernel.system_company_id(), 'calendly', $2::uuid, $3, 'Jane Doe', 'jane@example.test', 'confirmed', now() + interval '1 day', now() + interval '1 day 30 minutes')`,
			bookingID, memberID, "Design Review "+uniqueToken); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO linear_job.resumes (id, owner_profile_id, title, raw_text)
			VALUES ($1::uuid, $2::uuid, $3, 'Distributed systems engineer')`,
			resumeID, memberID, "Staff Engineer "+uniqueToken+" Resume"); err != nil {
			return err
		}

		// Verifiable credential in public.credentials for HR certification sync
		if _, err := tx.Exec(ctx, `
			INSERT INTO public.credential_evidence (id, profile_id, subject_kind, subject_id, content_version, evidence, evidence_hash)
			VALUES ($1::uuid, $2::uuid, 'certification', $3, 'v1', $4::jsonb, decode(repeat('ab', 32), 'hex'))`,
			credEvidenceID, memberID, "cert-distributed-"+suffix, `{"title":"Distributed Systems Architect"}`); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO public.credentials (id, profile_id, evidence_id, subject_kind, status, public_slug, jws, signing_key_id)
			VALUES ($1::uuid, $2::uuid, $3::uuid, 'certification', 'issued', $4, 'header.payload.sig', 'kid-test')`,
			credID, memberID, credEvidenceID, "credslug"+strings.ReplaceAll(uuid.NewString(), "-", "")[:20]); err != nil {
			return err
		}

		// Unified audit entry from ERP source domain + unified revenue posting
		if _, err := tx.Exec(ctx, `
			INSERT INTO kernel.audit_logs (tenant_id, source_domain, action, resource, entity_type, entity_id, summary)
			VALUES ($1::uuid, 'erp', 'update', 'invoice', 'invoice', 'inv-1', $2)`,
			tenantID, "ERP posted "+uniqueToken); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO billing.erp_revenue_postings (stripe_object_id, kind, occurred_at, currency, amount_minor, erp_tenant_id, erp_invoice_id, erp_invoice_number, posted_at)
			VALUES ($1, 'charge', now(), 'usd', 4900, $2::uuid, 'inv-ext-1', $3, now())`,
			"ch_"+suffix, tenantID, "INV-"+strings.ToUpper(suffix)); err != nil {
			return err
		}
		return nil
	})
	if err != nil {
		t.Fatalf("seed continuity fixtures: %v", err)
	}

	t.Cleanup(func() {
		cleanCtx, cleanCancel := context.WithTimeout(context.Background(), 20*time.Second)
		defer cleanCancel()
		_ = database.WithBypassRLSTx(cleanCtx, db, func(tx pgx.Tx) error {
			_, _ = tx.Exec(cleanCtx, `DELETE FROM billing.erp_revenue_postings WHERE stripe_object_id = $1`, "ch_"+suffix)
			_, _ = tx.Exec(cleanCtx, `DELETE FROM kernel.audit_logs WHERE tenant_id = $1::uuid`, tenantID)
			_, _ = tx.Exec(cleanCtx, `DELETE FROM kernel.notifications WHERE profile_id = $1::uuid`, memberID)
			_, _ = tx.Exec(cleanCtx, `DELETE FROM kernel.notification_preferences WHERE profile_id = $1::uuid`, memberID)
			_, _ = tx.Exec(cleanCtx, `DELETE FROM people.employee_certifications WHERE tenant_id = $1::uuid`, tenantID)
			_, _ = tx.Exec(cleanCtx, `DELETE FROM public.credentials WHERE id = $1::uuid`, credID)
			_, _ = tx.Exec(cleanCtx, `DELETE FROM public.credential_evidence WHERE id = $1::uuid`, credEvidenceID)
			_, _ = tx.Exec(cleanCtx, `DELETE FROM linear_job.resumes WHERE id = $1::uuid`, resumeID)
			_, _ = tx.Exec(cleanCtx, `DELETE FROM crm_ops.appointments WHERE id = $1`, bookingID)
			_, _ = tx.Exec(cleanCtx, `DELETE FROM crm_ops.tickets WHERE id = $1`, ticketID)
			_, _ = tx.Exec(cleanCtx, `DELETE FROM crm_ops.documents WHERE id = $1`, docID)
			_, _ = tx.Exec(cleanCtx, `DELETE FROM crm_ops.collab_boards WHERE id = $1::uuid`, boardID)
			_, _ = tx.Exec(cleanCtx, `DELETE FROM commerce.products WHERE id = $1`, productID)
			_, _ = tx.Exec(cleanCtx, `DELETE FROM crm_ops.customers WHERE id = $1`, customerID)
			_, _ = tx.Exec(cleanCtx, `DELETE FROM people.employees WHERE id = $1`, employeeID)
			_, _ = tx.Exec(cleanCtx, `DELETE FROM kernel.user_roles WHERE id = $1`, "ur-"+suffix)
			_, _ = tx.Exec(cleanCtx, `DELETE FROM kernel.users WHERE id = $1`, erpUserID)
			_, _ = tx.Exec(cleanCtx, `DELETE FROM kernel.companies WHERE id = $1`, companyID)
			_, _ = tx.Exec(cleanCtx, `DELETE FROM kernel.tenants WHERE id = $1::uuid`, tenantID)
			// Clean auto-provisioned personal tenants before deleting profiles
			_, _ = tx.Exec(cleanCtx, `DELETE FROM public.profiles WHERE id = ANY($1::uuid[])`, []string{memberID, ownerID})
			_, _ = tx.Exec(cleanCtx, `DELETE FROM kernel.tenants WHERE owner_profile_id = ANY($1::uuid[])`, []string{memberID, ownerID})
			return nil
		})
	})

	// Wire real handlers with live DB + in-process ERP runtime.
	erpHandler := erpbridge.NewHandler(erpRT, db, auth)
	erpHandler.SetFeatureGate(allFlagsOn{})
	jobsRT, err := jobcontract.Open(jobcontract.Deps{
		Pool:     db.Pool(),
		Auth:     newJobsAuthAdapter(auth),
		Profiles: newJobsProfileStoreAdapter(profile.NewRepository(db, nil)),
	}, jobcontract.Config{})
	if err != nil {
		t.Fatalf("open jobs runtime: %v", err)
	}
	hub := newJobsBridge(jobsRT)
	hub.SetFeatureGate(allFlagsOn{})
	peopleHandler := people.NewHandler(db, auth)
	searchHandler := search.NewHandler(search.NewRepository(db), auth)
	notifHandler := notifications.NewHandler(notifications.NewRepository(db), auth)
	adminHandler := admin.NewHandler(db, profile.NewRepository(db, nil), nil, nil, auth)
	notifHandler.Subscribe(events)
	erpHandler.SubscribeLearnProgress(events)
	wireCrossModule(peopleHandler, searchHandler, allFlagsOn{}, learning.NewRepository(db), credential.NewRepository(db), hub, erpHandler, events)

	mux := http.NewServeMux()
	searchHandler.Register(mux)
	notifHandler.Register(mux)
	peopleHandler.Register(mux)
	erpHandler.Register(mux)
	adminHandler.Register(mux)

	doJSON := func(method, path, as string, body any) (int, []byte) {
		t.Helper()
		var buf bytes.Buffer
		if body != nil {
			if err := json.NewEncoder(&buf).Encode(body); err != nil {
				t.Fatal(err)
			}
		}
		req := httptest.NewRequest(method, path, &buf)
		if as != "" {
			req.Header.Set("X-Test-Profile", as)
		}
		if body != nil {
			req.Header.Set("Content-Type", "application/json")
		}
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		return rec.Code, rec.Body.Bytes()
	}

	// 1. Pillar 1: Unified Global Search across ALL domains including RLS-scoped ERP entities
	t.Run("unified global search spans Pad, Jobs, and RLS-scoped ERP entities", func(t *testing.T) {
		code, raw := doJSON(http.MethodGet, "/api/search?q="+url.QueryEscape(uniqueToken)+"&limit=30", "member", nil)
		if code != http.StatusOK {
			t.Fatalf("GET /api/search status=%d body=%s", code, raw)
		}
		var resp struct {
			Hits   []search.Hit            `json:"hits"`
			Groups map[string][]search.Hit `json:"groups"`
		}
		if err := json.Unmarshal(raw, &resp); err != nil {
			t.Fatal(err)
		}
		seenKinds := map[string]bool{}
		for _, h := range resp.Hits {
			seenKinds[h.Kind] = true
		}
		for _, want := range []string{"canvas", "article", "ticket", "booking", "resume", "erp_customer", "erp_product", "erp_employee"} {
			if !seenKinds[want] {
				t.Errorf("expected search hit of kind %q, got kinds=%v (hits=%+v)", want, seenKinds, resp.Hits)
			}
		}
		// Staff caller also sees People matches
		code, raw = doJSON(http.MethodGet, "/api/search?q="+url.QueryEscape(uniqueToken)+"&scope=people", "owner", nil)
		if code != http.StatusOK {
			t.Fatalf("staff GET /api/search?scope=people status=%d body=%s", code, raw)
		}
		var staffResp struct {
			Hits []search.Hit `json:"hits"`
		}
		_ = json.Unmarshal(raw, &staffResp)
		if len(staffResp.Hits) == 0 || staffResp.Hits[0].Kind != "person" {
			t.Fatalf("expected staff people hit, got %+v", staffResp.Hits)
		}
	})

	// 2. Pillar 2 & 3: Event-driven Notifications + Credential -> ERP HR Certification Sync
	t.Run("credential and domain events drive unified notifications and HR certifications", func(t *testing.T) {
		domainevents.Publish(events, domainevents.CourseCompleted, memberID, domainevents.CourseCompletedPayload{
			CourseID: "distributed-systems-" + suffix,
		})
		domainevents.Publish(events, domainevents.CredentialIssued, memberID, domainevents.CredentialIssuedPayload{
			CredentialID: credID,
			SubjectKind:  "certification",
			SubjectID:    "cert-distributed-" + suffix,
			PublicSlug:   "verify-" + suffix,
			Revoked:      false,
		})
		domainevents.Publish(events, domainevents.TicketReplied, memberID, domainevents.TicketRepliedPayload{
			TicketID:   ticketID,
			CommentID:  "cm-" + suffix,
			AuthorRole: "operator",
		})

		// Wait briefly for asynchronous bus subscribers to commit
		deadline := time.Now().Add(5 * time.Second)
		var notifResp notifications.ListResult
		for time.Now().Before(deadline) {
			code, raw := doJSON(http.MethodGet, "/api/notifications", "member", nil)
			if code == http.StatusOK {
				_ = json.Unmarshal(raw, &notifResp)
				if notifResp.UnreadCount >= 3 {
					break
				}
			}
			time.Sleep(40 * time.Millisecond)
		}
		if notifResp.UnreadCount < 3 {
			t.Fatalf("expected >= 3 unified notifications from domain events, got %+v", notifResp)
		}

		// Mark one read & mark all read + save preference
		firstID := notifResp.Notifications[0].ID
		code, raw := doJSON(http.MethodPost, "/api/notifications/"+firstID+"/read", "member", nil)
		if code != http.StatusOK {
			t.Fatalf("POST mark read status=%d body=%s", code, raw)
		}
		code, raw = doJSON(http.MethodPost, "/api/notifications/read-all", "member", map[string]any{})
		if code != http.StatusOK {
			t.Fatalf("POST read-all status=%d body=%s", code, raw)
		}
		code, raw = doJSON(http.MethodPut, "/api/notifications/preferences", "member", map[string]any{
			"workspace": "all",
			"event":     "credential.issued",
			"channel":   "in_app",
			"cadence":   "immediate",
			"enabled":   true,
		})
		if code != http.StatusOK {
			t.Fatalf("PUT preferences status=%d body=%s", code, raw)
		}

		// Verify HR people.employee_certifications synced via CredentialIssued subscriber!
		var certsResp struct {
			Certifications []erp.EmployeeCertificationRecord `json:"certifications"`
		}
		deadline = time.Now().Add(5 * time.Second)
		for time.Now().Before(deadline) {
			code, raw = doJSON(http.MethodGet, "/api/erp/certifications", "member", nil)
			if code == http.StatusOK {
				_ = json.Unmarshal(raw, &certsResp)
				if len(certsResp.Certifications) >= 1 {
					break
				}
			}
			time.Sleep(40 * time.Millisecond)
		}
		if len(certsResp.Certifications) == 0 {
			t.Fatalf("expected synced HR employee certification for member, got empty (code=%d body=%s)", code, raw)
		}
		if certsResp.Certifications[0].Title != "Distributed Systems Architect" {
			t.Fatalf("unexpected synced certification title: %+v", certsResp.Certifications[0])
		}

		// Verify workspace-scoped HR query under RLS
		code, raw = doJSON(http.MethodGet, "/api/erp/certifications?tenant_id="+tenantID, "member", nil)
		if code != http.StatusOK {
			t.Fatalf("GET /api/erp/certifications?tenant_id status=%d body=%s", code, raw)
		}
	})

	// 3. Pillar 3: GET /api/people/me returns PersonalTenantID, Org Workspace TenantType, and SyncedCertifications
	t.Run("people/me exposes personal tenant, org workspace type, and synced HR certifications", func(t *testing.T) {
		code, raw := doJSON(http.MethodGet, "/api/people/me", "member", nil)
		if code != http.StatusOK {
			t.Fatalf("GET /api/people/me status=%d body=%s", code, raw)
		}
		var presence people.Presence
		if err := json.Unmarshal(raw, &presence); err != nil {
			t.Fatal(err)
		}
		if presence.PersonalTenantID == "" {
			t.Fatalf("expected auto-provisioned personalTenantId on /api/people/me, got %+v", presence)
		}
		if !presence.ERP.Available || len(presence.ERP.Workspaces) == 0 {
			t.Fatalf("expected ERP workspaces on /api/people/me, got %+v", presence.ERP)
		}
		if presence.ERP.SyncedCertifications < 1 {
			t.Fatalf("expected syncedCertifications >= 1 on /api/people/me, got %+v", presence.ERP)
		}
		foundOrg := false
		for _, ws := range presence.ERP.Workspaces {
			if ws.TenantID == tenantID && ws.TenantType == "organization" {
				foundOrg = true
			}
		}
		if !foundOrg {
			t.Fatalf("expected organization tenant %s with tenantType='organization', got %+v", tenantID, presence.ERP.Workspaces)
		}
	})

	// 4. Pillar 4: Unified Admin Audit (?source=erp), Unified Revenue Ledger, and Tenant Summary Control Plane
	t.Run("unified admin audit, revenue ledger, and tenant control plane", func(t *testing.T) {
		// Record a Pad admin audit entry to confirm both pad_admin and erp coexist
		audit.Record(ctx, db.Pool(), owner, httptest.NewRequest(http.MethodPost, "/api/admin/test", nil), "update", "continuity_test", suffix, "Pad admin "+uniqueToken)

		code, raw := doJSON(http.MethodGet, "/api/admin/audit?source=erp&q="+url.QueryEscape(uniqueToken), "owner", nil)
		if code != http.StatusOK {
			t.Fatalf("GET /api/admin/audit?source=erp status=%d body=%s", code, raw)
		}
		var auditResp struct {
			Total int `json:"total"`
			Rows  []struct {
				SourceDomain string `json:"source_domain"`
			} `json:"rows"`
		}
		if err := json.Unmarshal(raw, &auditResp); err != nil {
			t.Fatal(err)
		}
		if auditResp.Total < 1 || len(auditResp.Rows) < 1 || auditResp.Rows[0].SourceDomain != "erp" {
			t.Fatalf("expected erp audit row, got %+v", auditResp)
		}

		// Unified revenue ledger
		code, raw = doJSON(http.MethodGet, "/api/admin/billing/unified-ledger?source=pad_stripe&q="+url.QueryEscape("INV-"+strings.ToUpper(suffix)), "owner", nil)
		if code != http.StatusOK {
			t.Fatalf("GET /api/admin/billing/unified-ledger status=%d body=%s", code, raw)
		}
		var revResp struct {
			Total int `json:"total"`
		}
		if err := json.Unmarshal(raw, &revResp); err != nil {
			t.Fatal(err)
		}
		if revResp.Total < 1 {
			t.Fatalf("expected unified revenue ledger row, got body=%s", raw)
		}

		// ERP Admin Overview tenant summary
		code, raw = doJSON(http.MethodGet, "/api/erp/admin/overview", "owner", nil)
		if code != http.StatusOK {
			t.Fatalf("GET /api/erp/admin/overview status=%d body=%s", code, raw)
		}
		var overviewResp struct {
			TenantSummary map[string]int `json:"tenantSummary"`
		}
		if err := json.Unmarshal(raw, &overviewResp); err != nil {
			t.Fatal(err)
		}
		if overviewResp.TenantSummary["organization"] < 1 || overviewResp.TenantSummary["personal"] < 1 {
			t.Fatalf("expected both organization and personal tenants in tenantSummary, got %+v", overviewResp.TenantSummary)
		}
	})
}
