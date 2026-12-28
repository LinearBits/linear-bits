//go:build integration

package app

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	adminapi "github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type missingAuditActorAuth struct{}

func (missingAuditActorAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return &identitykit.Profile{
		ID:        "not-a-uuid",
		Email:     "missing-audit-actor@example.com",
		AdminRole: "owner",
	}, 0, ""
}

func (missingAuditActorAuth) StartImpersonation(context.Context, string) error { return nil }

func TestArcadeAdminPlatformAccess(t *testing.T) {
	url := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set; use an explicit disposable database")
	}
	t.Setenv("DATABASE_URL", url)
	t.Setenv("RUN_MIGRATIONS", "true")
	t.Setenv("PLATFORM_ADMIN_EMAIL", identitykit.PlatformAdminEmail)
	// This test opens four accounts, and sign-up admits three per address per hour.
	// Each account presents its own address (documentation range) instead.
	t.Setenv("TRUST_PROXY_HEADERS", "true")

	ctx := context.Background()
	svc, err := Open(ctx, config.Load())
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	if svc == nil || !svc.Enabled() {
		t.Fatal("expected enabled arcade service")
	}
	defer svc.Close()
	assertPageAuditFailureRollsBackMutation(t, svc)
	userEmail := fmt.Sprintf("admin-user-%d@example.com", time.Now().UnixNano())
	adminEmail := identitykit.ConfiguredPlatformAdminEmail()
	if adminEmail == "" {
		adminEmail = identitykit.PlatformAdminEmail
	}
	adminSignupEmail := fmt.Sprintf("admin-signup-%d@linearbits.com", time.Now().UnixNano())
	supportEmail := fmt.Sprintf("support-%d@linearbits.com", time.Now().UnixNano())
	editorEmail := fmt.Sprintf("editor-%d@linearbits.com", time.Now().UnixNano())
	mux := http.NewServeMux()
	svc.Register(mux)
	ts := httptest.NewServer(svc.SessionMiddleware(mux))
	defer ts.Close()

	guest := newGuestClient(t, ts.URL)
	if r := doJSONList(t, ts.URL, http.MethodGet, "/api/admin/users", guest, ""); r.status != http.StatusUnauthorized {
		t.Fatalf("guest list users: %d (want 401)", r.status)
	}

	userClient, _ := newSignedInClientAt(t, ts.URL, userEmail, "Regular User", "192.0.2.11")
	if r := doJSONList(t, ts.URL, http.MethodGet, "/api/admin/users", userClient, ""); r.status != http.StatusForbidden {
		t.Fatalf("signed-in list users: %d (want 403)", r.status)
	}

	if r := doJSON(t, ts.URL, http.MethodGet, "/api/config/site", nil, ""); r.status != http.StatusOK {
		t.Fatalf("public site config: %d (want 200)", r.status)
	}

	adminClient, adminID := newSignedInClientAt(t, ts.URL, adminSignupEmail, "Platform Admin", "192.0.2.12")
	if _, err := svc.Database().Pool().Exec(ctx,
		`update identity.users set email = $1, email_verified_at = now(), updated_at = now() where id = $2::uuid`,
		adminEmail, adminID); err != nil {
		t.Fatalf("prepare verified platform owner: %v", err)
	}
	defer func() {
		if _, err := svc.Database().Pool().Exec(ctx,
			`delete from identity.user_roles where user_id = $1::uuid`, adminID); err != nil {
			t.Errorf("restore platform owner role: %v", err)
		}
		if _, err := svc.Database().Pool().Exec(ctx,
			`update identity.users set email = $1, updated_at = now() where id = $2::uuid`,
			adminSignupEmail, adminID); err != nil {
			t.Errorf("restore platform owner fixture: %v", err)
		}
	}()
	setProfileAdmin(t, svc, adminID)
	svc.auth.InvalidateAuthCache(adminID)

	if r := doJSONList(t, ts.URL, http.MethodGet, "/api/admin/users", adminClient, ""); r.status != http.StatusOK {
		t.Fatalf("admin list users: %d (want 200)", r.status)
	}

	getCfg := doJSON(t, ts.URL, http.MethodGet, "/api/admin/config/site", adminClient, "")
	cfgVersion, _ := getCfg.body["configVersion"].(string)
	if getCfg.status != http.StatusOK || cfgVersion == "" {
		t.Fatalf("admin get site config: %d version %q", getCfg.status, cfgVersion)
	}
	putCfg := doJSON(t, ts.URL, http.MethodPut, "/api/admin/config/site", adminClient,
		`{"expectedVersion":"`+cfgVersion+`","maintenance":{"enabled":false,"message":""}}`)
	if putCfg.status != http.StatusOK {
		t.Fatalf("admin put site config: %d (want 200) body %v", putCfg.status, putCfg.body)
	}

	slug := fmt.Sprintf("help-%d", time.Now().UnixNano())
	createPage := doJSON(t, ts.URL, http.MethodPost, "/api/admin/pages", adminClient,
		fmt.Sprintf(`{"slug":%q,"title":"Help","published":true,"content":{"version":1,"root":[]}}`, slug))
	if createPage.status != http.StatusCreated {
		t.Fatalf("admin create page: %d (want 201) body %v", createPage.status, createPage.body)
	}
	pageID, _ := createPage.body["id"].(string)
	if pageID == "" {
		t.Fatalf("admin create page returned no id: %v", createPage.body)
	}
	pageUpdatedAt, _ := createPage.body["updated_at"].(string)
	if pageUpdatedAt == "" {
		t.Fatalf("admin create page returned no updated_at: %v", createPage.body)
	}
	if summary, ok := createPage.body["summary"].(string); !ok || summary != "" {
		t.Fatalf("admin create page omitted empty summary: %v", createPage.body)
	}
	duplicatePage := doJSON(t, ts.URL, http.MethodPost, "/api/admin/pages", adminClient,
		fmt.Sprintf(`{"slug":%q,"title":"Duplicate","content":{"version":1,"root":[]}}`, slug))
	if duplicatePage.status != http.StatusConflict {
		t.Fatalf("duplicate page: %d (want 409) body %v", duplicatePage.status, duplicatePage.body)
	}
	if r := doJSON(t, ts.URL, http.MethodGet, "/api/admin/pages", adminClient, ""); r.status != http.StatusOK {
		t.Fatalf("admin list pages: %d (want 200)", r.status)
	}
	if r := doJSON(t, ts.URL, http.MethodGet, "/api/admin/pages/"+pageID, adminClient, ""); r.status != http.StatusOK {
		t.Fatalf("admin get page: %d (want 200)", r.status)
	}
	unsafePartial := doJSON(t, ts.URL, http.MethodPut, "/api/admin/pages/"+pageID, adminClient,
		fmt.Sprintf(`{"slug":%q,"title":"Unsafe partial update","summary":"","expected_updated_at":%q}`, slug, pageUpdatedAt))
	if unsafePartial.status != http.StatusBadRequest {
		t.Fatalf("partial page update: %d (want 400) body %v", unsafePartial.status, unsafePartial.body)
	}
	updatePage := doJSON(t, ts.URL, http.MethodPut, "/api/admin/pages/"+pageID, adminClient,
		fmt.Sprintf(`{"slug":%q,"title":"Updated help","summary":"Reference","content":{"version":1,"root":[{"id":"text-1","pluginId":"text","data":{"text":"Hello"}}]},"expected_updated_at":%q}`, slug, pageUpdatedAt))
	if updatePage.status != http.StatusOK {
		t.Fatalf("admin update page: %d (want 200) body %v", updatePage.status, updatePage.body)
	}
	updatedAt, _ := updatePage.body["updated_at"].(string)
	if updatedAt == "" || updatedAt == pageUpdatedAt {
		t.Fatalf("admin update page returned no newer updated_at: %v", updatePage.body)
	}
	staleUpdate := doJSON(t, ts.URL, http.MethodPut, "/api/admin/pages/"+pageID, adminClient,
		fmt.Sprintf(`{"slug":%q,"title":"Stale help","summary":"Reference","content":{"version":1,"root":[]},"expected_updated_at":%q}`, slug, pageUpdatedAt))
	if staleUpdate.status != http.StatusConflict {
		t.Fatalf("stale page update: %d (want 409) body %v", staleUpdate.status, staleUpdate.body)
	}

	if r := doJSON(t, ts.URL, http.MethodGet, "/api/pages/"+slug, nil, ""); r.status != http.StatusNotFound {
		t.Fatalf("public unpublished page: %d (want 404)", r.status)
	}
	stalePublish := doJSON(t, ts.URL, http.MethodPost, "/api/admin/pages/"+pageID+"/publish", adminClient,
		fmt.Sprintf(`{"expected_updated_at":%q}`, pageUpdatedAt))
	if stalePublish.status != http.StatusConflict {
		t.Fatalf("stale publish: %d (want 409) body %v", stalePublish.status, stalePublish.body)
	}
	publishPage := doJSON(t, ts.URL, http.MethodPost, "/api/admin/pages/"+pageID+"/publish", adminClient,
		fmt.Sprintf(`{"expected_updated_at":%q}`, updatedAt))
	if publishPage.status != http.StatusOK {
		t.Fatalf("admin publish page: %d (want 200) body %v", publishPage.status, publishPage.body)
	}
	publishedAt, _ := publishPage.body["updated_at"].(string)
	updateLivePage := doJSON(t, ts.URL, http.MethodPut, "/api/admin/pages/"+pageID, adminClient,
		fmt.Sprintf(`{"slug":%q,"title":"Updated live help","summary":"Reference","content":{"version":1,"root":[{"id":"text-1","pluginId":"text","data":{"text":"Updated"}}]},"expected_updated_at":%q}`, slug, publishedAt))
	if updateLivePage.status != http.StatusConflict {
		t.Fatalf("live page update: %d (want 409) body %v", updateLivePage.status, updateLivePage.body)
	}
	if r := doJSON(t, ts.URL, http.MethodGet, "/api/pages/"+slug, nil, ""); r.status != http.StatusOK {
		t.Fatalf("public published page: %d (want 200)", r.status)
	}
	unpublishPage := doJSON(t, ts.URL, http.MethodPost, "/api/admin/pages/"+pageID+"/unpublish", adminClient,
		fmt.Sprintf(`{"expected_updated_at":%q}`, publishedAt))
	if unpublishPage.status != http.StatusOK {
		t.Fatalf("admin unpublish page: %d (want 200) body %v", unpublishPage.status, unpublishPage.body)
	}
	unpublishedAt, _ := unpublishPage.body["updated_at"].(string)
	updateAfterUnpublish := doJSON(t, ts.URL, http.MethodPut, "/api/admin/pages/"+pageID, adminClient,
		fmt.Sprintf(`{"slug":%q,"title":"Updated after unpublish","summary":"Reference","content":{"version":1,"root":[]},"expected_updated_at":%q}`, slug, unpublishedAt))
	if updateAfterUnpublish.status != http.StatusOK || updateAfterUnpublish.body["published"] != false {
		t.Fatalf("update after unpublish: status %d body %v", updateAfterUnpublish.status, updateAfterUnpublish.body)
	}
	latestUpdatedAt, _ := updateAfterUnpublish.body["updated_at"].(string)
	if latestUpdatedAt == "" {
		t.Fatalf("update after unpublish returned no updated_at: %v", updateAfterUnpublish.body)
	}
	if r := doJSON(t, ts.URL, http.MethodGet, "/api/pages/"+slug, nil, ""); r.status != http.StatusNotFound {
		t.Fatalf("public unpublished page after action: %d (want 404)", r.status)
	}
	invalidPage := doJSON(t, ts.URL, http.MethodPost, "/api/admin/pages", adminClient,
		fmt.Sprintf(`{"slug":%q,"title":"Invalid","content":{"version":1,"root":[{"id":"broken"}]}}`, slug+"-invalid"))
	if invalidPage.status != http.StatusBadRequest {
		t.Fatalf("invalid page content: %d (want 400) body %v", invalidPage.status, invalidPage.body)
	}
	staleDelete := doJSON(t, ts.URL, http.MethodDelete, "/api/admin/pages/"+pageID, adminClient,
		fmt.Sprintf(`{"expected_updated_at":%q}`, unpublishedAt))
	if staleDelete.status != http.StatusConflict {
		t.Fatalf("stale page delete: %d (want 409) body %v", staleDelete.status, staleDelete.body)
	}
	if r := doJSON(t, ts.URL, http.MethodDelete, "/api/admin/pages/"+pageID, adminClient,
		fmt.Sprintf(`{"expected_updated_at":%q}`, latestUpdatedAt)); r.status != http.StatusNoContent {
		t.Fatalf("admin delete page: %d (want 204) body %v", r.status, r.body)
	}
	if r := doJSON(t, ts.URL, http.MethodDelete, "/api/admin/pages/"+pageID, adminClient,
		fmt.Sprintf(`{"expected_updated_at":%q}`, latestUpdatedAt)); r.status != http.StatusNotFound {
		t.Fatalf("admin delete missing page: %d (want 404) body %v", r.status, r.body)
	}
	if r := doJSON(t, ts.URL, http.MethodPost, "/api/admin/pages/"+pageID+"/publish", adminClient,
		fmt.Sprintf(`{"expected_updated_at":%q}`, latestUpdatedAt)); r.status != http.StatusNotFound {
		t.Fatalf("admin publish missing page: %d (want 404) body %v", r.status, r.body)
	}

	supportClient, supportID := newSignedInClientAt(t, ts.URL, supportEmail, "Support User", "192.0.2.13")
	setProfileRole(t, svc, supportID, "support")

	if r := doJSONList(t, ts.URL, http.MethodGet, "/api/admin/users", supportClient, ""); r.status != http.StatusOK {
		t.Fatalf("support list users: %d (want 200)", r.status)
	}
	if r := doJSON(t, ts.URL, http.MethodPut, "/api/admin/config/site", supportClient,
		`{"featureFlags":{"jobtrace":true}}`); r.status != http.StatusForbidden {
		t.Fatalf("support put site config: %d (want 403)", r.status)
	}

	editorClient, editorID := newSignedInClientAt(t, ts.URL, editorEmail, "Content Editor", "192.0.2.14")
	setProfileRole(t, svc, editorID, "editor")

	if r := doJSONList(t, ts.URL, http.MethodGet, "/api/admin/users", editorClient, ""); r.status != http.StatusForbidden {
		t.Fatalf("editor list users: %d (want 403)", r.status)
	}
	editorSlug := fmt.Sprintf("editor-page-%d", time.Now().UnixNano())
	editorPage := doJSON(t, ts.URL, http.MethodPost, "/api/admin/pages", editorClient,
		fmt.Sprintf(`{"slug":%q,"title":"Editor page","content":{"version":1,"root":[]}}`, editorSlug))
	if editorPage.status != http.StatusCreated {
		t.Fatalf("editor create page: %d (want 201) body %v", editorPage.status, editorPage.body)
	}
	editorPageID, _ := editorPage.body["id"].(string)
	if editorPageID == "" {
		t.Fatalf("editor create page returned no id: %v", editorPage.body)
	}
	editorPageUpdatedAt, _ := editorPage.body["updated_at"].(string)
	if r := doJSON(t, ts.URL, http.MethodDelete, "/api/admin/pages/"+editorPageID, editorClient, ""); r.status != http.StatusForbidden {
		t.Fatalf("editor delete page: %d (want 403) body %v", r.status, r.body)
	}
	if r := doJSON(t, ts.URL, http.MethodDelete, "/api/admin/pages/"+editorPageID, adminClient,
		fmt.Sprintf(`{"expected_updated_at":%q}`, editorPageUpdatedAt)); r.status != http.StatusNoContent {
		t.Fatalf("admin cleanup editor page: %d (want 204) body %v", r.status, r.body)
	}
}

func assertPageAuditFailureRollsBackMutation(t *testing.T, svc *Service) {
	t.Helper()
	slug := fmt.Sprintf("audit-rollback-%d", time.Now().UnixNano())
	mux := http.NewServeMux()
	adminapi.NewHandler(svc.Database(), nil, nil, nil, missingAuditActorAuth{}).Register(mux)
	recorder := httptest.NewRecorder()
	request := httptest.NewRequest(http.MethodPost, "/api/admin/pages", strings.NewReader(
		fmt.Sprintf(`{"slug":%q,"title":"Audit rollback","content":{"version":1,"root":[]}}`, slug),
	))
	mux.ServeHTTP(recorder, request)
	if recorder.Code != http.StatusInternalServerError {
		t.Fatalf("page mutation with failed audit: %d (want 500) body %s", recorder.Code, recorder.Body.String())
	}
	var count int
	if err := svc.Database().Pool().QueryRow(context.Background(),
		`select count(*) from platform.pages where slug = $1`, slug).Scan(&count); err != nil {
		t.Fatalf("query rolled-back page: %v", err)
	}
	if count != 0 {
		t.Fatalf("page mutation committed without its audit row: count = %d", count)
	}
}

func setProfileRole(t *testing.T, svc *Service, profileID, role string) {
	t.Helper()
	if svc == nil || svc.Database() == nil {
		t.Fatal("setProfileRole: service database unavailable")
	}
	if role == "" {
		if _, err := svc.Database().Pool().Exec(context.Background(),
			`delete from identity.user_roles where user_id = $1::uuid`, profileID); err != nil {
			t.Fatalf("setProfileRole: %v", err)
		}
	} else if _, err := svc.Database().Pool().Exec(context.Background(),
		`insert into identity.user_roles (user_id, role) values ($1::uuid, $2)
		 on conflict (user_id) do update set role = excluded.role`,
		profileID, role); err != nil {
		t.Fatalf("setProfileRole: %v", err)
	}
	svc.auth.InvalidateAuthCache(profileID)
}

// setProfileAdmin grants the unrestricted owner role to integration fixtures
// that exercise admin-gated endpoints across multiple modules.
func setProfileAdmin(t *testing.T, svc *Service, profileID string) {
	t.Helper()
	if svc == nil || svc.Database() == nil {
		t.Fatal("setProfileAdmin: service database unavailable")
	}
	_, err := svc.Database().Pool().Exec(context.Background(),
		`insert into identity.user_roles (user_id, role) values ($1::uuid, 'owner')
		 on conflict (user_id) do update set role = 'owner'`, profileID)
	if err != nil {
		t.Fatalf("setProfileAdmin: %v", err)
	}
}
