package postgres

import (
	"strings"
	"testing"
)

func TestUpdateSubscriptionPreservesOmittedColumns(t *testing.T) {
	if !strings.Contains(updateSubscription, "coalesce($3, stripe_subscription_id)") {
		t.Fatal("UpdateSubscription must COALESCE stripe_subscription_id so admin PATCH omit preserves it")
	}
	if !strings.Contains(updateSubscription, "coalesce($4, current_period_end)") {
		t.Fatal("UpdateSubscription must COALESCE current_period_end so admin PATCH omit preserves it")
	}
}

func TestStripeWebhookClaimHasCrashRecoveryLease(t *testing.T) {
	for _, fragment := range []string{
		"status = 'processing'",
		"processed_at < now() - interval '15 minutes'",
	} {
		if !strings.Contains(tryInsertStripeWebhookEvent, fragment) {
			t.Fatalf("webhook claim query missing %q", fragment)
		}
	}
	if !strings.Contains(markStripeWebhookEventProcessed, "status = 'processed'") {
		t.Fatal("webhook completion query must durably mark processed")
	}
	if !strings.Contains(stripeWebhookEventExists, "status is null or status = 'processed'") {
		t.Fatal("duplicate check must not treat an unfinished claim as processed")
	}
}
