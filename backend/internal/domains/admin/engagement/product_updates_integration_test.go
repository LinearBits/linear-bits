//go:build integration

package engagement

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/app/mailrecipients"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile/profiletest"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
)

func TestProductUpdateDeliveryReadiness(t *testing.T) {
	dbURL := os.Getenv("ENGAGEMENT_TEST_DATABASE_URL")
	if dbURL == "" {
		t.Skip("set ENGAGEMENT_TEST_DATABASE_URL to an isolated migrated database")
	}
	ctx := t.Context()
	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	profileID := profiletest.EngagementProfile(t, ctx, pool, false)
	auth := engagementTestAuth{profileID: profileID, adminRole: identitykit.RoleOwner}
	var campaignID string
	if err := pool.QueryRow(ctx, `
insert into platform.admin_product_update_campaigns (id, subject, body)
values (gen_random_uuid(), 'Update', 'A reviewed update.') returning id::text`).Scan(&campaignID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		cleanupCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		if _, err := pool.Exec(cleanupCtx, "delete from platform.admin_product_update_campaigns where id=$1::uuid", campaignID); err != nil {
			t.Error(err)
		}
	})
	body := fmt.Sprintf(`{"id":"%s","subject":"Update","body":"A reviewed update."}`, campaignID)
	for _, tc := range []struct {
		name     string
		apiURL   string
		workers  bool
		wantPOST int
	}{
		{name: "configured", apiURL: "https://api.example.test", workers: true, wantPOST: http.StatusAccepted},
		{name: "missing API origin", workers: true, wantPOST: http.StatusServiceUnavailable},
		{name: "missing mail workers", apiURL: "https://api.example.test", wantPOST: http.StatusServiceUnavailable},
	} {
		t.Run(tc.name, func(t *testing.T) {
			h := NewHandler(database.NewDB(pool), auth,
				WithProductUpdateOrigins("", tc.apiURL), WithProductUpdateDeliveryReady(tc.workers),
				WithOwnershipPorts(testOwnershipPorts(pool)),
			)
			checkProductUpdateRoutes(t, h, body, tc.wantPOST)
			if tc.wantPOST == http.StatusServiceUnavailable {
				workerCtx, cancel := context.WithTimeout(ctx, 3*time.Second)
				defer cancel()
				h.RunProductUpdateWorker(workerCtx)
				if workerCtx.Err() != nil {
					t.Error("unavailable worker waited for a campaign")
				}
			}
		})
	}
	var status string
	var attempts int
	if err := pool.QueryRow(ctx, "select status, attempts from platform.admin_product_update_campaigns where id=$1::uuid", campaignID).Scan(&status, &attempts); err != nil {
		t.Fatal(err)
	}
	if status != "queued" || attempts != 0 {
		t.Fatalf("unavailable worker touched queued campaign: status=%s attempts=%d", status, attempts)
	}
}

func checkProductUpdateRoutes(t *testing.T, h *Handler, body string, wantPOST int) {
	t.Helper()
	const path = "/api/admin/engagement/product-updates"
	mux := http.NewServeMux()
	h.Register(mux)
	get := httptest.NewRecorder()
	mux.ServeHTTP(get, httptest.NewRequestWithContext(t.Context(), http.MethodGet, path, nil))
	var view productUpdateView
	if err := json.Unmarshal(get.Body.Bytes(), &view); err != nil || get.Code != http.StatusOK {
		t.Fatalf("GET status=%d body=%s error=%v", get.Code, get.Body, err)
	}
	if wantReady := wantPOST == http.StatusAccepted; view.DeliveryAvailable != wantReady {
		t.Errorf("GET deliveryAvailable=%t, want %t", view.DeliveryAvailable, wantReady)
	}
	post := httptest.NewRecorder()
	req := httptest.NewRequestWithContext(t.Context(), http.MethodPost, path, strings.NewReader(body))
	req.Header.Set("Sec-Fetch-Site", "same-origin")
	mux.ServeHTTP(post, req)
	if post.Code != wantPOST {
		t.Fatalf("POST status=%d, want %d: %s", post.Code, wantPOST, post.Body)
	}
}

// The campaign pages through recipients by id. One whose stored timezone cannot
// be loaded failed its page on every retry, so nobody from there on was mailed.
func TestCampaignReachesRecipientsPastAnUnreadableTimezone(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := t.Context()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	// The highest ids, so the campaign's cursor leaves every other profile out.
	const cursor, campaign = "ffffffff-ffff-4fff-bfff-fffffffffff0", "ffffffff-ffff-4fff-bfff-ffffffffffff"
	recipients := map[string]string{
		"ffffffff-ffff-4fff-bfff-fffffffffff1": "Not/AZone",
		"ffffffff-ffff-4fff-bfff-fffffffffff2": "Europe/Paris",
	}
	cleanup := func() {
		for id := range recipients {
			_, _ = pool.Exec(t.Context(), `delete from learn.learning_engagement_email_preferences where profile_id=$1::uuid`, id)
			_, _ = pool.Exec(t.Context(), `delete from platform.notification_email_outbox where profile_id=$1::uuid`, id)
			_, _ = pool.Exec(t.Context(), `delete from identity.users where id=$1::uuid`, id)
		}
		_, _ = pool.Exec(t.Context(), `delete from platform.admin_product_update_campaigns where id=$1::uuid`, campaign)
	}
	cleanup()
	defer cleanup()
	for id, timezone := range recipients {
		if _, err := pool.Exec(ctx, `
insert into identity.users (id, display_name, email, is_anonymous, email_verified_at)
values ($1::uuid, 'Campaign', $1 || '@example.test', false, now())`, id); err != nil {
			t.Fatal(err)
		}
		if _, err := pool.Exec(ctx, `
insert into learn.learning_engagement_email_preferences (profile_id, product_updates, timezone, unsubscribe_token)
values ($1::uuid, true, $2, $3)
on conflict (profile_id) do update set product_updates=true, timezone=excluded.timezone`,
			id, timezone, strings.ReplaceAll(id, "-", "")+"-token"); err != nil {
			t.Fatal(err)
		}
	}
	const lease = "ffffffff-ffff-4fff-bfff-fffffffffffe"
	if _, err := pool.Exec(ctx, `
insert into platform.admin_product_update_campaigns (id, subject, body, status, cursor_profile_id, lease_token)
values ($1::uuid, 'News', 'Body', 'preparing', $2::uuid, $3::uuid)`, campaign, cursor, lease); err != nil {
		t.Fatal(err)
	}

	from := cursor
	h := NewHandler(
		database.NewDB(pool), nil,
		WithProductUpdateOrigins("", "https://api.example.test"),
		WithOwnershipPorts(testOwnershipPorts(pool)),
	)
	if err := h.prepareProductCampaign(notificationemail.ContextWithRecipientPort(ctx, mailrecipients.Port{}), productCampaignClaim{
		ID: campaign, Subject: "News", Body: "Body", Cursor: &from, LeaseToken: lease,
	}); err != nil {
		t.Fatal(err)
	}
	var queued int
	if err := pool.QueryRow(ctx, `select count(*) from platform.notification_email_outbox where dedupe_key=$1`,
		"product-update:"+campaign).Scan(&queued); err != nil {
		t.Fatal(err)
	}
	if queued != len(recipients) {
		t.Fatalf("queued %d mails, want %d", queued, len(recipients))
	}
}
