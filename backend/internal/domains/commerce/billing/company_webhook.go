package billing

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/stripe/stripe-go/v82"
)

// stripeRef reads a Stripe reference that is either an id or the object.
type stripeRef struct{ ID string }

func (r *stripeRef) UnmarshalJSON(raw []byte) error {
	if err := json.Unmarshal(raw, &r.ID); err == nil {
		return nil
	}
	var object struct {
		ID string `json:"id"`
	}
	if err := json.Unmarshal(raw, &object); err != nil {
		return err
	}
	r.ID = object.ID
	return nil
}

// companyEventObject is the part of an event's object that says whose it is.
type companyEventObject struct {
	ID       string            `json:"id"`
	Customer *stripeRef        `json:"customer"`
	Charge   *stripeRef        `json:"charge"`
	Metadata map[string]string `json:"metadata"`
}

// applyWebhookEvent takes the events that belong to a company plan. handled is
// false for everyone else's, which the individual billing path then applies;
// fetchedCharge returns any charge already refreshed from Stripe so the
// individual dispute path does not fetch it twice.
func (c *CompanyPlans) applyWebhookEvent(r *http.Request, event stripe.Event) (handled bool, fetchedCharge *stripe.Charge, code int, err error) {
	switch event.Type {
	case "checkout.session.completed", "checkout.session.async_payment_succeeded", "checkout.session.async_payment_failed",
		"customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted",
		"customer.subscription.trial_will_end", "invoice.payment_failed", "charge.refunded", "charge.dispute.created":
	default:
		return false, nil, 0, nil
	}
	var object companyEventObject
	if event.Data == nil || json.Unmarshal(event.Data.Raw, &object) != nil {
		//nolint:nilerr // malformed event payload is ignored without retry
		return false, nil, 0, nil
	}
	ctx := r.Context()
	var charge *stripe.Charge
	if event.Type == "charge.dispute.created" && object.Charge != nil && object.Charge.ID != "" && c.billing.secret != "" {
		// A dispute names only its charge; the charge names the customer.
		if charge, err = c.billing.stripe.refreshCharge(ctx, object.Charge.ID); err != nil {
			return true, nil, http.StatusBadGateway, err
		}
		if charge.Customer != nil {
			object.Customer = &stripeRef{ID: charge.Customer.ID}
		}
	}
	company, err := c.companyForEvent(ctx, object)
	if err != nil {
		return true, charge, http.StatusInternalServerError, err
	}
	if company == nil {
		if object.Metadata[companyMetaKind] != companyKind {
			return false, charge, 0, nil
		}
		slog.ErrorContext(r.Context(), "billing: stripe event for an unknown company", "event", event.ID, "type", event.Type, "object", object.ID)
		c.billing.alert(ctx, "billing.company_unknown."+object.Metadata[companyMetaID], "critical",
			"Stripe has a plan for a company that does not exist",
			fmt.Sprintf("Event %s (%s) names company %s, which is not on record. Check the subscription in Stripe and refund it if nobody can use it.",
				event.ID, event.Type, object.Metadata[companyMetaID]))
		return true, charge, 0, nil
	}
	if err := c.applyCompanyEvent(r, event, company, object, charge); err != nil {
		return true, charge, billingApplyStatus(err), err
	}
	return true, charge, 0, nil
}

func (c *CompanyPlans) companyForEvent(ctx context.Context, object companyEventObject) (*CompanyAccount, error) {
	if id := strings.TrimSpace(object.Metadata[companyMetaID]); id != "" && object.Metadata[companyMetaKind] == companyKind {
		return c.store.ByID(ctx, id)
	}
	if object.Customer == nil {
		return nil, nil
	}
	return c.store.ByStripeCustomer(ctx, object.Customer.ID)
}

func (c *CompanyPlans) applyCompanyEvent(
	r *http.Request, event stripe.Event, company *CompanyAccount, object companyEventObject, charge *stripe.Charge,
) error {
	ctx := r.Context()
	switch event.Type {
	case "checkout.session.completed", "checkout.session.async_payment_succeeded":
		return c.applyCompanyCheckout(ctx, company, event.Data.Raw)
	case "checkout.session.async_payment_failed":
		c.mailManagers(ctx, "company_payment_failed", company.ID, LifecycleMail{
			Title:      "Your payment did not go through",
			Message:    "The payment for " + company.Name + " was declined, so the plan has not started. Open your company page to try again.",
			ActionText: "Try again",
			Tone:       "warning",
		})
		return nil
	case "customer.subscription.trial_will_end":
		return nil
	case "invoice.payment_failed":
		return c.applyCompanyPaymentFailure(ctx, company, event.Data.Raw, object.ID)
	case "charge.refunded":
		if c.billing.secret != "" {
			var err error
			if charge, err = c.billing.stripe.refreshCharge(ctx, object.ID); err != nil {
				return err
			}
		}
		if charge == nil {
			return nil
		}
		if c.billing.support != nil {
			refs, err := c.billing.chargeGrantRefs(ctx, charge)
			if err != nil {
				return err
			}
			if err := c.billing.recordWebhookRefundMovements(ctx, "", charge, refs, "refund", "", 0); err != nil {
				return err
			}
		}
		if !chargeFullyRefunded(charge) {
			return nil
		}
		return c.revokeCompanyCharge(r, company, charge)
	case "charge.dispute.created":
		return c.applyCompanyDispute(r, company, event.Data.Raw, charge)
	}

	var sub stripe.Subscription
	if err := json.Unmarshal(event.Data.Raw, &sub); err != nil {
		return err
	}
	before, after, err := c.syncSubscription(ctx, company.ID, sub.ID, &sub)
	if err != nil {
		return err
	}
	if before.Billing() && !after.Billing() {
		c.mailManagers(ctx, "company_plan_ended", company.ID, LifecycleMail{
			Title: "Your LinearBits plan has ended",
			Message: "The plan for " + company.Name + " has ended, so your people no longer have Pro through it. " +
				"Everyone keeps their account and their work. Start the plan again and Pro comes back for all of them.",
			ActionText: "Open company page",
		})
	}
	return nil
}

func (c *CompanyPlans) applyCompanyCheckout(ctx context.Context, company *CompanyAccount, raw json.RawMessage) error {
	var sess stripe.CheckoutSession
	if err := json.Unmarshal(raw, &sess); err != nil {
		return err
	}
	if c.billing.secret != "" {
		fetched, err := c.billing.stripe.refreshCheckoutSession(ctx, sess.ID)
		if err != nil {
			return &stripeFetchError{msg: "stripe checkout session fetch failed", err: err}
		}
		sess = *fetched
	}
	if !checkoutSessionPaid(&sess) || sess.Subscription == nil || sess.Subscription.ID == "" {
		slog.InfoContext(ctx, "billing: company checkout not paid yet", "session", sess.ID, "company", company.ID)
		return nil
	}
	before, after, err := c.syncSubscription(ctx, company.ID, sess.Subscription.ID, sess.Subscription)
	if err != nil {
		return err
	}
	c.billing.stampCheckoutConsent(ctx, sess.Metadata[companyMetaBy], &sess)
	if after.StripeSubscriptionID != sess.Subscription.ID || !after.Live(time.Now()) {
		return nil
	}
	seats := fmt.Sprintf("%d seats", after.Seats)
	if after.Unlimited() {
		seats = "unlimited seats"
	}
	slog.InfoContext(ctx, "billing: company plan started", "company", company.ID, "seats", after.Seats, "renewed", before.StripeSubscriptionID != "")
	c.mailManagers(ctx, "company_plan_started", company.ID, LifecycleMail{
		Title: company.Name + " is on LinearBits Enterprise",
		Message: "Your plan is active with " + seats + ". Invite people by email, or let everyone with your company's " +
			"email domain join by themselves. They get Pro as soon as they sign in.",
		ActionText: "Add your people",
	})
	return nil
}

func (c *CompanyPlans) applyCompanyPaymentFailure(ctx context.Context, company *CompanyAccount, raw json.RawMessage, invoiceID string) error {
	var inv stripe.Invoice
	if err := json.Unmarshal(raw, &inv); err != nil {
		return err
	}
	if c.billing.secret != "" {
		fetched, err := c.billing.stripe.refreshInvoice(ctx, invoiceID)
		if err != nil {
			return &stripeFetchError{msg: "stripe invoice fetch failed", err: err}
		}
		inv = *fetched
	}
	if inv.Status == stripe.InvoiceStatusPaid || inv.Status == stripe.InvoiceStatusVoid ||
		company.StripeSubscriptionID == "" || invoiceSubscriptionID(&inv) != company.StripeSubscriptionID {
		return nil
	}
	_, after, err := c.syncSubscription(ctx, company.ID, company.StripeSubscriptionID, nil)
	if err != nil {
		return err
	}
	if after.Status != "past_due" && after.Status != "unpaid" {
		return nil
	}
	// Stripe repeats this event for every retry, days apart. The managers hear
	// about the first and the last, and the operator about the first.
	firstAttempt := inv.AttemptCount <= 1
	if firstAttempt {
		c.billing.alertPaymentFailed(ctx, inv.ID, company.StripeCustomerID, inv.AmountDue, string(inv.Currency))
	} else if inv.NextPaymentAttempt > 0 {
		return nil
	}
	message := "We could not take the payment for " + company.Name + ". Update the payment method to keep Pro for your people."
	if after.AccessUntil != nil {
		message = fmt.Sprintf("We could not take the payment for %s. Update the payment method by %s to keep Pro for your people.",
			company.Name, after.AccessUntil.Format("January 2, 2006"))
	}
	c.mailManagers(ctx, "company_payment_failed", company.ID, LifecycleMail{
		Title: "Your company payment failed", Message: message, ActionText: "Update payment method", Tone: "warning",
	})
	return nil
}

// paidCurrentPeriod reports whether charge paid for the period the company is
// in now, and when that period ends. Money back or a dispute on a seat top-up
// (subscription_update) says nothing about everyone's base access today (a
// disputed top-up still alerts an operator).
func (c *CompanyPlans) paidCurrentPeriod(r *http.Request, company *CompanyAccount, charge *stripe.Charge) (bool, *time.Time, error) {
	if company.StripeSubscriptionID == "" {
		return false, nil, nil
	}
	subID, reason, err := c.billing.chargeSubscription(r.Context(), charge)
	if err != nil || subID != company.StripeSubscriptionID {
		return false, nil, err
	}
	if reason == stripe.InvoiceBillingReasonSubscriptionUpdate {
		return false, nil, nil
	}
	period, through, err := c.billing.chargeFundedCurrentPeriod(r, subID, charge)
	return err == nil && period == refundedPeriodCurrent, through, err
}

// revokeCompanyCharge ends the period a fully refunded charge paid for.
func (c *CompanyPlans) revokeCompanyCharge(r *http.Request, company *CompanyAccount, charge *stripe.Charge) error {
	ctx, subID := r.Context(), company.StripeSubscriptionID
	current, through, err := c.paidCurrentPeriod(r, company, charge)
	if err != nil {
		return err
	}
	if !current {
		slog.InfoContext(r.Context(), "billing: company refund leaves access alone", "company", company.ID, "charge", charge.ID)
		return nil
	}
	before, after, err := c.store.UpdateBilling(ctx, company.ID, func(current CompanyAccount, _ int) (*CompanyAccount, error) {
		if current.StripeSubscriptionID != subID {
			return nil, nil
		}
		if through == nil {
			through = current.CurrentPeriodEnd
		}
		next := current
		next.AccessRevokedThrough = through
		return &next, nil
	})
	if err != nil {
		return err
	}
	c.afterBillingChange(ctx, before, after)
	c.takeBackPeriodCredits(ctx, before, "company refund "+charge.ID)
	slog.InfoContext(r.Context(), "billing: company access ended for a refunded period", "company", company.ID, "charge", charge.ID)
	return nil
}

// applyCompanyDispute stops a subscription whose current period is disputed, as
// an individual's is, and always pages an operator.
func (c *CompanyPlans) applyCompanyDispute(r *http.Request, company *CompanyAccount, raw json.RawMessage, charge *stripe.Charge) error {
	ctx := r.Context()
	var dispute stripe.Dispute
	if err := json.Unmarshal(raw, &dispute); err != nil {
		return err
	}
	if charge == nil {
		return nil
	}
	if c.billing.support != nil {
		refs, err := c.billing.chargeGrantRefs(ctx, charge)
		if err != nil {
			return err
		}
		if err := c.billing.recordWebhookRefundMovements(ctx, "", charge, refs, "dispute", dispute.ID, dispute.Amount); err != nil {
			return err
		}
	}
	current, _, err := c.paidCurrentPeriod(r, company, charge)
	if err != nil {
		return err
	}
	if current {
		subID := company.StripeSubscriptionID
		if err := c.billing.stripe.cancelStripeSubscription(ctx, subID, company.StripeCustomerID); err != nil {
			return fmt.Errorf("cancel disputed company subscription %s: %w", subID, err)
		}
		if _, _, err := c.syncSubscription(ctx, company.ID, subID, nil); err != nil {
			return err
		}
		c.takeBackPeriodCredits(ctx, company, "company dispute "+dispute.ID)
	}
	c.billing.alertDispute(ctx, dispute.ID, charge.ID, dispute.Amount, string(dispute.Currency), string(dispute.Reason))
	return nil
}
