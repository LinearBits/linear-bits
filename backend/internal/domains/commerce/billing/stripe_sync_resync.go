package billing

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/stripe/stripe-go/v82"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

// adminResyncRequest optionally names the Stripe object to pull when the
// profile has no stripe_subscription_id yet (missed checkout webhook).
type adminResyncRequest struct {
	SubscriptionID    string `json:"subscription_id"`
	CheckoutSessionID string `json:"checkout_session_id"`
}

// handleAdminResync re-fetches a user's subscription from Stripe and rewrites
// the local billing state from it — the fix for drift when a webhook was missed.
// Billing-managers only. Refunds are intentionally not offered here: money
// movement stays in the Stripe dashboard.
//
// Body (optional JSON):
//
//	{"subscription_id":"sub_..."} or {"checkout_session_id":"cs_..."}
//
// When omitted, uses stripe_subscription_id on file, else lists active
// subscriptions for the profile's stripe_customer_id.
func (h *Handler) handleAdminResync(w http.ResponseWriter, r *http.Request) {
	p := h.billingManager(w, r)
	if p == nil {
		return
	}
	if h.secret == "" {
		httputil.WriteErr(w, http.StatusServiceUnavailable, ErrBillingNotConfigured.Error())
		return
	}
	targetID := r.PathValue("id")
	state, err := h.repo.GetByProfileID(r.Context(), targetID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "lookup failed")
		return
	}
	if state == nil {
		httputil.WriteErr(w, http.StatusNotFound, "profile not found")
		return
	}

	var body adminResyncRequest
	if r.Body != nil {
		dec := json.NewDecoder(io.LimitReader(r.Body, 1<<16))
		if err := dec.Decode(&body); err != nil && !errors.Is(err, io.EOF) {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
			return
		}
	}

	subID, err := h.resolveResyncSubscriptionID(r, state, body)
	if err != nil {
		var fetchErr *stripeFetchError
		if errors.As(err, &fetchErr) {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusBadGateway, err.Error())
			return
		}
		httputil.WriteErr(w, http.StatusConflict, err.Error())
		return
	}
	sctx, cancel := boundStripeContext(r.Context())
	defer cancel()
	sub, err := h.stripe.client.V1Subscriptions.Retrieve(sctx, subID, &stripe.SubscriptionRetrieveParams{})
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusBadGateway, "stripe fetch failed")
		return
	}
	if err := h.assertResyncSubscriptionOwned(state, sub); err != nil {
		httputil.WriteErr(w, http.StatusConflict, err.Error())
		return
	}
	if err := h.applySubscriptionForProfile(r, targetID, sub, time.Time{}); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "apply failed")
		return
	}
	updated, err := h.repo.GetByProfileID(r.Context(), targetID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "read failed")
		return
	}
	afterPayload := map[string]any{"subscription_id": subID}
	if updated != nil {
		afterPayload["plan_id"] = updated.PlanID
		afterPayload["subscription_status"] = updated.SubscriptionStatus
	}
	after, _ := json.Marshal(afterPayload)
	h.recordSupportAudit(r, p, SupportAuditEntry{
		Action:   "billing_resync",
		Resource: "billing",
		RecordID: targetID,
		Summary:  fmt.Sprintf("resynced Stripe subscription %s", subID),
		After:    after,
	})
	httputil.WriteJSON(w, http.StatusOK, updated)
}

func (h *Handler) resolveResyncSubscriptionID(r *http.Request, state *BillingState, body adminResyncRequest) (string, error) {
	if id := strings.TrimSpace(body.SubscriptionID); id != "" {
		return id, nil
	}
	if csID := strings.TrimSpace(body.CheckoutSessionID); csID != "" {
		sctx, cancel := boundStripeContext(r.Context())
		defer cancel()
		sess, err := h.stripe.client.V1CheckoutSessions.Retrieve(sctx, csID, &stripe.CheckoutSessionRetrieveParams{})
		if err != nil {
			return "", &stripeFetchError{msg: "checkout session fetch failed", err: err}
		}
		if sess.Subscription == nil || strings.TrimSpace(sess.Subscription.ID) == "" {
			return "", fmt.Errorf("checkout session has no subscription")
		}
		if err := validateResyncCheckoutOwnership(state, sess); err != nil {
			return "", err
		}
		// Carry the verified customer into the later subscription ownership
		// assertion without mutating the profile before all checks pass. The
		// transactionally applied subscription snapshot performs the durable bind.
		if state != nil && sess.Customer != nil {
			state.StripeCustomerID = strings.TrimSpace(sess.Customer.ID)
		}
		return sess.Subscription.ID, nil
	}
	if state != nil {
		if id := strings.TrimSpace(state.StripeSubscriptionID); id != "" {
			return id, nil
		}
		if cust := strings.TrimSpace(state.StripeCustomerID); cust != "" {
			if id := h.firstActiveSubscriptionID(r, cust); id != "" {
				return id, nil
			}
		}
	}
	return "", fmt.Errorf("no stripe subscription on file; pass subscription_id or checkout_session_id")
}

func validateResyncCheckoutOwnership(state *BillingState, sess *stripe.CheckoutSession) error {
	if state == nil || sess == nil {
		return fmt.Errorf("checkout session ownership cannot be verified")
	}
	profileID := strings.TrimSpace(state.ProfileID)
	confirmed := false
	if ref := strings.TrimSpace(sess.ClientReferenceID); ref != "" {
		if ref != profileID {
			return fmt.Errorf("checkout session belongs to a different profile")
		}
		confirmed = true
	}
	if sess.Metadata != nil {
		if meta := strings.TrimSpace(sess.Metadata["profile_id"]); meta != "" {
			if meta != profileID {
				return fmt.Errorf("checkout session belongs to a different profile")
			}
			confirmed = true
		}
	}
	sessionCustomer := ""
	if sess.Customer != nil {
		sessionCustomer = strings.TrimSpace(sess.Customer.ID)
	}
	if sessionCustomer == "" {
		return fmt.Errorf("checkout session has no customer")
	}
	if current := strings.TrimSpace(state.StripeCustomerID); current != "" {
		if current != sessionCustomer {
			return fmt.Errorf("checkout session belongs to a different stripe customer")
		}
		confirmed = true
	}
	if !confirmed {
		return fmt.Errorf("checkout session ownership cannot be verified")
	}
	return nil
}

// assertResyncSubscriptionOwned rejects attaching a subscription that clearly
// belongs to another Stripe customer / profile metadata.
func (h *Handler) assertResyncSubscriptionOwned(state *BillingState, sub *stripe.Subscription) error {
	if state == nil || sub == nil {
		return fmt.Errorf("subscription ownership cannot be verified")
	}
	confirmed := false
	if sub.Metadata != nil {
		if meta := strings.TrimSpace(sub.Metadata["profile_id"]); meta != "" {
			if meta != state.ProfileID {
				return fmt.Errorf("subscription belongs to a different profile")
			}
			confirmed = true
		}
	}
	custOnFile := strings.TrimSpace(state.StripeCustomerID)
	if custOnFile != "" {
		if sub.Customer == nil || strings.TrimSpace(sub.Customer.ID) == "" {
			return fmt.Errorf("subscription customer cannot be verified")
		}
		if cust := strings.TrimSpace(sub.Customer.ID); cust != custOnFile {
			return fmt.Errorf("subscription belongs to a different stripe customer")
		}
		confirmed = true
	}
	if !confirmed {
		return fmt.Errorf("subscription ownership cannot be verified")
	}
	return nil
}

func (h *Handler) firstActiveSubscriptionID(r *http.Request, customerID string) string {
	pick := func(status string) string {
		sctx, cancel := boundStripeContext(r.Context())
		defer cancel()
		params := &stripe.SubscriptionListParams{
			Customer: stripe.String(customerID),
			Status:   stripe.String(status),
		}
		params.Limit = stripe.Int64(10)
		params.AddExpand("data.items.data.price")
		var fallback string
		for sub, err := range h.stripe.client.V1Subscriptions.List(sctx, params) {
			if err != nil {
				slog.WarnContext(r.Context(), "billing: list customer subscriptions failed",
					"customer", customerID, "status", status, "error", err)
				break
			}
			if sub == nil || strings.TrimSpace(sub.ID) == "" {
				continue
			}
			if h.subscriptionHasPlanPrice(r, sub) {
				return sub.ID
			}
			if fallback == "" {
				fallback = sub.ID
			}
		}
		return fallback
	}
	if id := pick(string(stripe.SubscriptionStatusActive)); id != "" {
		return id
	}
	return pick(string(stripe.SubscriptionStatusTrialing))
}

func (h *Handler) subscriptionHasPlanPrice(r *http.Request, sub *stripe.Subscription) bool {
	if sub == nil || sub.Items == nil {
		return false
	}
	for _, item := range sub.Items.Data {
		if item == nil || item.Price == nil {
			continue
		}
		if h.planIDFromPrice(r, item.Price.ID) != PlanFree {
			return true
		}
	}
	return false
}
