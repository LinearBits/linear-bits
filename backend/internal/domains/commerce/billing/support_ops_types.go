package billing

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/stripe/stripe-go/v82"
)

// RefundRecord is one row of the refund ledger (migration 158).
type RefundRecord struct {
	ID               string    `json:"id"`
	ProfileID        string    `json:"profile_id"`
	StripeChargeID   string    `json:"stripe_charge_id"`
	StripeSessionID  string    `json:"stripe_session_id,omitempty"`
	StripeRefundID   string    `json:"stripe_refund_id"`
	StripeCustomerID string    `json:"stripe_customer_id"`
	AmountCents      int64     `json:"amount_cents"`
	Currency         string    `json:"currency"`
	Reason           string    `json:"reason"`
	Note             string    `json:"note"`
	Status           string    `json:"status"`
	ActorProfileID   string    `json:"actor_profile_id,omitempty"`
	ActorEmail       string    `json:"actor_email,omitempty"`
	CreatedAt        time.Time `json:"created_at"`
}

// SupportAuditEntry is the audit trail row written for every money-touching
// support action. Kept structurally identical to admin.auditEntry so both land
// in platform.audit_logs; billing cannot import admin without a cycle.
type SupportAuditEntry struct {
	ActorProfileID string
	ActorEmail     string
	ActorRole      string
	Action         string
	Resource       string
	RecordID       string
	Summary        string
	After          json.RawMessage
	IP             string
	UserAgent      string
	RequestID      string
}

// SupportOpsStore persists the refund ledger and audit trail. Injected rather
// than folded into Store so the many billing handler tests that fake Store are
// unaffected; a nil store degrades to "Stripe call still happens, ledger row is
// skipped and logged" rather than blocking a refund a customer is waiting on.
type SupportOpsStore interface {
	RecordRefund(ctx context.Context, rec RefundRecord) error
	ListRefunds(ctx context.Context, profileID string, limit int) ([]RefundRecord, error)
	RecordSupportAudit(ctx context.Context, e SupportAuditEntry) error
	// ProfileEmail resolves the sign-in address for lifecycle mail. The local
	// address is authoritative over the Stripe customer email, which drifts
	// whenever anyone edits the customer in the Stripe dashboard.
	ProfileEmail(ctx context.Context, profileID string) (string, error)
	// RecordSubscriptionEvent appends one status transition (migration 159).
	RecordSubscriptionEvent(ctx context.Context, ev SubscriptionEvent) error
}

// SubscriptionEvent is one observed status transition. Append-only history for
// the trial funnel and churn; never read for an entitlement decision.
type SubscriptionEvent struct {
	ProfileID            string
	Status               string
	PreviousStatus       string
	PlanID               string
	PreviousPlan         string
	StripeSubscriptionID string
}

var (
	// ErrRefundReasonInvalid mirrors Stripe's enumerated refund reasons.
	ErrRefundReasonInvalid = errors.New("reason must be one of duplicate, fraudulent, requested_by_customer")
	// ErrNoStripeCustomer is returned when a profile has never checked out.
	ErrNoStripeCustomer = errors.New("profile has no stripe customer")
)

// stripeRefundReasons is the closed set Stripe accepts. An empty reason is
// allowed and sends no reason at all.
var stripeRefundReasons = map[string]bool{
	"duplicate":             true,
	"fraudulent":            true,
	"requested_by_customer": true,
}

// paymentView is one charge as support needs to see it: enough to decide
// whether to refund, and never any card data beyond the last four Stripe
// already exposes on the charge.
type paymentView struct {
	ChargeID        string    `json:"charge_id"`
	AmountCents     int64     `json:"amount_cents"`
	RefundedCents   int64     `json:"refunded_cents"`
	RefundableCents int64     `json:"refundable_cents"`
	Currency        string    `json:"currency"`
	Status          string    `json:"status"`
	Description     string    `json:"description,omitempty"`
	ReceiptURL      string    `json:"receipt_url,omitempty"`
	Disputed        bool      `json:"disputed"`
	Refunded        bool      `json:"refunded"`
	Brand           string    `json:"brand,omitempty"`
	Last4           string    `json:"last4,omitempty"`
	CreatedAt       time.Time `json:"created_at"`
}

func chargeToView(ch *stripe.Charge) paymentView {
	if ch == nil {
		return paymentView{}
	}
	v := paymentView{
		ChargeID:      ch.ID,
		AmountCents:   ch.Amount,
		RefundedCents: ch.AmountRefunded,
		Currency:      strings.ToLower(string(ch.Currency)),
		Status:        string(ch.Status),
		Description:   ch.Description,
		ReceiptURL:    ch.ReceiptURL,
		Disputed:      ch.Disputed,
		Refunded:      ch.Refunded,
		CreatedAt:     time.Unix(ch.Created, 0).UTC(),
	}
	if remaining := ch.Amount - ch.AmountRefunded; remaining > 0 && !ch.Refunded && ch.Status != stripe.ChargeStatusFailed {
		v.RefundableCents = remaining
	}
	if ch.PaymentMethodDetails != nil && ch.PaymentMethodDetails.Card != nil {
		v.Brand = string(ch.PaymentMethodDetails.Card.Brand)
		v.Last4 = ch.PaymentMethodDetails.Card.Last4
	}
	return v
}

type refundRequest struct {
	ChargeID string `json:"charge_id"`
	// AmountCents omitted or <= 0 means a full refund of the remaining balance.
	AmountCents int64  `json:"amount_cents"`
	Reason      string `json:"reason"`
	Note        string `json:"note"`
}

type cancelRequest struct {
	// Immediate cancels now (access ends at once); otherwise the subscription
	// is set to cancel at period end, which is what a normal "please stop
	// billing me" request should do — the customer keeps what they paid for.
	Immediate bool   `json:"immediate"`
	Reason    string `json:"reason"`
	// Resume clears a pending period-end cancellation ("actually, keep me").
	Resume bool `json:"resume"`
}

type extendTrialRequest struct {
	Days   int    `json:"days"`
	Reason string `json:"reason"`
}

// maxTrialExtensionDays bounds the goodwill a single support action can hand
// out. Longer than this is a comp, which has its own audited path
// (admin.handlePatchUserBilling with status "comp").
const maxTrialExtensionDays = 30
