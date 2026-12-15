package billing

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"slices"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/telemetry"
	"github.com/stripe/stripe-go/v82"
)

// Cancel intent (migration 283).
//
// Cancellation itself stays in the Stripe customer portal: it is the one
// place a card, a cycle, and a cancellation are handled under Stripe's own
// consent rules. What the app adds is the step before the hand-off: a reason,
// an optional note, and a save offer. The reason is recorded as a
// 'cancel_intent' subscription event so churn has a why; the offer is applied
// server-side so a learner who takes it never reaches the portal at all.

// cancelReasons is the closed set the dialog offers. A free-text reason would
// be a place to type an email address into a metrics table.
var cancelReasons = map[string]bool{
	"too_expensive":     true,
	"not_using":         true,
	"missing_feature":   true,
	"done_interviewing": true,
	"other":             true,
}

const (
	saveOfferNone     = ""
	saveOfferDiscount = "discount"
	saveOfferYearly   = "switch_yearly"
	maxCancelNote     = 500
)

// cancelIntentStore is the optional persistence seam: the Postgres repository
// implements it; test fakes that do not simply answer 503.
type cancelIntentStore interface {
	RecordCancelIntent(ctx context.Context, profileID, subscriptionID, planID, reason, note, offer string) error
}

type cancelOfferStore interface {
	BillingInterval(ctx context.Context, profileID string) (string, error)
}

// saveOfferHistoryStore says whether the account has already taken the
// discount. It is once per account: without it a member could cancel, take
// the discount, and do it again every billing cycle.
type saveOfferHistoryStore interface {
	SaveOfferDiscountTaken(ctx context.Context, profileID string) (bool, error)
}

type saveOfferClaimStore interface {
	ClaimSaveOfferDiscount(ctx context.Context, profileID, subscriptionID, planID, reason, note string) (eventID int64, alreadyTaken bool, err error)
	ReleaseSaveOfferDiscountClaim(ctx context.Context, eventID int64, profileID string) error
}

// checkoutStartStore records each checkout session the API creates, the
// server-side "reached Stripe" step of the admin funnel.
type checkoutStartStore interface {
	RecordCheckoutStart(ctx context.Context, profileID, planID, interval, priceBook string) error
}

// SetSaveOfferCoupon installs the Stripe coupon id applied when a cancelling
// member accepts the discount offer. Empty hides that offer.
func (h *Handler) SetSaveOfferCoupon(coupon string) {
	h.saveOfferCoupon = strings.TrimSpace(coupon)
}

func (h *Handler) registerCancelIntentRoutes(mux httproute.Router) {
	mux.HandleFunc("POST /api/billing/cancel-intent", h.handleCancelIntent)
	mux.HandleFunc("GET /api/billing/cancel-offers", h.handleCancelOffers)
}

// handleCancelOffers tells the dialog which save offers apply to this
// subscription's cycle and the deployment's configured coupon.
func (h *Handler) handleCancelOffers(w http.ResponseWriter, r *http.Request) {
	p, code, msg := h.requireSignedIn(r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	state, err := h.repo.GetByProfileID(r.Context(), p.ID)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "billing unavailable")
		return
	}
	offers, err := h.availableCancelOffers(r.Context(), p.ID, state)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "billing unavailable")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"offers": offers})
}

func subscriptionEligibleForCancelOffer(state *BillingState) bool {
	if state == nil || strings.TrimSpace(state.StripeSubscriptionID) == "" {
		return false
	}
	switch strings.ToLower(strings.TrimSpace(state.SubscriptionStatus)) {
	case "active", "trialing":
		return true
	default:
		return false
	}
}

func (h *Handler) availableCancelOffers(ctx context.Context, profileID string, state *BillingState) ([]string, error) {
	offers := []string{}
	if !featureflags.Enabled(ctx, h.flags, featureflags.Billing) {
		return offers, nil
	}
	if !subscriptionEligibleForCancelOffer(state) {
		return offers, nil
	}
	if store, ok := h.repo.(cancelOfferStore); ok {
		interval, err := store.BillingInterval(ctx, profileID)
		if err != nil {
			return nil, err
		}
		switch strings.ToLower(strings.TrimSpace(interval)) {
		case "week", "month":
			offers = append(offers, saveOfferYearly)
		}
	}
	if h.saveOfferCoupon != "" {
		taken := false
		if store, ok := h.repo.(saveOfferHistoryStore); ok {
			var err error
			if taken, err = store.SaveOfferDiscountTaken(ctx, profileID); err != nil {
				return nil, err
			}
		}
		if !taken {
			offers = append(offers, saveOfferDiscount)
		}
	}
	return offers, nil
}

// handleCancelIntent records why a member is leaving and, for the discount
// offer, applies the coupon to their live subscription.
//
//	POST /api/billing/cancel-intent {reason, note?, offer?}
//	  200 {recorded:true, offer_applied:bool}
//	  400 unknown reason / offer, note too long
//	  401 guest
//	  409 no live subscription to cancel
//	  502 the coupon could not be applied (the intent is still recorded)
func (h *Handler) handleCancelIntent(w http.ResponseWriter, r *http.Request) {
	p, code, msg := h.requireSignedIn(r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	store, ok := h.repo.(cancelIntentStore)
	if !ok {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "cancellation feedback unavailable")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 4<<10)
	var body struct {
		Reason string `json:"reason"`
		Note   string `json:"note"`
		Offer  string `json:"offer"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	reason := strings.TrimSpace(strings.ToLower(body.Reason))
	if !cancelReasons[reason] {
		httputil.WriteErr(w, http.StatusBadRequest, "unknown reason")
		return
	}
	note := strings.TrimSpace(body.Note)
	// Characters, as the dialog's maxLength and the column's length() check
	// count them. Bytes refused a 300-character Arabic note: the reason was
	// lost and the discount the member had just chosen was not applied.
	if utf8.RuneCountInString(note) > maxCancelNote {
		httputil.WriteErr(w, http.StatusBadRequest, "note too long")
		return
	}
	offer := strings.TrimSpace(strings.ToLower(body.Offer))
	switch offer {
	case saveOfferNone, saveOfferYearly:
	case saveOfferDiscount:
		if !h.requireCheckoutEnabled(w, r) {
			return
		}
		if h.saveOfferCoupon == "" {
			httputil.WriteErr(w, http.StatusBadRequest, "offer unavailable")
			return
		}
	default:
		httputil.WriteErr(w, http.StatusBadRequest, "unknown offer")
		return
	}
	if offer == saveOfferDiscount {
		unlock := h.lockSaveOfferProfile(p.ID)
		defer unlock()
	}
	state, err := h.repo.GetByProfileID(r.Context(), p.ID)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "billing unavailable")
		return
	}
	if state == nil || strings.TrimSpace(state.StripeSubscriptionID) == "" {
		httputil.WriteErr(w, http.StatusConflict, "no live subscription")
		return
	}
	if offer != saveOfferNone {
		offers, err := h.availableCancelOffers(r.Context(), p.ID, state)
		if err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "billing unavailable")
			return
		}
		if !slices.Contains(offers, offer) {
			httputil.WriteErr(w, http.StatusBadRequest, "offer unavailable")
			return
		}
	}
	if offer != saveOfferDiscount {
		if err := store.RecordCancelIntent(r.Context(), p.ID, state.StripeSubscriptionID, state.PlanID, reason, note, offer); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "cancellation feedback unavailable")
			return
		}
		telemetry.BillingEvent(r.Context(), "cancel_intent_recorded", state.PlanID, "ok", "reason", reason, "offer", offer)
		httputil.WriteJSON(w, http.StatusOK, map[string]any{"recorded": true, "offer_applied": false})
		return
	}
	// Claim the one-time discount row atomically at the DB layer before calling
	// Stripe so multi-replica concurrency or post-Stripe write failures cannot
	// allow a second claim. Release the claim only if Stripe rejects the update.
	claimer, hasClaimer := store.(saveOfferClaimStore)
	var claimID int64
	if hasClaimer {
		var alreadyTaken bool
		claimID, alreadyTaken, err = claimer.ClaimSaveOfferDiscount(
			r.Context(), p.ID, state.StripeSubscriptionID, state.PlanID, reason, note,
		)
		if err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "billing unavailable")
			return
		}
		if alreadyTaken {
			httputil.WriteErr(w, http.StatusBadRequest, "offer unavailable")
			return
		}
	}
	if err := h.applySaveOfferCoupon(r.Context(), p.ID, state.StripeSubscriptionID); err != nil {
		slog.WarnContext(r.Context(), "billing: save offer coupon not applied",
			"profile", p.ID, "subscription", state.StripeSubscriptionID, "error", err)
		var recErr error
		if hasClaimer {
			releaseCtx, cancelRelease := context.WithTimeout(context.WithoutCancel(r.Context()), 5*time.Second)
			recErr = claimer.ReleaseSaveOfferDiscountClaim(releaseCtx, claimID, p.ID)
			cancelRelease()
			if recErr != nil {
				slog.WarnContext(r.Context(), "billing: save offer claim not released", "profile", p.ID, "error", recErr)
			}
		} else {
			recErr = store.RecordCancelIntent(r.Context(), p.ID, state.StripeSubscriptionID, state.PlanID, reason, note, saveOfferNone)
			if recErr != nil {
				slog.WarnContext(r.Context(), "billing: cancel intent not recorded", "profile", p.ID, "error", recErr)
			}
		}
		httputil.WriteJSON(w, http.StatusBadGateway, map[string]any{
			"recorded":      recErr == nil,
			"offer_applied": false,
			"error":         "The discount could not be applied just now. Nothing about your plan changed.",
		})
		return
	}
	// Once Stripe applies the coupon, persist the local cancellation state and
	// ledger marker on a detached context so a client disconnect cannot leave
	// SaveOfferDiscountTaken false for a repeat claim.
	persistCtx, cancelPersist := context.WithTimeout(context.WithoutCancel(r.Context()), 5*time.Second)
	defer cancelPersist()
	if canceller, ok := h.repo.(subscriptionCancellationStore); ok {
		if err := canceller.SetSubscriptionCancellation(persistCtx, p.ID, state.StripeSubscriptionID, false, nil); err != nil {
			slog.WarnContext(r.Context(), "billing: save offer local cancellation state not cleared",
				"profile", p.ID, "subscription", state.StripeSubscriptionID, "error", err)
		}
	}
	h.invalidateProfileAccess(p.ID)
	recorded := true
	if !hasClaimer {
		if err := store.RecordCancelIntent(persistCtx, p.ID, state.StripeSubscriptionID, state.PlanID, reason, note, offer); err != nil {
			slog.ErrorContext(r.Context(), "billing: applied save offer not recorded", "profile", p.ID, "error", err)
			recorded = false
		}
	}
	telemetry.BillingEvent(r.Context(), "save_offer_applied", state.PlanID, "ok", "reason", reason, "recorded", recorded)
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"recorded": recorded, "offer_applied": true})
}

func (h *Handler) lockSaveOfferProfile(profileID string) func() {
	if h == nil || strings.TrimSpace(profileID) == "" {
		return func() {}
	}
	locks := h.saveOfferLocks
	if locks == nil {
		// Zero-value Handlers (tests) fall back to one process-wide set so
		// copies of the same Handler still serialize against each other.
		locks = &fallbackSaveOfferLocks
	}
	return locks.lock(profileID)
}

var fallbackSaveOfferLocks profileLockSet

// profileLockSet hands out one mutex per profile and drops it once no caller
// holds or waits on it, so the set does not grow with every profile that has
// ever opened the save offer.
type profileLockSet struct {
	mu    sync.Mutex
	locks map[string]*profileLock
}

type profileLock struct {
	mu   sync.Mutex
	refs int
}

func (s *profileLockSet) lock(profileID string) func() {
	s.mu.Lock()
	if s.locks == nil {
		s.locks = make(map[string]*profileLock)
	}
	l, ok := s.locks[profileID]
	if !ok {
		l = &profileLock{}
		s.locks[profileID] = l
	}
	l.refs++
	s.mu.Unlock()
	l.mu.Lock()
	var once sync.Once
	return func() {
		once.Do(func() {
			l.mu.Unlock()
			s.mu.Lock()
			l.refs--
			if l.refs == 0 && s.locks[profileID] == l {
				delete(s.locks, profileID)
			}
			s.mu.Unlock()
		})
	}
}

func (s *profileLockSet) size() int {
	s.mu.Lock()
	defer s.mu.Unlock()
	return len(s.locks)
}

// applySaveOfferCoupon attaches the configured coupon and resumes a pending
// end-of-period cancellation. Stripe applies the coupon from the next invoice;
// an existing discount is replaced.
func (h *Handler) applySaveOfferCoupon(ctx context.Context, profileID, subscriptionID string) error {
	if h.saveOfferCoupon == "" {
		return errors.New("no save offer coupon configured")
	}
	sctx, cancel := boundStripeContext(ctx)
	defer cancel()
	params := saveOfferSubscriptionParams(h.saveOfferCoupon)
	params.Context = sctx
	params.SetIdempotencyKey("save-offer:" + strings.TrimSpace(profileID) + ":" + strings.TrimSpace(subscriptionID))
	_, err := h.stripe.subscriptions.Update(subscriptionID, params)
	return err
}

func saveOfferSubscriptionParams(coupon string) *stripe.SubscriptionParams {
	return &stripe.SubscriptionParams{
		CancelAtPeriodEnd: stripe.Bool(false),
		Discounts:         []*stripe.SubscriptionDiscountParams{{Coupon: stripe.String(coupon)}},
	}
}

// recordCheckoutStart is best-effort: a lost funnel row must never fail a
// checkout the learner is about to pay for.
func (h *Handler) recordCheckoutStart(ctx context.Context, p *identitykit.Profile, planID, interval, priceBook string) {
	store, ok := h.repo.(checkoutStartStore)
	if !ok || p == nil {
		return
	}
	if err := store.RecordCheckoutStart(ctx, p.ID, planID, interval, priceBook); err != nil {
		slog.WarnContext(ctx, "billing: checkout start not recorded", "profile", p.ID, "error", err)
	}
}

func (r *Repository) BillingInterval(ctx context.Context, profileID string) (string, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return "", errors.New("database pool unavailable")
	}
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return "", err
	}
	var interval string
	err = r.db.Pool().QueryRow(ctx, `
select coalesce(billing_interval, '') from public.profiles where id=$1::uuid`, uid).Scan(&interval)
	if database.IsNoRows(err) {
		return "", nil
	}
	return interval, err
}

func (r *Repository) SaveOfferDiscountTaken(ctx context.Context, profileID string) (bool, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return false, errors.New("database pool unavailable")
	}
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return false, err
	}
	var taken bool
	err = r.db.Pool().QueryRow(ctx, `
select exists (
  select 1 from billing.subscription_events
  where profile_id = $1 and status = 'cancel_intent' and save_offer = $2
)`, uid, saveOfferDiscount).Scan(&taken)
	return taken, err
}

func (r *Repository) RecordCancelIntent(ctx context.Context, profileID, subscriptionID, planID, reason, note, offer string) error {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return errors.New("database pool unavailable")
	}
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	_, err = r.db.Pool().Exec(ctx, `
insert into billing.subscription_events
  (profile_id, status, previous_status, plan_id, previous_plan, stripe_subscription_id,
   cancel_reason, cancel_note, save_offer)
values ($1, 'cancel_intent', '', $3, '', $2, $4, $5, $6)`,
		uid, subscriptionID, strings.ToLower(strings.TrimSpace(planID)), reason, note, offer)
	return err
}

func (r *Repository) RecordCheckoutStart(ctx context.Context, profileID, planID, interval, priceBook string) error {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return errors.New("database pool unavailable")
	}
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	_, err = r.db.Pool().Exec(ctx, `
insert into billing.checkout_starts (profile_id, plan_id, interval, price_book)
values ($1, $2, $3, $4)`,
		uid, strings.ToLower(strings.TrimSpace(planID)), normalizeInterval(interval), priceBook)
	return err
}
