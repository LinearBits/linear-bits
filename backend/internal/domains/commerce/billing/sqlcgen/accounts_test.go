package sqlcgen

import (
	"strings"
	"testing"
)

func TestUpdateSubscriptionPreservesOmittedColumns(t *testing.T) {
	if !strings.Contains(updateSubscription, "coalesce(excluded.stripe_subscription_id, billing.accounts.stripe_subscription_id)") {
		t.Fatal("UpdateSubscription must COALESCE stripe_subscription_id so admin PATCH omit preserves it")
	}
	if !strings.Contains(updateSubscription, "coalesce(excluded.current_period_end, billing.accounts.current_period_end)") {
		t.Fatal("UpdateSubscription must COALESCE current_period_end so admin PATCH omit preserves it")
	}
}
