package credential

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/itemalias"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	maxSubjectIDLen      = 200
	maxContentVersionLen = 80
	maxRevokeReasonLen   = 500
	maxRequestBodyBytes  = 8 << 10
	issuanceQuiesceEnv   = "CREDENTIAL_ISSUANCE_QUIESCED"
)

// Store is the data surface this handler needs.
type Store interface {
	GetProblemEvidence(ctx context.Context, profileID, problemID string) (*ProblemEvidenceInput, bool, error)
	GetInterviewForAttest(ctx context.Context, interviewID, hostProfileID string) (*InterviewEvidenceInput, []byte, bool, error)
	Issue(ctx context.Context, p IssueParams) (*Credential, error)
	List(ctx context.Context, profileID string) ([]Credential, error)
	FindHeld(ctx context.Context, profileID, subjectKind, subjectID, contentVersion string) (*Credential, bool, error)
	GetPublic(ctx context.Context, slug string) (*PublicCredential, bool, error)
	Revoke(ctx context.Context, id, actorProfileID, reason string) (*RevokedCredential, bool, error)
	RotateSlug(ctx context.Context, id, holderProfileID, newSlug string) (*Credential, bool, error)
}

type Handler struct {
	repo             Store
	auth             identitykit.Authenticator
	signer           *Signer // nil when CREDENTIAL_SIGNING_KEY is unset — issuance/JWKS disabled
	issuanceQuiesced bool
	flags            featureflags.Gate
	events           *domainevents.Bus
}

// HandlerOption configures optional dependencies on a credential Handler.
type HandlerOption func(*Handler)

// WithFeatureGate injects the process feature gate. This handler owns two
// flagged routes: POST /api/credentials closes on `credentials` (issuance),
// and POST /api/interviews/{id}/attest — in the interview product's URL space
// — closes on `interview`. release_flags_test.go holds the per-route policy.
func WithFeatureGate(flags featureflags.Gate) HandlerOption {
	return func(h *Handler) { h.flags = flags }
}

// WithEventBus injects the domain event bus for credential issuance/revocation events.
func WithEventBus(bus *domainevents.Bus) HandlerOption {
	return func(h *Handler) { h.events = bus }
}

// NewHandler builds the credential handler. The signer is read from the
// environment at construction time so tests that set CREDENTIAL_SIGNING_KEY
// before app.Open observe the key. When unconfigured, issuance and JWKS
// report 503. Production also fails closed for issued public credentials;
// non-production can still inspect a stored public record without a verifier.
func NewHandler(repo Store, auth identitykit.Authenticator, opts ...HandlerOption) *Handler {
	keys := config.LoadCredentialSigning()
	signer, err := signerFrom(keys)
	if err != nil {
		signer = nil
		// An unset key is the documented "issuance disabled" mode; a set but
		// malformed key would otherwise disable issuance with no trace.
		if keys.Key != "" || keys.PreviousKey != "" {
			slog.Error("credential signing disabled: invalid signing configuration", "error", err)
		}
	}
	h := &Handler{
		repo:             repo,
		auth:             auth,
		signer:           signer,
		issuanceQuiesced: keys.IssuanceQuiesced,
	}
	for _, opt := range opts {
		if opt != nil {
			opt(h)
		}
	}
	return h
}

// requireInterviewEnabled mirrors internal/interview's drain refusal so a
// client cannot tell which handler answered.
func (h *Handler) requireInterviewEnabled(w http.ResponseWriter, r *http.Request) bool {
	return h.requireRelease(w, r, featureflags.Interview)
}

// requireRelease writes the house drain refusal while key is off.
func (h *Handler) requireRelease(w http.ResponseWriter, r *http.Request, key featureflags.Key) bool {
	if featureflags.Enabled(r.Context(), h.flags, key) {
		return true
	}
	w.Header().Set("Retry-After", "60")
	httputil.WriteErr(w, http.StatusServiceUnavailable, "feature temporarily unavailable")
	return false
}

// IssuanceAvailable reports whether certification issuance can sign now, so a
// caller can refuse before charging for a claim.
func (h *Handler) IssuanceAvailable() (int, string) { return h.issuanceAvailable() }

func (h *Handler) issuanceAvailable() (int, string) {
	if h == nil || h.issuanceQuiesced {
		return http.StatusServiceUnavailable, "credential issuance temporarily paused"
	}
	if h.signer == nil {
		return http.StatusServiceUnavailable, "credential signing not configured"
	}
	return 0, ""
}

func (h *Handler) Register(mux httproute.Router) {
	free := httproute.With(mux, httproute.Access(httproute.User), httproute.Free())
	// A public credential is read by anyone holding its unguessable slug.
	shared := httproute.With(mux, httproute.Access(httproute.Delegated), httproute.Free())
	// Issuing a verified credential is the paid plan's, not saved learning's.
	paid := httproute.With(mux, httproute.Access(httproute.User), httproute.Entitlement(entitlementkit.FlagPersonalization),
		httproute.PaidOperation("verified credential issuance requires Pro"))
	// Problem/track self-issuance. Closes on the `credentials` release flag;
	// every other credential route (list, revoke, rotate, public verification,
	// JWKS, operator console) stays open — see release_flags_test.go.
	paid.HandleFunc("POST /api/credentials", h.handleIssue)
	free.HandleFunc("GET /api/credentials", h.handleList)
	// An interview write in the interview URL space, mounted here rather than in
	// internal/interview. Gated on the `interview` release flag; see
	// release_flags_test.go for the per-route policy over this whole surface.
	paid.HandleFunc("POST /api/interviews/{id}/attest", h.handleAttestInterview)
	free.HandleFunc("POST /api/credentials/{id}/revoke", h.handleRevoke)
	free.HandleFunc("POST /api/credentials/{id}/rotate-slug", h.handleRotateSlug)
	shared.HandleFunc("GET /api/credentials/public/{slug}", h.handlePublic)
	shared.HandleFunc("GET /api/credentials/public/{slug}/metadata", h.handleTokenMetadata)
	mux.HandleFunc("GET /.well-known/linearbits-credential-jwks.json", h.handleJWKS)
	// The guard words its refusal the way fullAdmin does.
	admin := httproute.With(mux, httproute.Access(httproute.Staff),
		httproute.Denied("user management access required"))
	admin.HandleFunc("GET /api/admin/credentials", h.handleAdminListCredentials)
	admin.HandleFunc("POST /api/admin/credentials/{id}/revoke", h.handleAdminRevokeCredential)
}

func (h *Handler) signedIn(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return nil, false
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return nil, false
	}
	return p, true
}

func (h *Handler) handleIssue(w http.ResponseWriter, r *http.Request) {
	if !h.requireRelease(w, r, featureflags.Credentials) {
		return
	}
	p, ok := h.signedIn(w, r)
	if !ok {
		return
	}
	if code, message := h.issuanceAvailable(); code != 0 {
		httputil.WriteErr(w, code, message)
		return
	}
	var body struct {
		SubjectKind    string `json:"subjectKind"`
		SubjectID      string `json:"subjectId"`
		ContentVersion string `json:"contentVersion"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxRequestBodyBytes)).Decode(&body); err != nil && !errors.Is(err, io.EOF) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	kind := strings.TrimSpace(body.SubjectKind)
	if kind == "" {
		kind = SubjectProblem
	}
	subjectID := strings.TrimSpace(body.SubjectID)
	if subjectID == "" || len(subjectID) > maxSubjectIDLen || strings.ContainsRune(subjectID, 0) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid subjectId")
		return
	}
	requestedVersion := strings.TrimSpace(body.ContentVersion)
	if len(requestedVersion) > maxContentVersionLen || strings.ContainsRune(requestedVersion, 0) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid contentVersion")
		return
	}

	switch kind {
	case SubjectProblem:
		h.issueProblem(w, r, p.ID, itemalias.Canonical(subjectID), requestedVersion)
	case SubjectTrack:
		h.issueTrack(w, r, p.ID, itemalias.CanonicalCourse(subjectID), requestedVersion)
	default:
		// Interview uses its own attest route; certifications use
		// POST /api/certifications/{id}/claim.
		httputil.WriteErr(w, http.StatusBadRequest, "only problem and track credentials are self-issuable here")
	}
}

// IssueCertification mints a certification credential from server-built evidence.
// Used by the certifications claim handler; returns (cred, httpCode, message)
// where httpCode is 0 on success.
func (h *Handler) IssueCertification(
	ctx context.Context,
	holderProfileID string,
	in CertificationEvidenceInput,
) (*Credential, int, string) {
	if code, message := h.issuanceAvailable(); code != 0 {
		return nil, code, message
	}
	certID := strings.TrimSpace(in.CertificationID)
	version := strings.TrimSpace(in.RulesVersion)
	if certID == "" || len(certID) > maxSubjectIDLen {
		return nil, http.StatusBadRequest, "invalid certification id"
	}
	if version == "" || len(version) > maxContentVersionLen {
		return nil, http.StatusBadRequest, "invalid rules version"
	}
	in.CertificationID = certID
	in.RulesVersion = version
	return h.issue(ctx, issueRequest{
		holderProfileID: holderProfileID,
		subjectKind:     SubjectCertification,
		subjectID:       certID,
		contentVersion:  version,
		bundle:          certificationBundle(in),
	})
}

// HeldCertification returns the credential this holder already has for a
// certification at a rules version, if any. Claiming it again would only
// re-sign the same row, so callers answer with it instead of spending a claim.
func (h *Handler) HeldCertification(ctx context.Context, holderProfileID, certificationID, rulesVersion string) (*Credential, bool, error) {
	return h.repo.FindHeld(ctx, holderProfileID, SubjectCertification,
		strings.TrimSpace(certificationID), strings.TrimSpace(rulesVersion))
}

func (h *Handler) issueProblem(w http.ResponseWriter, r *http.Request, profileID, problemID, requestedVersion string) {
	in, found, err := h.repo.GetProblemEvidence(r.Context(), profileID, problemID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	// Strict issuance gate — canonical current-version run evidence only.
	if !found || !in.RunPassed || in.RunPassedVersion == "" {
		httputil.WriteErr(w, http.StatusConflict, "no canonical run evidence for this problem")
		return
	}
	if in.RunPassedAssisted {
		httputil.WriteErr(w, http.StatusConflict, "the verified run followed a reference-solution view (assisted)")
		return
	}
	if requestedVersion == "" {
		requestedVersion = in.RunPassedVersion
	}
	if requestedVersion != in.RunPassedVersion {
		httputil.WriteErr(w, http.StatusConflict, "run evidence is for a different content version")
		return
	}
	in.ContentVersion = requestedVersion

	cred, code, msg := h.issue(r.Context(), issueRequest{
		holderProfileID: profileID,
		subjectKind:     SubjectProblem,
		subjectID:       problemID,
		contentVersion:  requestedVersion,
		bundle:          problemBundle(*in),
	})
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, cred)
}

func (h *Handler) issueTrack(w http.ResponseWriter, r *http.Request, profileID, trackID, requestedVersion string) {
	in, found, err := h.trackEvidence(r.Context(), profileID, trackID)
	if errors.Is(err, errCourseEvidenceUnavailable) {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "course evidence unavailable")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if !found {
		httputil.WriteErr(w, http.StatusConflict, "course not yet complete")
		return
	}
	if requestedVersion == "" {
		requestedVersion = in.ContentVersion
	}
	if requestedVersion != in.ContentVersion {
		httputil.WriteErr(w, http.StatusConflict, "track evidence is for a different content version")
		return
	}
	in.ContentVersion = requestedVersion

	cred, code, msg := h.issue(r.Context(), issueRequest{
		holderProfileID: profileID,
		subjectKind:     SubjectTrack,
		subjectID:       trackID,
		contentVersion:  requestedVersion,
		bundle:          trackBundle(*in),
	})
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, cred)
}
