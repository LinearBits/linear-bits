package billing

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/stripe/stripe-go/v82"
	"github.com/stripe/stripe-go/v82/webhook"

	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/telemetry"
)

// detachedWriteTimeout bounds a write that must land after the request that
// caused it has gone: a webhook claim's finalization (otherwise the applied
// event stays leased until Stripe retries past the stale window), and the
// ledger and audit rows behind a support action Stripe has already applied.
const detachedWriteTimeout = 5 * time.Second

// Two Stripe fetches (7s each) plus profile-lock DB unwind. Detached from the
// HTTP client so a disconnect cannot release the claim mid-write.
const webhookApplyTimeout = 2*stripeCallTimeout + 8*time.Second

// Refund and dispute handling reads the charge, its Checkout Sessions, invoice
// payments, the invoice and the subscription in sequence: six to eight Stripe
// calls, which a two-call budget cut off on every retry once Stripe slowed.
// The apply context is detached, so the event still commits (and the retry
// is answered as a duplicate) when the 25s route deadline answers first.
const webhookChargeApplyTimeout = 8*stripeCallTimeout + 8*time.Second

func webhookApplyTimeoutFor(eventType string) time.Duration {
	switch eventType {
	case "charge.refunded", "charge.dispute.created":
		return webhookChargeApplyTimeout
	}
	return webhookApplyTimeout
}

// detachedWriteContext outlives parent's cancellation for detachedWriteTimeout.
func detachedWriteContext(parent context.Context) (context.Context, context.CancelFunc) {
	if parent == nil {
		parent = context.Background()
	}
	return context.WithTimeout(context.WithoutCancel(parent), detachedWriteTimeout)
}

func webhookApplyContext(parent context.Context, eventType string) (context.Context, context.CancelFunc) {
	if parent == nil {
		parent = context.Background()
	}
	return context.WithTimeout(context.WithoutCancel(parent), webhookApplyTimeoutFor(eventType))
}

// webhookFailureStore keeps a failed apply on record instead of deleting its
// claim. Optional on Store so the focused test fakes keep compiling; the
// Postgres repository implements it.
type webhookFailureStore interface {
	FailWebhookEvent(ctx context.Context, eventID, claimToken, reason string) error
}

var _ webhookFailureStore = (*Repository)(nil)

// releaseWebhookClaim hands a claim back after a failed apply. Deleting the row
// left no trace of the failure: the opsalert backlog check, the ops dashboard
// and Admin → Webhooks all look for status 'failed', so an event that failed on
// every Stripe retry until Stripe gave up was invisible to everyone.
func (h *Handler) releaseWebhookClaim(parent context.Context, eventID, claimToken, reason string) error {
	ctx, cancel := detachedWriteContext(parent)
	defer cancel()
	if failures, ok := h.repo.(webhookFailureStore); ok {
		return failures.FailWebhookEvent(ctx, eventID, claimToken, reason)
	}
	return h.repo.ReleaseWebhookEvent(ctx, eventID, claimToken)
}

func webhookFailureReason(code int, err error) string {
	if err != nil {
		return fmt.Sprintf("HTTP %d: %v", code, err)
	}
	return fmt.Sprintf("HTTP %d: invalid event payload", code)
}

func (h *Handler) completeWebhookClaim(parent context.Context, eventID, claimToken string) error {
	ctx, cancel := detachedWriteContext(parent)
	defer cancel()
	return h.repo.MarkWebhookEventProcessed(ctx, eventID, claimToken)
}

func (h *Handler) handleWebhook(w http.ResponseWriter, r *http.Request) {
	if !h.WebhookEnabled() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "webhook not configured")
		return
	}
	payload, err := io.ReadAll(io.LimitReader(r.Body, 1<<20))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "could not read body")
		return
	}
	// Signature verification stays strict. Prefer matching the Dashboard
	// webhook endpoint API version to stripe.APIVersion (2025-08-27.basil) —
	// see backend/.env.example. Until every live endpoint is
	// aligned, tolerate a version mismatch and re-fetch Stripe objects at the
	// SDK API version before granting (see applyWebhookEvent).
	event, err := webhook.ConstructEventWithOptions(
		payload,
		r.Header.Get("Stripe-Signature"),
		h.whSec,
		webhook.ConstructEventOptions{IgnoreAPIVersionMismatch: true},
	)
	if err != nil {
		slog.WarnContext(r.Context(), "billing: webhook rejected",
			"error", err,
			"sdk_api_version", stripe.APIVersion)
		telemetry.BillingEvent(r.Context(), "webhook_signature_rejected", "", "failure", "reason", "invalid_signature")
		httputil.WriteErr(w, http.StatusBadRequest, "invalid signature")
		return
	}

	// Claim the event row before applying. Apply-then-record let two concurrent
	// deliveries of one event both observe "not processed" and both apply it,
	// double-granting. The status-bearing claim also distinguishes a completed
	// duplicate from unfinished work and leases abandoned claims after a crash.
	claimToken, err := newWebhookClaimToken()
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "webhook processing failed")
		return
	}
	claimed, err := h.repo.TryRecordWebhookEvent(r.Context(), event.ID, string(event.Type), claimToken)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "webhook processing failed")
		return
	}
	if !claimed {
		processed, processedErr := h.repo.WebhookEventProcessed(r.Context(), event.ID)
		if processedErr != nil {
			httputil.LogAndWriteErrForRequest(w, r, processedErr, http.StatusInternalServerError, "webhook processing failed")
			return
		}
		if processed {
			slog.InfoContext(r.Context(), "billing: duplicate webhook ignored", "event", event.ID, "type", event.Type)
			w.WriteHeader(http.StatusOK)
			return
		}
		// Another delivery owns a live claim, or the process that owned it died.
		// Do not ACK an unfinished event: Stripe must retry until the first worker
		// commits it or the lease expires and a new worker can reclaim it.
		slog.WarnContext(r.Context(), "billing: webhook claim still processing", "event", event.ID, "type", event.Type)
		httputil.WriteErr(w, http.StatusServiceUnavailable, "webhook still processing")
		return
	}

	slog.InfoContext(r.Context(), "billing: webhook", "event", event.ID, "type", event.Type, "api_version", event.APIVersion)

	applyCtx, cancelApply := webhookApplyContext(r.Context(), string(event.Type))
	defer cancelApply()
	if code, err := h.applyWebhookEvent(r.WithContext(applyCtx), event); err != nil || code != 0 {
		// Hand the claim back so Stripe's retry can apply the event; leaving it
		// recorded would turn a transient failure into a permanently dropped
		// grant. The effects themselves are idempotent, so a retry is safe.
		if code == 0 {
			code = http.StatusInternalServerError
		}
		telemetry.BillingEvent(r.Context(), "webhook_failed", "", "failure", "stripe_event_type", string(event.Type), "status", code)
		if relErr := h.releaseWebhookClaim(r.Context(), event.ID, claimToken, webhookFailureReason(code, err)); relErr != nil {
			slog.ErrorContext(r.Context(), "billing: release webhook claim failed", "event", event.ID, "error", relErr)
		}
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, code, "webhook processing failed")
			return
		}
		httputil.WriteErr(w, code, "invalid event payload")
		return
	}
	telemetry.BillingEvent(r.Context(), "webhook_"+strings.ReplaceAll(string(event.Type), ".", "_"), "", "ok", "stripe_event_type", string(event.Type))
	if err := h.completeWebhookClaim(r.Context(), event.ID, claimToken); err != nil {
		// Effects are designed to be idempotent. Release the claim so a retry can
		// both replay them and persist the missing completion marker rather than
		// leaving a permanently ambiguous processing row.
		reason := webhookFailureReason(http.StatusInternalServerError, fmt.Errorf("completion not recorded: %w", err))
		if relErr := h.releaseWebhookClaim(r.Context(), event.ID, claimToken, reason); relErr != nil {
			slog.ErrorContext(r.Context(), "billing: release uncommitted webhook claim failed",
				"event", event.ID, "error", relErr)
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "webhook processing failed")
		return
	}
	w.WriteHeader(http.StatusOK)
}

func newWebhookClaimToken() (string, error) {
	buf := make([]byte, 24)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(buf), nil
}

// checkoutSessionPaid reports whether a session's money actually moved (or no
// payment was required). Unpaid sessions — payment or subscription — must wait
// for async_payment_succeeded; trials/full discounts use no_payment_required.
func checkoutSessionPaid(sess *stripe.CheckoutSession) bool {
	if sess == nil {
		return false
	}
	switch sess.PaymentStatus {
	case stripe.CheckoutSessionPaymentStatusPaid,
		stripe.CheckoutSessionPaymentStatusNoPaymentRequired:
		return true
	default:
		return false
	}
}

// applyWebhookEvent performs the effect of one event. It returns (0, nil) on
// success; otherwise the HTTP status to answer with and, for server faults, the
// underlying error.
func (h *Handler) applyWebhookEvent(r *http.Request, event stripe.Event) (int, error) {
	var prefetchedCharge *stripe.Charge
	if h.company != nil {
		var handled bool
		var code int
		var err error
		if handled, prefetchedCharge, code, err = h.company.applyWebhookEvent(r, event); handled {
			return code, err
		}
	}
	switch event.Type {
	case "checkout.session.completed", "checkout.session.async_payment_succeeded":
		var sess stripe.CheckoutSession
		if err := json.Unmarshal(event.Data.Raw, &sess); err != nil {
			//nolint:nilerr // 400 rejects malformed Stripe payload without retry
			return http.StatusBadRequest, nil
		}
		// Re-fetch at the SDK API version so payment_status / subscription /
		// metadata are not taken from a mismatched Dashboard event shape.
		// Skip when Stripe isn't configured (unit tests feed synthetic sessions).
		if h.secret != "" && sess.ID != "" {
			fetched, err := h.stripe.refreshCheckoutSession(r.Context(), sess.ID)
			if err != nil {
				return http.StatusBadGateway, err
			}
			sess = *fetched
		}
		// Delayed payment methods complete the session before the money moves.
		// Fulfilling here would grant entitlements for a payment that may never
		// clear; async_payment_succeeded fulfils it once it does.
		if !checkoutSessionPaid(&sess) {
			slog.InfoContext(r.Context(), "billing: checkout session not paid, deferring fulfilment",
				"session", sess.ID, "payment_status", sess.PaymentStatus)
			return 0, nil
		}
		if err := h.applyCheckoutSession(r, &sess); err != nil {
			return http.StatusInternalServerError, err
		}
		if err := h.recordPromoCheckoutCompleted(r.Context(), &sess); err != nil {
			return http.StatusInternalServerError, err
		}
	case "checkout.session.async_payment_failed":
		var sess stripe.CheckoutSession
		if err := json.Unmarshal(event.Data.Raw, &sess); err != nil {
			//nolint:nilerr // 400 rejects malformed Stripe payload without retry
			return http.StatusBadRequest, nil
		}
		slog.WarnContext(r.Context(), "billing: async checkout payment failed", "session", sess.ID)
		h.notifyAsyncPaymentFailed(r.Context(), &sess)
	case "customer.subscription.created", "customer.subscription.updated":
		var sub stripe.Subscription
		if err := json.Unmarshal(event.Data.Raw, &sub); err != nil {
			//nolint:nilerr // 400 rejects malformed Stripe payload without retry
			return http.StatusBadRequest, nil
		}
		eventAt := time.Unix(event.Created, 0).UTC()
		// The snapshot re-reads Stripe, so a late update can find the plan
		// subscription already ended and clear it before the deletion event
		// does; that deletion then clears nothing and stays silent.
		applyReq, cleared := withPlanClearReport(r)
		if err := h.applySubscription(applyReq, &sub, eventAt); err != nil {
			return billingApplyStatus(err), err
		}
		if err := h.recordPromoSubscriptionOutcome(r.Context(), &sub, false); err != nil {
			return http.StatusInternalServerError, err
		}
		if ended := cleared.clearedSubscription(); ended != nil {
			h.notifySubscriptionCanceled(r.Context(), ended)
		}
	case "customer.subscription.deleted":
		var sub stripe.Subscription
		if err := json.Unmarshal(event.Data.Raw, &sub); err != nil {
			//nolint:nilerr // 400 rejects malformed Stripe payload without retry
			return http.StatusBadRequest, nil
		}
		// Re-fetch so customer/metadata resolve even when the deleted event is
		// a thin id-only payload from an older endpoint version.
		if h.secret != "" && strings.TrimSpace(sub.ID) != "" {
			sctx, cancel := boundStripeContext(r.Context())
			fetched, err := h.stripe.client.V1Subscriptions.Retrieve(sctx, sub.ID, &stripe.SubscriptionRetrieveParams{})
			cancel()
			if err != nil {
				// Thin id-only deleted events cannot resolve a profile; ACK'ing
				// would permanently skip clearing the plan. Retry via 502.
				if !subscriptionHasClearHints(&sub) {
					return http.StatusBadGateway, err
				}
				slog.WarnContext(r.Context(), "billing: deleted subscription refresh failed; using event payload",
					"subscription", sub.ID, "error", err)
			} else if fetched != nil {
				sub = *fetched
			}
		}
		clearReq, cleared := withPlanClearReport(r)
		if err := h.clearSubscriptionForEvent(clearReq, &sub, time.Unix(event.Created, 0).UTC()); err != nil {
			return billingApplyStatus(err), err
		}
		if err := h.recordPromoSubscriptionOutcome(r.Context(), &sub, true); err != nil {
			return http.StatusInternalServerError, err
		}
		// Mailed only when this event's own write ended the plan. An add-on
		// bought through Checkout is its own subscription, and a duplicate or
		// stale plan subscription is not the one on file: neither clears the
		// plan, so neither tells a still-paying subscriber it has ended. Nor does
		// a deletion that support's cancel (or a late update) already applied:
		// that writer cleared it, and confirmed it (notifySubscriptionCanceled
		// re-checks access).
		if ended := cleared.clearedSubscription(); ended != nil {
			h.notifySubscriptionCanceled(r.Context(), ended)
		}
	case "customer.subscription.trial_will_end":
		// Stripe fires this three days before the first real charge. Acting on
		// it is the single highest-leverage anti-dispute measure available:
		// nothing else in the system tells a trialing customer that money is
		// about to move. Mail failure is swallowed inside notifyTrialWillEnd,
		// so this branch cannot make Stripe retry the event.
		var sub stripe.Subscription
		if err := json.Unmarshal(event.Data.Raw, &sub); err != nil {
			//nolint:nilerr // 400 rejects malformed Stripe payload without retry
			return http.StatusBadRequest, nil
		}
		h.notifyTrialWillEnd(r.Context(), &sub)
	case "invoice.payment_failed":
		var inv stripe.Invoice
		if err := json.Unmarshal(event.Data.Raw, &inv); err != nil {
			//nolint:nilerr // 400 rejects malformed Stripe payload without retry
			return http.StatusBadRequest, nil
		}
		var eventAt time.Time
		if event.Created > 0 {
			eventAt = time.Unix(event.Created, 0).UTC()
		}
		if h.secret != "" {
			fetched, err := h.stripe.refreshInvoice(r.Context(), inv.ID)
			if err != nil {
				// A delayed failure can arrive after the invoice was paid. Never
				// downgrade from the stale event body when the authoritative read
				// is unavailable; Stripe will retry this 502 delivery.
				return http.StatusBadGateway, err
			}
			if fetched == nil {
				return http.StatusBadGateway, fmt.Errorf("stripe invoice %s fetch returned no object", inv.ID)
			}
			inv = *fetched
			if inv.Status == stripe.InvoiceStatusPaid || inv.Status == stripe.InvoiceStatusVoid {
				// markInvoicePastDue logs and ignores a settled invoice.
				if err := h.markInvoicePastDueAt(r, &inv, eventAt); err != nil {
					return http.StatusInternalServerError, err
				}
				return 0, nil
			}
			subID := invoiceSubscriptionID(&inv)
			if subID == "" {
				slog.InfoContext(r.Context(), "billing: invoice payment failed without a subscription",
					"invoice", inv.ID)
				h.notifyPaymentFailed(r.Context(), &inv)
				return 0, nil
			}
			// Current subscription status is authoritative for dunning recovery.
			// applySubscription re-fetches once to resolve the profile, then once
			// more while holding the profile event lock before committing.
			if err := h.applySubscription(r, &stripe.Subscription{ID: subID}, eventAt); err != nil {
				return billingApplyStatus(err), err
			}
			// Mailed only after the apply succeeds: a failed apply releases the
			// claim, and Stripe's retry must not mail the customer and alert ops
			// a second time.
			h.notifyPaymentFailed(r.Context(), &inv)
			return 0, nil
		}
		if invoiceSubscriptionID(&inv) == "" {
			attachInvoiceSubscription(&inv, legacyInvoiceSubscriptionID(event.Data.Raw))
		}
		if err := h.markInvoicePastDueAt(r, &inv, eventAt); err != nil {
			return http.StatusInternalServerError, err
		}
	case "charge.refunded":
		var ch stripe.Charge
		if err := json.Unmarshal(event.Data.Raw, &ch); err != nil {
			//nolint:nilerr // 400 rejects malformed Stripe payload without retry
			return http.StatusBadRequest, nil
		}
		if h.secret != "" && ch.ID != "" {
			fetched, err := h.stripe.refreshCharge(r.Context(), ch.ID)
			if err != nil {
				// Without a PaymentIntent we cannot resolve grant refs; ACK'ing
				// would leave paid entitlements after the refund.
				if !chargeHasRevokeHints(&ch) {
					return http.StatusBadGateway, err
				}
				slog.WarnContext(r.Context(), "billing: charge refresh failed; using event payload",
					"charge", ch.ID, "error", err)
			} else if fetched != nil {
				ch = *fetched
			}
		}
		if err := h.revokeCharge(r, &ch, "refund"); err != nil {
			return http.StatusInternalServerError, err
		}
	case "charge.dispute.created":
		var dispute stripe.Dispute
		if err := json.Unmarshal(event.Data.Raw, &dispute); err != nil {
			//nolint:nilerr // 400 rejects malformed Stripe payload without retry
			return http.StatusBadRequest, nil
		}
		if dispute.Charge == nil || dispute.Charge.ID == "" {
			slog.WarnContext(r.Context(), "billing: dispute without charge", "dispute", dispute.ID)
			return 0, nil
		}
		// Dispute payloads often nest a thin charge (id only). Expand via Get
		// so PaymentIntent / customer are present for grant revocation; reuse
		// the charge already fetched while routing company disputes.
		if prefetchedCharge != nil && prefetchedCharge.ID == dispute.Charge.ID {
			dispute.Charge = prefetchedCharge
		} else if h.secret != "" {
			fetched, err := h.stripe.refreshCharge(r.Context(), dispute.Charge.ID)
			if err != nil {
				if !chargeHasRevokeHints(dispute.Charge) {
					return http.StatusBadGateway, err
				}
				slog.WarnContext(r.Context(), "billing: dispute charge refresh failed; using event payload",
					"charge", dispute.Charge.ID, "error", err)
			} else if fetched != nil {
				dispute.Charge = fetched
			}
		}
		if err := h.revokeChargeWithMovement(r, dispute.Charge, "dispute", dispute.ID, dispute.Amount); err != nil {
			return http.StatusInternalServerError, err
		}
		h.alertDispute(r.Context(), dispute.ID, dispute.Charge.ID, dispute.Amount, string(dispute.Currency), string(dispute.Reason))
	default:
		slog.InfoContext(r.Context(), "billing: unhandled webhook event type acknowledged",
			"event", event.ID, "type", event.Type)
	}
	return 0, nil
}

func billingApplyStatus(err error) int {
	var fetchErr *stripeFetchError
	if errors.As(err, &fetchErr) {
		return http.StatusBadGateway
	}
	return http.StatusInternalServerError
}

// subscriptionHasClearHints reports whether the event body already carries
// enough identity to resolve a profile without a live Stripe Get.
func subscriptionHasClearHints(sub *stripe.Subscription) bool {
	if sub == nil {
		return false
	}
	if sub.Metadata != nil && strings.TrimSpace(sub.Metadata["profile_id"]) != "" {
		return true
	}
	return sub.Customer != nil && strings.TrimSpace(sub.Customer.ID) != ""
}

// chargeHasRevokeHints reports whether the event body already carries a
// PaymentIntent (needed to list Checkout Sessions for grant refs).
func chargeHasRevokeHints(ch *stripe.Charge) bool {
	return ch != nil && ch.PaymentIntent != nil && strings.TrimSpace(ch.PaymentIntent.ID) != ""
}
