package billing

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/stripe/stripe-go/v82"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// Support operations: the things a human answering a billing email needs to be
// able to do without a Stripe login.
//
// Before this file the only admin billing action was resync (see stripe_sync.go)
// and a manual plan/status override (admin.handlePatchUserBilling). Everything
// involving money — refunding a bad charge, ending a subscription for someone
// who cannot reach the Stripe portal, giving a frustrated customer a few more
// trial days — required leaving the product, which meant those actions left no
// in-app trail and could not be delegated to anyone without Stripe dashboard
// access.
//
// Design rules for everything here:
//   - Stripe stays the source of truth. These handlers call Stripe and then let
//     the resulting webhook update local state; they never fabricate an
//     entitlement change locally. (charge.refunded → revokeCharge already
//     revokes grants; customer.subscription.* already rewrites plan state.)
//   - Every action is billing-manager gated, audited, and recorded.
//   - Nothing here can move money *to* the business. Refunds only go outward,
//     and there is no "charge this customer" endpoint by design.

func (h *Handler) registerSupportOpsRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/billing/admin/payments/{id}", h.handleAdminPayments)
	mux.HandleFunc("POST /api/billing/admin/refund/{id}", h.handleAdminRefund)
	mux.HandleFunc("POST /api/billing/admin/cancel/{id}", h.handleAdminCancelSubscription)
	mux.HandleFunc("POST /api/billing/admin/trial/{id}", h.handleAdminExtendTrial)
}

// billingManager resolves the acting admin and enforces the billing-manager
// role, returning nil when it has already written the error response.
func (h *Handler) billingManager(w http.ResponseWriter, r *http.Request) *identitykit.Profile {
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return nil
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return nil
	}
	if !p.CanManageBilling() {
		httputil.WriteErr(w, http.StatusForbidden, "forbidden")
		return nil
	}
	return p
}

// refuseSelfSupport keeps money-moving support actions on the caller's own
// account owner-only, the same rule admin grants and credits follow. Ids compare
// as UUIDs: the parser also takes a hyphen-less spelling of the actor's own id.
func refuseSelfSupport(w http.ResponseWriter, actor *identitykit.Profile, r *http.Request) bool {
	target := strings.TrimSpace(r.PathValue("id"))
	targetUUID, targetErr := database.ParseUUID(target)
	actorUUID, actorErr := database.ParseUUID(strings.TrimSpace(actor.ID))
	self := (targetErr == nil && actorErr == nil && targetUUID == actorUUID) ||
		strings.EqualFold(target, strings.TrimSpace(actor.ID))
	if actor.IsPlatformOwner() || !self {
		return false
	}
	httputil.WriteErr(w, http.StatusForbidden, "only the platform owner can refund or extend their own account")
	return true
}

// targetBillingState loads the subject of a support action, writing the error
// response and returning nil when the profile is unknown.
func (h *Handler) targetBillingState(w http.ResponseWriter, r *http.Request) *BillingState {
	state, err := h.repo.GetByProfileID(r.Context(), r.PathValue("id"))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "lookup failed")
		return nil
	}
	if state == nil {
		httputil.WriteErr(w, http.StatusNotFound, "profile not found")
		return nil
	}
	return state
}

// handleAdminPayments lists a customer's recent Stripe charges alongside the
// local refund ledger. This is the "what did this person actually pay" view
// that has to exist before anyone can responsibly issue a refund.
func (h *Handler) handleAdminPayments(w http.ResponseWriter, r *http.Request) {
	actor := h.billingManager(w, r)
	if actor == nil {
		return
	}
	state := h.targetBillingState(w, r)
	if state == nil {
		return
	}

	ledger := h.refundLedger(r.Context(), state.ProfileID)
	if h.secret == "" || state.StripeCustomerID == "" {
		// No Stripe (or no customer yet) is a normal state for comped and
		// free accounts — answer with the empty history rather than an error
		// so the support panel renders instead of showing a failure.
		httputil.WriteJSON(w, http.StatusOK, adminPaymentsResponse{
			Payments:         []paymentView{},
			Refunds:          ledger,
			StripeCustomerID: state.StripeCustomerID,
		})
		return
	}

	sctx, cancel := boundStripeContext(r.Context())
	defer cancel()
	params := &stripe.ChargeListParams{Customer: stripe.String(state.StripeCustomerID)}
	const paymentPageSize = 20
	params.Limit = stripe.Int64(paymentPageSize)
	payments := make([]paymentView, 0, paymentPageSize)
	// The SDK iterator auto-pages past Limit; stop at one page so a customer
	// with years of renewals does not pull every charge on each panel open.
	for ch, err := range h.stripe.client.V1Charges.List(sctx, params) {
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusBadGateway, "could not read payment history")
			return
		}
		payments = append(payments, chargeToView(ch))
		if len(payments) >= paymentPageSize {
			break
		}
	}
	httputil.WriteJSON(w, http.StatusOK, adminPaymentsResponse{
		Payments:         payments,
		Refunds:          ledger,
		StripeCustomerID: state.StripeCustomerID,
	})
}

func (h *Handler) refundLedger(ctx context.Context, profileID string) []RefundRecord {
	if h.support == nil {
		return []RefundRecord{}
	}
	rows, err := h.support.ListRefunds(ctx, profileID, 50)
	if err != nil {
		slog.WarnContext(ctx, "billing: refund ledger read failed", "profile", profileID, "error", err)
		return []RefundRecord{}
	}
	if rows == nil {
		return []RefundRecord{}
	}
	return rows
}

// handleAdminRefund issues a Stripe refund against one charge belonging to the
// target profile's customer.
//
// Entitlement revocation is deliberately NOT done here: Stripe answers the
// refund call, then delivers charge.refunded, and the existing webhook path
// (revokeCharge) decides what to take back — including the "a partial refund
// does not revoke the whole purchase" rule that already has tests. Doing it in
// both places would double-revoke.
func (h *Handler) handleAdminRefund(w http.ResponseWriter, r *http.Request) {
	actor := h.billingManager(w, r)
	if actor == nil {
		return
	}
	if refuseSelfSupport(w, actor, r) {
		return
	}
	if h.secret == "" {
		httputil.WriteErr(w, http.StatusServiceUnavailable, ErrBillingNotConfigured.Error())
		return
	}
	state := h.targetBillingState(w, r)
	if state == nil {
		return
	}

	var body refundRequest
	if err := decodeJSONBody(r, &body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	body.ChargeID = strings.TrimSpace(body.ChargeID)
	body.Reason = strings.TrimSpace(strings.ToLower(body.Reason))
	body.Note = strings.TrimSpace(body.Note)
	if body.ChargeID == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "charge_id required")
		return
	}
	if body.Reason != "" && !stripeRefundReasons[body.Reason] {
		httputil.WriteErr(w, http.StatusBadRequest, ErrRefundReasonInvalid.Error())
		return
	}
	if body.AmountCents < 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "amount_cents cannot be negative")
		return
	}
	body.Note = truncateUTF8(body.Note, 1000)

	// Ownership check. Without it, a billing manager who can name any charge id
	// could refund a different customer's payment through this profile's URL,
	// and the ledger row would then attribute the money to the wrong account.
	ch, err := h.stripe.refreshCharge(r.Context(), body.ChargeID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusBadGateway, "could not read charge")
		return
	}
	if ch == nil || ch.Customer == nil || ch.Customer.ID == "" ||
		ch.Customer.ID != state.StripeCustomerID {
		httputil.WriteErr(w, http.StatusConflict, "charge does not belong to this profile")
		return
	}
	if ch.Status == stripe.ChargeStatusFailed {
		httputil.WriteErr(w, http.StatusConflict, "charge did not succeed; nothing to refund")
		return
	}
	remaining := ch.Amount - ch.AmountRefunded
	if ch.Refunded || remaining <= 0 {
		httputil.WriteErr(w, http.StatusConflict, "charge is already fully refunded")
		return
	}
	if body.AmountCents > remaining {
		httputil.WriteErr(w, http.StatusBadRequest,
			fmt.Sprintf("amount exceeds the %d refundable on this charge", remaining))
		return
	}
	amount := body.AmountCents
	if amount == 0 {
		amount = remaining
	}

	sctx, cancel := boundStripeContext(context.WithoutCancel(r.Context()))
	defer cancel()
	params := &stripe.RefundCreateParams{Charge: stripe.String(ch.ID), Amount: stripe.Int64(amount)}
	if body.Reason != "" {
		params.Reason = stripe.String(body.Reason)
	}
	params.AddMetadata("profile_id", state.ProfileID)
	params.AddMetadata("actor_email", actor.Email)
	// Stripe deduplicates on this key for 24h, so a double-clicked Refund button
	// or a retried request cannot refund the same money twice.
	params.SetIdempotencyKey(refundIdempotencyKey(r, ch.ID, amount))

	created, err := h.stripe.client.V1Refunds.Create(sctx, params)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusBadGateway, "refund failed at stripe")
		return
	}

	sessionID := ""
	if refs, rErr := h.chargeGrantRefs(r.Context(), ch); rErr == nil && len(refs) > 0 {
		sessionID = refs[0]
	}
	rec := RefundRecord{
		ProfileID:        state.ProfileID,
		StripeChargeID:   ch.ID,
		StripeSessionID:  sessionID,
		StripeRefundID:   created.ID,
		StripeCustomerID: state.StripeCustomerID,
		AmountCents:      created.Amount,
		Currency:         strings.ToLower(string(created.Currency)),
		Reason:           body.Reason,
		Note:             body.Note,
		Status:           string(created.Status),
		ActorProfileID:   actor.ID,
		ActorEmail:       actor.Email,
		CreatedAt:        time.Now().UTC(),
	}
	// The money has already moved. A ledger write failure is logged and the
	// refund is still reported as succeeded — telling support "it failed" would
	// invite a second refund of the same charge.
	if h.support != nil {
		writeCtx, cancelWrite := detachedWriteContext(r.Context())
		err := h.support.RecordRefund(writeCtx, rec)
		cancelWrite()
		if err != nil {
			slog.ErrorContext(r.Context(), "billing: refund issued but ledger write failed",
				"refund", created.ID, "charge", ch.ID, "profile", state.ProfileID, "error", err)
		}
	}
	h.recordSupportAudit(r, actor, SupportAuditEntry{
		Action: "billing_refund", Resource: "billing", RecordID: state.ProfileID,
		Summary: fmt.Sprintf("refunded %s %s on %s", formatMoney(created.Amount, string(created.Currency)), body.Reason, ch.ID),
		After:   mustJSON(rec),
	})

	httputil.WriteJSON(w, http.StatusOK, adminRefundResponse{Refund: rec})
}

// handleAdminCancelSubscription cancels (or un-cancels) a subscription on the
// customer's behalf. This is the escape hatch for the case that generates
// chargebacks: someone wants to stop paying, cannot reach the Stripe portal,
// and emails support instead.
func (h *Handler) handleAdminCancelSubscription(w http.ResponseWriter, r *http.Request) {
	actor := h.billingManager(w, r)
	if actor == nil {
		return
	}
	if h.secret == "" {
		httputil.WriteErr(w, http.StatusServiceUnavailable, ErrBillingNotConfigured.Error())
		return
	}
	var body cancelRequest
	if err := decodeJSONBody(r, &body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	if body.Resume && body.Immediate {
		httputil.WriteErr(w, http.StatusBadRequest, "cannot resume and cancel in the same request")
		return
	}
	if body.Resume && refuseSelfSupport(w, actor, r) {
		return
	}
	state := h.targetBillingState(w, r)
	if state == nil {
		return
	}
	subID := strings.TrimSpace(state.StripeSubscriptionID)
	if subID == "" {
		httputil.WriteErr(w, http.StatusConflict, "profile has no active stripe subscription")
		return
	}
	body.Reason = strings.TrimSpace(body.Reason)
	body.Reason = truncateUTF8(body.Reason, 500)

	sctx, cancel := boundStripeContext(context.WithoutCancel(r.Context()))
	defer cancel()
	var (
		sub    *stripe.Subscription
		err    error
		action string
	)
	switch {
	case body.Resume:
		resumeParams := &stripe.SubscriptionUpdateParams{CancelAtPeriodEnd: stripe.Bool(false)}
		sub, err = h.stripe.client.V1Subscriptions.Update(sctx, subID, resumeParams)
		action = "resumed"
	case body.Immediate:
		sub, err = h.stripe.client.V1Subscriptions.Cancel(sctx, subID, &stripe.SubscriptionCancelParams{})
		action = "canceled immediately"
	default:
		periodEndParams := &stripe.SubscriptionUpdateParams{CancelAtPeriodEnd: stripe.Bool(true)}
		sub, err = h.stripe.client.V1Subscriptions.Update(sctx, subID, periodEndParams)
		action = "set to cancel at period end"
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusBadGateway, "stripe rejected the change")
		return
	}

	// Apply the returned object right away instead of waiting for the webhook:
	// support is usually on the phone with the customer and needs the account
	// page to already be right. The webhook still arrives and is idempotent.
	applyReq, cleared := withPlanClearReport(r)
	if err := h.applySubscriptionForProfile(applyReq, state.ProfileID, sub, time.Time{}); err != nil {
		slog.WarnContext(r.Context(), "billing: local apply after support cancel failed; webhook will reconcile",
			"profile", state.ProfileID, "subscription", subID, "error", err)
	} else if ended := cleared.clearedSubscription(); ended != nil {
		// An immediate cancel clears the plan here, before Stripe's deletion
		// webhook lands, and the webhook then clears nothing and stays silent:
		// the customer who emailed support to stop paying was never told it
		// worked. Confirm it, but only when this write is the one that cleared
		// the plan. If the webhook got there first it has already mailed; if
		// this apply failed, the webhook still finds the plan on file and mails.
		h.notifySubscriptionCanceled(context.WithoutCancel(r.Context()), ended)
	}

	h.recordSupportAudit(r, actor, SupportAuditEntry{
		Action: "billing_subscription_change", Resource: "billing", RecordID: state.ProfileID,
		Summary: fmt.Sprintf("subscription %s (%s)", action, orDash(body.Reason)),
		After:   mustJSON(map[string]any{"subscription_id": subID, "action": action, "reason": body.Reason}),
	})
	httputil.WriteJSON(w, http.StatusOK, adminCancelSubscriptionResponse{
		Action:            action,
		CancelAtPeriodEnd: sub.CancelAtPeriodEnd,
		Status:            string(sub.Status),
	})
}

// handleAdminExtendTrial pushes a trialing subscription's trial end further
// out: someone is still deciding and the fair answer is more time. It refuses
// any other status. On a subscription that is already paying, setting trial_end
// starts a new trial — it suspends billing and moves the renewal date — which is
// a comp or a credit and has its own audited paths.
func (h *Handler) handleAdminExtendTrial(w http.ResponseWriter, r *http.Request) {
	actor := h.billingManager(w, r)
	if actor == nil {
		return
	}
	if refuseSelfSupport(w, actor, r) {
		return
	}
	if h.secret == "" {
		httputil.WriteErr(w, http.StatusServiceUnavailable, ErrBillingNotConfigured.Error())
		return
	}
	state := h.targetBillingState(w, r)
	if state == nil {
		return
	}
	subID := strings.TrimSpace(state.StripeSubscriptionID)
	if subID == "" {
		httputil.WriteErr(w, http.StatusConflict, "profile has no stripe subscription to extend")
		return
	}

	var body extendTrialRequest
	if err := decodeJSONBody(r, &body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	if body.Days < 1 || body.Days > maxTrialExtensionDays {
		httputil.WriteErr(w, http.StatusBadRequest,
			fmt.Sprintf("days must be between 1 and %d", maxTrialExtensionDays))
		return
	}

	current, err := h.stripe.fetchSubscriptionForBilling(r.Context(), subID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusBadGateway, "could not read subscription")
		return
	}
	opRef := trialExtensionRef(r, subID, body.Days)
	if opRef != "" && current.Metadata[trialExtensionRefKey] == opRef {
		// The first attempt landed and its response was lost. Answer with what
		// it did; extending again would hand out the days twice.
		httputil.WriteJSON(w, http.StatusOK, adminExtendTrialResponse{
			TrialEnd: time.Unix(current.TrialEnd, 0).UTC(),
			Status:   string(current.Status),
			Replayed: true,
		})
		return
	}
	if current.Status != stripe.SubscriptionStatusTrialing {
		httputil.WriteErr(w, http.StatusConflict, fmt.Sprintf(
			"this subscription is %s, not trialing, so there is no trial to extend. "+
				"Use a credit or a complimentary period for goodwill on a paid subscription.",
			orDash(string(current.Status))))
		return
	}
	// Extend from whichever is later: an unexpired trial end, or now. Extending
	// from a trial end that has already passed would silently hand out fewer
	// days than the operator asked for.
	base := time.Now().UTC()
	if current.TrialEnd > 0 {
		if trialEnd := time.Unix(current.TrialEnd, 0).UTC(); trialEnd.After(base) {
			base = trialEnd
		}
	}
	newEnd := base.AddDate(0, 0, body.Days)

	sctx, cancel := boundStripeContext(context.WithoutCancel(r.Context()))
	updateParams := &stripe.SubscriptionUpdateParams{
		TrialEnd: stripe.Int64(newEnd.Unix()),
		// Without this, moving trial_end on an active subscription can bill a
		// proration immediately — the opposite of the goodwill intended.
		ProrationBehavior: stripe.String("none"),
	}
	if opRef != "" {
		updateParams.AddMetadata(trialExtensionRefKey, opRef)
		updateParams.SetIdempotencyKey(opRef)
	}
	sub, err := h.stripe.client.V1Subscriptions.Update(sctx, subID, updateParams)
	cancel()
	if err != nil {
		// Two requests with one key raced and computed trial ends a second
		// apart: Stripe kept the first and refused the second for reusing the
		// key with different parameters. Nothing was applied twice.
		var stripeErr *stripe.Error
		if errors.As(err, &stripeErr) && stripeErr.Type == stripe.ErrorTypeIdempotency {
			httputil.WriteErr(w, http.StatusConflict,
				"this extension is already being applied; refresh to see the new trial end")
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusBadGateway, "stripe rejected the trial change")
		return
	}
	if err := h.applySubscriptionForProfile(r, state.ProfileID, sub, time.Time{}); err != nil {
		slog.WarnContext(r.Context(), "billing: local apply after trial extension failed; webhook will reconcile",
			"profile", state.ProfileID, "subscription", subID, "error", err)
	}

	h.recordSupportAudit(r, actor, SupportAuditEntry{
		Action: "billing_trial_extend", Resource: "billing", RecordID: state.ProfileID,
		Summary: fmt.Sprintf("extended trial by %d days to %s (%s)",
			body.Days, newEnd.Format(time.DateOnly), orDash(strings.TrimSpace(body.Reason))),
		After: mustJSON(map[string]any{"subscription_id": subID, "days": body.Days, "trial_end": newEnd}),
	})
	httputil.WriteJSON(w, http.StatusOK, adminExtendTrialResponse{
		TrialEnd: newEnd,
		Status:   string(sub.Status),
	})
}
