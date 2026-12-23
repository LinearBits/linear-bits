package sqlcgen

import (
	"strings"
	"testing"
)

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
