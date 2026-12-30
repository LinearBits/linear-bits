//go:build integration

package admin

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// The version is a content hash: equal documents must agree whatever key order
// they arrive in, and a missing row must hash like the defaults the GET serves.
func TestSiteConfigVersionIsContentAddressed(t *testing.T) {
	var a, b map[string]any
	if err := json.Unmarshal([]byte(`{"hubDefaultTab":"learn","maintenance":{"enabled":true,"message":"x"}}`), &a); err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal([]byte(`{"maintenance":{"message":"x","enabled":true},"hubDefaultTab":"learn"}`), &b); err != nil {
		t.Fatal(err)
	}
	if siteConfigVersion(a) == "" || siteConfigVersion(a) != siteConfigVersion(b) {
		t.Fatalf("reordered documents hashed differently: %q vs %q", siteConfigVersion(a), siteConfigVersion(b))
	}
	b["maintenance"].(map[string]any)["enabled"] = false
	if siteConfigVersion(a) == siteConfigVersion(b) {
		t.Fatal("a changed document kept its version")
	}
	if siteConfigVersion(nil) != siteConfigVersion(defaultSiteConfig()) {
		t.Fatal("a missing document must hash like the defaults")
	}
}

func TestSplitSiteConfigSaveStripsTheTokens(t *testing.T) {
	patch, expected, err := splitSiteConfigSave(json.RawMessage(
		`{"expectedVersion":" abc ","configVersion":"old","maintenance":{"enabled":true}}`))
	if err != nil {
		t.Fatal(err)
	}
	if expected != "abc" {
		t.Errorf("expected=%q, want abc", expected)
	}
	var fields map[string]any
	if err := json.Unmarshal(patch, &fields); err != nil {
		t.Fatal(err)
	}
	if _, ok := fields["expectedVersion"]; ok {
		t.Error("expectedVersion leaked into the patch")
	}
	if _, ok := fields["configVersion"]; ok {
		t.Error("configVersion leaked into the patch")
	}
	if err := validateSiteConfigPatch(fields); err != nil {
		t.Errorf("stripped patch rejected: %v", err)
	}

	if _, _, err := splitSiteConfigSave(json.RawMessage(`{"expectedVersion":7}`)); !errors.As(err, new(siteConfigInputError)) {
		t.Errorf("non-string expectedVersion: err=%v, want an input error", err)
	}
	// Not an object: passed through for mergeSiteConfig's own rejection.
	if patch, expected, err := splitSiteConfigSave(json.RawMessage(`[]`)); err != nil || expected != "" || string(patch) != `[]` {
		t.Errorf("array body: patch=%s expected=%q err=%v", patch, expected, err)
	}
}

type siteConfigIntegrationAuth struct{}

func (siteConfigIntegrationAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return &identitykit.Profile{ID: "74000000-0000-4000-8000-000000000305", Email: identitykit.PlatformAdminEmail,
		IsAdmin: true, AdminRole: "owner", AccountStatus: "active"}, 0, ""
}
func (siteConfigIntegrationAuth) StartImpersonation(context.Context, string) error { return nil }

// Two editors load the same version; the first save wins and the second gets
// a 409 carrying the live document instead of silently overwriting it.
func TestSiteConfigSaveRejectsAStaleVersion(t *testing.T) {
	databaseURL := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if databaseURL == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	const actorID = "74000000-0000-4000-8000-000000000305"
	ownerEmail := identitykit.ConfiguredPlatformAdminEmail()
	if ownerEmail == "" {
		ownerEmail = identitykit.PlatformAdminEmail
	}
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous, email_verified_at, account_status)
values ($1, $2, 'Config Owner', false, now(), 'active')
on conflict (id) do nothing`, actorID, ownerEmail); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into identity.user_roles (user_id, role) values ($1, 'owner')
on conflict (user_id) do nothing`, actorID); err != nil {
		t.Fatal(err)
	}
	var original []byte
	hadRow := pool.QueryRow(ctx, `select value from identity.site_config where key='siteLayout'`).Scan(&original) == nil
	t.Cleanup(func() {
		if hadRow {
			_, _ = pool.Exec(context.Background(), `update identity.site_config set value=$1::jsonb where key='siteLayout'`, original)
		} else {
			_, _ = pool.Exec(context.Background(), `delete from identity.site_config where key='siteLayout'`)
		}
		_, _ = pool.Exec(context.Background(), `delete from platform.audit_logs where actor_profile_id=$1`, actorID)
		_, _ = pool.Exec(context.Background(), `delete from identity.user_roles where user_id=$1`, actorID)
		_, _ = pool.Exec(context.Background(), `delete from identity.users where id=$1`, actorID)
	})

	mux := http.NewServeMux()
	NewHandler(database.NewDB(pool), nil, nil, nil, siteConfigIntegrationAuth{}, TestOwnership(database.NewDB(pool))).Register(mux)
	do := func(method, body string) (int, map[string]any) {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(method, "/api/admin/config/site", strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		mux.ServeHTTP(rec, req)
		var out map[string]any
		_ = json.Unmarshal(rec.Body.Bytes(), &out)
		return rec.Code, out
	}

	code, loaded := do(http.MethodGet, "")
	if code != http.StatusOK {
		t.Fatalf("GET status=%d", code)
	}
	version, _ := loaded["configVersion"].(string)
	if version == "" {
		t.Fatal("GET carried no configVersion")
	}
	code, saved := do(http.MethodPut, `{"expectedVersion":"`+version+`","maintenance":{"enabled":false,"message":"first `+version+`"}}`)
	if code != http.StatusOK {
		t.Fatalf("first save status=%d body=%v", code, saved)
	}
	if next, _ := saved["configVersion"].(string); next == "" || next == version {
		t.Fatalf("save returned configVersion=%q, want a new version", next)
	}
	code, conflict := do(http.MethodPut, `{"expectedVersion":"`+version+`","maintenance":{"enabled":true,"message":"second"}}`)
	if code != http.StatusConflict {
		t.Fatalf("stale save status=%d, want 409", code)
	}
	current, _ := conflict["current"].(map[string]any)
	maintenance, _ := current["maintenance"].(map[string]any)
	if maintenance["message"] != "first "+version || current["configVersion"] != saved["configVersion"] {
		t.Fatalf("409 did not carry the live document: %v", conflict)
	}
	// A save without a token would overwrite a concurrent one blind.
	if code, _ := do(http.MethodPut, `{"maintenance":{"enabled":false,"message":"legacy"}}`); code != http.StatusBadRequest {
		t.Fatalf("unversioned save status=%d, want 400", code)
	}
}

// A compressing edge turns the strong site/page tag into W/"…", and the browser
// revalidates with that form; an exact string compare never answered 304 there.
func TestIfNoneMatchUsesWeakComparison(t *testing.T) {
	const etag = `"site-abc"`
	for header, want := range map[string]bool{
		``:                      false,
		`"site-abc"`:            true,
		`W/"site-abc"`:          true,
		`"other", W/"site-abc"`: true,
		`*`:                     true,
		`"site-abcd"`:           false,
		`W/"other"`:             false,
	} {
		if got := ifNoneMatch(header, etag); got != want {
			t.Fatalf("ifNoneMatch(%q) = %v, want %v", header, got, want)
		}
	}
}
