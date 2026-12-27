package billing

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/safe"
	"github.com/LinearBits/linear-bits/shared/textutil"
	"github.com/stripe/stripe-go/v82"
)

// CompanyPlans runs the Enterprise plan on top of the billing handler: it
// shares its Stripe client, mailer, alerts and caches.
type CompanyPlans struct {
	billing *Handler
	store   *CompanyStore
	// background tracks the mail and credit grants that outlive a response.
	background sync.WaitGroup
}

// NewCompanyPlans adds the Enterprise plan to h, whose webhook, reconciler and
// account-closure paths then look after companies too.
func NewCompanyPlans(h *Handler, store *CompanyStore) *CompanyPlans {
	c := &CompanyPlans{billing: h, store: store}
	h.company = c
	return c
}

func (c *CompanyPlans) inBackground(ctx context.Context, name string, fn func(context.Context)) {
	safe.GoWG(context.WithoutCancel(ctx), &c.background, name, fn)
}

// WaitNotifications blocks until every company mail and background Stripe
// checkout sweep started so far has finished.
func (h *Handler) WaitNotifications() {
	if h != nil && h.company != nil {
		h.company.background.Wait()
	}
	detachedStripeSweeps.Wait()
}

const (
	companyMetaKind = "kind"
	companyMetaID   = "company_id"
	companyMetaCap  = "price_cap_seats"
	companyMetaBy   = "buyer_profile_id"
	companyKind     = "company"

	companyManagePath = "/enterprise/manage"
	companyJoinPath   = "/enterprise/join"
)

func (c *CompanyPlans) appURL(path string) string {
	return strings.TrimRight(strings.TrimSpace(c.billing.appURL), "/") + path
}

// CompanyCheckout is what a buyer chose.
type CompanyCheckout struct {
	Name       string
	Seats      int
	Interval   string
	UnitCents  int
	SuccessURL string
	CancelURL  string
}

// Checkout opens a Stripe Checkout for a company's seats, creating the company
// with the buyer as its owner when they do not have one yet.
func (c *CompanyPlans) Checkout(r *http.Request, buyer *identitykit.Profile, in CompanyCheckout) (checkoutURL, sessionID string, err error) {
	ctx, h := r.Context(), c.billing
	if !h.allowReturnURL(in.SuccessURL) || !h.allowReturnURL(in.CancelURL) {
		return "", "", ErrInvalidReturnURL
	}
	name, err := cleanCompanyName(in.Name)
	if err != nil {
		return "", "", err
	}
	price, err := c.priceOnSale(ctx, in.Interval)
	if err != nil {
		return "", "", err
	}
	if in.UnitCents != 0 && in.UnitCents != price.UnitCents {
		return "", "", ErrCheckoutPriceChanged
	}
	if in.Seats < price.MinSeats || in.Seats > companyMaxSeats {
		return "", "", ErrCompanySeatCount
	}
	company, err := c.companyToBuyFor(ctx, buyer, name)
	if err != nil {
		return "", "", err
	}
	// One request at a time: two checkouts open together, or one opened after
	// another was paid, would bill the company twice.
	err = c.store.WithCheckoutLock(ctx, company.ID, func(company *CompanyAccount, seated int) error {
		if company.Billing() {
			return ErrCompanyHasPlan
		}
		if billed := price.BilledSeats(in.Seats); billed < price.PriceCapSeats && seated > billed {
			return ErrCompanySeatsInUse
		}
		if company.StripeCustomerID != "" {
			if err := c.settleCheckouts(ctx, company); err != nil {
				return err
			}
		}
		checkoutURL, sessionID, err = c.openCheckout(ctx, company, buyer, price, in)
		return err
	})
	return checkoutURL, sessionID, err
}

// openCheckout creates the Stripe Checkout for what the buyer chose. It carries
// no idempotency key: a replay would hand back a session already closed.
func (c *CompanyPlans) openCheckout(
	ctx context.Context, company *CompanyAccount, buyer *identitykit.Profile, price SeatPrice, in CompanyCheckout,
) (checkoutURL, sessionID string, err error) {
	customerID, err := c.ensureStripeCustomer(ctx, company, buyer)
	if err != nil {
		return "", "", err
	}
	metadata := map[string]string{
		companyMetaKind: companyKind,
		companyMetaID:   company.ID,
		companyMetaCap:  strconv.Itoa(price.PriceCapSeats),
		companyMetaBy:   buyer.ID,
	}
	params := &stripe.CheckoutSessionParams{
		Mode:       stripe.String(string(stripe.CheckoutSessionModeSubscription)),
		Customer:   stripe.String(customerID),
		SuccessURL: stripe.String(appendCheckoutSessionID(textutil.FirstNonEmpty(in.SuccessURL, c.appURL(companyManagePath+"?checkout=success")))),
		CancelURL:  stripe.String(textutil.FirstNonEmpty(in.CancelURL, c.appURL("/enterprise?checkout=cancel"))),
		LineItems: []*stripe.CheckoutSessionLineItemParams{{
			Price:    stripe.String(price.StripePriceID),
			Quantity: stripe.Int64(int64(price.BilledSeats(in.Seats))),
		}},
		Metadata:                 metadata,
		SubscriptionData:         &stripe.CheckoutSessionSubscriptionDataParams{Metadata: metadata},
		BillingAddressCollection: stripe.String(string(stripe.CheckoutSessionBillingAddressCollectionAuto)),
		TaxIDCollection:          &stripe.CheckoutSessionTaxIDCollectionParams{Enabled: stripe.Bool(true)},
		CustomerUpdate: &stripe.CheckoutSessionCustomerUpdateParams{
			Address: stripe.String("auto"),
			Name:    stripe.String("auto"),
		},
		AdaptivePricing: &stripe.CheckoutSessionAdaptivePricingParams{Enabled: stripe.Bool(false)},
	}
	decorateCheckoutTrust(params)
	sctx, cancel := boundStripeContext(ctx)
	defer cancel()
	params.Context = sctx
	sess, err := c.billing.stripe.checkoutSessions.New(params)
	if err != nil {
		return "", "", err
	}
	return sess.URL, sess.ID, nil
}

func (c *CompanyPlans) priceOnSale(ctx context.Context, interval string) (SeatPrice, error) {
	prices, err := c.store.SeatPrices(ctx)
	if err != nil {
		return SeatPrice{}, err
	}
	for _, price := range prices {
		if price.Interval == normalizeInterval(interval) && price.Active && price.StripePriceID != "" {
			return price, nil
		}
	}
	return SeatPrice{}, ErrCompanyPriceMissing
}

func (c *CompanyPlans) companyToBuyFor(ctx context.Context, buyer *identitykit.Profile, name string) (*CompanyAccount, error) {
	company, member, err := c.store.ForMember(ctx, buyer.ID)
	if err != nil {
		return nil, err
	}
	if company == nil {
		return c.store.CreateDraft(ctx, buyer.ID, name)
	}
	if !member.manages() {
		return nil, ErrAlreadyInCompany
	}
	if company.BillingMode == companyBilledByInvoice {
		return nil, ErrCompanyInvoiced
	}
	switch company.Status {
	case "active", "trialing", "past_due", "unpaid", "paused":
		return nil, ErrCompanyHasPlan
	}
	if company.Name != name {
		if err := c.store.Rename(ctx, company.ID, name); err != nil {
			return nil, err
		}
		company.Name = name
	}
	return company, nil
}

// ensureStripeCustomer gives the company a Stripe customer of its own, so its
// invoices and card never mix with the buyer's personal plan.
func (c *CompanyPlans) ensureStripeCustomer(ctx context.Context, company *CompanyAccount, buyer *identitykit.Profile) (string, error) {
	if company.StripeCustomerID != "" {
		return company.StripeCustomerID, nil
	}
	sctx, cancel := boundStripeContext(ctx)
	defer cancel()
	params := &stripe.CustomerParams{
		Name:     stripe.String(company.Name),
		Metadata: map[string]string{companyMetaKind: companyKind, companyMetaID: company.ID},
	}
	if buyer.Email != "" {
		params.Email = stripe.String(buyer.Email)
	}
	params.Context = sctx
	// Stripe refuses a key replayed with other details, and the name may have
	// been edited between two attempts.
	details := sha256.Sum256([]byte(company.Name + "\x00" + buyer.Email))
	params.SetIdempotencyKey("linearbits-company-customer-v1-" + company.ID + "-" + hex.EncodeToString(details[:8]))
	customer, err := c.billing.stripe.customers.New(params)
	if err != nil {
		return "", err
	}
	return c.store.BindStripeCustomer(ctx, company.ID, customer.ID)
}

// settleCheckouts closes the company's open checkouts and refuses when one was
// paid already: its webhook may still be on the way, so Stripe is asked.
func (c *CompanyPlans) settleCheckouts(ctx context.Context, company *CompanyAccount) error {
	if err := c.closeOpenCheckouts(ctx, company.StripeCustomerID); err != nil {
		return err
	}
	lctx, cancel := boundStripeContext(ctx)
	defer cancel()
	params := &stripe.SubscriptionListParams{Customer: stripe.String(company.StripeCustomerID)}
	params.Context = lctx
	iter := c.billing.stripe.subscriptions.List(params)
	for iter.Next() {
		sub := iter.Subscription()
		if !planSubscriptionBilling(string(sub.Status)) {
			continue
		}
		if _, _, err := c.syncSubscription(ctx, company.ID, sub.ID, sub); err != nil {
			return err
		}
		return ErrCompanyHasPlan
	}
	if err := iter.Err(); err != nil {
		return fmt.Errorf("list company subscriptions: %w", err)
	}
	return nil
}

func (c *CompanyPlans) closeOpenCheckouts(ctx context.Context, customerID string) error {
	lctx, cancel := boundStripeContext(ctx)
	defer cancel()
	params := &stripe.CheckoutSessionListParams{
		Customer: stripe.String(customerID),
		Status:   stripe.String(string(stripe.CheckoutSessionStatusOpen)),
	}
	params.Context = lctx
	params.Limit = stripe.Int64(openPlanCheckoutScan)
	iter := c.billing.stripe.checkoutSessions.List(params)
	var open []string
	for iter.Next() {
		open = append(open, iter.CheckoutSession().ID)
		if len(open) >= openPlanCheckoutScan {
			break
		}
	}
	if err := iter.Err(); err != nil {
		return fmt.Errorf("list open company checkouts: %w", err)
	}
	for _, id := range open {
		ectx, stop := boundStripeContext(ctx)
		expire := &stripe.CheckoutSessionExpireParams{}
		expire.Context = ectx
		_, err := c.billing.stripe.checkoutSessions.Expire(id, expire)
		stop()
		if err != nil {
			return fmt.Errorf("close company checkout %s: %w", id, err)
		}
	}
	return nil
}

// Discard deletes a company whose checkout was never finished.
func (c *CompanyPlans) Discard(ctx context.Context, company *CompanyAccount) error {
	return c.store.WithCheckoutLock(ctx, company.ID, func(company *CompanyAccount, _ int) error {
		if !company.Draft() {
			return ErrCompanyHasPlan
		}
		if company.StripeCustomerID != "" {
			if err := c.settleCheckouts(ctx, company); err != nil {
				return err
			}
		}
		return c.store.DeleteDraft(ctx, company.ID)
	})
}

// ChangeSeats moves the subscription to seats seats. New seats are charged now,
// and only count once that payment goes through; removed ones are credited to
// the next invoice.
func (c *CompanyPlans) ChangeSeats(ctx context.Context, companyID string, seats int) (*CompanyAccount, error) {
	return c.ChangeSeatsChecked(ctx, companyID, seats, true)
}

// ChangeSeatsChecked enforces chargeAllowed inside UpdateBilling while holding
// FOR UPDATE so a concurrent seat reduction cannot bypass a billing freeze.
func (c *CompanyPlans) ChangeSeatsChecked(ctx context.Context, companyID string, seats int, chargeAllowed bool) (*CompanyAccount, error) {
	if seats < 1 || seats > companyMaxSeats {
		return nil, ErrCompanySeatCount
	}
	fewest, err := c.fewestSeats(ctx)
	if err != nil {
		return nil, err
	}
	before, after, err := c.store.UpdateBilling(ctx, companyID, func(current CompanyAccount, used int) (*CompanyAccount, error) {
		if current.BillingMode == companyBilledByInvoice {
			return nil, ErrCompanyInvoiced
		}
		switch current.Status {
		case "active", "trialing":
		case "past_due", "unpaid":
			return nil, ErrCompanyPaymentDue
		default:
			return nil, ErrCompanyNotActive
		}
		billed := min(seats, current.PriceCapSeats)
		if billed == current.Seats {
			return nil, nil
		}
		if billed > current.Seats && !chargeAllowed {
			return nil, ErrBillingDisabled
		}
		if billed < fewest(current) {
			return nil, ErrCompanySeatCount
		}
		// A refunded period gives nobody access, so more seats in it buy nothing.
		if billed > current.Seats && !current.Live(time.Now()) {
			return nil, ErrCompanyNotActive
		}
		if billed < current.PriceCapSeats && used > billed {
			return nil, ErrCompanySeatsInUse
		}
		sub, err := c.setSubscriptionSeats(ctx, current, billed)
		if err != nil {
			return nil, err
		}
		next := companyFromSubscription(current, sub, time.Now().UTC())
		return &next, nil
	})
	if err != nil {
		return nil, err
	}
	c.afterBillingChange(ctx, before, after)
	return after, nil
}

// fewestSeats answers how few seats a company may go down to: the minimum its
// cycle sells, or what it has when that is fewer.
func (c *CompanyPlans) fewestSeats(ctx context.Context) (func(CompanyAccount) int, error) {
	prices, err := c.store.SeatPrices(ctx)
	if err != nil {
		return nil, err
	}
	return func(company CompanyAccount) int {
		if company.BillingMode == companyBilledByInvoice {
			return 1
		}
		for _, price := range prices {
			if price.Interval == company.Interval {
				return max(1, min(price.MinSeats, company.Seats, company.PriceCapSeats))
			}
		}
		return 1
	}, nil
}

func (c *CompanyPlans) setSubscriptionSeats(ctx context.Context, current CompanyAccount, seats int) (*stripe.Subscription, error) {
	sub, err := c.billing.stripe.fetchSubscriptionForBilling(ctx, current.StripeSubscriptionID)
	if err != nil {
		return nil, err
	}
	item := companySubscriptionItem(sub)
	if item == nil {
		return nil, fmt.Errorf("company subscription %s has no seat item", current.StripeSubscriptionID)
	}
	if item.Quantity == int64(seats) {
		return sub, nil
	}
	sctx, cancel := boundStripeContext(ctx)
	defer cancel()
	params := &stripe.SubscriptionParams{
		Items:             []*stripe.SubscriptionItemsParams{{ID: stripe.String(item.ID), Quantity: stripe.Int64(int64(seats))}},
		ProrationBehavior: stripe.String("create_prorations"),
	}
	if int64(seats) > item.Quantity {
		params.ProrationBehavior = stripe.String("always_invoice")
		params.PaymentBehavior = stripe.String("error_if_incomplete")
	}
	params.Context = sctx
	updated, err := c.billing.stripe.subscriptions.Update(sub.ID, params)
	if err != nil {
		var stripeErr *stripe.Error
		if errors.As(err, &stripeErr) && stripeErr.HTTPStatusCode == http.StatusPaymentRequired {
			return nil, ErrCompanySeatPayment
		}
		return nil, err
	}
	return updated, nil
}

func companySubscriptionItem(sub *stripe.Subscription) *stripe.SubscriptionItem {
	if sub == nil || sub.Items == nil {
		return nil
	}
	for _, item := range sub.Items.Data {
		if item != nil && item.Price != nil {
			return item
		}
	}
	return nil
}

// companyFromSubscription is current with its plan read from sub.
func companyFromSubscription(current CompanyAccount, sub *stripe.Subscription, now time.Time) CompanyAccount {
	next := current
	if next.StripeSubscriptionID != sub.ID {
		next.AccessRevokedThrough = nil
		next.PastDueSince = nil
	}
	next.StripeSubscriptionID = sub.ID
	next.Status = strings.ToLower(string(sub.Status))
	next.CancelAtPeriodEnd = sub.CancelAtPeriodEnd || sub.CancelAt > 0
	if priceCap, err := strconv.Atoi(sub.Metadata[companyMetaCap]); err == nil && priceCap > 0 {
		next.PriceCapSeats = priceCap
	}
	if item := companySubscriptionItem(sub); item != nil {
		next.Seats = int(item.Quantity)
		next.UnitCents = int(item.Price.UnitAmount)
		next.Currency = string(item.Price.Currency)
		if item.Price.Recurring != nil {
			next.Interval = string(item.Price.Recurring.Interval)
		}
		if item.CurrentPeriodEnd > 0 {
			end := time.Unix(item.CurrentPeriodEnd, 0).UTC()
			next.CurrentPeriodEnd = &end
		}
	}
	switch next.Status {
	case "past_due", "unpaid":
		if next.PastDueSince == nil {
			next.PastDueSince = &now
		}
	default:
		next.PastDueSince = nil
	}
	return next
}

// Portal opens Stripe's billing portal for the company: card, invoices and
// cancelling. Plan changes stay off there, because the Pro portal would offer
// the personal prices.
func (c *CompanyPlans) Portal(ctx context.Context, company *CompanyAccount, returnURL string) (string, error) {
	h := c.billing
	if !h.allowReturnURL(returnURL) {
		return "", ErrInvalidReturnURL
	}
	if company.StripeCustomerID == "" || company.StripeSubscriptionID == "" {
		return "", ErrNoBillingAccount
	}
	if h.portalStandard == "" {
		return "", ErrBillingNotConfigured
	}
	live, err := h.stripe.getPortalConfiguration(ctx, h.portalStandard)
	if err != nil {
		return "", err
	}
	configuration, err := h.frozenPortalConfiguration(ctx, live)
	if err != nil {
		return "", err
	}
	sctx, cancel := boundStripeContext(ctx)
	defer cancel()
	params := &stripe.BillingPortalSessionParams{
		Customer:      stripe.String(company.StripeCustomerID),
		Configuration: stripe.String(configuration),
		ReturnURL:     stripe.String(textutil.FirstNonEmpty(returnURL, c.appURL(companyManagePath))),
	}
	params.Context = sctx
	sess, err := h.stripe.portalSessions.New(params)
	if err != nil {
		return "", err
	}
	return sess.URL, nil
}
