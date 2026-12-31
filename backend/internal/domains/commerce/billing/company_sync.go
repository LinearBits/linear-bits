package billing

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"time"

	"github.com/stripe/stripe-go/v82"
)

// syncSubscription re-reads subscriptionID from Stripe before opening the
// company row-lock transaction so slow Stripe HTTP never holds FOR UPDATE.
func (c *CompanyPlans) syncSubscription(ctx context.Context, companyID, subscriptionID string, payload *stripe.Subscription) (before, after *CompanyAccount, err error) {
	sub := payload
	if c.billing.secret != "" {
		if sub, err = c.billing.stripe.fetchSubscriptionForBilling(ctx, subscriptionID); err != nil {
			return nil, nil, err
		}
	}
	if sub == nil {
		return nil, nil, fmt.Errorf("company subscription %s is unreadable", subscriptionID)
	}
	var duplicateOf string
	before, after, err = c.store.UpdateBilling(ctx, companyID, func(current CompanyAccount, _ int) (*CompanyAccount, error) {
		if current.StripeSubscriptionID == sub.ID && subscriptionEnded(stripe.SubscriptionStatus(current.Status)) && !subscriptionEnded(sub.Status) {
			return nil, nil
		}
		if current.StripeSubscriptionID != "" && current.StripeSubscriptionID != sub.ID {
			if subscriptionEnded(sub.Status) {
				return nil, nil
			}
			if current.Billing() {
				duplicateOf = current.StripeSubscriptionID
				return nil, nil
			}
		}
		next := companyFromSubscription(current, sub, time.Now().UTC())
		return &next, nil
	})
	if err != nil {
		return nil, nil, err
	}
	if duplicateOf != "" {
		c.billing.alert(ctx, "billing.company_duplicate."+companyID, "critical",
			"A company may be paying for two subscriptions",
			fmt.Sprintf("Company %s has subscription %s while %s is also billing. Cancel and refund the duplicate in Stripe.",
				companyID, duplicateOf, subscriptionID))
	}
	c.afterBillingChange(ctx, before, after)
	return before, after, nil
}

// afterBillingChange makes a committed change visible: members' cached plans
// are dropped, and a new paid period tops up the credits a Pro period includes.
func (c *CompanyPlans) afterBillingChange(ctx context.Context, before, after *CompanyAccount) {
	if before == nil || after == nil || sameInstant(before.AccessUntil, after.AccessUntil) {
		return
	}
	ids, err := c.store.SeatedProfileIDs(context.WithoutCancel(ctx), after.ID)
	if err != nil {
		slog.WarnContext(ctx, "billing: company members not refreshed; their cached plan expires on its own",
			"company", after.ID, "error", err)
		return
	}
	for _, id := range ids {
		c.billing.invalidateProfileAccess(id)
	}
	if after.Live(time.Now()) && !sameInstant(before.CurrentPeriodEnd, after.CurrentPeriodEnd) {
		c.inBackground(ctx, "billing.company_credits", func(ctx context.Context) {
			for _, id := range ids {
				c.grantPeriodCredits(ctx, after, id)
			}
		})
	}
}

func sameInstant(a, b *time.Time) bool {
	if a == nil || b == nil {
		return a == b
	}
	return a.Equal(*b)
}

// grantPeriodCredits gives a seated member the credits each paid Pro period
// comes with. The ledger keys them by period, so repeating it adds nothing.
func (c *CompanyPlans) grantPeriodCredits(ctx context.Context, company *CompanyAccount, profileID string) {
	if company == nil || company.CurrentPeriodEnd == nil || !company.Live(time.Now()) {
		return
	}
	r, err := http.NewRequestWithContext(ctx, http.MethodPost, "/", nil)
	if err == nil {
		err = c.billing.grantBillingCycleMeters(r, profileID, PlanPro, "active", company.CurrentPeriodEnd)
	}
	if err != nil {
		slog.WarnContext(ctx, "billing: company member credits not granted", "company", company.ID, "profile", profileID, "error", err)
	}
}

// takeBackPeriodCredits reverses grantPeriodCredits for everyone seated at the
// moment the refund/dispute commits, so an unseat racing the background job
// cannot skip clawback.
func (c *CompanyPlans) takeBackPeriodCredits(ctx context.Context, company *CompanyAccount, reason string) {
	if company.CurrentPeriodEnd == nil {
		return
	}
	periodEnd := *company.CurrentPeriodEnd
	ids, err := c.store.SeatedProfileIDs(context.WithoutCancel(ctx), company.ID)
	if err != nil {
		slog.WarnContext(ctx, "billing: company credits not taken back", "company", company.ID, "error", err)
		return
	}
	if len(ids) == 0 {
		return
	}
	c.inBackground(ctx, "billing.company_credits_back", func(ctx context.Context) {
		for _, id := range ids {
			if err := c.billing.reverseBillingCycleMeters(ctx, id, periodEnd, reason); err != nil {
				slog.WarnContext(ctx, "billing: company member credits not taken back", "company", company.ID, "profile", id, "error", err)
			}
		}
	})
}

// ClaimSeat seats a member their company is paying for; see
// CompanyStore.ClaimSeat.
func (c *CompanyPlans) ClaimSeat(ctx context.Context, profileID, verifiedEmail string) (bool, error) {
	company, err := c.store.ClaimSeat(ctx, profileID, verifiedEmail)
	if err != nil || company == nil {
		return false, err
	}
	c.memberJoined(ctx, company, profileID)
	return true, nil
}

// memberJoined makes a new seat visible to the person who just took it.
func (c *CompanyPlans) memberJoined(ctx context.Context, company *CompanyAccount, profileID string) {
	c.billing.invalidateProfileAccess(profileID)
	c.grantPeriodCredits(context.WithoutCancel(ctx), company, profileID)
}

// reconcileStale re-reads companies Stripe has been quiet about, the same
// backstop individual subscriptions have.
func (c *CompanyPlans) reconcileStale(ctx context.Context) {
	stale, err := c.store.StaleCompanies(ctx, time.Now().Add(-reconcileStaleAfter), reconcileBatch)
	if err != nil {
		slog.ErrorContext(ctx, "billing: company reconcile failed", "error", err)
		return
	}
	for _, company := range stale {
		if ctx.Err() != nil {
			return
		}
		if _, _, err := c.syncSubscription(ctx, company.ID, company.StripeSubscriptionID, nil); err != nil {
			slog.WarnContext(ctx, "billing: company not reconciled", "company", company.ID,
				"subscription", company.StripeSubscriptionID, "error", err)
			if err := c.store.DeferReconcile(ctx, company.ID); err != nil {
				slog.WarnContext(ctx, "billing: company reconcile not deferred", "company", company.ID, "error", err)
			}
			if stripeNotFound(err) {
				c.billing.alert(ctx, "billing.company_missing."+company.ID, "critical",
					"Stripe has no subscription for a company",
					fmt.Sprintf("Company %s records subscription %s, which Stripe does not know. Its members lose access when the recorded period ends.",
						company.ID, company.StripeSubscriptionID))
			}
		}
	}
}

// releaseForClosure deals with the company of someone closing their account:
// an admin takes over as owner, and a company nobody is left to run stops
// renewing.
func (c *CompanyPlans) releaseForClosure(ctx context.Context, profileID string) error {
	company, member, err := c.store.ForMember(ctx, profileID)
	if err != nil || company == nil || member.Role != companyOwner {
		return err
	}
	handedOver, others, err := c.store.HandOverOwner(ctx, company.ID, profileID)
	if err != nil || handedOver {
		return err
	}
	if company.Draft() {
		err := c.Discard(ctx, company)
		if !errors.Is(err, ErrCompanyHasPlan) {
			return err
		}
		// They paid after all, and Discard recorded the plan.
		if company, err = c.store.ByID(ctx, company.ID); err != nil || company == nil {
			return err
		}
	}
	return c.stopRenewing(ctx, company, others, "closed their account")
}

// releaseForSuspension stops a company from renewing when the suspended person
// was the last one who could sign in to run it. Their place in it stays, so
// lifting the suspension gives it back.
func (c *CompanyPlans) releaseForSuspension(ctx context.Context, profileID string) error {
	company, member, err := c.store.ForMember(ctx, profileID)
	if err != nil || company == nil || !member.manages() {
		return err
	}
	managers, others, err := c.store.OtherPeople(ctx, company.ID, profileID)
	if err != nil || managers > 0 {
		return err
	}
	if company.Draft() && company.StripeCustomerID != "" {
		return c.closeOpenCheckouts(ctx, company.StripeCustomerID)
	}
	return c.stopRenewing(ctx, company, others, "was suspended")
}

// stopRenewing ends the billing of a company that lost its last manager: now
// when nobody else is in it, else when the period its people have runs out.
func (c *CompanyPlans) stopRenewing(ctx context.Context, company *CompanyAccount, others int, why string) error {
	if company.BillingMode == companyBilledByStripe && company.Billing() {
		if others == 0 {
			if err := c.billing.stripe.cancelStripeSubscription(ctx, company.StripeSubscriptionID, company.StripeCustomerID); err != nil {
				return fmt.Errorf("cancel company subscription after its owner %s: %w", why, err)
			}
		} else if err := c.endAtPeriodEnd(ctx, company.StripeSubscriptionID); err != nil {
			return fmt.Errorf("stop renewing company subscription after its owner %s: %w", why, err)
		}
		if _, _, err := c.syncSubscription(ctx, company.ID, company.StripeSubscriptionID, nil); err != nil {
			slog.WarnContext(ctx, "billing: company not refreshed after its owner left; the webhook will", "company", company.ID, "error", err)
		}
	}
	if others > 0 {
		c.billing.alert(ctx, "billing.company_ownerless."+company.ID, "warning",
			"A company lost its only admin",
			fmt.Sprintf("The last person running %s (company %s) %s and %d others are still in it. The plan will not renew. Ask the company who should take over.",
				company.Name, company.ID, why, others))
	}
	return nil
}

func (c *CompanyPlans) endAtPeriodEnd(ctx context.Context, subscriptionID string) error {
	sctx, cancel := boundStripeContext(ctx)
	defer cancel()
	params := &stripe.SubscriptionUpdateParams{CancelAtPeriodEnd: stripe.Bool(true)}
	_, err := c.billing.stripe.client.V1Subscriptions.Update(sctx, subscriptionID, params)
	return err
}
