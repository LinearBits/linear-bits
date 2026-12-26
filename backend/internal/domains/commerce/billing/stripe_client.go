package billing

import (
	"github.com/stripe/stripe-go/v82"
	billingportalconfiguration "github.com/stripe/stripe-go/v82/billingportal/configuration"
	billingportalsession "github.com/stripe/stripe-go/v82/billingportal/session"
	"github.com/stripe/stripe-go/v82/charge"
	checkoutsession "github.com/stripe/stripe-go/v82/checkout/session"
	"github.com/stripe/stripe-go/v82/customer"
	"github.com/stripe/stripe-go/v82/invoice"
	"github.com/stripe/stripe-go/v82/invoicepayment"
	"github.com/stripe/stripe-go/v82/price"
	"github.com/stripe/stripe-go/v82/refund"
	"github.com/stripe/stripe-go/v82/subscription"
	"github.com/stripe/stripe-go/v82/subscriptionitem"
)

type stripeAPI struct {
	client               *stripe.Client
	portalConfigurations billingportalconfiguration.Client
	portalSessions       billingportalsession.Client
	charges              charge.Client
	checkoutSessions     checkoutsession.Client
	customers            customer.Client
	invoices             invoice.Client
	invoicePayments      invoicepayment.Client
	prices               price.Client
	refunds              refund.Client
	subscriptions        subscription.Client
	subscriptionItems    subscriptionitem.Client
}

func newStripeAPI(key string) *stripeAPI {
	backend := stripe.GetBackend(stripe.APIBackend)
	return &stripeAPI{
		client:               stripe.NewClient(key),
		portalConfigurations: billingportalconfiguration.Client{B: backend, Key: key},
		portalSessions:       billingportalsession.Client{B: backend, Key: key},
		charges:              charge.Client{B: backend, Key: key},
		checkoutSessions:     checkoutsession.Client{B: backend, Key: key},
		customers:            customer.Client{B: backend, Key: key},
		invoices:             invoice.Client{B: backend, Key: key},
		invoicePayments:      invoicepayment.Client{B: backend, Key: key},
		prices:               price.Client{B: backend, Key: key},
		refunds:              refund.Client{B: backend, Key: key},
		subscriptions:        subscription.Client{B: backend, Key: key},
		subscriptionItems:    subscriptionitem.Client{B: backend, Key: key},
	}
}
