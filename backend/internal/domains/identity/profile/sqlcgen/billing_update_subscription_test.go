package sqlcgen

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
