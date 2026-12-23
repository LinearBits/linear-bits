//go:build integration

package notificationemail

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

// optedInDigests answers like the learning reminders' opt-in for a learner
// who takes daily digests outside 22:00-07:00 UTC.
type optedInDigests struct{}

func (optedInDigests) Preference(_ context.Context, _ DBTX, _, event string) (Preference, bool, error) {
	if event != EventReviewDigest {
		return Preference{}, false, nil
	}
	return Preference{
		Event: event, Cadence: "daily", Enabled: true, Timezone: "UTC",
		QuietHoursStart: "22:00", QuietHoursEnd: "07:00",
	}, true, nil
}

// A learning email goes only to a verified address, checked again when the
// worker delivers it, and still waits out the learner's quiet hours. The
// selection-time half is reminders.TestReviewDigestRequiresVerifiedRecipientAtSelection.
func TestLearningEmailRequiresAVerifiedRecipientAtDelivery(t *testing.T) {
	dbURL := os.Getenv("TEST_DATABASE_URL")
	if dbURL == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	profiles := []struct {
		id, email string
		verified  bool
	}{
		{"54100000-0000-4000-8000-000000000002", "delivery-unverified@example.com", false},
		{"54100000-0000-4000-8000-000000000003", "delivery-verified@example.com", true},
	}
	for _, profile := range profiles {
		_, _ = pool.Exec(ctx, `delete from public.profiles where id=$1::uuid`, profile.id)
		if _, err := pool.Exec(ctx, `
			insert into public.profiles (
				id, email, display_name, is_anonymous, plan_id,
				subscription_status, email_verified_at
			) values ($1::uuid, $2, 'Review', false, 'free', 'none',
				case when $3::boolean then now() else null end)`,
			profile.id, profile.email, profile.verified,
		); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { _, _ = pool.Exec(ctx, `delete from public.profiles where id=$1::uuid`, profile.id) })
	}

	store := &postgresStore{pool: pool, prefs: optedInDigests{}, recipients: testRecipients}
	deliveryTime := time.Date(2026, time.November, 3, 12, 0, 0, 0, time.UTC)
	for _, profile := range profiles {
		disposition, _, err := store.Reevaluate(ctx, delivery{
			ProfileID: profile.id, Workspace: "candidate", Event: EventReviewDigest,
			ToAddress: profile.email,
		}, deliveryTime)
		if err != nil {
			t.Fatal(err)
		}
		want := suppressDelivery
		if profile.verified {
			want = deliverNow
		}
		if disposition != want {
			t.Fatalf("delivery for verified=%t: got %v, want %v", profile.verified, disposition, want)
		}
	}
	quietTime := time.Date(2026, time.November, 3, 1, 30, 0, 0, time.UTC)
	disposition, next, err := store.Reevaluate(ctx, delivery{
		ProfileID: profiles[1].id, Workspace: "candidate", Event: EventReviewDigest,
		ToAddress: profiles[1].email,
	}, quietTime)
	if err != nil {
		t.Fatal(err)
	}
	if disposition != deferDelivery || !next.After(quietTime) {
		t.Fatalf("verified recipient in quiet hours: got disposition=%v next=%v", disposition, next)
	}
}
