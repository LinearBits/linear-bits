package learning

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// Server-side re-check for two feature-gated learning operations whose payload is
// produced entirely on the client: a printable study pack is rendered from
// catalog data already in the browser, and a timed assessment is driven by the
// browser's own clock. The client gates rendering on the entitlement, but a
// render-layer gate is not an enforcement boundary — anyone can call the same
// code path from a console. These routes are where the entitlement is actually
// enforced, so the client treats a non-2xx as "not authorized" and stops.
//
// The client contract lives in web/src/platform/api/learningApi.ts
// (authorizePremiumLearningOperation) and is pinned by its route-contract test.
var premiumOperationEntitlements = map[string]string{
	"printable-packs":   entitlementkit.FlagPrintablePacks,
	"timed-assessments": entitlementkit.FlagTimedAssessments,
}

func (h *Handler) registerPremiumOperationRoutes(mux httproute.Router) {
	saved := httproute.With(mux, httproute.Entitlement(entitlementkit.FlagPersonalization), httproute.Access(httproute.User))
	free := httproute.With(mux, httproute.Free(), httproute.Access(httproute.Delegated))
	free.HandleFunc(
		"POST /api/learning/premium-operations/{operation}/authorize",
		h.learnGated(h.handleAuthorizePremiumOperation),
	)
	saved.HandleFunc(
		"POST /api/learning/premium-operations/timed-assessments/grade",
		h.learnGated(h.handleGradeTimedAssessment),
	)
}

// premiumOperationTargets names the content ref a token unlock writes for each
// operation, so a learner who bought one is admitted by the grant rather than
// refused for lacking the subscription flag.
var premiumOperationTargets = map[string]string{
	"timed-assessments": entitlementkit.TokenTargetAssessment,
}

func (h *Handler) handleAuthorizePremiumOperation(w http.ResponseWriter, r *http.Request) {
	operation := r.PathValue("operation")
	feature, known := premiumOperationEntitlements[operation]
	if !known {
		httputil.WriteErr(w, http.StatusNotFound, "operation not found")
		return
	}
	if h.engine == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "entitlement service unavailable")
		return
	}
	// Printable packs admit guests on the free grant. The free-learning policy
	// also admits transient guest operations; older catalogs require a profile.
	var opts entitlementkit.ResolveOptions
	if operation == "printable-packs" || freeLearningPolicy(r.Context(), h.engine) {
		var ok bool
		opts, ok = h.printablePacksResolveOptions(w, r)
		if !ok {
			return
		}
	} else {
		p, ok := h.ownerProfile(w, r)
		if !ok {
			return
		}
		opts = entitlementkit.ResolveOptions{
			ProfileID: p.ID, PlanID: p.PlanID, SubscriptionStatus: p.SubscriptionStatus,
			CurrentPeriodEnd: p.CurrentPeriodEnd, IsAdmin: p.HasStaffEntitlements(),
		}
	}
	// Optional: absent, this is the plain flag check it always was.
	var body struct {
		TargetID string `json:"targetId"`
	}
	// A chunked body reports ContentLength -1; decodeOptional reads an empty one as absent.
	if !decodeOptional(w, r, &body) {
		return
	}
	status, message := entitlementkit.RequireFlagOrUnlock(r.Context(), h.engine, opts, feature, premiumOperationTargets[operation], body.TargetID)
	if status != 0 {
		httputil.WriteErr(w, status, message)
		return
	}
	// Per-entitlement answer: a shared cache holding this would authorize the
	// next anonymous caller off a subscriber's response.
	w.Header().Set("Cache-Control", "private, no-store")
	w.Header().Add("Vary", "Cookie")
	response := map[string]any{
		"authorized": true,
		"operation":  operation,
	}
	allowance, metered, ok := h.spendPremiumOperationAllowance(w, r, operation, opts, body.TargetID)
	if !ok {
		return
	}
	if metered {
		response["usage"] = allowance.Body()
	}
	httputil.WriteJSON(w, http.StatusOK, response)
}

// premiumOperationMeters is the per-period usage limit behind each operation
// (migration 299). The admin Usage limits matrix sets each plan's amount and
// the period; a plan with no rule, or a switched-off meter, is unmetered.
var premiumOperationMeters = map[string]string{
	"printable-packs":   entitlementkit.MeterPrintablePacks,
	"timed-assessments": entitlementkit.MeterTimedAssessments,
}

// spendPremiumOperationAllowance charges one use of operation once the flag
// gate has admitted the caller. The same owned plan is free to repeat within
// one period, so a reprint or a reload never pays twice (premiumOperationRef). A
// A guest cannot be metered. The free-learning policy admits transient starts
// without charging an account; older finite allowances ask guests to sign in.
func (h *Handler) spendPremiumOperationAllowance(
	w http.ResponseWriter, r *http.Request, operation string, opts entitlementkit.ResolveOptions, targetID string,
) (entitlementkit.Allowance, bool, bool) {
	meter, metered := premiumOperationMeters[operation]
	if !metered {
		return entitlementkit.Allowance{}, false, true
	}
	if opts.ProfileID == "" && !opts.IsAdmin {
		if freeLearningPolicy(r.Context(), h.engine) {
			// A guest's client-side start has no durable usage to charge.
			return entitlementkit.Allowance{}, false, true
		}
		probe, known, err := h.engine.AllowanceFor(r.Context(), opts, meter, time.Now())
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "usage allowance unavailable")
			return entitlementkit.Allowance{}, false, false
		}
		if !known || probe.Unlimited {
			return probe, false, true
		}
		httputil.WriteJSON(w, http.StatusUnauthorized, signInRequiredMeterResponse{
			Error:  "sign in required",
			Reason: "sign_in_required",
			Key:    meter,
		})
		return entitlementkit.Allowance{}, false, false
	}
	ref, err := h.premiumOperationRef(r.Context(), opts.ProfileID, targetID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "usage allowance unavailable")
		return entitlementkit.Allowance{}, false, false
	}
	allowance, allowed, known, err := h.engine.SpendAllowance(r.Context(), opts, meter, 1,
		"premium_operation:"+operation, operation+":"+ref, time.Now())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "usage allowance unavailable")
		return entitlementkit.Allowance{}, false, false
	}
	if !known {
		return allowance, false, true
	}
	if !allowed {
		httputil.WriteJSON(w, http.StatusPaymentRequired,
			entitlementkit.LimitReachedBody(r.Context(), h.engine, allowance, premiumOperationEntitlements[operation]))
		return entitlementkit.Allowance{}, false, false
	}
	return allowance, !allowance.Unlimited, true
}

// premiumOperationRef keys one metered use. Both operations run against a prep
// plan, so a plan this account owns is free to repeat within the period. Any
// other target counts as its own use: the ref used to be the client's targetId
// verbatim, so one made-up id paid once for every pack in the period.
func (h *Handler) premiumOperationRef(ctx context.Context, profileID, targetID string) (string, error) {
	targetID = strings.TrimSpace(targetID)
	if targetID != "" && profileID != "" {
		if plans, ok := h.repo.(timedAssessmentPlanStore); ok {
			_, owned, err := plans.PrepPlanForAssessment(ctx, profileID, targetID)
			if err != nil {
				return "", err
			}
			if owned {
				return targetID, nil
			}
		}
	}
	return "call:" + randomSpendRef(), nil
}

// printablePacksResolveOptions admits a guest as the free plan. A signed-in
// account keeps its own profile, so an operator who withdrew the grant is
// still refused. Auth failures other than "no session" stay fail-closed.
func (h *Handler) printablePacksResolveOptions(w http.ResponseWriter, r *http.Request) (entitlementkit.ResolveOptions, bool) {
	guest := entitlementkit.ResolveOptions{PlanID: "free"}
	if h.auth == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "auth unavailable")
		return entitlementkit.ResolveOptions{}, false
	}
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code == http.StatusUnauthorized {
		return guest, true
	}
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return entitlementkit.ResolveOptions{}, false
	}
	if code, _ := requireSignedIn(p); code != 0 {
		return guest, true
	}
	return entitlementkit.ResolveOptions{
		ProfileID: p.ID, PlanID: p.PlanID, SubscriptionStatus: p.SubscriptionStatus,
		CurrentPeriodEnd: p.CurrentPeriodEnd, IsAdmin: p.HasStaffEntitlements(),
	}, true
}

// timedAssessmentPlan is the plan a timed mock grades against. CreatedAt is the
// earliest moment a mock on it could have started, so no pass before it counts.
// EvidenceIDs lists, per item, the other progress ids a pass on it is stored
// under (see assessmentEvidenceIDs).
type timedAssessmentPlan struct {
	ItemIDs     []string
	CreatedAt   time.Time
	EvidenceIDs map[string][]string
}

type timedAssessmentPlanStore interface {
	PrepPlanForAssessment(context.Context, string, string) (timedAssessmentPlan, bool, error)
}

type progressByIDsStore interface {
	ListProgressByIDs(context.Context, string, []string) ([]ProblemProgressDTO, error)
}

func (h *Handler) handleGradeTimedAssessment(w http.ResponseWriter, r *http.Request) {
	p, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	if h.engine == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "entitlement service unavailable")
		return
	}
	var body struct {
		PlanID  string   `json:"planId"`
		ItemIDs []string `json:"itemIds"`
	}
	if !decode(w, r, &body) {
		return
	}
	planID := strings.TrimSpace(body.PlanID)
	if planID == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "planId required")
		return
	}
	// Read the body BEFORE the gate: the plan id is the assessment's unlock
	// target, so a learner who spent 3 tokens on this plan is admitted by that
	// grant. Checking the flag first would refuse them what they just bought.
	status, message := entitlementkit.RequireFlagOrUnlock(r.Context(), h.engine, entitlementkit.ResolveOptions{
		ProfileID: p.ID, PlanID: p.PlanID, SubscriptionStatus: p.SubscriptionStatus,
		CurrentPeriodEnd: p.CurrentPeriodEnd, IsAdmin: p.HasStaffEntitlements(),
	}, entitlementkit.FlagTimedAssessments, entitlementkit.TokenTargetAssessment, planID)
	if status != 0 {
		httputil.WriteErr(w, status, message)
		return
	}
	if len(body.ItemIDs) == 0 || len(body.ItemIDs) > 4 {
		httputil.WriteErr(w, http.StatusBadRequest, "itemIds must contain one to four items")
		return
	}
	requested := make(map[string]struct{}, len(body.ItemIDs))
	for i := range body.ItemIDs {
		itemID, valid := requiredLearningItemID(w, body.ItemIDs[i], "itemId")
		if !valid {
			return
		}
		if _, duplicate := requested[itemID]; duplicate {
			httputil.WriteErr(w, http.StatusBadRequest, "itemIds must be unique")
			return
		}
		body.ItemIDs[i] = itemID
		requested[itemID] = struct{}{}
	}
	plans, supported := h.repo.(timedAssessmentPlanStore)
	if !supported {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "timed assessment grading unavailable")
		return
	}
	plan, found, err := plans.PrepPlanForAssessment(r.Context(), p.ID, planID)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "grade failed")
		return
	}
	if !found {
		httputil.WriteErr(w, http.StatusNotFound, "plan not found")
		return
	}
	allowed := make(map[string]struct{}, len(plan.ItemIDs))
	for _, itemID := range plan.ItemIDs {
		allowed[canonicalItemID(itemID)] = struct{}{}
	}
	for itemID := range requested {
		if _, exists := allowed[itemID]; !exists {
			httputil.WriteErr(w, http.StatusBadRequest, "assessment item is not in the plan")
			return
		}
	}

	// A pass may sit under the item id or under one of its aliases; each
	// progress id maps back to the requested items it proves.
	evidenceFor := make(map[string][]string, len(body.ItemIDs))
	lookupIDs := make([]string, 0, len(body.ItemIDs))
	for _, itemID := range body.ItemIDs {
		for _, id := range append([]string{itemID}, plan.EvidenceIDs[itemID]...) {
			if _, seen := evidenceFor[id]; !seen {
				lookupIDs = append(lookupIDs, id)
			}
			evidenceFor[id] = append(evidenceFor[id], itemID)
		}
	}
	var progress []ProblemProgressDTO
	if lister, ok := h.repo.(progressByIDsStore); ok {
		progress, err = lister.ListProgressByIDs(r.Context(), p.ID, lookupIDs)
	} else {
		progress, err = h.repo.ListProgress(r.Context(), p.ID, maxProgressPush)
	}
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "grade failed")
		return
	}
	// Only a pass made since the plan existed counts: a plan built from
	// problems already solved otherwise passed at 100% the moment it opened.
	passedItems := make(map[string]struct{}, len(body.ItemIDs))
	for _, row := range progress {
		if !row.RunPassed || row.RunPassedAt == nil || row.RunPassedAt.Before(plan.CreatedAt) {
			continue
		}
		for _, itemID := range evidenceFor[row.ProblemID] {
			passedItems[itemID] = struct{}{}
		}
	}
	passed := len(passedItems)
	pct := (passed*100 + len(body.ItemIDs)/2) / len(body.ItemIDs)
	checkpointID := "mock:" + planID
	var merged []AssessmentResultDTO
	grade := func(ctx context.Context) error {
		attempts := 1
		prior, getErr := h.repo.GetAssessmentForGrade(ctx, p.ID, checkpointID)
		if getErr != nil {
			return getErr
		}
		if prior != nil {
			attempts = prior.Attempts + 1
		}
		now := time.Now().UTC()
		var passedAt *time.Time
		if pct >= 75 {
			passedAt = &now
		}
		merged, err = h.repo.UpsertAssessments(ctx, p.ID, []AssessmentResultDTO{{
			CheckpointID: checkpointID,
			BestPct:      pct,
			Attempts:     attempts,
			PassedAt:     passedAt,
			UpdatedAt:    now,
		}})
		return err
	}
	if locker, ok := h.repo.(checkpointGradeLocker); ok {
		err = locker.WithCheckpointGradeLock(r.Context(), p.ID, checkpointID, grade)
	} else {
		err = grade(r.Context())
	}
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "grade failed")
		return
	}
	if len(merged) != 1 {
		httputil.WriteErr(w, http.StatusInternalServerError, "grade result missing")
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	w.Header().Add("Vary", "Cookie")
	httputil.WriteJSON(w, http.StatusOK, assessmentResultResponse{Result: publicAssessments(merged)[0]})
}

// randomSpendRef keys a spend that has no natural target, so each call counts.
func randomSpendRef() string {
	var b [12]byte
	_, _ = rand.Read(b[:])
	return hex.EncodeToString(b[:])
}
