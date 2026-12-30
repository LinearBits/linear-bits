package billing

import (
	"context"
	"fmt"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/stripe/stripe-go/v82"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

func (h *Handler) registerPromoRoutes(mux httproute.Router) {
	// The session is optional: an anonymous caller previews a code too.
	delegated := httproute.With(mux, httproute.Access(httproute.Delegated))
	delegated.HandleFunc("GET /api/billing/promo-codes/{code}", h.handlePromoCodePreview)
}

// optionalProfile returns the signed-in, non-anonymous caller or nil.
func (h *Handler) optionalProfile(r *http.Request) *identitykit.Profile {
	if h == nil || h.auth == nil {
		return nil
	}
	p, code, _ := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 || p == nil || p.IsAnonymous || strings.TrimSpace(p.ID) == "" {
		return nil
	}
	return p
}

// evaluatePromo loads a normalized code and decides whether p may apply it to
// planID/interval ("" skips that check). It returns the code (nil when
// unknown) and the reason it is not applicable, "" when it is.
func (h *Handler) evaluatePromo(ctx context.Context, code, planID, interval string, p *identitykit.Profile) (*PromoCode, string, error) {
	if h == nil || h.promos == nil {
		return nil, PromoReasonUnknown, nil
	}
	c, err := h.promos.FindPromoCode(ctx, code)
	if err != nil {
		return nil, "", err
	}
	if c == nil {
		return nil, PromoReasonUnknown, nil
	}
	profileID := ""
	if p != nil {
		profileID = p.ID
	}
	usage, err := h.promos.PromoCodeUsage(ctx, c.ID, profileID)
	if err != nil {
		return nil, "", err
	}
	paidBefore := false
	if profileID != "" && c.NewCustomersOnly {
		if paidBefore, err = h.promos.CustomerPaidBefore(ctx, profileID); err != nil {
			return nil, "", err
		}
	}
	reason := promoIneligibility(c, promoCheck{
		PlanID: planID, Interval: interval, Now: time.Now().UTC(), Usage: usage,
		SignedIn: profileID != "", PaidBefore: paidBefore,
	})
	return c, reason, nil
}

// handlePromoCodePreview answers whether a code applies, for the pricing page.
func (h *Handler) handlePromoCodePreview(w http.ResponseWriter, r *http.Request) {
	code, ok := NormalizePromoCode(r.PathValue("code"))
	if !ok {
		httputil.WriteErr(w, http.StatusNotFound, "promo code not found")
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	q := r.URL.Query()
	planID := ""
	if raw := strings.TrimSpace(q.Get("plan_id")); raw != "" {
		planID = NormalizePlanID(raw)
	}
	interval := ""
	invalidInterval := false
	if raw := strings.TrimSpace(q.Get("interval")); raw != "" {
		interval = normalizeInterval(raw)
		invalidInterval = interval == ""
	}
	c, reason, err := h.evaluatePromo(r.Context(), code, planID, interval, h.optionalProfile(r))
	if err != nil {
		w.Header().Set("Retry-After", "30")
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "promo codes are temporarily unavailable")
		return
	}
	if reason == "" && invalidInterval {
		reason = PromoReasonIntervalNotEligible
	}
	if reason != "" {
		httputil.WriteJSON(w, http.StatusOK, promoInvalidResponse{
			Valid:   false,
			Code:    code,
			Reason:  reason,
			Message: PromoReasonMessage(reason),
		})
		return
	}
	var expiresAt *string
	if c.ExpiresAt != nil {
		s := c.ExpiresAt.UTC().Format(time.RFC3339)
		expiresAt = &s
	}
	httputil.WriteJSON(w, http.StatusOK, promoValidResponse{
		Valid:        true,
		Code:         c.Code,
		TrialDays:    c.TrialDays,
		Headline:     PromoHeadline(c.TrialDays),
		Description:  c.Description,
		PlanIDs:      nonNilStrings(c.PlanIDs),
		Intervals:    nonNilStrings(c.Intervals),
		CardRequired: true,
		ExpiresAt:    expiresAt,
	})
}

func nonNilStrings(v []string) []string {
	if v == nil {
		return []string{}
	}
	return v
}

// writePromoRejection answers a checkout whose code cannot be applied.
func writePromoRejection(w http.ResponseWriter, reason string) {
	httputil.WriteJSON(w, http.StatusUnprocessableEntity, promoRejectionResponse{
		Error:  PromoReasonMessage(reason),
		Reason: reason,
	})
}

func (h *Handler) reservePromoForCheckout(ctx context.Context, p *identitykit.Profile, promo *PromoCode, planID, interval string, trialDays int) (string, error) {
	if h.promos == nil {
		return "", &PromoRejection{Reason: PromoReasonUnknown}
	}
	paidBefore := false
	if promo.NewCustomersOnly {
		var err error
		if paidBefore, err = h.promos.CustomerPaidBefore(ctx, p.ID); err != nil {
			return "", err
		}
	}
	id, reason, err := h.promos.ReservePromoRedemption(ctx, PromoReservation{
		PromoCodeID: promo.ID, ProfileID: p.ID, PlanID: planID, Interval: interval, TrialDays: trialDays,
	}, func(locked *PromoCode, usage PromoUsage) string {
		return promoIneligibility(locked, promoCheck{
			PlanID: planID, Interval: interval, Now: time.Now().UTC(), Usage: usage,
			SignedIn: true, PaidBefore: paidBefore,
		})
	})
	if err != nil {
		return "", err
	}
	if reason != "" {
		return "", &PromoRejection{Reason: reason}
	}
	return id, nil
}

func (h *Handler) releasePromoReservation(ctx context.Context, id string) {
	if h.promos == nil || id == "" {
		return
	}
	if err := h.promos.ReleasePromoRedemption(context.WithoutCancel(ctx), id); err != nil {
		slog.WarnContext(ctx, "billing: release promo reservation failed", "redemption", id, "error", err)
	}
}

func (h *Handler) attachPromoSession(ctx context.Context, id, sessionID string) {
	if h.promos == nil || id == "" || sessionID == "" {
		return
	}
	ctx = context.WithoutCancel(ctx)
	if err := h.promos.AttachPromoCheckoutSession(ctx, id, sessionID); err != nil {
		slog.WarnContext(ctx, "billing: attach promo checkout session failed",
			"redemption", id, "session", sessionID, "error", err)
		return
	}
	older, err := h.promos.SupersedePromoSessions(ctx, id)
	if err != nil {
		slog.WarnContext(ctx, "billing: supersede promo checkouts failed", "redemption", id, "error", err)
		return
	}
	if h.secret == "" || len(older) == 0 {
		return
	}
	goDetachedStripeSweep(func() {
		for _, old := range older {
			if old == "" || old == sessionID {
				continue
			}
			sctx, cancel := boundStripeContext(ctx)
			if _, err := h.stripe.client.V1CheckoutSessions.Expire(sctx, old, &stripe.CheckoutSessionExpireParams{}); err != nil {
				slog.InfoContext(ctx, "billing: could not expire superseded promo checkout",
					"session", old, "error", err)
			}
			cancel()
		}
	})
}

func (h *Handler) recordPromoCheckoutCompleted(ctx context.Context, sess *stripe.CheckoutSession) error {
	if h == nil || h.promos == nil || sess == nil || sess.Mode != stripe.CheckoutSessionModeSubscription {
		return nil
	}
	promoID := promoMetaID(sess.Metadata)
	if promoID == "" || strings.TrimSpace(sess.ID) == "" {
		return nil
	}
	profileID := validProfileID(sess.ClientReferenceID)
	if profileID == "" {
		profileID = validProfileID(sess.Metadata["profile_id"])
	}
	subID := ""
	if sess.Subscription != nil {
		subID = strings.TrimSpace(sess.Subscription.ID)
	}
	trialDays := 0
	_, _ = fmt.Sscanf(sess.Metadata[metaPromoTrialDays], "%d", &trialDays)
	interval := normalizeInterval(sess.Metadata[metaPromoInterval])
	if interval == "" {
		interval = IntervalMonth
	}
	if err := h.promos.MarkPromoTrialing(ctx, PromoTrialStart{
		CheckoutSessionID: sess.ID, StripeSubscriptionID: subID, PromoCodeID: promoID,
		ProfileID: profileID, PlanID: NormalizePlanID(sess.Metadata["plan_id"]),
		Interval: interval, TrialDays: trialDays,
	}); err != nil {
		slog.WarnContext(ctx, "billing: promo redemption trialing update failed",
			"session", sess.ID, "promo_code_id", promoID, "error", err)
		return err
	}
	return nil
}

func (h *Handler) recordPromoSubscriptionOutcome(ctx context.Context, sub *stripe.Subscription, deleted bool) error {
	if h == nil || h.promos == nil || sub == nil || strings.TrimSpace(sub.ID) == "" {
		return nil
	}
	promoID := promoMetaID(sub.Metadata)
	if promoID == "" {
		return nil
	}
	outcome := promoSubscriptionOutcome(sub.Status, deleted)
	if outcome == "" {
		return nil
	}
	profileID := ""
	if sub.Metadata != nil {
		profileID = validProfileID(sub.Metadata["profile_id"])
	}
	if err := h.promos.MarkPromoSubscription(ctx, sub.ID, promoID, profileID, outcome); err != nil {
		slog.WarnContext(ctx, "billing: promo redemption outcome update failed",
			"subscription", sub.ID, "promo_code_id", promoID, "outcome", outcome, "error", err)
		return err
	}
	return nil
}
