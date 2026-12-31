//go:build integration

package engagement

import (
	"os"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/app/mailrecipients"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
)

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
