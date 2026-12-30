//go:build integration

package admin_test

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/mail"
)

type compTestMail struct {
	failed bool
	link   string
}

func (*compTestMail) Available() bool     { return true }
func (*compTestMail) Config() mail.Config { return mail.Config{} }
func (*compTestMail) AppBaseURL() string  { return "https://learn.example.com" }
func (m *compTestMail) SendCompInvitation(_ context.Context, _ string, data mail.CompInvitationData) error {
	if m.failed {
		return errors.New("mail delivery failed")
	}
	m.link = data.RedeemURL
	return nil
}
func (*compTestMail) SendCompGranted(context.Context, string, mail.CompGrantedData) error {
	return nil
}

func TestCompGrantRevokeAndRedeemCommitTogether(t *testing.T) {
	dbURL := os.Getenv("TEST_DATABASE_URL")
	if dbURL == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}

	const ownerID = "52000000-0000-4000-8000-000000000231"
	const targetID = "52000000-0000-4000-8000-000000000232"
	const inviteeID = "52000000-0000-4000-8000-000000000233"
	const missingOwnerID = "not-a-uuid"
	const targetEmail = "comp-target-231@example.com"
	const targetNewEmail = "comp-target-new-231@example.com"
	const inviteEmail = "comp-invite-231@example.com"
	clean := func() {
		_, _ = pool.Exec(ctx, `delete from platform.comp_invitations where email in ($1, $2, $3)`, targetEmail, targetNewEmail, inviteEmail)
		_, _ = pool.Exec(ctx, `delete from platform.audit_logs where actor_profile_id in ($1, $2, $3) or record_id in ($1, $2, $3)`, ownerID, targetID, inviteeID)
		_, _ = pool.Exec(ctx, `delete from billing.accounts where user_id in ($1, $2, $3)`, ownerID, targetID, inviteeID)
		_, _ = pool.Exec(ctx, `delete from identity.user_roles where user_id in ($1, $2, $3)`, ownerID, targetID, inviteeID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id in ($1, $2, $3)`, ownerID, targetID, inviteeID)
	}
	clean()
	defer clean()
	ownerEmail := identitykit.ConfiguredPlatformAdminEmail()
	if ownerEmail == "" {
		ownerEmail = identitykit.PlatformAdminEmail
	}
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous, email_verified_at)
values
  ($1, $4, 'Comp Owner', false, now()),
  ($2, $3, 'Comp Target', false, now())`,
		ownerID, targetID, targetEmail, ownerEmail); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into identity.user_roles (user_id, role) values ($1, 'owner')`, ownerID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into billing.accounts (user_id, plan_id, subscription_status) values ($1, 'free', 'none'), ($2, 'free', 'none')`, ownerID, targetID); err != nil {
		t.Fatal(err)
	}
	db := database.NewDB(pool)
	mailer := &compTestMail{}
	newMux := func(actor *identitykit.Profile) *http.ServeMux {
		mux := http.NewServeMux()
		h := admin.NewHandler(db, profile.NewRepository(db, nil, app.ProfileAccountOptions(db)...), app.NewBillingRepository(db), nil,
			billingOverrideAuth{actor: actor}, admin.WithMailStatus(mailer), app.AdminOwnership(db))
		h.Register(mux)
		return mux
	}
	request := func(mux *http.ServeMux, method, path, body string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(method, path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		mux.ServeHTTP(rec, req)
		return rec
	}
	owner := newMux(&identitykit.Profile{ID: ownerID, Email: ownerEmail, IsAdmin: true, AdminRole: "owner"})
	invalidOwner := newMux(&identitykit.Profile{ID: missingOwnerID, Email: "missing@example.com", IsAdmin: true, AdminRole: "owner"})
	grantBody := `{"email":"` + targetEmail + `","duration":"week"}`
	if rec := request(invalidOwner, http.MethodPost, "/api/admin/comps", grantBody); rec.Code != http.StatusInternalServerError {
		t.Fatalf("audit failure status=%d body=%s", rec.Code, rec.Body.String())
	}
	var plan, status string
	if err := pool.QueryRow(ctx, `select plan_id, subscription_status from billing.accounts where user_id = $1`, targetID).Scan(&plan, &status); err != nil || plan != "free" || status != "none" {
		t.Fatalf("grant survived audit rollback: plan=%s status=%s err=%v", plan, status, err)
	}
	var count int
	if err := pool.QueryRow(ctx, `select count(*) from platform.comp_invitations where email = $1`, targetEmail).Scan(&count); err != nil || count != 0 {
		t.Fatalf("ledger survived audit rollback: count=%d err=%v", count, err)
	}

	var first, second struct {
		ID string `json:"id"`
	}
	for i := 0; i < 2; i++ {
		rec := request(owner, http.MethodPost, "/api/admin/comps", grantBody)
		if rec.Code != http.StatusOK {
			t.Fatalf("grant %d status=%d body=%s", i, rec.Code, rec.Body.String())
		}
		target := &first
		if i == 1 {
			target = &second
		}
		if json.Unmarshal(rec.Body.Bytes(), target) != nil {
			t.Fatalf("grant %d response is invalid", i)
		}
	}
	var periodEnd time.Time
	if err := pool.QueryRow(ctx, `select current_period_end from billing.accounts where user_id = $1`, targetID).Scan(&periodEnd); err != nil || periodEnd.Before(time.Now().Add(13*24*time.Hour)) {
		t.Fatalf("grants did not stack: end=%v err=%v", periodEnd, err)
	}
	if _, err := pool.Exec(ctx, `update identity.users set email = $2 where id = $1`, targetID, targetNewEmail); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into platform.comp_invitations (email, plan_id, duration, token_hash, granted_by_profile_id, expires_at)
values ($1, 'pro', 'week', 'pending-comp-231', $2, now() + interval '1 day')`, targetNewEmail, ownerID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into platform.comp_invitations (email, plan_id, duration, token_hash, granted_by_profile_id, expires_at)
values ($1, 'pro', 'week', 'pending-other-231', $2, now() + interval '1 day')`, targetEmail, ownerID); err != nil {
		t.Fatal(err)
	}
	// Revoking one of two stacked week gifts takes that week off and leaves
	// the other gift, and every unclaimed invitation, alone.
	revoked := request(owner, http.MethodPost, "/api/admin/comps/"+first.ID+"/revoke", "")
	if revoked.Code != http.StatusOK || !strings.Contains(revoked.Body.String(), `"revoked_count":1`) ||
		!strings.Contains(revoked.Body.String(), targetNewEmail) || !strings.Contains(revoked.Body.String(), `"access_until"`) {
		t.Fatalf("revoke status=%d body=%s", revoked.Code, revoked.Body.String())
	}
	if err := pool.QueryRow(ctx, `select plan_id, subscription_status, current_period_end from billing.accounts where user_id = $1`, targetID).Scan(&plan, &status, &periodEnd); err != nil ||
		plan != "pro" || status != "comp" || (periodEnd.Sub(time.Now().Add(7*24*time.Hour))).Abs() > time.Hour {
		t.Fatalf("revoking one gift ended the other: plan=%s status=%s end=%v err=%v", plan, status, periodEnd, err)
	}
	var secondUntil time.Time
	if err := pool.QueryRow(ctx, `select granted_until from platform.comp_invitations where id = $1`, second.ID).Scan(&secondUntil); err != nil ||
		(secondUntil.Sub(periodEnd)).Abs() > time.Second {
		t.Fatalf("the remaining gift's end did not move up with the account: gift=%v account=%v err=%v", secondUntil, periodEnd, err)
	}
	if err := pool.QueryRow(ctx, `select count(*) from platform.comp_invitations where revoked_at is not null and email in ($1, $2)`, targetEmail, targetNewEmail).Scan(&count); err != nil || count != 1 {
		t.Fatalf("revoke ended other gifts: revoked=%d err=%v", count, err)
	}
	if err := pool.QueryRow(ctx, `select count(*) from platform.comp_invitations where email in ($1, $2) and redeemed_at is null and revoked_at is null`, targetEmail, targetNewEmail).Scan(&count); err != nil || count != 2 {
		t.Fatalf("revoke withdrew unclaimed invitations: count=%d err=%v", count, err)
	}
	if rec := request(owner, http.MethodPost, "/api/admin/comps/"+first.ID+"/revoke", ""); rec.Code != http.StatusNotFound {
		t.Fatalf("second revoke status=%d body=%s", rec.Code, rec.Body.String())
	}
	// Revoking the last running gift ends free access.
	if rec := request(owner, http.MethodPost, "/api/admin/comps/"+second.ID+"/revoke", ""); rec.Code != http.StatusOK ||
		strings.Contains(rec.Body.String(), `"access_until"`) {
		t.Fatalf("last gift revoke status=%d body=%s", rec.Code, rec.Body.String())
	}
	if err := pool.QueryRow(ctx, `select plan_id, subscription_status from billing.accounts where user_id = $1`, targetID).Scan(&plan, &status); err != nil || plan != "free" || status != "none" {
		t.Fatalf("revoking the last gift left access: plan=%s status=%s err=%v", plan, status, err)
	}
	// The flow below starts with no unclaimed invitation for the target.
	if _, err := pool.Exec(ctx, `update platform.comp_invitations set revoked_at = now() where email in ($1, $2) and redeemed_at is null and revoked_at is null`, targetEmail, targetNewEmail); err != nil {
		t.Fatal(err)
	}

	inviteBody := `{"email":"` + inviteEmail + `","duration":"two_week"}`
	if rec := request(owner, http.MethodPost, "/api/admin/comps", inviteBody); rec.Code != http.StatusOK {
		t.Fatalf("invite status=%d body=%s", rec.Code, rec.Body.String())
	}
	claimURL, err := url.Parse(mailer.link)
	if err != nil {
		t.Fatal(err)
	}
	token := claimURL.Query().Get("token")
	if token == "" {
		t.Fatal("invitation email has no token")
	}
	mailer.failed = true
	if rec := request(owner, http.MethodPost, "/api/admin/comps", inviteBody); rec.Code != http.StatusBadGateway {
		t.Fatalf("failed replacement status=%d body=%s", rec.Code, rec.Body.String())
	}
	if err := pool.QueryRow(ctx, `select count(*) from platform.comp_invitations where email = $1 and revoked_at is null`, inviteEmail).Scan(&count); err != nil || count != 1 {
		t.Fatalf("failed replacement invalidated prior link: count=%d err=%v", count, err)
	}
	mailer.failed = false
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous, email_verified_at)
values ($1, $2, 'Invited Learner', false, now())`, inviteeID, inviteEmail); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into billing.accounts (user_id, plan_id, subscription_status)
values ($1, 'free', 'none')`, inviteeID); err != nil {
		t.Fatal(err)
	}
	invitee := newMux(&identitykit.Profile{ID: inviteeID, Email: inviteEmail})
	claimBody := `{"token":"` + token + `"}`
	if rec := request(invitee, http.MethodPost, "/api/comps/redeem", claimBody); rec.Code != http.StatusOK {
		t.Fatalf("redeem status=%d body=%s", rec.Code, rec.Body.String())
	}
	if rec := request(invitee, http.MethodPost, "/api/comps/redeem", claimBody); rec.Code != http.StatusBadRequest {
		t.Fatalf("second redeem status=%d body=%s", rec.Code, rec.Body.String())
	}
	if err := pool.QueryRow(ctx, `select plan_id, subscription_status from billing.accounts where user_id = $1`, inviteeID).Scan(&plan, &status); err != nil || plan != "pro" || status != "comp" {
		t.Fatalf("redemption did not grant Pro: plan=%s status=%s err=%v", plan, status, err)
	}
	var grantedUntil *time.Time
	if err := pool.QueryRow(ctx, `select granted_until from platform.comp_invitations where token_hash = $1`, compTokenHash(token)).Scan(&grantedUntil); err != nil || grantedUntil == nil {
		t.Fatalf("redemption missing ledger period: end=%v err=%v", grantedUntil, err)
	}
	if _, err := pool.Exec(ctx, `update identity.users set email = 'changed-231@example.com' where id = $1`, inviteeID); err != nil {
		t.Fatal(err)
	}
	var staleInvite struct {
		ID string `json:"id"`
	}
	rec := request(owner, http.MethodPost, "/api/admin/comps", inviteBody)
	if rec.Code != http.StatusOK || json.Unmarshal(rec.Body.Bytes(), &staleInvite) != nil {
		t.Fatalf("new invitation status=%d body=%s", rec.Code, rec.Body.String())
	}
	claimURL, err = url.Parse(mailer.link)
	if err != nil {
		t.Fatal(err)
	}
	staleToken := claimURL.Query().Get("token")
	if rec := request(invitee, http.MethodPost, "/api/comps/redeem", `{"token":"`+staleToken+`"}`); rec.Code != http.StatusForbidden {
		t.Fatalf("stale account email claimed gift: status=%d body=%s", rec.Code, rec.Body.String())
	}
	if rec := request(owner, http.MethodPost, "/api/admin/comps/"+staleInvite.ID+"/revoke", ""); rec.Code != http.StatusOK {
		t.Fatalf("pending revoke status=%d body=%s", rec.Code, rec.Body.String())
	}
	var staleRedeemedAt, revokedAt *time.Time
	if err := pool.QueryRow(ctx, `select redeemed_at, revoked_at from platform.comp_invitations where id = $1`, staleInvite.ID).Scan(&staleRedeemedAt, &revokedAt); err != nil || staleRedeemedAt != nil || revokedAt == nil {
		t.Fatalf("pending link remained claimable: redeemed=%v revoked=%v err=%v", staleRedeemedAt, revokedAt, err)
	}

	invalidToken := "unsupported-plan-231"
	if _, err := pool.Exec(ctx, `
insert into platform.comp_invitations (email, plan_id, duration, token_hash, granted_by_profile_id, expires_at)
values ($1, 'enterprise', 'week', $2, $3, now() + interval '1 day')`,
		targetNewEmail, compTokenHash(invalidToken), ownerID); err != nil {
		t.Fatal(err)
	}
	target := newMux(&identitykit.Profile{ID: targetID, Email: targetNewEmail})
	if rec := request(target, http.MethodGet, "/api/comps/preview?token="+invalidToken, ""); rec.Code != http.StatusBadRequest {
		t.Fatalf("unsupported preview status=%d body=%s", rec.Code, rec.Body.String())
	}
	if rec := request(target, http.MethodPost, "/api/comps/redeem", `{"token":"`+invalidToken+`"}`); rec.Code != http.StatusBadRequest {
		t.Fatalf("unsupported plan status=%d body=%s", rec.Code, rec.Body.String())
	}
	var redeemedAt *time.Time
	if err := pool.QueryRow(ctx, `select redeemed_at from platform.comp_invitations where token_hash = $1`, compTokenHash(invalidToken)).Scan(&redeemedAt); err != nil || redeemedAt != nil {
		t.Fatalf("unsupported plan consumed link: redeemed=%v err=%v", redeemedAt, err)
	}
}

// Anyone can register an address they do not own. A gift to that address was
// applied on the spot to whichever account typed it in first, and the real
// owner got an "already active" mail for a gift they could not claim. An
// unproven address gets the claim link instead, and claiming needs a proven one.
func TestCompGiftToAnUnverifiedAccountWaitsForAClaimPostgres(t *testing.T) {
	dbURL := os.Getenv("TEST_DATABASE_URL")
	if dbURL == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}

	const ownerID = "52000000-0000-4000-8000-000000000461"
	const squatterID = "52000000-0000-4000-8000-000000000462"
	const squatterEmail = "comp-squatted-046@example.com"
	clean := func() {
		_, _ = pool.Exec(ctx, `delete from platform.comp_invitations where email = $1`, squatterEmail)
		_, _ = pool.Exec(ctx, `delete from platform.audit_logs where actor_profile_id in ($1, $2) or record_id in ($1, $2)`, ownerID, squatterID)
		_, _ = pool.Exec(ctx, `delete from billing.accounts where user_id in ($1, $2)`, ownerID, squatterID)
		_, _ = pool.Exec(ctx, `delete from identity.user_roles where user_id in ($1, $2)`, ownerID, squatterID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id in ($1, $2)`, ownerID, squatterID)
	}
	clean()
	defer clean()
	ownerEmail := identitykit.ConfiguredPlatformAdminEmail()
	if ownerEmail == "" {
		ownerEmail = identitykit.PlatformAdminEmail
	}
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous, email_verified_at)
values
  ($1, $4, 'Comp Owner', false, now()),
  ($2, $3, 'Squatter', false, null)`,
		ownerID, squatterID, squatterEmail, ownerEmail); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into identity.user_roles (user_id, role) values ($1, 'owner')`, ownerID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into billing.accounts (user_id, plan_id, subscription_status) values ($1, 'free', 'none'), ($2, 'free', 'none')`, ownerID, squatterID); err != nil {
		t.Fatal(err)
	}
	db := database.NewDB(pool)
	mailer := &compTestMail{}
	newMux := func(actor *identitykit.Profile) *http.ServeMux {
		mux := http.NewServeMux()
		h := admin.NewHandler(db, profile.NewRepository(db, nil, app.ProfileAccountOptions(db)...), app.NewBillingRepository(db), nil,
			billingOverrideAuth{actor: actor}, admin.WithMailStatus(mailer), app.AdminOwnership(db))
		h.Register(mux)
		return mux
	}
	request := func(mux *http.ServeMux, path, body string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPost, path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		mux.ServeHTTP(rec, req)
		return rec
	}
	plan := func() (plan string) {
		if err := pool.QueryRow(ctx, `select plan_id from billing.accounts where user_id = $1`, squatterID).Scan(&plan); err != nil {
			t.Fatal(err)
		}
		return plan
	}
	owner := newMux(&identitykit.Profile{ID: ownerID, Email: ownerEmail, IsAdmin: true, AdminRole: "owner"})

	rec := request(owner, "/api/admin/comps", `{"email":"`+squatterEmail+`","duration":"year"}`)
	var created struct {
		Status  string `json:"status"`
		Applied bool   `json:"applied"`
	}
	if rec.Code != http.StatusOK || json.Unmarshal(rec.Body.Bytes(), &created) != nil {
		t.Fatalf("gift status=%d body=%s", rec.Code, rec.Body.String())
	}
	if created.Applied || created.Status != "pending" || plan() != "free" {
		t.Fatalf("gift to an unverified account applied on the spot: %+v plan=%s", created, plan())
	}
	claimURL, err := url.Parse(mailer.link)
	if err != nil || claimURL.Query().Get("token") == "" {
		t.Fatalf("no claim link was mailed to the address: %q %v", mailer.link, err)
	}
	claimBody := `{"token":"` + claimURL.Query().Get("token") + `"}`

	squatter := newMux(&identitykit.Profile{ID: squatterID, Email: squatterEmail})
	if rec := request(squatter, "/api/comps/redeem", claimBody); rec.Code != http.StatusForbidden || plan() != "free" {
		t.Fatalf("unverified claimant redeemed: status=%d body=%s plan=%s", rec.Code, rec.Body.String(), plan())
	}
	if _, err := pool.Exec(ctx, `update identity.users set email_verified_at = now() where id = $1`, squatterID); err != nil {
		t.Fatal(err)
	}
	if rec := request(squatter, "/api/comps/redeem", claimBody); rec.Code != http.StatusOK || plan() != "pro" {
		t.Fatalf("verified owner could not claim: status=%d body=%s plan=%s", rec.Code, rec.Body.String(), plan())
	}
}

func compTokenHash(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

func TestCompListPagesNewestFirstWithAStableTieBreak(t *testing.T) {
	dbURL := os.Getenv("TEST_DATABASE_URL")
	if dbURL == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	const ownerID = "52000000-0000-4000-8000-000000000271"
	ids := []string{
		"52000000-0000-4000-8000-0000000002a1",
		"52000000-0000-4000-8000-0000000002a2",
		"52000000-0000-4000-8000-0000000002a3",
	}
	clean := func() {
		_, _ = pool.Exec(ctx, `delete from platform.comp_invitations where id = any($1::uuid[])`, ids)
		_, _ = pool.Exec(ctx, `delete from identity.user_roles where user_id = $1`, ownerID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id = $1`, ownerID)
	}
	clean()
	defer clean()
	ownerEmail := identitykit.ConfiguredPlatformAdminEmail()
	if ownerEmail == "" {
		ownerEmail = identitykit.PlatformAdminEmail
	}
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous, email_verified_at)
values ($1, $2, 'Comp Pager', false, now())`, ownerID, ownerEmail); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into identity.user_roles (user_id, role) values ($1, 'owner')`, ownerID); err != nil {
		t.Fatal(err)
	}
	// One shared created_at far ahead of any real row: these three are the
	// newest gifts, and only id can order them.
	for i, id := range ids {
		if _, err := pool.Exec(ctx, `
insert into platform.comp_invitations (id, email, plan_id, duration, granted_by_profile_id, created_at, expires_at)
values ($1, $2, 'pro', 'week', $3, '2999-01-01T00:00:00Z', '2999-02-01T00:00:00Z')`,
			id, "comp-pager-"+string(rune('a'+i))+"@example.com", ownerID); err != nil {
			t.Fatal(err)
		}
	}
	db := database.NewDB(pool)
	mux := http.NewServeMux()
	admin.NewHandler(db, profile.NewRepository(db, nil), app.NewBillingRepository(db), nil,
		billingOverrideAuth{actor: &identitykit.Profile{ID: ownerID, Email: ownerEmail, IsAdmin: true, AdminRole: "owner"}}, app.AdminOwnership(db)).Register(mux)
	page := func(start, end int) (got []string, total, live int) {
		t.Helper()
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet,
			"/api/admin/comps?_start="+strconv.Itoa(start)+"&_end="+strconv.Itoa(end), nil))
		if rec.Code != http.StatusOK {
			t.Fatalf("list status=%d body=%s", rec.Code, rec.Body.String())
		}
		var body struct {
			Comps []struct {
				ID string `json:"id"`
			} `json:"comps"`
			Total int `json:"total"`
			Live  int `json:"live"`
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
			t.Fatal(err)
		}
		for _, c := range body.Comps {
			got = append(got, c.ID)
		}
		return got, body.Total, body.Live
	}
	first, total, live := page(0, 2)
	second, _, _ := page(2, 3)
	if total < 3 || live < 3 {
		t.Fatalf("total=%d live=%d, want at least the three pending gifts", total, live)
	}
	got := append(first, second...)
	want := []string{ids[2], ids[1], ids[0]}
	if strings.Join(got, ",") != strings.Join(want, ",") {
		t.Fatalf("pages = %v, want %v", got, want)
	}
}

// cancelAfterSendMail delivers the invitation, then ends the request that sent
// it: the operator closing the tab right after the provider accepted the mail.
type cancelAfterSendMail struct {
	compTestMail
	cancelRequest context.CancelFunc
}

func (m *cancelAfterSendMail) SendCompInvitation(ctx context.Context, to string, data mail.CompInvitationData) error {
	err := m.compTestMail.SendCompInvitation(ctx, to, data)
	m.cancelRequest()
	return err
}

// An invitation whose email went out must be saved: committed on the request's
// cancelled context, the row rolled back and the mailed link redeemed nothing.
func TestCompInvitationSavedOnceItsEmailWentOutIntegration(t *testing.T) {
	dbURL := os.Getenv("TEST_DATABASE_URL")
	if dbURL == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	const ownerID = "52000000-0000-4000-8000-000000000241"
	const inviteEmail = "comp-invite-241@example.com"
	clean := func() {
		_, _ = pool.Exec(ctx, `delete from platform.comp_invitations where email = $1`, inviteEmail)
		_, _ = pool.Exec(ctx, `delete from platform.audit_logs where actor_profile_id = $1`, ownerID)
		_, _ = pool.Exec(ctx, `delete from billing.accounts where user_id = $1`, ownerID)
		_, _ = pool.Exec(ctx, `delete from identity.user_roles where user_id = $1`, ownerID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id = $1`, ownerID)
	}
	clean()
	defer clean()
	ownerEmail := identitykit.ConfiguredPlatformAdminEmail()
	if ownerEmail == "" {
		ownerEmail = identitykit.PlatformAdminEmail
	}
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous, email_verified_at)
values ($1, $2, 'Comp Owner', false, now())`, ownerID, ownerEmail); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into identity.user_roles (user_id, role) values ($1, 'owner')`, ownerID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into billing.accounts (user_id, plan_id, subscription_status) values ($1, 'free', 'none')`, ownerID); err != nil {
		t.Fatal(err)
	}
	reqCtx, cancelReq := context.WithCancel(context.Background())
	defer cancelReq()
	mailer := &cancelAfterSendMail{cancelRequest: cancelReq}
	db := database.NewDB(pool)
	h := admin.NewHandler(db, profile.NewRepository(db, nil, app.ProfileAccountOptions(db)...), app.NewBillingRepository(db), nil,
		billingOverrideAuth{actor: &identitykit.Profile{ID: ownerID, Email: ownerEmail, IsAdmin: true, AdminRole: "owner"}},
		admin.WithMailStatus(mailer), app.AdminOwnership(db))
	mux := http.NewServeMux()
	h.Register(mux)

	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/api/admin/comps",
		strings.NewReader(`{"email":"`+inviteEmail+`","duration":"week"}`)).WithContext(reqCtx)
	req.Header.Set("Content-Type", "application/json")
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("invite status=%d body=%s", rec.Code, rec.Body.String())
	}
	claimURL, err := url.Parse(mailer.link)
	if err != nil || claimURL.Query().Get("token") == "" {
		t.Fatalf("no link was mailed: %q", mailer.link)
	}
	sum := sha256.Sum256([]byte(claimURL.Query().Get("token")))
	var pending int
	if err := pool.QueryRow(ctx, `
select count(*) from platform.comp_invitations
where email = $1 and token_hash = $2 and redeemed_at is null and revoked_at is null`,
		inviteEmail, hex.EncodeToString(sum[:])).Scan(&pending); err != nil {
		t.Fatal(err)
	}
	if pending != 1 {
		t.Fatalf("pending invitations behind the mailed link = %d, want 1", pending)
	}
}
