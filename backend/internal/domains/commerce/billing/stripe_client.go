package billing

import "github.com/stripe/stripe-go/v82"

type stripeAPI struct {
	client *stripe.Client
}

func newStripeAPI(key string) *stripeAPI {
	return &stripeAPI{
		client: stripe.NewClient(key),
	}
}
