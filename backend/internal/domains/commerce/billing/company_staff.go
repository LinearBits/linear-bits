package billing

import (
	"context"
	"time"

	"github.com/stripe/stripe-go/v82"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// PublishSeatPrice saves a seat price and, when it is put on sale, creates the
// Stripe price it charges. Stripe prices cannot change, so a new amount gets a
// new one; companies that already bought keep theirs.
func (c *CompanyPlans) PublishSeatPrice(ctx context.Context, next SeatPrice) (SeatPrice, error) {
	prices, err := c.store.SeatPrices(ctx)
	if err != nil {
		return SeatPrice{}, err
	}
	var productID string
	for _, price := range prices {
		if price.StripeProductID != "" {
			productID = price.StripeProductID
		}
		if price.Interval == next.Interval && price.UnitCents == next.UnitCents && price.Currency == next.Currency {
			next.StripePriceID = price.StripePriceID
		}
	}
	next.StripeProductID = productID
	if next.Active && next.StripePriceID == "" {
		if c.billing.secret == "" {
			return SeatPrice{}, ErrBillingNotConfigured
		}
		sctx, cancel := boundStripeContext(ctx)
		defer cancel()
		params := &stripe.PriceCreateParams{
			Currency:   stripe.String(next.Currency),
			UnitAmount: stripe.Int64(int64(next.UnitCents)),
			Recurring:  &stripe.PriceCreateRecurringParams{Interval: stripe.String(next.Interval)},
			Nickname:   stripe.String("Enterprise seat"),
			Metadata:   map[string]string{companyMetaKind: companyKind},
		}
		if productID != "" {
			params.Product = stripe.String(productID)
		} else {
			params.ProductData = &stripe.PriceCreateProductDataParams{
				Name:     stripe.String("LinearBits Enterprise"),
				Metadata: map[string]string{companyMetaKind: companyKind},
			}
		}
		created, err := c.billing.stripe.client.V1Prices.Create(sctx, params)
		if err != nil {
			return SeatPrice{}, err
		}
		next.StripePriceID = created.ID
		if created.Product != nil {
			next.StripeProductID = created.Product.ID
		}
	}
	return c.store.SaveSeatPrice(ctx, next)
}

// InvoicedCompany is a deal agreed outside Stripe Checkout.
type InvoicedCompany struct {
	Name       string
	OwnerEmail string
	Seats      int
	Unlimited  bool
	EndsAt     time.Time
}

// AddInvoiced creates a company that pays by invoice and invites its owner.
func (c *CompanyPlans) AddInvoiced(ctx context.Context, actor *identitykit.Profile, in InvoicedCompany) (*CompanyAccount, error) {
	name, err := cleanCompanyName(in.Name)
	if err != nil {
		return nil, err
	}
	owner, err := cleanInviteEmails([]string{in.OwnerEmail})
	if err != nil {
		return nil, err
	}
	seats, capSeats, err := invoicedSeats(in.Seats, in.Unlimited)
	if err != nil {
		return nil, err
	}
	token, hash, err := newInvitationToken()
	if err != nil {
		return nil, err
	}
	company, err := c.store.CreateInvoiced(ctx, actor.ID, name, seats, capSeats, in.EndsAt, NewInvitation{Email: owner[0], TokenHash: hash})
	if err != nil {
		return nil, err
	}
	c.inBackground(ctx, "billing.company_invitations", func(ctx context.Context) {
		c.mailInvitation(ctx, company.Name, "", owner[0], token)
	})
	return company, nil
}

// InviteOwner gives a company without an owner one, and reports the address and
// whether an invitation went to it.
func (c *CompanyPlans) InviteOwner(ctx context.Context, actor *identitykit.Profile, companyID, address string) (company *CompanyAccount, email string, invited bool, err error) {
	owner, err := cleanInviteEmails([]string{address})
	if err != nil {
		return nil, "", false, err
	}
	token, hash, err := newInvitationToken()
	if err != nil {
		return nil, "", false, err
	}
	company, invited, err = c.store.InviteOwner(ctx, companyID, actor.ID, NewInvitation{Email: owner[0], TokenHash: hash})
	if err != nil {
		return nil, "", false, err
	}
	if invited {
		c.inBackground(ctx, "billing.company_invitations", func(ctx context.Context) {
			c.mailInvitation(ctx, company.Name, "", owner[0], token)
		})
	}
	return company, owner[0], invited, nil
}

// invoicedSeats stores an agreed seat count below its cap, and an unlimited
// deal at it.
func invoicedSeats(seats int, unlimited bool) (stored, capSeats int, err error) {
	if unlimited {
		return 1, 1, nil
	}
	if seats < 1 || seats > companyMaxSeats {
		return 0, 0, ErrCompanySeatCount
	}
	return seats, seats + 1, nil
}

// UpdateInvoiced changes the seats or end date of an invoice-billed company.
func (c *CompanyPlans) UpdateInvoiced(ctx context.Context, companyID string, seats int, unlimited bool, endsAt time.Time) (*CompanyAccount, error) {
	stored, capSeats, err := invoicedSeats(seats, unlimited)
	if err != nil {
		return nil, err
	}
	before, after, err := c.store.UpdateBilling(ctx, companyID, func(current CompanyAccount, used int) (*CompanyAccount, error) {
		if current.BillingMode != companyBilledByInvoice {
			return nil, ErrCompanyHasPlan
		}
		if !unlimited && used > seats {
			return nil, ErrCompanySeatsInUse
		}
		next := current
		next.Seats, next.PriceCapSeats, next.CurrentPeriodEnd = stored, capSeats, &endsAt
		return &next, nil
	})
	if err != nil {
		return nil, err
	}
	c.afterBillingChange(ctx, before, after)
	return after, nil
}
