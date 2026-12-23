//go:build integration

package profile

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"sort"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/enterprise/feedback"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

const (
	closureRepositoryProfileID = "30000000-0000-4000-8000-000000000178"
	closureFeedbackID          = "30000000-0000-4000-8000-000000000179"
)

func TestAnonymizeProfileRemovesEveryLoginAndSecret(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	cleanup := func() {
		// product_feedback.profile_id is `on delete set null`, so dropping the
		// profile would leave this row (and its capture) behind for the next run.
		_, _ = pool.Exec(ctx, `delete from crm_ops.tickets where id = $1`, closureFeedbackID)
		_, _ = pool.Exec(ctx, `delete from public.profiles where id = $1`, closureRepositoryProfileID)
	}
	cleanup()
	t.Cleanup(cleanup)

	_, err = pool.Exec(ctx, `
insert into public.profiles
  (id, email, username, display_name, personal_room_code, password_hash, session_token,
   is_anonymous, is_admin, admin_role, account_status, settings)
values
  ($1, 'close-me@example.com', 'close_me_178', 'Close Me', 'CLS178', 'hash', 'legacy-token',
   false, false, null, 'active', '{"private":"value"}'::jsonb)`, closureRepositoryProfileID)
	if err != nil {
		t.Fatal(err)
	}
	_, err = pool.Exec(ctx, `
insert into public.auth_identities
  (profile_id, provider, provider_subject, email, email_verified, claims)
values ($1, 'google', 'closure-google-178', 'close-me@example.com', true, '{}'::jsonb)`, closureRepositoryProfileID)
	if err != nil {
		t.Fatal(err)
	}
	_, err = pool.Exec(ctx, `
insert into public.password_reset_tokens (profile_id, token_hash, expires_at)
values ($1, 'closure-reset-178', now() + interval '1 hour')`, closureRepositoryProfileID)
	if err != nil {
		t.Fatal(err)
	}
	// A feedback report with an attached screenshot and a contact address. The
	// report survives erasure; the picture of their screen and the address must
	// not (migration 197).
	_, err = pool.Exec(ctx, `
insert into crm_ops.tickets
  (id, ticket_origin, status, priority, reference, reporter_profile_id, kind, description, contact_email, allow_contact)
values
  ($1, 'product_feedback', 'new', 'normal', 'FB-CLS178', $2, 'bug', 'the run button does nothing',
   'close-me@example.com', true)`, closureFeedbackID, closureRepositoryProfileID)
	if err != nil {
		t.Fatal(err)
	}
	_, err = pool.Exec(ctx, `
insert into crm_ops.product_feedback_screenshots (feedback_id, mime, width, height, bytes, data)
values ($1, 'image/webp', 800, 600, 4, '\x52494646'::bytea)`, closureFeedbackID)
	if err != nil {
		t.Fatal(err)
	}

	repo := NewRepository(database.NewDB(pool), testPrivacyPlan(t),
		WithSupportTicketsExporter(func(ctx context.Context, q SupportExportQuerier, uid any) ([]map[string]any, error) {
			return feedback.ExportSupportTickets(ctx, q, uid)
		}),
	)
	found, err := repo.AnonymizeProfile(ctx, closureRepositoryProfileID)
	if err != nil || !found {
		t.Fatalf("anonymize found=%v err=%v", found, err)
	}
	var status string
	var anonymous, emailCleared, usernameCleared, passwordCleared, tokenCleared, settingsCleared bool
	var epoch int
	if err := pool.QueryRow(ctx, `
select account_status, is_anonymous, email is null, username is null, password_hash is null,
       session_token is null, settings = '{}'::jsonb, session_epoch
from public.profiles where id = $1`, closureRepositoryProfileID).Scan(
		&status, &anonymous, &emailCleared, &usernameCleared, &passwordCleared,
		&tokenCleared, &settingsCleared, &epoch,
	); err != nil {
		t.Fatal(err)
	}
	if status != "suspended" || !anonymous || !emailCleared || !usernameCleared ||
		!passwordCleared || !tokenCleared || !settingsCleared || epoch != 1 {
		t.Fatalf("closed profile = status %q anonymous=%v email=%v username=%v password=%v token=%v settings=%v epoch=%d",
			status, anonymous, emailCleared, usernameCleared, passwordCleared, tokenCleared, settingsCleared, epoch)
	}
	var identities, resetTokens int
	if err := pool.QueryRow(ctx, `select count(*) from public.auth_identities where profile_id = $1`, closureRepositoryProfileID).Scan(&identities); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `select count(*) from public.password_reset_tokens where profile_id = $1`, closureRepositoryProfileID).Scan(&resetTokens); err != nil {
		t.Fatal(err)
	}
	if identities != 0 || resetTokens != 0 {
		t.Fatalf("credentials remained: identities=%d resetTokens=%d", identities, resetTokens)
	}

	var reports, captures int
	var contactEmail string
	var allowContact, reporterCleared bool
	if err := pool.QueryRow(ctx, `
select count(*),
       coalesce(max(contact_email), ''),
       coalesce(bool_or(allow_contact), false),
       coalesce(bool_and(reporter_profile_id is null), false)
from crm_ops.tickets where id = $1`, closureFeedbackID).
		Scan(&reports, &contactEmail, &allowContact, &reporterCleared); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `
select count(*) from crm_ops.product_feedback_screenshots where feedback_id = $1`,
		closureFeedbackID).Scan(&captures); err != nil {
		t.Fatal(err)
	}
	// The report is deliberately kept: the bug is still real and the thread may
	// be mid-conversation. Everything identifying on it is not.
	if reports != 1 {
		t.Fatalf("the report itself should survive erasure, got %d rows", reports)
	}
	if captures != 0 || contactEmail != "" || allowContact || !reporterCleared {
		t.Fatalf("PII remained on the report: captures=%d contactEmail=%q allowContact=%v reporterCleared=%v",
			captures, contactEmail, allowContact, reporterCleared)
	}
}

const exportJobsProfileID = "5c000000-0000-4000-8000-000000000001"

// An export that leaves a whole section out looks exactly like an account that
// never did that thing, which is the one thing a portability export must not say.
// The learn and support sections already fail the request when they cannot be
// read; the Jobs section, which lives in another service, has to as well.
func TestExportProfileDataFailsWhenTheJobsArchiveIsUnavailable(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	// Registered first so it runs last: the fixture cleanup below needs the pool.
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from crm_ops.tickets where reference like 'FB-EXJ001-%'`)
		_, _ = pool.Exec(ctx, `delete from public.profiles where id = $1`, exportJobsProfileID)
	}
	cleanup()
	t.Cleanup(cleanup)
	if _, err := pool.Exec(ctx, `
insert into public.profiles (id, email, display_name, personal_room_code, is_anonymous, settings)
values ($1, 'export-jobs@example.test', 'Export Jobs', 'EXJ001', false,
        '{"theme":"dark"}'::jsonb)`, exportJobsProfileID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into crm_ops.tickets (ticket_origin, status, priority, reference, reporter_profile_id, kind, subject, description)
select 'product_feedback', 'new', 'normal', 'FB-EXJ001-' || n, $1, 'bug', 'Export request', 'Export every support request'
from generate_series(1, 201) n`, exportJobsProfileID); err != nil {
		t.Fatal(err)
	}
	repo := NewRepository(database.NewDB(pool), testPrivacyPlan(t),
		WithSupportTicketsExporter(func(ctx context.Context, q SupportExportQuerier, uid any) ([]map[string]any, error) {
			return feedback.ExportSupportTickets(ctx, q, uid)
		}),
	)

	archive, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	archive.Close()
	WithLegacyJobsPrivacy(&LegacyJobsPrivacy{pool: archive})(repo)

	data, err := repo.ExportProfileData(ctx, exportJobsProfileID)
	if err == nil {
		t.Fatalf("the export succeeded without its Jobs section: keys %v", exportKeys(data))
	}
	if !errors.Is(err, errJobsExportUnavailable) {
		t.Fatalf("export error = %v, want it to say the Jobs section is unavailable", err)
	}

	WithLegacyJobsPrivacy(nil)(repo)
	data, err = repo.ExportProfileData(ctx, exportJobsProfileID)
	if err != nil || data["account"] == nil {
		t.Fatalf("export without a Jobs service: %v, keys %v", err, exportKeys(data))
	}
	if _, ok := data["jobs"]; ok {
		t.Fatal("a jobs section appeared with no Jobs service configured")
	}
	settings, err := json.Marshal(data["settings"])
	if err != nil || string(settings) != `{"theme":"dark"}` {
		t.Fatalf("export settings = %s, err = %v", settings, err)
	}
	tickets, ok := data["support_requests"].([]map[string]any)
	if !ok || len(tickets) != 201 {
		t.Fatalf("exported %d support requests, want all 201", len(tickets))
	}
}

func exportKeys(data map[string]any) []string {
	keys := make([]string, 0, len(data))
	for key := range data {
		keys = append(keys, key)
	}
	sort.Strings(keys)
	return keys
}
