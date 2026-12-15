package admin

import (
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
)

// The admin console can write the three columns the Stripe webhook owns. These
// tests pin the two rules that stop it writing something Stripe will contradict.

// stripeBillingStatuses exists to agree with billing.startCheckout's
// double-subscription guard. If the two sets drift, the console starts allowing
// a status change that makes a live subscriber look unsubscribed — and the
// checkout guard, which reads that same row rather than Stripe, sells them a
// second subscription on top of the one still charging them.
//
// Read out of the billing source rather than duplicated here, because a copy of
// the list is exactly the drift being guarded against.
func TestGuardStatusesMatchTheCheckoutGuard(t *testing.T) {
	t.Parallel()
	source, err := os.ReadFile(filepath.Join("..", "..", "commerce", "billing", "stripe.go"))
	if err != nil {
		t.Fatalf("read billing source: %v", err)
	}
	// The `case "active", "trialing", ...:` arm that returns ErrAlreadySubscribed.
	guard := regexp.MustCompile(
		`(?s)strings\.TrimSpace\(state\.SubscriptionStatus\)\).*?case ([^:]+):\s*\n\s*return[^\n]*ErrAlreadySubscribed`)
	match := guard.FindSubmatch(source)
	if match == nil {
		t.Fatal("could not find the double-subscription guard in internal/billing/stripe.go; " +
			"if it moved, point this test at it rather than deleting it")
	}
	found := map[string]bool{}
	for _, raw := range strings.Split(string(match[1]), ",") {
		if status := strings.Trim(strings.TrimSpace(raw), `"`); status != "" {
			found[status] = true
		}
	}
	if len(found) == 0 {
		t.Fatal("parsed no statuses out of the checkout guard")
	}
	if !equalStatusSets(found, stripeBillingStatuses) {
		t.Errorf("admin guard and checkout guard disagree:\n  checkout: %s\n  admin:    %s",
			sortedStatuses(found), sortedStatuses(stripeBillingStatuses))
	}
}

func equalStatusSets(a, b map[string]bool) bool {
	if len(a) != len(b) {
		return false
	}
	for key := range a {
		if !b[key] {
			return false
		}
	}
	return true
}

func sortedStatuses(set map[string]bool) string {
	out := make([]string, 0, len(set))
	for key := range set {
		out = append(out, key)
	}
	sort.Strings(out)
	return strings.Join(out, ", ")
}

// The console offered a "Period end" field for every status, and the confirm
// dialog said it applied. For active and trialing the resolver ignores it, so
// "Pro until 31 Dec" was really "Pro, forever, free".
//
// The rule is derived from the resolver rather than restated: a status that
// grants the paid plan with a future period end, and *still* grants it with a
// period end in the past, is unbounded — a date on it means nothing, and the
// PATCH handler must refuse one.
func TestPeriodEndIsRefusedExactlyWhereTheResolverIgnoresIt(t *testing.T) {
	t.Parallel()
	now := time.Now()
	past := now.Add(-24 * time.Hour)
	future := now.Add(24 * time.Hour)

	for _, status := range []string{
		"active", "trialing", "comp", "past_due", "unpaid", "canceled", "none", "incomplete",
	} {
		grantsWithFuture := entitlement.EffectivePlanIDAt("pro", status, &future, now) == "pro"
		grantsWithPast := entitlement.EffectivePlanIDAt("pro", status, &past, now) == "pro"

		// Only statuses that grant the paid plan at all are interesting.
		unbounded := grantsWithFuture && grantsWithPast
		refused := periodEndIsIgnoredFor(status)

		if unbounded && !refused {
			t.Errorf("status %q grants pro regardless of current_period_end, but the "+
				"handler accepts a date for it — that is a grant the console says "+
				"expires and the resolver never expires", status)
		}
		if !unbounded && refused {
			t.Errorf("status %q honours current_period_end, but the handler refuses a "+
				"date for it", status)
		}
	}
}

// Sanity: the two statuses the bug was actually reported against.
func TestPeriodEndRuleCoversActiveAndTrialing(t *testing.T) {
	t.Parallel()
	for _, status := range []string{"active", "trialing"} {
		if !periodEndIsIgnoredFor(status) {
			t.Errorf("%q must refuse a period end", status)
		}
	}
	for _, status := range []string{"comp", "past_due", "unpaid"} {
		if periodEndIsIgnoredFor(status) {
			t.Errorf("%q must accept a period end — it is how a bounded grant expires", status)
		}
	}
}
