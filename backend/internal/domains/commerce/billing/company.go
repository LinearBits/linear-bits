package billing

import (
	"errors"
	"math"
	"net/mail"
	"regexp"
	"strings"
	"time"
	"unicode"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// The Enterprise plan: a company buys seats on one Stripe subscription, and
// every seated member has Pro for as long as the company pays.
//
// A seat never writes the member's own plan columns. Postgres projects it onto
// profiles.company_access_until (migration 20261220185027), and
// planaccess.WithCompanySeat folds that into the plan every reader sees, so a
// member keeps whatever they pay for themselves when they leave.
//
// The price is per seat up to a cap. From the cap on the total stays the same
// and the company may add any number of people: Stripe's quantity is what the
// company pays for and never goes above the cap.

const (
	companyBilledByStripe  = "stripe"
	companyBilledByInvoice = "invoice"

	companyOwner  = "owner"
	companyAdmin  = "admin"
	companyMember = "member"

	// How long a renewing company keeps access past the period it paid for, so
	// a lost renewal webhook never cuts off everyone at once. The reconciler
	// re-reads a quiet subscription within reconcileStaleAfter plus one pass,
	// which this has to outlast.
	companyRenewalGrace = 5 * 24 * time.Hour
	// Matches the dunning grace an individual subscriber gets.
	companyDunningGrace = 14 * 24 * time.Hour

	companyInvitationTTL   = 30 * 24 * time.Hour
	companyInviteBatch     = 100
	companyOpenInviteLimit = 2000
	companyMaxSeats        = 100000
)

var (
	ErrCoveredByCompany      = errors.New("your company already gives you Pro")
	ErrCompanyNotFound       = errors.New("you are not part of a company plan")
	ErrCompanyForbidden      = errors.New("only a company admin can do this")
	ErrCompanyOwnerOnly      = errors.New("only the company owner can do this")
	ErrAlreadyInCompany      = errors.New("you already belong to a company plan — leave it first")
	ErrCompanyName           = errors.New("enter a company name of up to 120 characters, without links or brackets")
	ErrCompanyNotActive      = errors.New("the company plan is not active — finish checkout or buy the plan again first")
	ErrCompanyOff            = errors.New("this company has no active plan right now")
	ErrCompanyHasPlan        = errors.New("the company already has a plan — change its seats instead")
	ErrCompanyPaymentDue     = errors.New("the last payment failed — update the payment method before changing seats")
	ErrCompanySeatsFull      = errors.New("every seat is taken — add seats first")
	ErrCompanySeatsInUse     = errors.New("more people hold seats than that — remove some first")
	ErrCompanySeatCount      = errors.New("choose a valid number of seats")
	ErrCompanySeatPayment    = errors.New("the payment for the new seats did not go through — update the payment method and try again")
	ErrCompanyInvoiced       = errors.New("this plan is billed by invoice — contact us to change it")
	ErrCompanyPriceMissing   = errors.New("the enterprise plan is not on sale right now")
	ErrCompanyInviteNotFound = errors.New("this invitation is no longer valid")
	ErrCompanyInviteEmails   = errors.New("enter up to 100 valid email addresses")
	ErrCompanyInviteLimit    = errors.New("too many invitations are open — cancel some first")
	ErrCompanyMemberNotFound = errors.New("that person is not in this company")
	ErrCompanyOwnerLeaves    = errors.New("make someone else the owner first")
	ErrCompanyHasOwner       = errors.New("the company already has an owner")
	ErrCompanyRole           = errors.New("choose admin or member")
	ErrCompanyDomain         = errors.New("you can only use the domain of your own verified work email")
	ErrCompanyDomainTaken    = errors.New("another company already uses this email domain")
)

// SeatPrice is what one seat costs on one billing cycle.
type SeatPrice struct {
	Interval        string
	UnitCents       int
	Currency        string
	MinSeats        int
	PriceCapSeats   int
	StripePriceID   string
	StripeProductID string
	Active          bool
	UpdatedAt       time.Time
}

// BilledSeats is the Stripe quantity for a company that wants seats seats: the
// price stops rising at the cap.
func (p SeatPrice) BilledSeats(seats int) int { return min(seats, p.PriceCapSeats) }

// CompanyAccount is one company and the plan it holds.
type CompanyAccount struct {
	ID                   string
	Name                 string
	BillingMode          string
	Status               string
	Interval             string
	Seats                int
	PriceCapSeats        int
	UnitCents            int
	Currency             string
	StripeCustomerID     string
	StripeSubscriptionID string
	CurrentPeriodEnd     *time.Time
	CancelAtPeriodEnd    bool
	PastDueSince         *time.Time
	AccessRevokedThrough *time.Time
	AccessUntil          *time.Time
	AutoJoinDomain       string
	CreatedAt            time.Time
}

// Unlimited reports whether the company reached the price cap, where the total
// stops rising and the number of people is no longer counted.
func (c CompanyAccount) Unlimited() bool { return c.Seats > 0 && c.Seats >= c.PriceCapSeats }

// Live reports whether the company gives its members Pro at now.
func (c CompanyAccount) Live(now time.Time) bool {
	return c.AccessUntil != nil && c.AccessUntil.After(now)
}

// Billing reports whether Stripe is still charging, or trying to charge, for
// this company.
func (c CompanyAccount) Billing() bool {
	return c.StripeSubscriptionID != "" && planSubscriptionBilling(c.Status)
}

// Draft reports whether the company never had a plan: checkout was started and
// not finished. A declined first payment leaves an incomplete subscription.
func (c CompanyAccount) Draft() bool {
	return c.BillingMode == companyBilledByStripe &&
		(c.StripeSubscriptionID == "" || c.Status == "incomplete" || c.Status == "incomplete_expired")
}

// Ended reports whether the company had a plan and nothing is left of it: no
// access at now, and no subscription that could charge again.
func (c CompanyAccount) Ended(now time.Time) bool {
	return !c.Draft() && !c.Billing() && c.Status != "paused" && !c.Live(now)
}

// seatsFree is how many more people fit, given used seats.
func (c CompanyAccount) seatsFree(used int) int {
	if c.Unlimited() {
		return math.MaxInt32
	}
	return max(c.Seats-used, 0)
}

// CompanyMember is one person in a company.
type CompanyMember struct {
	ProfileID string
	CompanyID string
	Name      string
	Email     string
	Role      string
	HasSeat   bool
	JoinedAt  time.Time
}

func (m CompanyMember) manages() bool { return m.Role == companyOwner || m.Role == companyAdmin }

// CompanyInvitation is an invitation nobody has accepted yet.
type CompanyInvitation struct {
	ID        string
	Email     string
	Role      string
	ExpiresAt time.Time
	CreatedAt time.Time
}

// companyAccessUntil is when the members' Pro ends under c's current billing
// state, or nil when they have none.
func companyAccessUntil(c CompanyAccount) *time.Time {
	if c.CurrentPeriodEnd == nil {
		return nil
	}
	periodEnd := c.CurrentPeriodEnd.UTC()
	if c.AccessRevokedThrough != nil && !periodEnd.After(*c.AccessRevokedThrough) {
		return nil
	}
	until := periodEnd
	switch c.Status {
	case "active", "trialing":
		if c.BillingMode == companyBilledByStripe && !c.CancelAtPeriodEnd {
			until = periodEnd.Add(companyRenewalGrace)
		}
	case "past_due", "unpaid":
		// Stripe has already moved the period on to the one it cannot collect
		// for, so the grace counts from the failure and not from the period.
		if c.PastDueSince == nil {
			return nil
		}
		if graceEnd := c.PastDueSince.UTC().Add(companyDunningGrace); graceEnd.Before(until) {
			until = graceEnd
		}
	default:
		return nil
	}
	return &until
}

// companyNameLink is an address with a path, such as evil.com/verify. A bare
// Booking.com or A/S is a name.
var companyNameLink = regexp.MustCompile(`\.[a-z]{2,}/`)

// cleanCompanyName trims name and refuses one that could carry a link or
// markup: it is printed in invitation mail sent to people outside the company.
func cleanCompanyName(name string) (string, error) {
	name = strings.Join(strings.Fields(name), " ")
	lower := strings.ToLower(name)
	if name == "" || len([]rune(name)) > 120 || strings.ContainsAny(name, "<>[]{}*`\\|") ||
		strings.Contains(lower, "://") || strings.Contains(lower, "www.") || companyNameLink.MatchString(lower) ||
		strings.ContainsFunc(name, func(r rune) bool { return !unicode.IsPrint(r) }) {
		return "", ErrCompanyName
	}
	return name, nil
}

// cleanInviteEmails lowercases, de-duplicates and checks raw.
func cleanInviteEmails(raw []string) ([]string, error) {
	seen := make(map[string]bool, len(raw))
	emails := make([]string, 0, len(raw))
	for _, value := range raw {
		email := strings.ToLower(strings.TrimSpace(value))
		if email == "" || seen[email] {
			continue
		}
		parsed, err := mail.ParseAddress(email)
		if err != nil || parsed.Address != email || len(email) > 320 ||
			!strings.Contains(email[strings.LastIndexByte(email, '@')+1:], ".") {
			return nil, ErrCompanyInviteEmails
		}
		seen[email] = true
		emails = append(emails, email)
	}
	if len(emails) == 0 || len(emails) > companyInviteBatch {
		return nil, ErrCompanyInviteEmails
	}
	return emails, nil
}

// companyEmailDomain is the domain a company may let people join by: the
// verified address's own, never a public mailbox provider's.
func companyEmailDomain(email string, verified bool) string {
	at := strings.LastIndexByte(email, '@')
	if !verified || at <= 0 || at == len(email)-1 {
		return ""
	}
	domain := strings.ToLower(strings.TrimSpace(email[at+1:]))
	if identitykit.IsWebmailDomain(domain) {
		return ""
	}
	return domain
}
