package billing

import (
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// companyStripeTimeout covers the Stripe calls a checkout or a seat change
// makes one after the other, each bounded by stripeCallTimeout.
const companyStripeTimeout = 25 * time.Second

// Register mounts the Enterprise plan's routes.
func (c *CompanyPlans) Register(mux httproute.Router) {
	mux.HandleFunc("GET /api/enterprise/pricing", c.handlePricing)
	mux.HandleFunc("GET /api/enterprise/company", c.handleCompany)
	mux.HandleFunc("PATCH /api/enterprise/company", c.handleUpdateCompany)
	mux.HandleFunc("DELETE /api/enterprise/company", c.handleDiscardCompany)
	slow := httproute.With(mux, httproute.Timeout(companyStripeTimeout))
	slow.HandleFunc("POST /api/enterprise/checkout", c.handleCheckout)
	slow.HandleFunc("POST /api/enterprise/company/seats", c.handleSeats)
	slow.HandleFunc("POST /api/enterprise/company/portal", c.handlePortal)
	mux.HandleFunc("POST /api/enterprise/company/invitations", c.handleInvite)
	mux.HandleFunc("POST /api/enterprise/company/invitations/{id}/resend", c.handleResendInvitation)
	mux.HandleFunc("DELETE /api/enterprise/company/invitations/{id}", c.handleRevokeInvitation)
	mux.HandleFunc("PATCH /api/enterprise/company/members/{id}", c.handleUpdateMember)
	mux.HandleFunc("DELETE /api/enterprise/company/members/{id}", c.handleRemoveMember)
	mux.HandleFunc("POST /api/enterprise/invitations/preview", c.handlePreviewInvitation)
	mux.HandleFunc("POST /api/enterprise/invitations/accept", c.handleAcceptInvitation)
	c.registerStaffRoutes(httproute.With(mux, httproute.Access(httproute.Staff), httproute.Denied("forbidden")))
}

type seatPriceView struct {
	Interval      string `json:"interval"`
	UnitCents     int    `json:"unit_cents"`
	Currency      string `json:"currency"`
	MinSeats      int    `json:"min_seats"`
	PriceCapSeats int    `json:"price_cap_seats"`
}

type enterprisePricingView struct {
	CheckoutEnabled bool            `json:"checkout_enabled"`
	Prices          []seatPriceView `json:"prices"`
}

type companyView struct {
	ID            string `json:"id"`
	Name          string `json:"name"`
	BillingMode   string `json:"billing_mode"`
	Status        string `json:"status"`
	Active        bool   `json:"active"`
	Interval      string `json:"interval"`
	Seats         int    `json:"seats"`
	SeatsUsed     int    `json:"seats_used"`
	Unlimited     bool   `json:"unlimited"`
	PriceCapSeats int    `json:"price_cap_seats"`
	// MinSeats is the fewest seats the company may go down to.
	MinSeats          int        `json:"min_seats"`
	UnitCents         int        `json:"unit_cents"`
	Currency          string     `json:"currency"`
	CurrentPeriodEnd  *time.Time `json:"current_period_end"`
	CancelAtPeriodEnd bool       `json:"cancel_at_period_end"`
	AccessUntil       *time.Time `json:"access_until"`
	AutoJoinDomain    string     `json:"auto_join_domain"`
	PortalAvailable   bool       `json:"portal_available"`
}

type companyMemberView struct {
	ProfileID string    `json:"profile_id"`
	Name      string    `json:"name"`
	Email     string    `json:"email"`
	Role      string    `json:"role"`
	HasSeat   bool      `json:"has_seat"`
	JoinedAt  time.Time `json:"joined_at"`
}

type companyInvitationView struct {
	ID        string    `json:"id"`
	Email     string    `json:"email"`
	Role      string    `json:"role"`
	ExpiresAt time.Time `json:"expires_at"`
	Expired   bool      `json:"expired"`
}

// companyPageView is the caller's company. Everything but its name and the
// caller's own place in it is for the people who manage it.
type companyPageView struct {
	Company     *companyView `json:"company"`
	CompanyName string       `json:"company_name"`
	Role        string       `json:"role"`
	HasSeat     bool         `json:"has_seat"`
	// Active says whether the plan gives its seats Pro right now.
	Active      bool                    `json:"active"`
	Members     []companyMemberView     `json:"members"`
	Invitations []companyInvitationView `json:"invitations"`
	// JoinableDomain is the email domain the caller may let people join by.
	JoinableDomain string `json:"joinable_domain"`
}

type checkoutURLView struct {
	URL       string `json:"url"`
	SessionID string `json:"session_id,omitempty"`
}

type invitedView struct {
	Invited []string `json:"invited"`
}

type okView struct {
	OK bool `json:"ok"`
}

type invitationView struct {
	CompanyName string `json:"company_name"`
}

func viewCompany(c CompanyAccount, used, minSeats int) companyView {
	return companyView{
		ID: c.ID, Name: c.Name, BillingMode: c.BillingMode, Status: c.Status, Active: c.Live(time.Now()),
		Interval: c.Interval, Seats: c.Seats, SeatsUsed: used, Unlimited: c.Unlimited(),
		PriceCapSeats: c.PriceCapSeats, MinSeats: minSeats, UnitCents: c.UnitCents, Currency: c.Currency,
		CurrentPeriodEnd: c.CurrentPeriodEnd, CancelAtPeriodEnd: c.CancelAtPeriodEnd, AccessUntil: c.AccessUntil,
		AutoJoinDomain:  c.AutoJoinDomain,
		PortalAvailable: c.StripeCustomerID != "" && c.StripeSubscriptionID != "",
	}
}

// writeCompanyErr answers with the message of a known refusal, and hides
// anything else behind publicMsg.
func writeCompanyErr(w http.ResponseWriter, err error, publicMsg string) {
	status := 0
	switch {
	case errors.Is(err, ErrCompanyNotFound), errors.Is(err, ErrCompanyInviteNotFound), errors.Is(err, ErrCompanyMemberNotFound):
		status = http.StatusNotFound
	case errors.Is(err, ErrCompanyForbidden), errors.Is(err, ErrCompanyOwnerOnly):
		status = http.StatusForbidden
	case errors.Is(err, ErrCompanyName), errors.Is(err, ErrCompanySeatCount), errors.Is(err, ErrCompanyInviteEmails),
		errors.Is(err, ErrCompanyRole), errors.Is(err, ErrCompanyDomain), errors.Is(err, ErrInvalidReturnURL):
		status = http.StatusBadRequest
	case errors.Is(err, ErrAlreadyInCompany), errors.Is(err, ErrCompanyNotActive), errors.Is(err, ErrCompanyHasPlan),
		errors.Is(err, ErrCompanyPaymentDue), errors.Is(err, ErrCompanySeatsFull), errors.Is(err, ErrCompanySeatsInUse),
		errors.Is(err, ErrCompanyInvoiced), errors.Is(err, ErrCompanyOwnerLeaves), errors.Is(err, ErrCompanyDomainTaken),
		errors.Is(err, ErrCheckoutPriceChanged), errors.Is(err, ErrNoBillingAccount), errors.Is(err, ErrCompanyOff),
		errors.Is(err, ErrCompanyInviteLimit), errors.Is(err, ErrCompanyHasOwner):
		status = http.StatusConflict
	case errors.Is(err, ErrCompanySeatPayment):
		status = http.StatusPaymentRequired
	case errors.Is(err, ErrCompanyPriceMissing), errors.Is(err, ErrBillingNotConfigured):
		status = http.StatusServiceUnavailable
	}
	if status == 0 {
		httputil.LogAndWriteErr(w, err, http.StatusBadGateway, publicMsg)
		return
	}
	httputil.WriteClientErr(w, err, status, publicMsg)
}

// member resolves the signed-in caller's company, writing the refusal and
// returning nils when they have none or, with manage, do not run it.
func (c *CompanyPlans) member(w http.ResponseWriter, r *http.Request, manage bool) (*identitykit.Profile, *CompanyAccount, *CompanyMember) {
	w.Header().Set("Cache-Control", "no-store")
	p, code, msg := c.billing.requireSignedIn(r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return nil, nil, nil
	}
	company, member, err := c.store.ForMember(r.Context(), p.ID)
	if err == nil && company == nil {
		err = ErrCompanyNotFound
	}
	if err == nil && manage && !member.manages() {
		err = ErrCompanyForbidden
	}
	if err != nil {
		writeCompanyErr(w, err, "company unavailable")
		return nil, nil, nil
	}
	return p, company, member
}

func (c *CompanyPlans) handlePricing(w http.ResponseWriter, r *http.Request) {
	prices, err := c.store.SeatPrices(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "pricing unavailable")
		return
	}
	view := enterprisePricingView{
		CheckoutEnabled: c.billing.checkoutConfiguredAndEnabled(r.Context()), Prices: []seatPriceView{},
	}
	for _, price := range prices {
		if price.Active && price.StripePriceID != "" {
			view.Prices = append(view.Prices, seatPriceView{
				Interval: price.Interval, UnitCents: price.UnitCents, Currency: price.Currency,
				MinSeats: price.MinSeats, PriceCapSeats: price.PriceCapSeats,
			})
		}
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, view)
}

func (c *CompanyPlans) handleCheckout(w http.ResponseWriter, r *http.Request) {
	if !c.billing.requireCheckoutEnabled(w, r) {
		return
	}
	if !c.billing.CheckoutEnabled() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, ErrBillingNotConfigured.Error())
		return
	}
	p, code, msg := c.billing.requireSignedIn(r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	var body struct {
		CompanyName string `json:"company_name"`
		Seats       int    `json:"seats"`
		Interval    string `json:"interval"`
		UnitCents   int    `json:"expected_unit_cents"`
		SuccessURL  string `json:"success_url"`
		CancelURL   string `json:"cancel_url"`
	}
	if err := decodeJSONBody(r, &body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	url, sessionID, err := c.Checkout(r, p, CompanyCheckout{
		Name: body.CompanyName, Seats: body.Seats, Interval: body.Interval, UnitCents: body.UnitCents,
		SuccessURL: body.SuccessURL, CancelURL: body.CancelURL,
	})
	if err != nil {
		writeCompanyErr(w, err, "could not start checkout")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, checkoutURLView{URL: url, SessionID: sessionID})
}

func (c *CompanyPlans) handleCompany(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	p, code, msg := c.billing.requireSignedIn(r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	view, err := c.companyPage(r, p)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "company unavailable")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, view)
}

func (c *CompanyPlans) companyPage(r *http.Request, p *identitykit.Profile) (companyPageView, error) {
	ctx := r.Context()
	view := companyPageView{Members: []companyMemberView{}, Invitations: []companyInvitationView{}}
	company, me, err := c.store.ForMember(ctx, p.ID)
	if err != nil || company == nil {
		return view, err
	}
	view.CompanyName, view.Role, view.HasSeat = company.Name, me.Role, me.HasSeat
	view.Active = company.Live(time.Now())
	if !me.manages() {
		return view, nil
	}
	used, err := c.store.SeatsUsed(ctx, company.ID)
	if err != nil {
		return view, err
	}
	fewest, err := c.fewestSeats(ctx)
	if err != nil {
		return view, err
	}
	members, err := c.store.Members(ctx, company.ID)
	if err != nil {
		return view, err
	}
	invitations, err := c.store.Invitations(ctx, company.ID)
	if err != nil {
		return view, err
	}
	summary := viewCompany(*company, used, fewest(*company))
	view.Company = &summary
	view.JoinableDomain = companyEmailDomain(p.Email, p.EmailVerifiedAt != nil)
	for _, m := range members {
		view.Members = append(view.Members, companyMemberView{
			ProfileID: m.ProfileID, Name: m.Name, Email: m.Email, Role: m.Role, HasSeat: m.HasSeat, JoinedAt: m.JoinedAt,
		})
	}
	for _, i := range invitations {
		view.Invitations = append(view.Invitations, companyInvitationView{
			ID: i.ID, Email: i.Email, Role: i.Role, ExpiresAt: i.ExpiresAt, Expired: !i.ExpiresAt.After(time.Now()),
		})
	}
	return view, nil
}

// writePage answers a change with the company as it now is.
func (c *CompanyPlans) writePage(w http.ResponseWriter, r *http.Request, p *identitykit.Profile) {
	view, err := c.companyPage(r, p)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "company unavailable")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, view)
}

func (c *CompanyPlans) handleUpdateCompany(w http.ResponseWriter, r *http.Request) {
	p, company, _ := c.member(w, r, true)
	if company == nil {
		return
	}
	var body struct {
		Name           *string `json:"name"`
		AutoJoinDomain *string `json:"auto_join_domain"`
	}
	if err := decodeJSONBody(r, &body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	if body.Name != nil {
		name, err := cleanCompanyName(*body.Name)
		if err == nil {
			err = c.store.Rename(r.Context(), company.ID, name)
		}
		if err != nil {
			writeCompanyErr(w, err, "could not save the company")
			return
		}
	}
	if body.AutoJoinDomain != nil {
		domain := strings.ToLower(strings.TrimSpace(*body.AutoJoinDomain))
		if domain != "" && domain != companyEmailDomain(p.Email, p.EmailVerifiedAt != nil) {
			writeCompanyErr(w, ErrCompanyDomain, "could not save the company")
			return
		}
		if domain != "" && !company.Live(time.Now()) {
			writeCompanyErr(w, ErrCompanyNotActive, "could not save the company")
			return
		}
		if err := c.store.ChangeAutoJoinDomain(r.Context(), company.ID, domain); err != nil {
			writeCompanyErr(w, err, "could not save the company")
			return
		}
	}
	c.writePage(w, r, p)
}

func (c *CompanyPlans) handleDiscardCompany(w http.ResponseWriter, r *http.Request) {
	_, company, me := c.member(w, r, true)
	if company == nil {
		return
	}
	if me.Role != companyOwner {
		writeCompanyErr(w, ErrCompanyOwnerOnly, "could not discard the company")
		return
	}
	if err := c.Discard(r.Context(), company); err != nil {
		writeCompanyErr(w, err, "could not discard the company")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, okView{OK: true})
}

func (c *CompanyPlans) handleSeats(w http.ResponseWriter, r *http.Request) {
	p, company, _ := c.member(w, r, true)
	if company == nil {
		return
	}
	var body struct {
		Seats int `json:"seats"`
	}
	if err := decodeJSONBody(r, &body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	// Adding seats charges the card, so the billing freeze closes it like any
	// other new spend. Giving seats up stays open.
	if body.Seats > company.Seats && !c.billing.requireCheckoutEnabled(w, r) {
		return
	}
	if _, err := c.ChangeSeats(r.Context(), company.ID, body.Seats); err != nil {
		writeCompanyErr(w, err, "could not change the seats")
		return
	}
	slog.Info("billing: company seats changed", "company", company.ID, "by", p.ID, "from", company.Seats, "to", body.Seats)
	c.writePage(w, r, p)
}

func (c *CompanyPlans) handlePortal(w http.ResponseWriter, r *http.Request) {
	_, company, _ := c.member(w, r, true)
	if company == nil {
		return
	}
	var body struct {
		ReturnURL string `json:"return_url"`
	}
	if err := decodeJSONBody(r, &body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	url, err := c.Portal(r.Context(), company, body.ReturnURL)
	if err != nil {
		writeCompanyErr(w, err, "could not open billing portal")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, checkoutURLView{URL: url})
}

func (c *CompanyPlans) handleInvite(w http.ResponseWriter, r *http.Request) {
	p, company, _ := c.member(w, r, true)
	if company == nil {
		return
	}
	var body struct {
		Emails []string `json:"emails"`
		Role   string   `json:"role"`
	}
	if err := decodeJSONBody(r, &body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	role := firstNonEmpty(strings.ToLower(strings.TrimSpace(body.Role)), companyMember)
	if role != companyMember && role != companyAdmin {
		writeCompanyErr(w, ErrCompanyRole, "could not send invitations")
		return
	}
	invited, err := c.Invite(r.Context(), company, p, role, body.Emails)
	if err != nil {
		writeCompanyErr(w, err, "could not send invitations")
		return
	}
	if invited == nil {
		invited = []string{}
	}
	httputil.WriteJSON(w, http.StatusOK, invitedView{Invited: invited})
}

// pathID reads the {id} of the route, writing the refusal when it is not one.
func pathID(w http.ResponseWriter, r *http.Request, missing error) (string, bool) {
	id := strings.TrimSpace(r.PathValue("id"))
	if _, ok := database.ResourceUUID(id); !ok {
		writeCompanyErr(w, missing, "not found")
		return "", false
	}
	return id, true
}

func (c *CompanyPlans) handleResendInvitation(w http.ResponseWriter, r *http.Request) {
	p, company, _ := c.member(w, r, true)
	if company == nil {
		return
	}
	id, ok := pathID(w, r, ErrCompanyInviteNotFound)
	if !ok {
		return
	}
	if err := c.ResendInvitation(r.Context(), company, p, id); err != nil {
		writeCompanyErr(w, err, "could not send the invitation")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, okView{OK: true})
}

func (c *CompanyPlans) handleRevokeInvitation(w http.ResponseWriter, r *http.Request) {
	_, company, _ := c.member(w, r, true)
	if company == nil {
		return
	}
	id, ok := pathID(w, r, ErrCompanyInviteNotFound)
	if !ok {
		return
	}
	if err := c.store.RevokeInvitation(r.Context(), company.ID, id); err != nil {
		writeCompanyErr(w, err, "could not cancel the invitation")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, okView{OK: true})
}

func (c *CompanyPlans) handleUpdateMember(w http.ResponseWriter, r *http.Request) {
	_, company, me := c.member(w, r, true)
	if company == nil {
		return
	}
	id, ok := pathID(w, r, ErrCompanyMemberNotFound)
	if !ok {
		return
	}
	var body struct {
		Role    *string `json:"role"`
		HasSeat *bool   `json:"has_seat"`
	}
	if err := decodeJSONBody(r, &body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	if body.Role != nil {
		switch *body.Role {
		case companyMember, companyAdmin:
		case companyOwner:
			if me.Role != companyOwner {
				writeCompanyErr(w, ErrCompanyOwnerOnly, "could not change this person")
				return
			}
		default:
			writeCompanyErr(w, ErrCompanyRole, "could not change this person")
			return
		}
	}
	if err := c.store.UpdateMemberAs(r.Context(), company.ID, id, me.Role, MemberChange{Role: body.Role, HasSeat: body.HasSeat}); err != nil {
		writeCompanyErr(w, err, "could not change this person")
		return
	}
	if body.HasSeat != nil && *body.HasSeat {
		c.memberJoined(r.Context(), company, id)
	} else {
		c.billing.invalidateProfileAccess(id)
	}
	httputil.WriteJSON(w, http.StatusOK, okView{OK: true})
}

// handleRemoveMember takes someone out of the company. A member may take
// themselves out; anyone else needs a manager.
func (c *CompanyPlans) handleRemoveMember(w http.ResponseWriter, r *http.Request) {
	p, company, me := c.member(w, r, false)
	if company == nil {
		return
	}
	id, ok := pathID(w, r, ErrCompanyMemberNotFound)
	if !ok {
		return
	}
	if !strings.EqualFold(id, p.ID) && !me.manages() {
		writeCompanyErr(w, ErrCompanyForbidden, "could not remove this person")
		return
	}
	if err := c.store.RemoveMemberAs(r.Context(), company.ID, id, me.Role, strings.EqualFold(id, p.ID)); err != nil {
		writeCompanyErr(w, err, "could not remove this person")
		return
	}
	c.billing.invalidateProfileAccess(id)
	httputil.WriteJSON(w, http.StatusOK, okView{OK: true})
}

type invitationTokenBody struct {
	Token string `json:"token"`
}

// handlePreviewInvitation names the company before asking anyone to sign in.
func (c *CompanyPlans) handlePreviewInvitation(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	var body invitationTokenBody
	if err := decodeJSONBody(r, &body); err != nil || strings.TrimSpace(body.Token) == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "token required")
		return
	}
	company, err := c.store.InvitationCompany(r.Context(), hashInvitationToken(body.Token))
	if err != nil {
		writeCompanyErr(w, err, "could not read this invitation")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, invitationView{CompanyName: company.Name})
}

func (c *CompanyPlans) handleAcceptInvitation(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	p, code, msg := c.billing.requireSignedIn(r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	var body invitationTokenBody
	if err := decodeJSONBody(r, &body); err != nil || strings.TrimSpace(body.Token) == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "token required")
		return
	}
	hash := hashInvitationToken(body.Token)
	company, err := c.store.AcceptInvitation(r.Context(), hash, p.ID)
	if err != nil {
		writeCompanyErr(w, err, "could not accept this invitation")
		return
	}
	c.memberJoined(r.Context(), company, p.ID)
	httputil.WriteJSON(w, http.StatusOK, invitationView{CompanyName: company.Name})
}
