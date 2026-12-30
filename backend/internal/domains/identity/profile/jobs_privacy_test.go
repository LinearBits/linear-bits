package profile

import (
	"encoding/json"
	"errors"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

func TestLegacyJobsPrivacyConfiguration(t *testing.T) {
	t.Setenv("LEGACY_JOBS_PRIVACY_DATABASE_URL", "")
	t.Setenv("JOBS_API_BASE_URL", "")
	t.Setenv("JOBS_SERVICE_TOKEN", "")
	if archive, err := OpenLegacyJobsPrivacy(t.Context(), "learn"); err != nil || archive != nil {
		t.Fatalf("standalone without an archive: archive=%v err=%v", archive, err)
	}
	t.Setenv("JOBS_API_BASE_URL", "https://jobs.example.test")
	if _, err := OpenLegacyJobsPrivacy(t.Context(), "learn"); err == nil {
		t.Fatal("missing replacement archive accepted with existing legacy configuration")
	}
	t.Setenv("JOBS_SERVICE_TOKEN", "fixture")
	if _, err := OpenLegacyJobsPrivacy(t.Context(), "learn"); err == nil {
		t.Fatal("legacy HTTP settings bypassed the direct archive requirement")
	}
	t.Setenv("JOBS_API_BASE_URL", "")
	if _, err := OpenLegacyJobsPrivacy(t.Context(), "learn"); err == nil {
		t.Fatal("orphan legacy service token ignored")
	}
	t.Setenv("LEGACY_JOBS_PRIVACY_DATABASE_URL", "postgresql://fixture@example.test/learn")
	if _, err := OpenLegacyJobsPrivacy(t.Context(), "learn"); err == nil || !strings.Contains(err.Error(), "distinct") {
		t.Fatalf("primary database accepted as archive: %v", err)
	}
	// The archive's tables are linear-job's to name: a binary without Jobs
	// refuses the archive rather than skipping it.
	t.Setenv("LEGACY_JOBS_PRIVACY_DATABASE_URL", "postgresql://fixture@example.test/old")
	restore := jobcontract.SwapPrivacyPlanForTest(nil)
	_, err := OpenLegacyJobsPrivacy(t.Context(), "learn")
	restore()
	if err == nil || !strings.Contains(err.Error(), "jobs_embedded") {
		t.Fatalf("archive accepted without the Jobs plan: %v", err)
	}
	t.Setenv("LEGACY_JOBS_PRIVACY_DATABASE_URL", "postgresql://fixture:do-not-log-this@invalid:bad/old")
	if _, err := OpenLegacyJobsPrivacy(t.Context(), "learn"); err == nil || strings.Contains(err.Error(), "do-not-log-this") {
		t.Fatalf("invalid DSN was accepted or disclosed: %v", err)
	}
}

func TestLegacyJobsPrivacyAcrossDatabases(t *testing.T) {
	requireJobsPlan(t)
	ctx := t.Context()
	archive := openLegacyJobsTestDatabase(t, "TEST_LEGACY_JOBS_PRIVACY_DATABASE_URL", "legacy_jobs_privacy_fixture")
	primary := openLegacyJobsTestDatabase(t, "TEST_PRIMARY_JOBS_PRIVACY_DATABASE_URL", "primary_jobs_privacy_fixture")

	const matchedID = "9fee00f0-ec6c-4a8e-a365-731b09317b00"
	const otherID = "9fee00f0-ec6c-4a8e-a365-731b09317b01"
	const unmatchedID = "9fee00f0-ec6c-4a8e-a365-731b09317b02"

	for _, pool := range []*pgxpool.Pool{archive, primary} {
		execLegacyJobsTest(t, pool, jobsPrivacyProfilesDDL)
		execLegacyJobsTest(t, pool, `insert into profiles (id,email,display_name) values
			($1,'ada@example.test','Ada'),($2,'other@example.test','Other')`, matchedID, otherID)
	}
	execLegacyJobsTest(t, archive, jobsPrivacyArchiveDDL)
	for _, table := range []string{
		"jobtrace_answers", "jobtrace_apply_preferences", "jobtrace_apply_credits",
		"jobtrace_email_messages", "jobtrace_email_threads", "jobtrace_notifications",
		"jobtrace_review_decisions", "jobtrace_contact_touches", "jobtrace_autopilot_runs",
		"jobtrace_email_apply_operations", "jobtrace_email_forward_outbox", "jobtrace_extension_tokens",
		"jobtrace_interview_events", "interview_prep_plans", "notification_email_outbox",
		"notification_preferences",
	} {
		execLegacyJobsTest(t, archive, "create table linear_job."+table+" (profile_id uuid references profiles(id))")
	}
	for _, table := range []string{"resume_variants", "jobtrace_imports"} {
		execLegacyJobsTest(t, archive, "create table linear_job."+table+" (owner_profile_id uuid references profiles(id))")
	}
	execLegacyJobsTest(t, archive, `insert into public.profile_ai_integrations values ($1), ($2)`, matchedID, otherID)
	execLegacyJobsTest(t, archive, `insert into linear_job.resumes (owner_profile_id, title, raw_text)
		values ($1, 'Ada Resume', 'Ada fixture only'), ($2, 'Other Resume', 'Other fixture only')`, matchedID, otherID)
	execLegacyJobsTest(t, archive, `insert into linear_job.jobtrace_applicant_profile (profile_id, full_name, email)
		values ($1, 'Ada', 'ada@example.test'), ($2, 'Other', 'other@example.test')`, matchedID, otherID)

	execLegacyJobsTest(t, archive, `create role legacy_privacy_fixture_runtime login;
        grant usage on schema public, linear_job to legacy_privacy_fixture_runtime;
        grant select, update on public.profiles to legacy_privacy_fixture_runtime;
        grant select, delete on public.profile_ai_integrations to legacy_privacy_fixture_runtime;
        grant select, update, delete on all tables in schema linear_job to legacy_privacy_fixture_runtime;`)
	dsn, err := url.Parse(os.Getenv("TEST_LEGACY_JOBS_PRIVACY_DATABASE_URL"))
	if err != nil {
		t.Fatal(err)
	}
	dsn.User = url.User("legacy_privacy_fixture_runtime")
	t.Setenv("LEGACY_JOBS_PRIVACY_DATABASE_URL", dsn.String())
	t.Setenv("JOBS_API_BASE_URL", "https://old.example.test")
	t.Setenv("JOBS_SERVICE_TOKEN", "fixture")
	privacy, err := OpenLegacyJobsPrivacy(ctx, primary.Config().ConnConfig.Database)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(privacy.Close)
	if privacy.pool.Config().MaxConns != 2 || privacy.pool.Config().MinIdleConns != 0 {
		t.Fatalf("archive connection pool has unexpected limits")
	}

	got, err := privacy.exportAccount(ctx, unmatchedID, JobsLinkEmail("ada@example.test", false))
	if err != nil || got != nil {
		t.Fatalf("unverified email disclosed archived data: got=%v err=%v", got, err)
	}
	repo := &Repository{legacyJobsPrivacy: privacy}
	out := map[string]any{}
	if err := repo.mergeLegacyJobsExport(ctx, out, unmatchedID, JobsLinkEmail("ADA@example.test", true)); err != nil {
		t.Fatal(err)
	}
	var payload struct {
		Jobs struct {
			Account struct {
				Email string `json:"email"`
			} `json:"account"`
			Resumes []struct {
				Title string `json:"title"`
			} `json:"resumes"`
		} `json:"jobs"`
	}
	encoded, err := json.Marshal(out)
	if err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal(encoded, &payload); err != nil || payload.Jobs.Account.Email != "ada@example.test" ||
		len(payload.Jobs.Resumes) != 1 || payload.Jobs.Resumes[0].Title != "Ada Resume" {
		t.Fatalf("archive export did not preserve its shape and owner: %s err=%v", encoded, err)
	}
	got, err = privacy.exportAccount(ctx, matchedID, JobsLinkEmail("other@example.test", true))
	if err != nil || got == nil || got["account"].(map[string]any)["email"] != "ada@example.test" {
		t.Fatalf("existing profile ID did not take precedence: got=%v err=%v", got, err)
	}
	if err := repo.EraseJobsAccount(ctx, unmatchedID, JobsLinkEmail("ada@example.test", false)); err != nil {
		t.Fatal(err)
	}
	assertLegacyJobsCounts(t, archive, matchedID, 1, 1, 0)

	// With a missing late table the earlier deletions must roll back with the scrub.
	execLegacyJobsTest(t, archive, "alter table linear_job.jobtrace_extension_tokens rename to suspended_extension_tokens")
	if err := repo.EraseJobsAccount(ctx, matchedID, ""); err == nil {
		t.Fatal("partial archive erasure committed")
	}
	assertLegacyJobsCounts(t, archive, matchedID, 1, 1, 0)
	execLegacyJobsTest(t, archive, "alter table linear_job.suspended_extension_tokens rename to jobtrace_extension_tokens")

	if err := repo.EraseJobsAccount(ctx, unmatchedID, JobsLinkEmail("ADA@example.test", true)); err != nil {
		t.Fatal(err)
	}
	assertLegacyJobsCounts(t, archive, matchedID, 0, 0, 1)
	assertLegacyJobsCounts(t, archive, otherID, 1, 1, 0)
	if err := repo.EraseJobsAccount(ctx, matchedID, ""); err != nil {
		t.Fatal(err)
	}
	assertLegacyJobsCounts(t, archive, matchedID, 0, 0, 1)

	var email, name string
	var epoch int
	if err := primary.QueryRow(ctx, `select email, display_name, session_epoch from profiles where id=$1`, matchedID).Scan(&email, &name, &epoch); err != nil || email != "ada@example.test" || name != "Ada" || epoch != 0 {
		t.Fatalf("primary profile changed during archive erasure: email=%q name=%q epoch=%d err=%v", email, name, epoch, err)
	}

	privacy.Close()
	if err := repo.mergeLegacyJobsExport(ctx, map[string]any{}, matchedID, ""); !errors.Is(err, errJobsExportUnavailable) {
		t.Fatalf("configured but unavailable archive silently omitted: %v", err)
	}
	if err := repo.EraseJobsAccount(ctx, matchedID, ""); err == nil {
		t.Fatal("configured but unavailable archive was skipped during erasure")
	}
}

func openLegacyJobsTestDatabase(t *testing.T, env, name string) *pgxpool.Pool {
	t.Helper()
	dsn := os.Getenv(env)
	if dsn == "" {
		t.Skip(env + " not set")
	}
	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil || !filepath.IsAbs(cfg.ConnConfig.Host) || cfg.ConnConfig.Database != name {
		t.Fatalf("%s must target the disposable %s database over a local Unix socket", env, name)
	}
	pool, err := pgxpool.NewWithConfig(t.Context(), cfg)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	return pool
}

func execLegacyJobsTest(t *testing.T, pool *pgxpool.Pool, statement string, args ...any) {
	t.Helper()
	if _, err := pool.Exec(t.Context(), statement, args...); err != nil {
		t.Fatal(err)
	}
}

func assertLegacyJobsCounts(t *testing.T, pool *pgxpool.Pool, id string, wantFiles, wantIntegrations, wantEpoch int) {
	t.Helper()
	var files, integrations, epoch int
	var email, applicant string
	err := pool.QueryRow(t.Context(), `select
		(select count(*) from linear_job.resumes where owner_profile_id = $1),
		(select count(*) from public.profile_ai_integrations where profile_id = $1),
		session_epoch, coalesce(email, ''),
		(select coalesce(full_name, '') from linear_job.jobtrace_applicant_profile where profile_id=$1)
		from profiles where id = $1`, id).Scan(&files, &integrations, &epoch, &email, &applicant)
	if err != nil || files != wantFiles || integrations != wantIntegrations || epoch != wantEpoch ||
		(wantEpoch > 0 && (email != "" || applicant != "")) {
		t.Fatalf("archive files=%d integrations=%d epoch=%d email=%q applicant=%q err=%v", files, integrations, epoch, email, applicant, err)
	}
}

const jobsPrivacyProfilesDDL = `
create table public.profiles (
	id uuid primary key, email text, display_name text not null, created_at timestamptz not null default now(),
	password_hash text, avatar_seed text, personal_room_code text, openai_api_key_enc bytea,
	session_token text, is_anonymous boolean not null default false, is_admin boolean not null default false,
	admin_role text, plan_id text, subscription_status text, current_period_end timestamptz,
	session_epoch integer not null default 0, updated_at timestamptz
);`

const jobsPrivacyArchiveDDL = `
create schema linear_job;
create table public.profile_ai_integrations (profile_id uuid references profiles(id));
create table linear_job.resumes (owner_profile_id uuid references profiles(id), title text,
	original_filename text, content_type text, raw_text text, created_at timestamptz, updated_at timestamptz);
create table linear_job.jobtrace_applicant_profile (profile_id uuid references profiles(id), full_name text,
	email text, phone text, location text, address text, linkedin_url text, github_url text, portfolio_url text,
	work_authorized boolean, needs_sponsorship boolean, willing_to_relocate boolean, salary_expectation text,
	gender text, veteran_status text, disability_status text, updated_at timestamptz);
create table linear_job.jobtrace_applications (profile_id uuid references profiles(id), job_title text, job_company text,
	status text, notes text, apply_method text, applied_at timestamptz, created_at timestamptz, updated_at timestamptz);
create table linear_job.jobtrace_cover_letters (profile_id uuid references profiles(id), title text, job_title text,
	job_company text, body text, tone text, created_at timestamptz, updated_at timestamptz);
create table linear_job.jobtrace_saved_searches (profile_id uuid references profiles(id), query jsonb,
	created_at timestamptz, updated_at timestamptz);
create table linear_job.jobtrace_contacts (profile_id uuid references profiles(id), name text,
	email text, company text, created_at timestamptz, updated_at timestamptz);`
