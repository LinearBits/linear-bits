// Package erpbridge embeds the Linear ERP runtime into Linear Pad as a
// first-class core subsystem and provides workspace discovery/provisioning,
// invitation acceptance, and operator control-plane APIs over Pad's session.
package erpbridge

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/clientip"
	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// SessionResolver resolves the signed-in Linear Pad profile and impersonation
// state without coupling erpbridge to concrete *auth.Handler.
type SessionResolver interface {
	ProfileFromRequest(ctx context.Context, r *http.Request) (*identitykit.Profile, int, string)
	IsImpersonating(ctx context.Context) bool
}

// RuntimePort abstracts the in-process *erp.Runtime so handlers can be unit
// tested cleanly without booting all 54 ERP domain modules.
type RuntimePort interface {
	Handler() http.Handler
	CheckHealth(ctx context.Context) error
	Modules() []erp.DomainModuleInfo
	Status(ctx context.Context) erp.RuntimeStatus
	Close(ctx context.Context) error
	ListWorkspacesForEmail(ctx context.Context, email string) ([]erp.WorkspaceSummary, error)
	ListWorkspacesForProfile(ctx context.Context, profileID, verifiedEmail string) ([]erp.WorkspaceSummary, error)
	CanCreateWorkspaceForProfile(ctx context.Context, profileID, email string) (bool, error)
	WorkspaceCreationQuotaForProfile(ctx context.Context, profileID, email string) (erp.WorkspaceCreationQuota, error)
	ResolveWorkspaceHost(ctx context.Context, host string) (*erp.WorkspaceHostInfo, error)
	ListAllTenants(ctx context.Context, limit int) ([]erp.TenantOverview, error)
	ProvisionWorkspaceForPadUser(ctx context.Context, req erp.ProvisionWorkspaceRequest) (*erp.ProvisionWorkspaceResult, error)
	ListInvitationsForEmail(ctx context.Context, email string) ([]erp.WorkspaceInvitation, error)
	AcceptInvitationForEmail(ctx context.Context, req erp.AcceptInvitationRequest) (*erp.AcceptInvitationResult, error)
	InvitationForToken(ctx context.Context, token, email string) (*erp.TokenInvitation, error)
	AcceptInvitationByTokenForEmail(ctx context.Context, req erp.AcceptInvitationByTokenRequest) (*erp.AcceptInvitationResult, error)
	InvalidateSessionForEmail(email string)
	SyncPadProfile(ctx context.Context, profileID, email, displayName string)
	DetachPadProfile(ctx context.Context, profileID, email string) error
	WorkspacesLeftWithoutAdmin(ctx context.Context, profileID, email string) ([]string, error)
	LearningPort
	RevenuePort
	WorkspacePresenceForEmail(ctx context.Context, email string) ([]erp.PersonWorkspace, error)
	CheckSignIn(ctx context.Context, tenantID, erpUserID string) error
	AccountsForPeople(ctx context.Context, refs []erp.PersonRef) (map[string][]erp.PersonAccount, error)
	AdministeredCompanies(ctx context.Context, email string) ([]erp.AdministeredCompany, error)
	UpsertJobsPosting(ctx context.Context, p erp.JobsPostingMirror) (string, error)
	UpsertJobsApplication(ctx context.Context, a erp.JobsApplicationMirror) (*erp.JobsApplicationMirrorResult, error)
	HiredJobsApplications(ctx context.Context, tenantID string, externalIDs []string) ([]string, error)
	JobsApplicationForEvent(ctx context.Context, tenantID, entityID string) (externalID string, hired bool, err error)
	SearchWorkspaceEntities(ctx context.Context, profileID, verifiedEmail, tenantID, query string, limit int) ([]erp.ERPSearchHit, error)
	SyncEmployeeCertification(ctx context.Context, cert erp.EmployeeCertificationSync) (int, error)
	ListEmployeeCertificationsForProfile(ctx context.Context, profileID string) ([]erp.EmployeeCertificationRecord, error)
	ListWorkspaceEmployeeCertifications(ctx context.Context, tenantID, employeeID string, companyIDs []string) ([]erp.EmployeeCertificationRecord, error)
}

// Handler owns the mounted Linear ERP runtime and Pad-to-ERP workspace routes.
// It is built on every deployment: without a runtime (ERP not mounted) the
// status routes report mounted=false and every route that needs the runtime
// answers 503 {"error":"erp_not_mounted"} with Retry-After.
//
// Feature-flag release policy (pinned by release_flags_test.go):
//
// When featureflags.Erp is OFF (fail-closed -> 503 + Retry-After: 60):
//   - closed: outer ERP routes (/api/v1/*, /api/platform/*, /openapi.json, /docs, /docs/, /workerz, /startupz, /metrics)
//   - closed: GET /api/erp/workspaces, POST /api/erp/workspaces,
//     POST /api/erp/workspaces/restore,
//     POST /api/erp/invitations/accept,
//     GET /api/erp/invitations/by-token, POST /api/erp/invitations/accept-token,
//     GET /api/erp/admin/users/{profileId}/workspaces,
//     POST /api/erp/training/learn-courses
//   - open:   GET /api/erp/status (reports enabled=false)
//   - open:   GET /api/erp/admin/overview (owner diagnostics)
//
// When featureflags.ErpSelfServeWorkspaces is OFF:
//   - closed for verified non-owners (403): POST /api/erp/workspaces
//   - open for Pad platform owner while featureflags.Erp is ON
type Handler struct {
	runtime  RuntimePort
	repo     *Repository
	sessions SessionResolver
	flags    featureflags.Gate
	// profileEmail reads a Pad profile's email for the admin console's user
	// view (Repository.ProfileEmail; replaced in tests).
	profileEmail func(ctx context.Context, profileID string) (email string, verified, found bool, err error)
	// learnCatalog describes Learn courses for a training import
	// (Repository.LearnCatalogCourses; replaced in tests).
	learnCatalog func(ctx context.Context, courseIDs []string) ([]erp.LearnCatalogCourse, error)
	// learn records Learn progress on assigned ERP training; revenue books
	// billing's money movements in the ERP. Both are nil without a runtime.
	learn   *learnSync
	revenue *revenuePoster
}

// HandlerOption configures optional Handler collaborators at construction time.
type HandlerOption func(*Handler)

// WithRevenuePoster configures the platform revenue poster (see
// RevenuePosterConfig); it runs only with a runtime and a repository.
func WithRevenuePoster(cfg RevenuePosterConfig) HandlerOption {
	return func(h *Handler) {
		if h.runtime == nil || h.repo == nil {
			return
		}
		h.revenue = newRevenuePoster(h.runtime, h.repo, cfg)
	}
}

// WithFeatureGate wires the process feature flag gate at construction time.
func WithFeatureGate(gate featureflags.Gate) HandlerOption {
	return func(h *Handler) {
		h.flags = gate
	}
}

// NewHandler constructs a Handler around an ERP runtime (nil when ERP is not
// mounted), non-nil Pad DB, and session resolver.
func NewHandler(rt RuntimePort, db *database.DB, sessions SessionResolver, opts ...HandlerOption) *Handler {
	return NewHandlerWithRepo(rt, NewRepository(db), sessions, opts...)
}

// NewHandlerWithRepo constructs a Handler with an explicit repository (nil is
// allowed for unit tests and routes without Pad DB lookups).
func NewHandlerWithRepo(rt RuntimePort, repo *Repository, sessions SessionResolver, opts ...HandlerOption) *Handler {
	h := &Handler{
		runtime:  rt,
		repo:     repo,
		sessions: sessions,
	}
	if repo != nil {
		h.profileEmail = repo.ProfileEmail
		h.learnCatalog = repo.LearnCatalogCourses
	}
	if rt != nil && repo != nil {
		h.learn = newLearnSync(rt, repo)
	}
	for _, opt := range opts {
		if opt != nil {
			opt(h)
		}
	}
	return h
}

// SubscribeLearnProgress records Learn course events on assigned ERP
// training as they happen; the catch-up worker covers what the bus drops.
func (h *Handler) SubscribeLearnProgress(bus *domainevents.Bus) {
	if h == nil {
		return
	}
	h.learn.subscribe(bus)
}

// StartWorkers declares the bridge's background loops: the Learn progress
// catch-up and the platform revenue poster. Without a runtime there are none.
func (h *Handler) StartWorkers(_ context.Context, run func(name string, fn func(ctx context.Context))) {
	if h == nil {
		return
	}
	if !h.Mounted() {
		slog.Info("erpbridge: Learn progress sync and platform revenue poster off: the ERP is not mounted")
		return
	}
	if h.learn != nil {
		run("erp-learn-progress-sync", h.learn.run)
	}
	if h.revenue != nil {
		run("erp-platform-revenue-poster", h.revenue.run)
	} else {
		slog.Info("erpbridge: platform revenue poster disabled (ERP_PLATFORM_REVENUE_ENABLED=false)")
	}
}

// Mounted reports whether an ERP runtime is running behind this handler.
func (h *Handler) Mounted() bool {
	return h != nil && h.runtime != nil
}

// CheckHealth verifies the mounted ERP runtime and database pool are healthy.
func (h *Handler) CheckHealth(ctx context.Context) error {
	if h == nil || h.runtime == nil {
		return errors.New("erp runtime not mounted")
	}
	return h.runtime.CheckHealth(ctx)
}

// OperationsPort is the runtime's report of stopped work, or nil when the
// runtime has none.
func (h *Handler) OperationsPort() erp.OperationsPort {
	if h == nil || h.runtime == nil {
		return nil
	}
	port, _ := h.runtime.(erp.OperationsPort)
	return port
}

// recoveryPort is the runtime's restore of deleted workspaces, or nil when the
// runtime has none.
func (h *Handler) recoveryPort() erp.WorkspaceRecoveryPort {
	port, _ := h.runtime.(erp.WorkspaceRecoveryPort)
	return port
}

// Status returns the live ERP runtime status snapshot.
func (h *Handler) Status(ctx context.Context) erp.RuntimeStatus {
	if h == nil || h.runtime == nil {
		return erp.RuntimeStatus{Mounted: false}
	}
	return h.runtime.Status(ctx)
}

// Close gracefully drains the mounted ERP runtime.
func (h *Handler) Close(ctx context.Context) error {
	if h == nil || h.runtime == nil {
		return nil
	}
	return h.runtime.Close(ctx)
}

// InvalidateSessionForEmail clears cached ERP claims for email so role,
// admin grant, or account status changes take effect immediately.
func (h *Handler) InvalidateSessionForEmail(email string) {
	if h == nil || h.runtime == nil || strings.TrimSpace(email) == "" {
		return
	}
	h.runtime.InvalidateSessionForEmail(email)
}

// SyncPadProfile mirrors Pad account identity changes (display name,
// user_id link) into ERP accounts and drops cached claims.
func (h *Handler) SyncPadProfile(ctx context.Context, profileID, email, displayName string) {
	if h == nil || h.runtime == nil {
		return
	}
	h.runtime.SyncPadProfile(ctx, profileID, email, displayName)
}

// DetachPadProfile shuts the ERP accounts of a LinearBits account being
// closed (see erp.Runtime.DetachPadProfile). Without a runtime there are none.
func (h *Handler) DetachPadProfile(ctx context.Context, profileID, email string) error {
	if !h.Mounted() {
		return nil
	}
	return h.runtime.DetachPadProfile(ctx, profileID, email)
}

// WorkspacesLeftWithoutAdmin names the ERP workspaces that closing a
// LinearBits account would leave with nobody to administer them (see
// erp.Runtime.WorkspacesLeftWithoutAdmin). Without a runtime there are none.
func (h *Handler) WorkspacesLeftWithoutAdmin(ctx context.Context, profileID, email string) ([]string, error) {
	if !h.Mounted() {
		return nil, nil
	}
	return h.runtime.WorkspacesLeftWithoutAdmin(ctx, profileID, email)
}

// ExportWorkspacesForProfile returns the member's linked ERP workspace
// memberships directly from the shared database for GDPR Art. 20 portability.
func (h *Handler) ExportWorkspacesForProfile(ctx context.Context, profileID, verifiedEmail string) ([]map[string]any, error) {
	if !h.Mounted() || strings.TrimSpace(verifiedEmail) == "" {
		return nil, nil
	}
	workspaces, err := h.runtime.ListWorkspacesForProfile(ctx, profileID, verifiedEmail)
	if err != nil {
		return nil, err
	}
	if len(workspaces) == 0 {
		return nil, nil
	}
	out := make([]map[string]any, 0, len(workspaces))
	for _, ws := range workspaces {
		out = append(out, map[string]any{
			"erp_user_id":    ws.ERPUserID,
			"erp_tenant_id":  ws.TenantID,
			"tenant_name":    ws.TenantName,
			"erp_company_id": ws.DefaultCompanyID,
			"erp_email":      ws.Email,
			"role":           ws.Role,
			"profile_linked": ws.ProfileLinked,
		})
	}
	return out, nil
}

// MountERPHTTP mounts the native ERP chi router (/api/v1/*, /api/platform/*,
// /openapi.json, /docs, /workerz, /startupz, /metrics) directly on the outer HTTP mux so
// ERP keeps its own CORS, JWT/cookie auth, middleware stack, and raw WebSocket
// hijacking on /api/v1/ws without passing through Pad's scs ResponseWriter wrapper.
// Without a runtime, the ERP API prefixes answer 503 erp_not_mounted instead
// of 404, so ERP screens can tell "not deployed here" from "no such route".
func (h *Handler) MountERPHTTP(outer *http.ServeMux) {
	if h == nil || outer == nil {
		return
	}
	if h.runtime == nil {
		notMounted := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			writeERPNotMounted(w)
		})
		outer.Handle("/api/v1/", notMounted)
		outer.Handle("/api/platform/", notMounted)
		return
	}
	erpHandler := h.runtime.Handler()
	if erpHandler == nil {
		return
	}
	gated := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !h.erpFlagOn(r.Context()) {
			writeERPDisabled(w)
			return
		}
		erpHandler.ServeHTTP(w, r)
	})
	for _, pattern := range []string{
		"/api/v1/",
		"/api/platform/",
		"/openapi.json",
		"/docs",
		"/docs/",
		"/workerz",
		"/startupz",
		"/metrics",
	} {
		outer.Handle(pattern, gated)
	}
}

// Register mounts the Pad-sessioned core bridge routes on Pad's /api/* mux.
func (h *Handler) Register(mux httproute.Router) {
	if h == nil || mux == nil {
		return
	}
	open := httproute.With(mux, httproute.Access(httproute.Public))
	guest := httproute.With(mux, httproute.Access(httproute.Guest))
	user := httproute.With(mux, httproute.Access(httproute.User))
	open.HandleFunc("GET /api/erp/status", h.handleStatus)
	open.HandleFunc("GET /api/erp/host-context", h.handleHostContext)
	user.HandleFunc("GET /api/erp/workspaces", h.handleListWorkspaces)
	user.HandleFunc("POST /api/erp/workspaces", h.handleProvisionWorkspace)
	user.HandleFunc("POST /api/erp/workspaces/restore", h.handleRestoreWorkspace)
	user.HandleFunc("POST /api/erp/invitations/accept", h.handleAcceptInvitation)
	user.HandleFunc("GET /api/erp/invitations/by-token", h.handleInvitationByToken)
	user.HandleFunc("POST /api/erp/invitations/accept-token", h.handleAcceptInvitationToken)
	httproute.With(mux, httproute.Access(httproute.Staff), httproute.Denied("ERP platform console access required")).
		HandleFunc("GET /api/erp/admin/overview", h.handleAdminOverview)
	httproute.With(mux, httproute.Access(httproute.Staff), httproute.Denied("user or ERP platform console access required")).
		HandleFunc("GET /api/erp/admin/users/{profileId}/workspaces", h.handleAdminUserWorkspaces)
	user.HandleFunc("POST /api/erp/training/learn-courses", h.handleImportLearnCourses)
	guest.HandleFunc("GET /api/erp/certifications", h.handleListCertifications)
}

func (h *Handler) erpFlagOn(ctx context.Context) bool {
	return featureflags.Enabled(ctx, h.flags, featureflags.Erp)
}

func (h *Handler) selfServeFlagOn(ctx context.Context) bool {
	return featureflags.Enabled(ctx, h.flags, featureflags.ErpSelfServeWorkspaces)
}

func writeERPDisabled(w http.ResponseWriter) {
	w.Header().Set("Retry-After", "60")
	httputil.WriteErr(w, http.StatusServiceUnavailable, "feature temporarily unavailable")
}

// errERPNotMounted is the error code of every route that needs the ERP
// runtime on a deployment that did not mount it.
const errERPNotMounted = "erp_not_mounted"

func writeERPNotMounted(w http.ResponseWriter) {
	w.Header().Set("Retry-After", "60")
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteErr(w, http.StatusServiceUnavailable, errERPNotMounted)
}

// requireRuntime admits a request to a route that needs the ERP runtime and
// the erp release flag.
func (h *Handler) requireRuntime(w http.ResponseWriter, r *http.Request) bool {
	if !h.Mounted() {
		writeERPNotMounted(w)
		return false
	}
	if !h.erpFlagOn(r.Context()) {
		writeERPDisabled(w)
		return false
	}
	return true
}

func (h *Handler) authenticateRequest(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	if h.sessions == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "authentication required")
		return nil, false
	}
	p, status, msg := h.sessions.ProfileFromRequest(r.Context(), r)
	if status != 0 || p == nil {
		if status == 0 {
			status = http.StatusUnauthorized
		}
		if msg == "" {
			msg = "authentication required"
		}
		httputil.WriteErr(w, status, msg)
		return nil, false
	}
	return p, true
}

// requireVerifiedMember admits a member who may open ERP workspaces, by the
// same rule the ERP API signs requests in with (erp.PadIdentity.AccessError).
func (h *Handler) requireVerifiedMember(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	p, ok := h.authenticateRequest(w, r)
	if !ok {
		return nil, false
	}
	if denied := padIdentity(p, h.sessions.IsImpersonating(r.Context())).AccessError(); denied != nil {
		httputil.WriteErr(w, denied.Status, denied.Message)
		return nil, false
	}
	return p, true
}

func (h *Handler) requireERPPlatformViewer(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	p, ok := h.authenticateRequest(w, r)
	if !ok {
		return nil, false
	}
	if p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return nil, false
	}
	if !canLaunchPlatformAdmin(p) || h.sessions.IsImpersonating(r.Context()) {
		httputil.WriteErr(w, http.StatusForbidden, "ERP platform console access required")
		return nil, false
	}
	return p, true
}

func isPlatformOwner(p *identitykit.Profile) bool {
	if p == nil || p.IsAnonymous || p.IsSuspended() {
		return false
	}
	return strings.EqualFold(strings.TrimSpace(p.AdminRole), identitykit.RoleOwner)
}

func canLaunchPlatformAdmin(p *identitykit.Profile) bool {
	if p == nil || p.IsAnonymous || p.IsSuspended() {
		return false
	}
	return isPlatformOwner(p) || p.CanViewERPPlatform()
}

func canManagePlatformAdmin(p *identitykit.Profile) bool {
	if p == nil || p.IsAnonymous || p.IsSuspended() {
		return false
	}
	return isPlatformOwner(p) || p.CanManageERPPlatform()
}

// padIdentity is the LinearBits member as the ERP runtime sees them.
func padIdentity(p *identitykit.Profile, impersonating bool) *erp.PadIdentity {
	if p == nil {
		return nil
	}
	return &erp.PadIdentity{
		ProfileID:            p.ID,
		Email:                p.Email,
		DisplayName:          p.DisplayName,
		IsPlatformOwner:      isPlatformOwner(p),
		CanViewERPPlatform:   canLaunchPlatformAdmin(p),
		CanManageERPPlatform: canManagePlatformAdmin(p),
		EmailVerified:        p.EmailVerifiedAt != nil,
		IsAnonymous:          p.IsAnonymous,
		IsSuspended:          p.IsSuspended(),
		IsImpersonating:      impersonating,
	}
}

// NewPadSessionResolver lets the ERP runtime sign requests in from the
// LinearBits session (erp.Options.PadSessionResolver).
func NewPadSessionResolver(sessions SessionResolver) erp.PadSessionResolver {
	if sessions == nil {
		return nil
	}
	return func(ctx context.Context, r *http.Request) (*erp.PadIdentity, int, string) {
		p, status, msg := sessions.ProfileFromRequest(ctx, r)
		if p == nil {
			return nil, status, msg
		}
		identity := padIdentity(p, sessions.IsImpersonating(ctx))
		in := sessionSignIn(ctx, sessions)
		identity.SignedInAt, identity.SignInMethod = in.At, in.Method
		return identity, status, msg
	}
}

// sessionSignInReader reports when and how the request's session was signed in
// (auth.Handler implements it).
type sessionSignInReader interface {
	SessionSignedInAt(ctx context.Context) (time.Time, bool)
	SessionSignInMethod(ctx context.Context) string
}

func sessionSignIn(ctx context.Context, sessions SessionResolver) erp.SignIn {
	reader, ok := sessions.(sessionSignInReader)
	if !ok {
		return erp.SignIn{}
	}
	at, _ := reader.SessionSignedInAt(ctx)
	return erp.SignIn{Method: reader.SessionSignInMethod(ctx), At: at}
}

// withSignIn tells the runtime how the member behind this call signed in, for
// the reads that open a workspace's records outside an ERP request.
func (h *Handler) withSignIn(ctx context.Context) context.Context {
	return erp.WithSignIn(ctx, sessionSignIn(ctx, h.sessions))
}

// withCaller is withSignIn for a request: it also tells the runtime which
// address the request came from, so a workspace that opens only from its own
// networks can answer it.
func (h *Handler) withCaller(r *http.Request) context.Context {
	return erp.WithClientIP(h.withSignIn(r.Context()), clientip.From(r))
}

// writeRuntimeError answers with the runtime's own refusal, or with fallback
// for a failure of ours.
func writeRuntimeError(w http.ResponseWriter, r *http.Request, err error, fallback string) {
	var refused *erp.ClientError
	if errors.As(err, &refused) && refused.Status >= 400 && refused.Status < 500 {
		httputil.WriteErrForRequest(w, r, refused.Status, httputil.DefaultCodeForStatus(refused.Status), refused.Message)
		return
	}
	httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, fallback)
}

func decodeStrictJSON(w http.ResponseWriter, r *http.Request, maxBytes int64, dst any, invalidMsg string) bool {
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxBytes))
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, invalidMsg)
		return false
	}
	if err := dec.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		httputil.WriteErr(w, http.StatusBadRequest, invalidMsg)
		return false
	}
	return true
}
