package profile

import (
	"context"
	"os"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

const aiPromoteProfileID = "30000000-0000-4000-8000-000000000366"

func integrationPool(t *testing.T) (context.Context, *pgxpool.Pool) {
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
	return ctx, pool
}

// Deleting the active coach key left the other stored keys all inactive, so
// the coach silently ran without one. The most recently saved key takes over.
func TestDeletingTheActiveAIProviderPromotesTheNewestRemaining(t *testing.T) {
	ctx, pool := integrationPool(t)
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from billing.refunds where stripe_refund_id = 're_export_366'`)
		_, _ = pool.Exec(ctx, `delete from billing.grants where profile_id = $1`, aiPromoteProfileID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id = $1`, aiPromoteProfileID)
	}
	cleanup()
	t.Cleanup(cleanup)
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous)
values ($1, 'ai-promote@example.test', 'AI Promote', false)`, aiPromoteProfileID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into identity.profile_ai_integrations (profile_id, provider, api_key_enc, model, active, updated_at)
values ($1, 'openai', '\x00', 'gpt-4o-mini', true, now()),
       ($1, 'anthropic', '\x00', 'claude', false, now() - interval '1 hour'),
       ($1, 'gemini', '\x00', 'gemini', false, now() - interval '2 hours')`, aiPromoteProfileID); err != nil {
		t.Fatal(err)
	}
	repo := newOwnedRepository(t, pool)
	active := func() []string {
		rows, err := pool.Query(ctx, `select provider from identity.profile_ai_integrations where profile_id = $1 and active`, aiPromoteProfileID)
		if err != nil {
			t.Fatal(err)
		}
		defer rows.Close()
		var out []string
		for rows.Next() {
			var p string
			if err := rows.Scan(&p); err != nil {
				t.Fatal(err)
			}
			out = append(out, p)
		}
		return out
	}

	if err := repo.DeleteAIProviderForProfile(ctx, aiPromoteProfileID, "gemini"); err != nil {
		t.Fatal(err)
	}
	if got := active(); len(got) != 1 || got[0] != "openai" {
		t.Fatalf("after deleting an inactive key active=%v, want [openai]", got)
	}
	if err := repo.DeleteAIProviderForProfile(ctx, aiPromoteProfileID, "openai"); err != nil {
		t.Fatal(err)
	}
	if got := active(); len(got) != 1 || got[0] != "anthropic" {
		t.Fatalf("after deleting the active key active=%v, want [anthropic]", got)
	}
	if err := repo.DeleteAIProviderForProfile(ctx, aiPromoteProfileID, "anthropic"); err != nil {
		t.Fatal(err)
	}
	if got := active(); len(got) != 0 {
		t.Fatalf("with no key left active=%v", got)
	}
}

// The new export sections run against the real schema: linked sign-ins and
// the retained billing history.
func TestExportProfileDataCarriesSignInsAndBillingHistory(t *testing.T) {
	ctx, pool := integrationPool(t)
	t.Setenv("JOBS_SERVICE_TOKEN", "")
	t.Setenv("JOBS_API_BASE_URL", "")
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from billing.refunds where stripe_refund_id = 're_export_366'`)
		_, _ = pool.Exec(ctx, `delete from billing.grants where profile_id = $1`, aiPromoteProfileID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id = $1`, aiPromoteProfileID)
	}
	cleanup()
	t.Cleanup(cleanup)
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous)
values ($1, 'export-signin@example.test', 'Export Sign In', false)`, aiPromoteProfileID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into identity.auth_identities (profile_id, provider, provider_subject, phone_e164, phone_verified, claims)
values ($1, 'phone', '+15555550100', '+15555550100', true, '{"secret":"x"}'::jsonb)`, aiPromoteProfileID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into billing.grants (profile_id, source_kind, amount) values ($1, 'admin', 5)`, aiPromoteProfileID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into billing.refunds (profile_id, stripe_refund_id, amount_cents, note)
values ($1, 're_export_366', 1200, 'operator note')`, aiPromoteProfileID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(ctx, `delete from billing.refunds where stripe_refund_id = 're_export_366'`)
	})
	data, err := newOwnedRepository(t, pool).ExportProfileData(ctx, aiPromoteProfileID)
	if err != nil {
		t.Fatal(err)
	}
	identities, _ := data["sign_in_identities"].([]map[string]any)
	if len(identities) != 1 || identities[0]["phone_e164"] != "+15555550100" || identities[0]["claims"] != nil {
		t.Fatalf("sign_in_identities = %#v", data["sign_in_identities"])
	}
	grants, _ := data["billing_grants"].([]map[string]any)
	if len(grants) != 1 || grants[0]["source_kind"] != "admin" {
		t.Fatalf("billing_grants = %#v", data["billing_grants"])
	}
	// billing_purchases ran too (any query error fails the export); an empty
	// section is left out.
	refunds, _ := data["billing_refunds"].([]map[string]any)
	if len(refunds) != 1 || refunds[0]["amount_cents"] == nil || refunds[0]["stripe_refund_id"] != nil {
		t.Fatalf("billing_refunds = %#v", data["billing_refunds"])
	}
}

func TestExportProfileDataCarriesAIApplySettingsWithoutPasswords(t *testing.T) {
	requireJobsPlan(t)
	ctx, pool := integrationPool(t)
	t.Setenv("JOBS_SERVICE_TOKEN", "")
	t.Setenv("JOBS_API_BASE_URL", "")
	const profileID = "30000000-0000-4000-8000-000000000367"
	cleanup := func() { _, _ = pool.Exec(ctx, `delete from identity.users where id = $1`, profileID) }
	cleanup()
	t.Cleanup(cleanup)
	if _, err := pool.Exec(ctx, `insert into identity.users (id, email, display_name, is_anonymous)
		values ($1, 'export-ai-apply@example.test', 'Export AI Apply', false)`, profileID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into jobs.jobtrace_ai_apply_settings
		(profile_id, enabled, mode, accept_required_consents, site_password_enc)
		values ($1, true, 'auto', true, $2)`, profileID, []byte("private password")); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into jobs.jobtrace_site_accounts
		(profile_id, site_key, site_label, login_url, username, password_enc)
		values ($1, 'employer', 'Employer', 'https://example.test/apply', 'candidate@example.test', $2)`,
		profileID, []byte("private password")); err != nil {
		t.Fatal(err)
	}
	data, err := newOwnedRepository(t, pool).ExportProfileData(ctx, profileID)
	if err != nil {
		t.Fatal(err)
	}
	settings, _ := data["job_ai_apply_settings"].([]map[string]any)
	if len(settings) != 1 || settings[0]["mode"] != "auto" || settings[0]["site_password_enc"] != nil {
		t.Fatalf("AI Apply settings export = %#v", data["job_ai_apply_settings"])
	}
	accounts, _ := data["job_site_accounts"].([]map[string]any)
	if len(accounts) != 1 || accounts[0]["site_key"] != "employer" || accounts[0]["password_enc"] != nil {
		t.Fatalf("site account export = %#v", data["job_site_accounts"])
	}
}
