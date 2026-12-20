package billing

import (
	"context"
	"fmt"
	"log/slog"
	"math"
	"strings"
	"time"

	"github.com/stripe/stripe-go/v82"

	"github.com/LinearBits/linear-bits/shared/planaccess"
)

// Billing lifecycle mail: the three moments where silence costs money.
//
// Before this file the customer heard from us exactly once about billing — the
// Stripe receipt. Everything else happened invisibly:
//
//   - A 7-day trial (migration 146) converted to a paid subscription with no
//     warning. That is the textbook shape of a disputed charge: the customer
//     genuinely does not remember signing up, so they call their bank instead
//     of us. Stripe emits customer.subscription.trial_will_end three days out;
//     we now act on it.
//   - A failed renewal silently flipped the account to past_due and the
//     features quietly stopped working. The customer's card expired and nobody
//     told them, so it reads as the product breaking.
//   - A cancellation confirmed nothing, so "did that actually cancel?" became
//     a support ticket.
//
// Delivery is best-effort by design: a mail outage must never fail a Stripe
// webhook, because a 5xx makes Stripe retry the whole event and re-run its
// entitlement effects. Every send failure is logged and swallowed.

// LifecycleMailer sends transactional billing mail. Satisfied by
// *mail.Service; kept as an interface so billing does not depend on the mail
// implementation and so tests can assert on what was sent.
type LifecycleMailer interface {
	Available() bool
	SendNotification(ctx context.Context, to string, data LifecycleMail) error
}

// LifecycleMail mirrors mail.NotificationData. Redeclared here so this package
// does not import shared/mail; the adapter in app wiring maps between them.
type LifecycleMail struct {
	Title      string
	Message    string
	ActionURL  string
	ActionText string
	// Tone is "warning" when the customer has something to fix; empty otherwise.
	Tone string
	// Label and Reason replace the mail's "Billing" heading and its footer line
	// for mail to somebody who has no subscription of their own.
	Label  string
	Reason string
}

// SetLifecycleMailer wires transactional billing mail. Called once during app
// wiring; a nil mailer disables lifecycle mail entirely.
func (h *Handler) SetLifecycleMailer(m LifecycleMailer) { h.mailer = m }

func (h *Handler) mailEnabled() bool {
	return h.mailer != nil && h.mailer.Available()
}

// billingEmailFor resolves the address to notify for a Stripe customer. Uses
// the local profile's address (the one they sign in with) rather than the
// Stripe customer email, which can drift after a support edit in the dashboard.
func (h *Handler) billingEmailFor(ctx context.Context, customerID string) (profileID, email string) {
	if customerID == "" || h.support == nil {
		return "", ""
	}
	state, err := h.repo.GetByStripeCustomerID(ctx, customerID)
	if err != nil || state == nil {
		return "", ""
	}
	addr, err := h.support.ProfileEmail(ctx, state.ProfileID)
	if err != nil {
		slog.Warn("billing: lifecycle mail recipient lookup failed",
			"profile", state.ProfileID, "error", err)
		return state.ProfileID, ""
	}
	return state.ProfileID, strings.TrimSpace(addr)
}

// learnBillingPath is the Learn profile page's billing section (ProfilePage
// opens the section named by the hash). Learn routes no /account pages.
const learnBillingPath = "/profile#billing"

func (h *Handler) accountURL() string {
	base := strings.TrimRight(strings.TrimSpace(h.appURL), "/")
	if base == "" {
		return ""
	}
	return base + learnBillingPath
}

// sendLifecycleMail is the single guarded send path. It never returns an error:
// callers are webhook handlers whose failure would cause a Stripe retry.
func (h *Handler) sendLifecycleMail(ctx context.Context, event, to string, mail LifecycleMail) {
	if !h.mailEnabled() || strings.TrimSpace(to) == "" {
		return
	}
	if mail.ActionURL == "" {
		mail.ActionURL = h.accountURL()
	}
	if err := h.mailer.SendNotification(ctx, to, mail); err != nil {
		slog.Warn("billing: lifecycle mail failed", "event", event, "error", err)
		return
	}
	slog.Info("billing: lifecycle mail sent", "event", event)
}

// notifyTrialWillEnd warns a trialing customer before the first real charge.
// Stripe fires customer.subscription.trial_will_end three days ahead.
func (h *Handler) notifyTrialWillEnd(ctx context.Context, sub *stripe.Subscription) {
	if sub == nil || sub.Customer == nil || subscriptionEnded(sub.Status) {
		return
	}
	_, email := h.billingEmailFor(ctx, sub.Customer.ID)
	if email == "" {
		return
	}
	planName := subscriptionPlanName(sub)
	when := "soon"
	if sub.TrialEnd > 0 {
		end := time.Unix(sub.TrialEnd, 0).UTC()
		when = "on " + end.Format("January 2")
		if days := int(math.Ceil(time.Until(end).Hours() / 24)); days >= 1 {
			when = fmt.Sprintf("in %d day%s (%s)", days, plural(days), end.Format("January 2"))
		}
	}
	// Stripe sends trial_will_end whether or not the trial was already
	// cancelled. Telling someone who cancelled that their subscription "is
	// scheduled to continue" reads as a charge they thought they had stopped.
	if trialCancelledBeforeConversion(sub) {
		h.sendLifecycleMail(ctx, "trial_will_end_cancelled", email, LifecycleMail{
			Title: fmt.Sprintf("Your %s trial ends %s", planName, when),
			Message: fmt.Sprintf(
				"Your %s free trial ends %s. You already cancelled, so the subscription will not continue and you will not be charged for it.\n\n"+
					"You keep trial access until then. If you change your mind, you can keep the subscription from your billing page before the trial ends.",
				planName, when),
			ActionText: "Review billing details",
		})
		return
	}
	message := fmt.Sprintf(
		"Your %s free trial ends %s. Your subscription is scheduled to continue after the trial unless you cancel beforehand.\n\n"+
			"Review your billing page for the exact renewal price, date, and plan terms. You can change or cancel there, and you will keep trial access through the end of the trial.",
		planName, when)

	h.sendLifecycleMail(ctx, "trial_will_end", email, LifecycleMail{
		Title:      fmt.Sprintf("Your %s trial ends %s", planName, when),
		Message:    message,
		ActionText: "Review billing details",
	})
}

// trialCancelledBeforeConversion reports whether a trialing subscription is set
// to end no later than its trial, so it will never bill.
func trialCancelledBeforeConversion(sub *stripe.Subscription) bool {
	if sub == nil {
		return false
	}
	if sub.CancelAtPeriodEnd {
		return true
	}
	return sub.CancelAt > 0 && sub.TrialEnd > 0 && sub.CancelAt <= sub.TrialEnd
}

// notifyPaymentFailed tells the customer their renewal did not go through,
// while Stripe's own dunning schedule keeps retrying.
func (h *Handler) notifyPaymentFailed(ctx context.Context, inv *stripe.Invoice) {
	if inv == nil || inv.Customer == nil {
		return
	}
	// Smart Retries fire invoice.payment_failed on every attempt, days apart,
	// so the alert debounce cannot hold a dunning cycle to one page. Page on
	// the first failure; mail on the first and on the last (no retry left).
	firstAttempt := inv.AttemptCount <= 1
	if !firstAttempt && inv.NextPaymentAttempt > 0 {
		return
	}
	// The operator hears about it whether or not the customer can be mailed:
	// a failed renewal with no reachable address is the one most likely to
	// end as a dispute.
	if firstAttempt {
		h.alertPaymentFailed(ctx, inv.ID, inv.Customer.ID, inv.AmountDue, string(inv.Currency))
	}
	_, email := h.billingEmailFor(ctx, inv.Customer.ID)
	if email == "" {
		return
	}
	amount := formatMoney(inv.AmountDue, string(inv.Currency))
	retry := ""
	if inv.NextPaymentAttempt > 0 {
		retry = fmt.Sprintf(" We will try again on %s.",
			time.Unix(inv.NextPaymentAttempt, 0).UTC().Format("January 2"))
	}
	action := h.accountURL()
	if inv.HostedInvoiceURL != "" {
		// The hosted invoice page can take payment directly, which is a shorter
		// path to recovery than sending them through the account page first.
		action = inv.HostedInvoiceURL
	}
	h.sendLifecycleMail(ctx, "payment_failed", email, LifecycleMail{
		Title: "We couldn't process your payment",
		Message: fmt.Sprintf(
			"Your %s payment could not be processed.%s\n\n"+
				"Review the invoice and update your payment method to resolve the balance. Your billing page will show the current payment and access status. Your account data has not been deleted.",
			amount, retry),
		ActionURL:  action,
		ActionText: "Update payment method",
		Tone:       "warning",
	})
}

// notifyAsyncPaymentFailed tells the customer that a delayed payment (a bank
// debit, say) failed after Checkout completed. Nothing was fulfilled, and
// without this they were never told the purchase did not go through.
func (h *Handler) notifyAsyncPaymentFailed(ctx context.Context, sess *stripe.CheckoutSession) {
	if sess == nil || sess.Customer == nil {
		return
	}
	_, email := h.billingEmailFor(ctx, sess.Customer.ID)
	if email == "" {
		return
	}
	h.sendLifecycleMail(ctx, "checkout_payment_failed", email, LifecycleMail{
		Title: "Your payment did not go through",
		Message: "The payment for your recent purchase did not clear, so the purchase was not completed and nothing was added to your account.\n\n" +
			"You can try again from your billing page, with another payment method if needed.",
		ActionText: "Review billing",
		Tone:       "warning",
	})
}

// notifySubscriptionCanceled confirms a cancellation so nobody has to ask
// whether it worked.
func (h *Handler) notifySubscriptionCanceled(ctx context.Context, sub *stripe.Subscription) {
	if sub == nil || sub.Customer == nil {
		return
	}
	// A plan that still gates access (another live subscription, or a deletion
	// that was skipped as stale) has not ended, whatever this subscription did.
	state, err := h.repo.GetByStripeCustomerID(ctx, sub.Customer.ID)
	if err != nil ||
		(state != nil && EffectivePlanIDAt(state.PlanID, state.SubscriptionStatus, state.CurrentPeriodEnd, time.Now().UTC()) != PlanFree) {
		return
	}
	_, email := h.billingEmailFor(ctx, sub.Customer.ID)
	if email == "" {
		return
	}
	if state != nil && planaccess.SeatLive(state.CompanyAccessUntil, time.Now()) {
		h.sendLifecycleMail(ctx, "subscription_canceled", email, LifecycleMail{
			Title: fmt.Sprintf("Your own %s subscription has ended", subscriptionPlanName(sub)),
			Message: "You will not be charged for it again. Your company pays for your Pro, so nothing changes for you: " +
				"your access, progress, and solve history stay as they are.",
			ActionText: "Review billing and access",
		})
		return
	}
	h.sendLifecycleMail(ctx, "subscription_canceled", email, LifecycleMail{
		Title: fmt.Sprintf("Your %s subscription has ended", subscriptionPlanName(sub)),
		Message: fmt.Sprintf(
			"Your recurring %s subscription has ended, so recurring access is no longer active. No new subscription renewals will be created. Any invoice or balance already issued remains payable and is shown in Billing.\n\n"+
				"Your account, progress, and solve history remain saved. Practice now follows the free tier until you subscribe again. If you need help, reply to this email and our team will assist.",
			subscriptionPlanName(sub)),
		ActionText: "Review billing and access",
	})
}

func subscriptionPlanName(sub *stripe.Subscription) string {
	if sub == nil || sub.Items == nil {
		return "Pro"
	}
	for _, item := range sub.Items.Data {
		if item == nil || item.Price == nil {
			continue
		}
		if item.Price.Product != nil && strings.TrimSpace(item.Price.Product.Name) != "" {
			return item.Price.Product.Name
		}
		if item.Price.Nickname != "" {
			return item.Price.Nickname
		}
	}
	return "Pro"
}

func plural(n int) string {
	if n == 1 {
		return ""
	}
	return "s"
}
