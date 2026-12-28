package billing

import (
	"fmt"
	"net/http"
	"regexp"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/textutil"
)

const companyStaffListLimit = 500

var seatCurrencyPattern = regexp.MustCompile(`^[a-z]{3}$`)

func (c *CompanyPlans) registerStaffRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/enterprise/pricing", c.handleStaffPricing)
	mux.HandleFunc("PUT /api/admin/enterprise/pricing/{interval}", c.handleStaffSavePrice)
	mux.HandleFunc("GET /api/admin/enterprise/companies", c.handleStaffCompanies)
	mux.HandleFunc("POST /api/admin/enterprise/companies", c.handleStaffAddCompany)
	mux.HandleFunc("PATCH /api/admin/enterprise/companies/{id}", c.handleStaffUpdateCompany)
	mux.HandleFunc("POST /api/admin/enterprise/companies/{id}/owner", c.handleStaffInviteOwner)
}

type staffSeatPriceView struct {
	seatPriceView
	Active        bool      `json:"active"`
	StripePriceID string    `json:"stripe_price_id"`
	UpdatedAt     time.Time `json:"updated_at"`
}

type staffPricingView struct {
	StripeReady bool                 `json:"stripe_ready"`
	Prices      []staffSeatPriceView `json:"prices"`
}

type staffCompanyView struct {
	companyView
	OwnerEmail           string    `json:"owner_email"`
	HasOwner             bool      `json:"has_owner"`
	Members              int       `json:"members"`
	StripeCustomerID     string    `json:"stripe_customer_id"`
	StripeSubscriptionID string    `json:"stripe_subscription_id"`
	MonthlyCents         int       `json:"monthly_cents"`
	CreatedAt            time.Time `json:"created_at"`
}

type staffCompaniesView struct {
	Companies []staffCompanyView `json:"companies"`
}

func viewStaffPrice(p SeatPrice) staffSeatPriceView {
	return staffSeatPriceView{
		seatPriceView: seatPriceView{
			Interval: p.Interval, UnitCents: p.UnitCents, Currency: p.Currency,
			MinSeats: p.MinSeats, PriceCapSeats: p.PriceCapSeats,
		},
		Active: p.Active, StripePriceID: p.StripePriceID, UpdatedAt: p.UpdatedAt,
	}
}

func viewStaffCompany(c CompanySummary, minSeats int) staffCompanyView {
	monthly := 0
	if c.Billing() && c.Status == "active" {
		monthly = c.UnitCents * c.Seats
		if c.Interval == IntervalYear {
			monthly /= 12
		}
	}
	return staffCompanyView{
		companyView: viewCompany(c.CompanyAccount, c.SeatsUsed, minSeats), OwnerEmail: c.OwnerEmail, HasOwner: c.HasOwner, Members: c.Members,
		StripeCustomerID: c.StripeCustomerID, StripeSubscriptionID: c.StripeSubscriptionID,
		MonthlyCents: monthly, CreatedAt: c.CreatedAt,
	}
}

// staffActor resolves the signed-in staff member and checks their grant.
func (c *CompanyPlans) staffActor(w http.ResponseWriter, r *http.Request, allowed func(*identitykit.Profile) bool) *identitykit.Profile {
	p, code, msg := c.billing.requireSignedIn(r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return nil
	}
	if !allowed(p) {
		httputil.WriteErr(w, http.StatusForbidden, "forbidden")
		return nil
	}
	w.Header().Set("Cache-Control", "no-store")
	return p
}

func (c *CompanyPlans) handleStaffPricing(w http.ResponseWriter, r *http.Request) {
	if c.staffActor(w, r, (*identitykit.Profile).CanViewBillingCatalog) == nil {
		return
	}
	prices, err := c.store.SeatPrices(r.Context())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "pricing unavailable")
		return
	}
	view := staffPricingView{StripeReady: c.billing.CheckoutEnabled(), Prices: []staffSeatPriceView{}}
	for _, price := range prices {
		view.Prices = append(view.Prices, viewStaffPrice(price))
	}
	httputil.WriteJSON(w, http.StatusOK, view)
}

func (c *CompanyPlans) handleStaffSavePrice(w http.ResponseWriter, r *http.Request) {
	actor := c.staffActor(w, r, (*identitykit.Profile).CanManageBillingCatalog)
	if actor == nil {
		return
	}
	interval := r.PathValue("interval")
	if interval != IntervalMonth && interval != IntervalYear {
		httputil.WriteErr(w, http.StatusBadRequest, "interval must be month or year")
		return
	}
	var body struct {
		UnitCents     int    `json:"unit_cents"`
		Currency      string `json:"currency"`
		MinSeats      int    `json:"min_seats"`
		PriceCapSeats int    `json:"price_cap_seats"`
		Active        bool   `json:"active"`
	}
	if err := decodeJSONBody(r, &body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	currency := textutil.FirstNonEmpty(strings.ToLower(strings.TrimSpace(body.Currency)), "usd")
	if body.UnitCents < 50 || body.UnitCents > 10_000_000 || !seatCurrencyPattern.MatchString(currency) ||
		body.MinSeats < 1 || body.PriceCapSeats < body.MinSeats || body.PriceCapSeats > companyMaxSeats {
		httputil.WriteErr(w, http.StatusBadRequest, "set a seat price, a minimum of at least 1 seat, and a price cap at or above it")
		return
	}
	saved, err := c.PublishSeatPrice(r.Context(), SeatPrice{
		Interval: interval, UnitCents: body.UnitCents, Currency: currency,
		MinSeats: body.MinSeats, PriceCapSeats: body.PriceCapSeats, Active: body.Active,
	})
	if err != nil {
		writeCompanyErr(w, err, "could not save the price")
		return
	}
	c.billing.recordSupportAudit(r, actor, SupportAuditEntry{
		Action: "enterprise_price_saved", Resource: "seat_prices", RecordID: interval,
		Summary: fmt.Sprintf("Enterprise %s seat %s, %d seat minimum, price capped at %d seats, on sale: %t",
			interval, formatMoney(int64(saved.UnitCents), saved.Currency), saved.MinSeats, saved.PriceCapSeats, saved.Active),
		After: mustJSON(viewStaffPrice(saved)),
	})
	httputil.WriteJSON(w, http.StatusOK, viewStaffPrice(saved))
}

func (c *CompanyPlans) handleStaffCompanies(w http.ResponseWriter, r *http.Request) {
	if c.staffActor(w, r, (*identitykit.Profile).CanViewBilling) == nil {
		return
	}
	companies, err := c.store.Companies(r.Context(), companyStaffListLimit)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "companies unavailable")
		return
	}
	fewest, err := c.fewestSeats(r.Context())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "companies unavailable")
		return
	}
	view := staffCompaniesView{Companies: []staffCompanyView{}}
	for _, company := range companies {
		view.Companies = append(view.Companies, viewStaffCompany(company, fewest(company.CompanyAccount)))
	}
	httputil.WriteJSON(w, http.StatusOK, view)
}

// invoicedTerms is what staff agreed with a company that pays by invoice.
type invoicedTerms struct {
	Name       string    `json:"name"`
	OwnerEmail string    `json:"owner_email"`
	Seats      int       `json:"seats"`
	Unlimited  bool      `json:"unlimited"`
	EndsAt     time.Time `json:"ends_at"`
}

func (c *CompanyPlans) handleStaffAddCompany(w http.ResponseWriter, r *http.Request) {
	actor := c.staffActor(w, r, (*identitykit.Profile).CanManageBilling)
	if actor == nil {
		return
	}
	var body invoicedTerms
	if err := decodeJSONBody(r, &body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	if !body.EndsAt.After(time.Now()) {
		httputil.WriteErr(w, http.StatusBadRequest, "choose an end date in the future")
		return
	}
	company, err := c.AddInvoiced(r.Context(), actor, InvoicedCompany(body))
	if err != nil {
		writeCompanyErr(w, err, "could not add the company")
		return
	}
	c.auditInvoiced(r, actor, "enterprise_company_added", company)
	httputil.WriteJSON(w, http.StatusCreated, viewStaffCompany(CompanySummary{
		CompanyAccount: *company, OwnerEmail: strings.ToLower(strings.TrimSpace(body.OwnerEmail)), SeatsUsed: 1,
	}, 1))
}

func (c *CompanyPlans) handleStaffUpdateCompany(w http.ResponseWriter, r *http.Request) {
	actor := c.staffActor(w, r, (*identitykit.Profile).CanManageBilling)
	if actor == nil {
		return
	}
	id, ok := pathID(w, r, ErrCompanyNotFound)
	if !ok {
		return
	}
	var body invoicedTerms
	if err := decodeJSONBody(r, &body); err != nil || body.EndsAt.IsZero() {
		httputil.WriteErr(w, http.StatusBadRequest, "choose seats and an end date")
		return
	}
	company, err := c.UpdateInvoiced(r.Context(), id, body.Seats, body.Unlimited, body.EndsAt)
	if err != nil {
		writeCompanyErr(w, err, "could not change the company")
		return
	}
	c.auditInvoiced(r, actor, "enterprise_company_changed", company)
	httputil.WriteJSON(w, http.StatusOK, okView{OK: true})
}

type ownerInvitedView struct {
	// Invited is false when the address was already a member's, who now owns it.
	Invited bool `json:"invited"`
}

// handleStaffInviteOwner gives a company nobody runs an owner: one whose
// invitation ran out or went to a wrong address, or whose owner is gone.
func (c *CompanyPlans) handleStaffInviteOwner(w http.ResponseWriter, r *http.Request) {
	actor := c.staffActor(w, r, (*identitykit.Profile).CanManageBilling)
	if actor == nil {
		return
	}
	id, ok := pathID(w, r, ErrCompanyNotFound)
	if !ok {
		return
	}
	var body struct {
		OwnerEmail string `json:"owner_email"`
	}
	if err := decodeJSONBody(r, &body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	company, email, invited, err := c.InviteOwner(r.Context(), actor, id, body.OwnerEmail)
	if err != nil {
		writeCompanyErr(w, err, "could not invite the owner")
		return
	}
	c.billing.recordSupportAudit(r, actor, SupportAuditEntry{
		Action: "enterprise_owner_invited", Resource: "company_accounts", RecordID: company.ID,
		Summary: fmt.Sprintf("%s: %s is to run the company plan", company.Name, email),
	})
	httputil.WriteJSON(w, http.StatusOK, ownerInvitedView{Invited: invited})
}

func (c *CompanyPlans) auditInvoiced(r *http.Request, actor *identitykit.Profile, action string, company *CompanyAccount) {
	seats := fmt.Sprintf("%d seats", company.Seats)
	if company.Unlimited() {
		seats = "unlimited seats"
	}
	c.billing.recordSupportAudit(r, actor, SupportAuditEntry{
		Action: action, Resource: "company_accounts", RecordID: company.ID,
		Summary: fmt.Sprintf("%s: %s by invoice until %s", company.Name, seats, company.CurrentPeriodEnd.Format("2006-01-02")),
	})
}
