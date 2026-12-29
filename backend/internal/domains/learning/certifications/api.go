package certifications

import (
	"context"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// StatusRevoked mirrors credential.StatusRevoked without importing the
// credential domain package.
const StatusRevoked = "revoked"

// ClaimEvidence is the verified standing snapshot passed to CredentialMinter.
type ClaimEvidence struct {
	CertificationID  string
	RulesVersion     string
	ProblemsSolved   int
	CoursesCompleted int
	BestDayStreak    int
	DailyChallenges  int
	ReviewReps       int
}

// EvidenceSource derives server-owned practice standing for claim evaluation.
type EvidenceSource interface {
	StandingEvidence(ctx context.Context, ownerID string, now time.Time) (Evidence, error)
}

// CredentialMinter issues a signed certification credential.
type CredentialMinter interface {
	IssueCertification(
		ctx context.Context,
		holderProfileID string,
		in ClaimEvidence,
	) (any, int, string)
	HeldCertification(ctx context.Context, holderProfileID, certificationID, rulesVersion string) (payload any, status string, held bool, err error)
	// IssuanceAvailable answers (0, "") when IssueCertification can sign, or
	// the refusal it would return.
	IssuanceAvailable() (int, string)
}

// Handler serves the public certification rule catalog and claim minting.
type Handler struct {
	auth     identitykit.Authenticator
	evidence EvidenceSource
	mint     CredentialMinter
	flags    featureflags.Gate
	engine   ClaimAllowances
}

// ClaimAllowances is the slice of the commerce entitlement engine this handler meters
// against; internal/app passes the engine.
type ClaimAllowances interface {
	SpendAllowance(ctx context.Context, opts entitlementkit.ResolveOptions, meterKey string, amount int, reason, spendRef string, now time.Time) (a entitlementkit.Allowance, allowed, known bool, err error)
	entitlementkit.UpgradePlanner
}

// HandlerOption configures optional dependencies on a certifications Handler.
type HandlerOption func(*Handler)

// WithEntitlementEngine wires the certificate_claims usage limit (migration
// 301). Pro is unlimited; a Free amount above 0 lets an account without
// Personalization claim that many certificates per period.
func WithEntitlementEngine(e ClaimAllowances) HandlerOption {
	return func(h *Handler) { h.engine = e }
}

// WithFeatureGate wires the release flag gate for certification routes.
func WithFeatureGate(flags featureflags.Gate) HandlerOption {
	return func(h *Handler) { h.flags = flags }
}

func NewHandler(opts ...HandlerOption) *Handler {
	h := &Handler{}
	for _, opt := range opts {
		if opt != nil {
			opt(h)
		}
	}
	return h
}

func (h *Handler) requireEnabled(w http.ResponseWriter, r *http.Request) bool {
	if featureflags.Enabled(r.Context(), h.flags, featureflags.Certifications) {
		return true
	}
	w.Header().Set("Retry-After", "60")
	httputil.WriteErr(w, http.StatusServiceUnavailable, "feature temporarily unavailable")
	return false
}

// ConfigureClaim wires auth + evidence + credential minting for claim.
// Without these, GET /rules still works and POST /claim returns 503.
func (h *Handler) ConfigureClaim(auth identitykit.Authenticator, evidence EvidenceSource, mint CredentialMinter) {
	if h == nil {
		return
	}
	h.auth = auth
	h.evidence = evidence
	h.mint = mint
}

// Register mounts the public read + claim routes.
func (h *Handler) Register(mux httproute.Router) {
	httproute.With(mux, httproute.Free(), httproute.Access(httproute.Public)).HandleFunc("GET /api/certifications/rules", h.handleRules)
	httproute.With(mux, httproute.Free(), httproute.Access(httproute.User)).HandleFunc("GET /api/certifications/standing", h.handleStanding)
	// A claim mints a verified credential, which is the paid plan's; a Free
	// allowance of certificate claims an operator sets admits it instead, and
	// handleClaim meters it.
	httproute.With(mux, httproute.Access(httproute.User), httproute.Entitlement(entitlementkit.FlagPersonalization),
		httproute.PaidOperation("verified credential issuance requires Pro"),
		httproute.Allowance(entitlementkit.MeterCertificateClaims),
	).HandleFunc("POST /api/certifications/{id}/claim", h.handleClaim)
}

func (h *Handler) handleRules(w http.ResponseWriter, r *http.Request) {
	if !h.requireEnabled(w, r) {
		return
	}
	httputil.WriteJSON(w, http.StatusOK, Catalog{Version: RulesVersion, Certifications: Rules()})
}

func (h *Handler) handleStanding(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	if !h.requireEnabled(w, r) {
		return
	}
	if h.auth == nil || h.evidence == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "certification standing not configured")
		return
	}
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return
	}
	ev, err := h.standing(r.Context(), p.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "evidence failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, ev)
}

func (h *Handler) standing(ctx context.Context, profileID string) (Evidence, error) {
	return h.evidence.StandingEvidence(ctx, profileID, time.Now().UTC())
}

func (h *Handler) handleClaim(w http.ResponseWriter, r *http.Request) {
	if !h.requireEnabled(w, r) {
		return
	}
	if h.auth == nil || h.evidence == nil || h.mint == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "certification claims not configured")
		return
	}
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return
	}

	certID := strings.TrimSpace(r.PathValue("id"))
	cert, ok := RuleByID(certID)
	if !ok {
		httputil.WriteErr(w, http.StatusNotFound, "unknown certification")
		return
	}

	// A certificate already held at this rules version is answered as is. The
	// allowance ref is per period, so re-claiming one in a later month spent
	// certificate_claims again only to re-sign the same credential.
	held, heldStatus, isHeld, err := h.mint.HeldCertification(r.Context(), p.ID, cert.ID, cert.Version)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "credential lookup failed")
		return
	}
	if isHeld && heldStatus == StatusRevoked {
		// A revocation is final; answering 200 read as a fresh award.
		httputil.WriteErr(w, http.StatusConflict, "certificate revoked")
		return
	}
	if isHeld {
		httputil.WriteJSON(w, http.StatusOK, held)
		return
	}
	// Refuse before the allowance spend: the spend is keyed per period, so a
	// claim refused while issuance is paused would be charged again next month.
	if code, msg := h.mint.IssuanceAvailable(); code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}

	ev, err := h.standing(r.Context(), p.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "evidence failed")
		return
	}
	if !cert.Eligible(ev) {
		httputil.WriteErr(w, http.StatusConflict, "requirements not met")
		return
	}

	opts := entitlementkit.ResolveOptions{
		ProfileID: p.ID, PlanID: p.PlanID, SubscriptionStatus: p.SubscriptionStatus,
		CurrentPeriodEnd: p.CurrentPeriodEnd, IsAdmin: p.HasStaffEntitlements(),
	}
	if h.engine != nil {
		// Keyed by certification: re-claiming the same one in a period is free,
		// so a claim whose issue fails below needs no refund — a retry in the
		// same period is free.
		ref := "cert:" + cert.ID
		allowance, allowed, known, err := h.engine.SpendAllowance(r.Context(), opts,
			entitlementkit.MeterCertificateClaims, 1, "certificate_claim", ref, time.Now())
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "certificate allowance unavailable")
			return
		}
		if known && !allowed {
			httputil.WriteJSON(w, http.StatusPaymentRequired,
				entitlementkit.LimitReachedBody(r.Context(), h.engine, allowance, entitlementkit.FlagPersonalization))
			return
		}
	}

	cred, issueCode, issueMsg := h.mint.IssueCertification(r.Context(), p.ID, ClaimEvidence{
		CertificationID:  cert.ID,
		RulesVersion:     cert.Version,
		ProblemsSolved:   ev.ProblemsSolved,
		CoursesCompleted: ev.CoursesCompleted,
		BestDayStreak:    ev.BestDayStreak,
		DailyChallenges:  ev.DailyChallenges,
		ReviewReps:       ev.ReviewReps,
	})
	if issueCode != 0 {
		httputil.WriteErr(w, issueCode, issueMsg)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, cred)
}
