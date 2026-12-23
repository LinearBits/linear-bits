package billing

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/telemetry"
	"github.com/LinearBits/linear-bits/shared/textutil"
	"github.com/stripe/stripe-go/v82"
)

// Store is the billing persistence surface used by the HTTP handler.
type Store interface {
	GetByProfileID(ctx context.Context, profileID string) (*BillingState, error)
	GetByStripeCustomerID(ctx context.Context, customerID string) (*BillingState, error)
	SaveStripeCustomerID(ctx context.Context, profileID, customerID string) error
	UpdateSubscription(ctx context.Context, profileID, planID, status, subscriptionID string, periodEnd *time.Time) error
	ClearSubscription(ctx context.Context, profileID string) error
	WebhookEventProcessed(ctx context.Context, eventID string) (bool, error)
	TryRecordWebhookEvent(ctx context.Context, eventID, eventType, claimToken string) (bool, error)
	// MarkWebhookEventProcessed commits a claimed event after all effects land.
	MarkWebhookEventProcessed(ctx context.Context, eventID, claimToken string) error
	// ReleaseWebhookEvent drops a claim whose apply failed, so a Stripe retry is
	// not swallowed as a duplicate.
	ReleaseWebhookEvent(ctx context.Context, eventID, claimToken string) error
	// ShouldApplySubscriptionEvent is false when a newer subscription webhook
	// was already applied (out-of-order delivery guard).
	ShouldApplySubscriptionEvent(ctx context.Context, profileID string, eventAt time.Time) (bool, error)
	MarkSubscriptionEventApplied(ctx context.Context, profileID string, eventAt time.Time) error
}

// Handler serves billing catalog, checkout, portal, and Stripe webhooks.
type Handler struct {
	repo                   Store
	auth                   identitykit.Authenticator
	support                SupportOpsStore
	mailer                 LifecycleMailer
	alerts                 AlertSink
	terms                  TermsRecorder
	engine                 entitlementEngine
	hostedResumeDraftUsage func(context.Context, *identitykit.Profile) *entitlementkit.Allowance
	flags                  featureflags.Gate
	secret                 string
	stripe                 *stripeAPI
	whSec                  string
	portalStandard         string
	portalAccess           string
	regionalAccessPricing  bool
	countryPriceBookLookup func(context.Context, string, string) bool
	accessReadiness        *regionalAccessReadinessCache
	frozenPortal           *frozenPortalCache
	creditPack50           string
	appURL                 string
	allowedOrigins         []string
	// saveOfferCoupon is the Stripe coupon a cancelling member may accept;
	// empty hides the discount offer. See cancel_intent.go.
	saveOfferCoupon string
	// saveOfferLocks and addonLocks serialize per-profile Stripe mutations; pointers so `locked := *h` shares them.
	saveOfferLocks *profileLockSet
	addonLocks     *profileLockSet
	// promos backs admin-minted trial codes (promo.go); nil answers every code as unknown.
	promos       PromoCodes
	jobsProgress JobsProgressSource // the Jobs half of the value summary; nil without Jobs
	valueSummary ValueSummaryStore  // learning half of the value summary; wired by internal/app
	// company runs the Enterprise plan; nil until NewCompanyPlans adds it.
	company *CompanyPlans
}

type authCacheInvalidator interface {
	InvalidateAuthCache(profileID string)
}

func (h *Handler) invalidateProfileAccess(profileID string) {
	if h == nil || strings.TrimSpace(profileID) == "" {
		return
	}
	if inv, ok := h.auth.(authCacheInvalidator); ok {
		inv.InvalidateAuthCache(profileID)
	}
	if h.engine != nil {
		h.engine.InvalidateResolveCache(profileID)
	}
}

// NewHandler constructs a billing handler from config. Stripe is optional until env is set.
func NewHandler(repo Store, auth identitykit.Authenticator, cfg config.Config, opts ...HandlerOption) *Handler {
	if cfg.StripeSecretKey != "" {
		// SDK pin is logged for ops; webhook verification ignores event API-version
		// mismatch and re-fetches subscription objects at this version instead.
		slog.Info("billing: stripe client ready", "sdk_api_version", stripe.APIVersion)
	}
	if cfg.RegionalAccessPricingEnabled && (cfg.StripePortalConfigurationAccess == "" ||
		cfg.StripePortalConfigurationAccess == cfg.StripePortalConfigurationStandard) {
		slog.Error("billing: regional Access pricing needs its own STRIPE_PORTAL_CONFIGURATION_ACCESS; " +
			"Access-country Pro stays withheld until it is set")
	}
	h := &Handler{
		repo:                  repo,
		auth:                  auth,
		secret:                cfg.StripeSecretKey,
		stripe:                newStripeAPI(cfg.StripeSecretKey),
		whSec:                 cfg.StripeWebhookSecret,
		portalStandard:        cfg.StripePortalConfigurationStandard,
		portalAccess:          cfg.StripePortalConfigurationAccess,
		regionalAccessPricing: cfg.RegionalAccessPricingEnabled,
		accessReadiness:       &regionalAccessReadinessCache{},
		frozenPortal:          &frozenPortalCache{},
		saveOfferLocks:        &profileLockSet{},
		addonLocks:            &profileLockSet{},
		creditPack50:          cfg.StripePriceIDCreditsPack50,
		appURL:                cfg.AppURL,
		allowedOrigins:        append([]string{}, cfg.AllowedOrigins...),
		saveOfferCoupon:       cfg.StripeSaveOfferCoupon,
	}
	for _, opt := range opts {
		if opt != nil {
			opt(h)
		}
	}
	return h
}

// ErrBillingDisabled signals that the billing release flag is off.
var ErrBillingDisabled = errors.New("billing checkout temporarily unavailable")

func (h *Handler) checkoutEnabled(ctx context.Context) bool {
	return featureflags.Enabled(ctx, h.flags, featureflags.Billing)
}

func (h *Handler) requireCheckoutEnabled(w http.ResponseWriter, r *http.Request) bool {
	if h.checkoutEnabled(r.Context()) {
		return true
	}
	w.Header().Set("Retry-After", "60")
	httputil.WriteErr(w, http.StatusServiceUnavailable, ErrBillingDisabled.Error())
	return false
}

func (h *Handler) checkoutConfiguredAndEnabled(ctx context.Context) bool {
	return featureflags.Enabled(ctx, h.flags, featureflags.Billing) && h.CheckoutEnabled()
}

// CheckoutEnabled reports whether Stripe Checkout can be started. Checkout and
// credit-pack purchase both require webhook verification so paid entitlements
// cannot be started without a path to fulfill them, and the Standard portal
// configuration because every Pro subscriber manages their card and cancels
// through it: createPortalSession refuses a Pro account without one, so selling
// Pro where it is unset would start subscriptions nobody can update or cancel.
// A missing or shared Access portal configuration is not checked here: it only
// withholds Access-book Pro (accessPriceBookReady), never Standard checkout.
func (h *Handler) CheckoutEnabled() bool {
	return h != nil && h.secret != "" && h.appURL != "" && h.whSec != "" && h.portalStandard != ""
}

func (h *Handler) portalConfiguredForState(ctx context.Context, state *BillingState) bool {
	if h == nil || state == nil || h.secret == "" || h.appURL == "" {
		return false
	}
	book, ok := normalizePriceBook(state.PriceBook)
	if !ok {
		return false
	}
	if NormalizePlanID(state.PlanID) == PlanPro {
		if book == PriceBookAccess {
			return h.portalAccess != ""
		}
		return h.portalStandard != ""
	}
	if book == PriceBookAccess {
		return false
	}
	return featureflags.Enabled(ctx, h.flags, featureflags.Billing) || h.portalStandard != ""
}

// WebhookEnabled reports whether webhook signature verification is configured.
func (h *Handler) WebhookEnabled() bool {
	return h != nil && h.whSec != ""
}

// creditPackCatalog resolves the credit-pack price ID configured on this handler.
func (h *Handler) creditPackCatalog() []CreditPack {
	return CreditPackCatalog(h.creditPack50)
}

// Register mounts the billing surface.
//
// The `billing` release flag is a freeze on STARTING spend, not on ending or
// repairing it. Exactly three routes close behind requireCheckoutEnabled —
// POST /checkout, POST /credits/checkout, and POST /addons (engine_api.go) —
// because those are the only ones that can charge a card or add a paid item to
// a subscription. Everything else stays open on purpose:
//
//   - POST /portal, DELETE /addons/{offer_id}: a customer must always be able
//     to change their card, cancel, or drop an addon during a freeze. /portal
//     is NOT simply open, though: the Pro portal configuration this service
//     pins deliberately allows a subscription PRICE update across the Pro
//     product's three cycle prices (validatePortalPriceIsolation), and
//     weekly -> annual bills a proration immediately. So while the flag is off
//     a Pro portal session is created against a derived configuration with
//     subscription updates disabled — card change, invoice history and
//     cancellation survive, starting new spend does not. See the portal price
//     freeze block in regional_readiness.go.
//   - POST /webhook: Stripe fulfillment for charges that already happened;
//     refusing here would strand paid entitlements, not prevent them.
//   - the /admin/* support ops (resync, payments, refund, cancel, trial):
//     billing-manager-only remediation, which is what a freeze is declared FOR.
//     Two of these DO restart spend and are open anyway, by that same
//     authority: POST /admin/cancel/{id} with {"resume":true} un-cancels a
//     subscription so it renews and charges again (support_ops.go), and trial
//     extension mutates a subscription — it grants free time, but the trial
//     still converts to a paid renewal at its new end.
//   - all GETs: reads never move money.
//
// Residual, stated so nobody has to rediscover it: non-Pro portal sessions
// carry no configuration and therefore run on the Stripe account's DEFAULT
// portal configuration, whose features this service neither pins nor
// validates. If that default is ever given subscription_update, a Starter
// customer could upgrade mid-freeze.
//
// Note the checkout gate on POST /addons runs BEFORE authentication, matching
// /checkout and /credits/checkout: a signed-out caller gets the flag refusal
// rather than 401. That leaks only the operator freeze state.
//
// Add a route to the closed set only if it can begin a charge.
func (h *Handler) Register(mux httproute.Router) {
	h.registerEngineRoutes(mux)
	mux.HandleFunc("GET /api/billing/value-summary", h.handleBillingValueSummary)
	mux.HandleFunc("POST /api/billing/checkout", h.handleCheckout)
	mux.HandleFunc("POST /api/billing/portal", h.handlePortal)
	h.registerCancelIntentRoutes(mux)
	mux.HandleFunc("POST /api/billing/webhook", h.handleWebhook)
	mux.HandleFunc("GET /api/billing/credits/packs", h.handleCreditPacks)
	mux.HandleFunc("POST /api/billing/credits/checkout", h.handleCreditsCheckout)
	billingAdmin := httproute.With(mux, httproute.Access(httproute.Staff), httproute.Denied("forbidden"))
	billingAdmin.HandleFunc("POST /api/billing/admin/resync/{id}", h.handleAdminResync)
	h.registerSupportOpsRoutes(billingAdmin)
	h.registerPromoRoutes(mux)
}

func setBillingRegionalCatalogCache(w http.ResponseWriter) {
	w.Header().Set("Cache-Control", "private, no-store")
	w.Header().Add("Vary", "X-LinearBits-Country")
}

func (h *Handler) verifiedPlanCheckoutPriceForBook(r *http.Request, planID, interval, priceBook string) bool {
	if h.engine == nil || !h.engine.HasRegistry() {
		return false
	}

	planID = strings.TrimSpace(strings.ToLower(planID))
	if planID != PlanStarter && planID != PlanPro {
		return false
	}
	interval = normalizeInterval(interval)
	if interval == "" {
		return false
	}
	p, ok := h.engine.Plan(r.Context(), planID)
	if !ok || !p.Active || !p.Visible {
		return false
	}
	if priceBook == PriceBookAccess {
		cat, err := h.engine.Catalog(r.Context())
		if err != nil || !h.accessPriceBookReady(r.Context(), cat.Plans) {
			return false
		}
	}
	return h.planCheckoutPriceAvailableForBook(p, interval, priceBook)
}

func (h *Handler) planCheckoutPriceAvailable(p entitlementkit.Plan, interval string) bool {
	return h.planCheckoutPriceAvailableForBook(p, interval, PriceBookStandard)
}

func (h *Handler) planCheckoutPriceAvailableForBook(p entitlementkit.Plan, interval, priceBook string) bool {
	interval = normalizeInterval(interval)
	if interval == "" || !p.Active || !p.Visible {
		return false
	}
	price, found := p.PriceForBook(interval, priceBook)
	if !found {
		return false
	}
	return price.Visible && price.PriceCents > 0 && h.stripePriceIDForBook(p, interval, priceBook) != ""
}

func (h *Handler) catalogHasSellablePlanForBook(plans []entitlementkit.Plan, priceBook string) bool {
	for _, p := range plans {
		planPriceBook := priceBook
		if p.ID != PlanPro {
			planPriceBook = PriceBookStandard
		}
		for _, interval := range []string{IntervalMonth, IntervalWeek, IntervalYear} {
			if h.planCheckoutPriceAvailableForBook(p, interval, planPriceBook) {
				return true
			}
		}
	}
	return false
}

func (h *Handler) handleCheckout(w http.ResponseWriter, r *http.Request) {
	if !h.requireCheckoutEnabled(w, r) {
		return
	}
	if !h.CheckoutEnabled() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, ErrBillingNotConfigured.Error())
		return
	}
	p, code, msg := h.requireSignedIn(r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
	var body struct {
		Kind              string                  `json:"kind"`
		ID                string                  `json:"id"`
		PlanID            string                  `json:"plan_id"`
		Interval          string                  `json:"interval"`
		Quantity          int                     `json:"quantity"`
		SuccessURL        string                  `json:"success_url"`
		CancelURL         string                  `json:"cancel_url"`
		UIMode            string                  `json:"ui_mode"`
		ExpectedPriceBook string                  `json:"expected_price_book"`
		ExpectedPrice     *planCheckoutPriceQuote `json:"expected_price"`
		Campaign          string                  `json:"campaign"`
		PromoCode         string                  `json:"promo_code"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}

	kind := strings.TrimSpace(strings.ToLower(body.Kind))
	if kind != "" && kind != "plan" && kind != "offer" && kind != "credit_pack" {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid checkout kind")
		return
	}
	if kind == "credit_pack" {
		httputil.WriteErr(w, http.StatusServiceUnavailable, ErrCreditsMovedToJobs.Error())
		return
	}
	promoRaw := strings.TrimSpace(body.PromoCode)
	if promoRaw != "" && kind == "offer" {
		writePromoRejection(w, PromoReasonPlanNotEligible)
		return
	}
	if kind == "offer" {
		offerID := firstNonEmpty(body.ID, body.PlanID)
		url, sessionID, err := h.createOfferCheckoutSession(r, p, offerID, body.Quantity, body.SuccessURL, body.CancelURL)
		if err != nil {
			switch {
			case errors.Is(err, ErrCreditsMovedToJobs):
				httputil.WriteErr(w, http.StatusServiceUnavailable, ErrCreditsMovedToJobs.Error())
			case errors.Is(err, ErrInvalidPlan), errors.Is(err, ErrInvalidCreditPack), errors.Is(err, ErrInvalidReturnURL):
				httputil.WriteClientErr(w, err, http.StatusBadRequest, "invalid request")
			case errors.Is(err, ErrAlreadySubscribed):
				httputil.WriteClientErr(w, err, http.StatusConflict, "already subscribed")
			default:
				httputil.LogAndWriteErr(w, err, http.StatusBadGateway, "could not start checkout")
			}
			return
		}
		httputil.WriteJSON(w, http.StatusOK, checkoutURLResponse{URL: url, SessionID: sessionID})
		return
	}
	planID := firstNonEmpty(body.PlanID, body.ID)
	normalizedPlanID := strings.TrimSpace(strings.ToLower(planID))
	var promo *PromoCode
	if promoRaw != "" {
		code, ok := NormalizePromoCode(promoRaw)
		if !ok {
			writePromoRejection(w, PromoReasonUnknown)
			return
		}
		found, reason, err := h.evaluatePromo(r.Context(), code, NormalizePlanID(planID), normalizeInterval(body.Interval), p)
		if err != nil {
			w.Header().Set("Retry-After", "30")
			httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "could not verify the promo code — try again")
			return
		}
		if reason != "" {
			writePromoRejection(w, reason)
			return
		}
		promo = found
	}
	pricing := h.pricingContext(r)
	checkoutPriceBook := pricing.PriceBook
	if normalizedPlanID != PlanPro {
		checkoutPriceBook = PriceBookStandard
	}
	if expected := strings.TrimSpace(body.ExpectedPriceBook); expected != "" {
		normalizedExpected, valid := normalizePriceBook(expected)
		if !valid || normalizedExpected != checkoutPriceBook {
			httputil.WriteErr(w, http.StatusConflict, ErrCheckoutPriceChanged.Error())
			return
		}
	}
	if (normalizedPlanID == PlanStarter || normalizedPlanID == PlanPro) && normalizeInterval(body.Interval) != "" &&
		!h.verifiedPlanCheckoutPriceForBook(r, planID, body.Interval, checkoutPriceBook) {
		w.Header().Set("Retry-After", "60")
		httputil.WriteErr(w, http.StatusServiceUnavailable, "live billing price is temporarily unavailable")
		return
	}
	pricingCountry := ""
	if pricing.CountryCode != nil {
		pricingCountry = *pricing.CountryCode
	}
	url, clientSecret, sessionID, err := h.createPlanCheckoutSession(
		r, p, planID, body.Interval, body.SuccessURL, body.CancelURL, body.UIMode, checkoutPriceBook, pricingCountry,
		normalizeAcquisitionCampaign(body.Campaign), promo, body.ExpectedPrice,
	)
	if err != nil {
		telemetry.BillingEvent(r.Context(), "checkout_session_created", normalizedPlanID, "failure",
			"interval", normalizeInterval(body.Interval), "price_book", checkoutPriceBook)
		var rejection *PromoRejection
		switch {
		case errors.As(err, &rejection):
			writePromoRejection(w, rejection.Reason)
		case errors.Is(err, ErrPromoEligibilityUnavailable), errors.Is(err, ErrTrialEligibilityUnavailable):
			w.Header().Set("Retry-After", "30")
			httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, err.Error())
		case errors.Is(err, ErrInvalidPlan), errors.Is(err, ErrInvalidReturnURL),
			errors.Is(err, ErrCycleNotConfigured), errors.Is(err, ErrInvalidInterval),
			errors.Is(err, ErrInvalidCheckoutUIMode):
			httputil.WriteClientErr(w, err, http.StatusBadRequest, "invalid request")
		case errors.Is(err, ErrAlreadySubscribed), errors.Is(err, ErrCoveredByCompany):
			httputil.WriteClientErr(w, err, http.StatusConflict, "already subscribed")
		case errors.Is(err, ErrCheckoutPriceChanged):
			httputil.WriteErr(w, http.StatusConflict, ErrCheckoutPriceChanged.Error())
		default:
			httputil.LogAndWriteErr(w, err, http.StatusBadGateway, "could not start checkout")
		}
		return
	}
	h.recordCheckoutStart(r.Context(), p, planID, body.Interval, checkoutPriceBook)
	telemetry.BillingEvent(r.Context(), "checkout_session_created", normalizedPlanID, "ok",
		"interval", normalizeInterval(body.Interval), "price_book", checkoutPriceBook, "ui_mode", body.UIMode)
	if clientSecret != "" {
		httputil.WriteJSON(w, http.StatusOK, checkoutClientSecretResponse{
			ClientSecret: clientSecret,
			SessionID:    sessionID,
		})
		return
	}
	httputil.WriteJSON(w, http.StatusOK, checkoutURLResponse{
		URL:       url,
		SessionID: sessionID,
	})
}

func (h *Handler) handleCreditPacks(w http.ResponseWriter, r *http.Request) {
	httputil.WriteJSON(w, http.StatusOK, creditPacksResponse{Packs: []CreditPack{}})
}

func (h *Handler) handleCreditsCheckout(w http.ResponseWriter, r *http.Request) {
	if !h.requireCheckoutEnabled(w, r) {
		return
	}
	// Apply credits live on linear-pad-jobs after cutover; pad must not sell packs
	// that grant into the wrong database.
	httputil.WriteErr(w, http.StatusServiceUnavailable, ErrCreditsMovedToJobs.Error())
}

func (h *Handler) handlePortal(w http.ResponseWriter, r *http.Request) {
	if h == nil || h.secret == "" || h.appURL == "" {
		httputil.WriteErr(w, http.StatusServiceUnavailable, ErrBillingNotConfigured.Error())
		return
	}
	p, code, msg := h.requireSignedIn(r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
	var body struct {
		ReturnURL string `json:"return_url"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil && !errors.Is(err, io.EOF) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}

	url, err := h.createPortalSession(r, p, body.ReturnURL)
	if err != nil {
		telemetry.BillingEvent(r.Context(), "billing_portal_opened", NormalizePlanID(p.PlanID), "failure")
		switch {
		case errors.Is(err, ErrBillingNotConfigured):
			httputil.WriteErr(w, http.StatusServiceUnavailable, ErrBillingNotConfigured.Error())
		case errors.Is(err, ErrNoBillingAccount):
			// 409: signed-in, but no Stripe customer yet (comp/admin grant, or
			// never checked out). Distinct from a bad return_url (400).
			httputil.WriteClientErr(w, err, http.StatusConflict, "invalid request")
		case errors.Is(err, ErrInvalidReturnURL):
			httputil.WriteClientErr(w, err, http.StatusBadRequest, "invalid request")
		default:
			httputil.LogAndWriteErr(w, err, http.StatusBadGateway, "could not open billing portal")
		}
		return
	}
	telemetry.BillingEvent(r.Context(), "billing_portal_opened", NormalizePlanID(p.PlanID), "ok")
	httputil.WriteJSON(w, http.StatusOK, billingPortalResponse{URL: url})
}

func (h *Handler) requireSignedIn(r *http.Request) (*identitykit.Profile, int, string) {
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		return nil, code, msg
	}
	if p == nil || p.IsAnonymous {
		return nil, http.StatusUnauthorized, "sign in required"
	}
	return p, 0, ""
}

func (h *Handler) allowReturnURL(raw string) bool {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return true
	}
	origin := httpOrigin(raw)
	if origin == "" {
		return false
	}
	if appOrigin := httpOrigin(h.appURL); appOrigin != "" && strings.EqualFold(origin, appOrigin) {
		return true
	}
	for _, allowed := range h.allowedOrigins {
		if allowedOrigin := httpOrigin(allowed); allowedOrigin != "" && strings.EqualFold(origin, allowedOrigin) {
			return true
		}
	}
	return false
}

// httpOrigin returns scheme://host for an absolute http(s) URL, or "".
// Paths on APP_URL / ALLOWED_ORIGINS are ignored so a mis-set
// https://app.example/learn still allowlists https://app.example/profile.
// Userinfo and control characters are rejected so https://evil.com@allowed
// cannot pass origin matching.
func httpOrigin(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" || strings.IndexFunc(trimmed, func(r rune) bool { return r < 0x20 || r == 0x7f }) >= 0 {
		return ""
	}
	u, err := url.Parse(trimmed)
	if err != nil || u.Host == "" || u.User != nil {
		return ""
	}
	if u.Scheme != "http" && u.Scheme != "https" {
		return ""
	}
	return strings.TrimRight(u.Scheme+"://"+u.Host, "/")
}

func firstNonEmpty(values ...string) string {
	return textutil.FirstNonEmpty(values...)
}
