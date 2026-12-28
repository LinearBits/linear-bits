package erpcontract

import (
	"context"
	"errors"
	"strings"
	"time"
)

// PlatformRevenueSource is invoices.external_source of the documents booked
// from Linear Learn's Stripe charges and refunds.
const PlatformRevenueSource = "linear_learn_stripe"

// Platform revenue kinds.
const (
	PlatformRevenueCharge = "charge"
	PlatformRevenueRefund = "refund"
)

// ErrPlatformRevenueUnavailable means there is nowhere to book platform
// revenue yet: the configured tenant or company does not exist, or its
// finance is off. Nothing was written; the posting can be retried once it is.
var ErrPlatformRevenueUnavailable = errors.New("erp platform revenue company unavailable")

// RefundExternalRef is invoices.external_ref of the credit note booked for a
// refund: refunds have their own namespace, so a refund recorded under the id
// of the charge it reverses never collides with the charge's invoice.
func RefundExternalRef(stripeObjectID string) string {
	return "refund:" + strings.TrimSpace(stripeObjectID)
}

// ErrPlatformChargeNotPosted means a refund arrived before the charge it
// refunds was booked. Post the charge first.
var ErrPlatformChargeNotPosted = errors.New("erp platform charge not posted yet")

// PlatformRevenueEvent is money Linear Learn's billing took or gave back.
type PlatformRevenueEvent struct {
	// TenantCode and CompanyCode name the company that books it
	// (tenants.code, companies.code).
	TenantCode  string
	CompanyCode string
	// Kind is PlatformRevenueCharge or PlatformRevenueRefund.
	Kind string
	// StripeObjectID identifies the money movement in Stripe; one id is
	// booked once.
	StripeObjectID string
	// ChargeObjectID is, for a refund, the StripeObjectID of the charge it
	// gives back.
	ChargeObjectID string
	AmountMinor    int64
	Currency       string
	OccurredAt     time.Time
	CustomerEmail  string
	CustomerName   string
	// ProfileID is the paying LinearBits member: their account in the
	// tenant, when they have one, is linked to the customer record.
	ProfileID   string
	Description string
}

// PlatformRevenuePosting names what an event was booked as: a charge's paid
// sales invoice (and its payment), a refund's credit note.
type PlatformRevenuePosting struct {
	TenantID      string `json:"tenantId"`
	CompanyID     string `json:"companyId"`
	InvoiceID     string `json:"invoiceId"`
	InvoiceNumber string `json:"invoiceNumber"`
	PaymentID     string `json:"paymentId,omitempty"`
	// Replayed is set when the event had been booked already.
	Replayed bool `json:"replayed"`
}

// UnifiedRevenueEntry is a normalized revenue row merged across Pad Stripe
// postings (`billing.erp_revenue_postings`) and ERP SaaS invoices
// (`erp.stripe_invoices`) in Go instead of a cross-schema SQL view.
type UnifiedRevenueEntry struct {
	Source           string     `json:"source"`
	ExternalID       string     `json:"external_id"`
	EntryKind        string     `json:"entry_kind"`
	TenantID         string     `json:"tenant_id"`
	TenantName       string     `json:"tenant_name,omitempty"`
	AmountMinor      int64      `json:"amount_minor"`
	Currency         string     `json:"currency"`
	ERPInvoiceID     *string    `json:"erp_invoice_id,omitempty"`
	ERPInvoiceNumber *string    `json:"erp_invoice_number,omitempty"`
	Status           string     `json:"status"`
	OccurredAt       time.Time  `json:"occurred_at"`
	PostedAt         *time.Time `json:"posted_at,omitempty"`
}

// SaaSRevenueReader is implemented by *erp.Runtime to expose ERP SaaS invoices
// to Core Platform's unified revenue ledger without a cross-schema SQL view.
type SaaSRevenueReader interface {
	ListSaaSRevenueEntries(ctx context.Context, since time.Time, searchQuery string) ([]UnifiedRevenueEntry, error)
}

// ERPSearchHit is a tenant-scoped entity match returned to LinearBits global search.
type ERPSearchHit struct {
	Kind       string  `json:"kind"`
	ID         string  `json:"id"`
	Title      string  `json:"title"`
	Subtitle   string  `json:"subtitle,omitempty"`
	TenantID   string  `json:"tenantId"`
	TenantName string  `json:"tenantName,omitempty"`
	CompanyID  string  `json:"companyId,omitempty"`
	URL        string  `json:"url"`
	Score      float64 `json:"score"`
}
