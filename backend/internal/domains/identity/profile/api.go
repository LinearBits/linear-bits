// Package profile serves profile, settings, and integration HTTP handlers.
package profile

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const maxSettingsBytes = 64 * 1024

// maxProfileUpdateBytes bounds PATCH /api/profiles/me. Both fields are clipped
// to a few dozen runes, so anything near this size is not a real edit.
const maxProfileUpdateBytes = 16 * 1024

func validProfileSettings(settings map[string]any) bool {
	value, exists := settings["programmingLanguage"]
	if !exists || value == nil {
		return true
	}
	language, ok := value.(string)
	return ok && (language == "go" || language == "java" || language == "python")
}

// Store defines the data access methods required by the profile handler.
type Store interface {
	UpdateProfile(ctx context.Context, id string, displayName, avatarSeed *string) (*identitykit.Profile, error)
	ProfilesByIDs(ctx context.Context, ids []string) ([]identitykit.Profile, error)
	ProfileByID(ctx context.Context, id string) (*identitykit.Profile, error)
	GetProfileSettings(ctx context.Context, profileID string) (json.RawMessage, error)
	SaveProfileSettings(ctx context.Context, profileID string, settings json.RawMessage) error
}

// Handler serves profile-related HTTP routes.
type Handler struct {
	repo               Store
	auth               identitykit.Authenticator
	closer             AccountCloser
	billingCancel      BillingCanceller
	lookupLimit        *profileLookupLimiter
	validateAIProvider func(context.Context, string, string, string, string) error
	aiWriteAccess      func(context.Context, *identitykit.Profile, bool, bool) (int, string)
	// terms records acceptances (terms_api.go). Nil answers 503.
	terms TermsRecorder
	// AI integration writes require a rollout flag and the corresponding entitlement.
	flags   featureflags.Gate
	erpSync func(ctx context.Context, profileID, email, displayName string)
	// erpDetach shuts the ERP accounts of an account being closed. Nil when
	// ERP is not mounted.
	erpDetach ERPDetachHook
	// erpAdminCheck names the ERP workspaces a closure would leave without
	// an admin. Nil when ERP is not mounted.
	erpAdminCheck ERPAdminCheck
	// erpExport reads the member's ERP workspace memberships directly from the
	// shared database for GDPR Art. 20 portability. Nil when ERP is not mounted.
	erpExport ERPExportHook
}

// ERPDetachHook shuts the embedded ERP accounts a LinearBits account signed
// in to, by profile and verified email, before the account is erased.
type ERPDetachHook func(ctx context.Context, profileID, verifiedEmail string) error

// ERPAdminCheck names the embedded ERP workspaces where the accounts
// ERPDetachHook would shut are the only admins while others still work there.
type ERPAdminCheck func(ctx context.Context, profileID, verifiedEmail string) ([]string, error)

// ERPExportHook returns the member's ERP workspace memberships for account export.
type ERPExportHook func(ctx context.Context, profileID, verifiedEmail string) ([]map[string]any, error)

// HandlerOption configures optional Handler dependencies at construction time.
type HandlerOption func(*Handler)

// WithERPSyncHook synchronizes profile edits with the embedded ERP runtime.
func WithERPSyncHook(fn func(ctx context.Context, profileID, email, displayName string)) HandlerOption {
	return func(h *Handler) { h.erpSync = fn }
}

// WithERPClosureHooks wires the admin preflight and account detachment together.
func WithERPClosureHooks(check ERPAdminCheck, detach ERPDetachHook) HandlerOption {
	return func(h *Handler) {
		h.erpAdminCheck = check
		h.erpDetach = detach
	}
}

// WithERPExportHook wires ERP workspace membership lookup into GDPR Art. 20 exports.
func WithERPExportHook(fn ERPExportHook) HandlerOption {
	return func(h *Handler) { h.erpExport = fn }
}

// DetachERPAccounts runs the ERP erasure step when a hook is wired. Only a
// verified email is passed on: an address the account never proved it owns
// could match someone else's ERP account.
func DetachERPAccounts(ctx context.Context, hook ERPDetachHook, profileID, email string, verified bool) error {
	if hook == nil {
		return nil
	}
	if !verified {
		email = ""
	}
	return hook(ctx, profileID, strings.TrimSpace(email))
}

// WithFeatureGate wires the release-flag gate.
func WithFeatureGate(flags featureflags.Gate) HandlerOption {
	return func(h *Handler) { h.flags = flags }
}

// WithAIWriteAccess wires the entitlement check for AI provider writes.
func WithAIWriteAccess(check func(context.Context, *identitykit.Profile, bool, bool) (int, string)) HandlerOption {
	return func(h *Handler) { h.aiWriteAccess = check }
}

// Reads and deletes stay open so an account can always remove a stored key.
// Jobs AI Apply and AI Coach share the same provider connections.
func (h *Handler) requireAIIntegrationAccess(w http.ResponseWriter, r *http.Request) bool {
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return false
	}
	if code, msg := requireSignedInProfile(p); code != 0 {
		httputil.WriteErr(w, code, msg)
		return false
	}
	coach := featureflags.Enabled(r.Context(), h.flags, featureflags.AICoach) &&
		(p.IsAdminTier() || featureflags.Enabled(r.Context(), h.flags, featureflags.AICoachCustomers))
	jobs := featureflags.Enabled(r.Context(), h.flags, featureflags.Jobs) &&
		(p.IsAdminTier() || featureflags.Enabled(r.Context(), h.flags, featureflags.JobsCustomers))
	if !coach && !jobs {
		w.Header().Set("Retry-After", "60")
		httputil.WriteErr(w, http.StatusServiceUnavailable, "feature temporarily unavailable")
		return false
	}
	if h.aiWriteAccess == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "entitlements temporarily unavailable")
		return false
	}
	if code, msg := h.aiWriteAccess(r.Context(), p, coach, jobs); code != 0 {
		httputil.WriteErr(w, code, msg)
		return false
	}
	return true
}

// NewHandler constructs a profile HTTP handler.
func NewHandler(repo Store, authenticator identitykit.Authenticator, opts ...HandlerOption) *Handler {
	h := &Handler{
		repo:               repo,
		auth:               authenticator,
		lookupLimit:        newProfileLookupLimiter(),
		validateAIProvider: validateAIProviderConfig,
	}
	for _, opt := range opts {
		if opt != nil {
			opt(h)
		}
	}
	return h
}

func requireSignedInProfile(p *identitykit.Profile) (int, string) {
	if p == nil || p.IsAnonymous {
		return http.StatusUnauthorized, "sign in required"
	}
	return 0, ""
}

// PublicProfile is the safe projection returned when looking up other users'
// profiles. It deliberately omits email, admin flags, plan/subscription state,
// timestamps, and the personal room code — none of which callers of the public
// lookup endpoints need, and all of which leaked previously.
type PublicProfile struct {
	ID          string `json:"id"`
	DisplayName string `json:"display_name"`
	AvatarSeed  string `json:"avatar_seed"`
	IsAnonymous bool   `json:"is_anonymous"`
	XP          int    `json:"xp"`
	Level       int    `json:"level"`
}

func toPublicProfile(p identitykit.Profile) PublicProfile {
	return PublicProfile{
		ID:          p.ID,
		DisplayName: identitykit.NormalizeDisplayName(p.DisplayName),
		AvatarSeed:  identitykit.NormalizeAvatarSeed(p.AvatarSeed),
		IsAnonymous: p.IsAnonymous,
		XP:          p.XP,
		Level:       p.Level,
	}
}

func (h *Handler) aiIntegrationGated(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !h.requireAIIntegrationAccess(w, r) {
			return
		}
		next(w, r)
	}
}

// personalizationEntitlement is entitlement.FlagPersonalization, which this
// package cannot import (entitlement resolves a Profile). The guard refuses a
// flag it does not enforce, so a drift here fails every route registration.
const personalizationEntitlement = "personalization"

// FreeSettingsWaiver names the composition root's check that admits a settings
// write touching only the keys every account may save.
const FreeSettingsWaiver = "free-settings-keys"

// Register mounts the profile routes onto the given mux.
func (h *Handler) Register(mux httproute.Router) {
	saved := httproute.With(mux, httproute.Entitlement(personalizationEntitlement), httproute.Access(httproute.User))
	user := httproute.With(mux, httproute.Free(), httproute.Access(httproute.User))
	open := httproute.With(mux, httproute.Free(), httproute.Access(httproute.Public))
	delegated := httproute.With(mux, httproute.Free(), httproute.Access(httproute.Delegated))
	h.registerAccountClosureRoutes(mux)
	open.HandleFunc("GET /api/integrations/catalog", h.handleIntegrationCatalog)
	user.HandleFunc("GET /api/profiles/me/integrations", h.handleProfileIntegrations)
	// The routes that store or re-point an AI key require AI Coach or Jobs access;
	// DELETE stays open so a stored key can
	// always be removed, and every GET stays open.
	user.HandleFunc("PUT /api/profiles/me/integrations/ai/{provider}", h.aiIntegrationGated(h.handleAIProviderIntegration))
	user.HandleFunc("PATCH /api/profiles/me/integrations/ai/{provider}", h.aiIntegrationGated(h.handleAIProviderIntegration))
	user.HandleFunc("POST /api/profiles/me/integrations/ai/{provider}/verify", h.aiIntegrationGated(h.handleAIProviderIntegration))
	user.HandleFunc("DELETE /api/profiles/me/integrations/ai/{provider}", h.handleAIProviderIntegration)
	user.HandleFunc("PATCH /api/profiles/me/integrations/ai/runtime", h.aiIntegrationGated(h.handleAIRuntime))
	user.HandleFunc("PUT /api/profiles/me/integrations/ai/routes", h.aiIntegrationGated(h.handleAIFeatureRoutes))
	saved.HandleFunc("POST /api/profiles/me/integrations/storage/{provider}/oauth/start", h.handleStorageOAuthStart)
	delegated.HandleFunc("GET /api/integrations/storage/{provider}/oauth/callback", h.handleStorageOAuthCallback)
	saved.HandleFunc("PUT /api/profiles/me/integrations/storage/s3", h.handleS3StorageIntegration)
	user.HandleFunc("DELETE /api/profiles/me/integrations/storage/{provider}", h.handleDeleteStorageIntegration)
	saved.HandleFunc("PATCH /api/profiles/me/integrations/storage/runtime", h.handleStorageRuntime)
	saved.HandleFunc("POST /api/profiles/me/integrations/storage/{provider}/test", h.handleTestStorageIntegration)
	h.registerTermsRoutes(mux)
	user.HandleFunc("GET /api/profiles/me/settings", h.handleProfileSettings)
	// Appearance and Jobs keys are every account's; the composition root's
	// FreeSettingsWaiver admits a write that touches only those.
	httproute.With(saved, httproute.Waiver(FreeSettingsWaiver)).
		HandleFunc("PUT /api/profiles/me/settings", h.handleProfileSettings)
	user.HandleFunc("PATCH /api/profiles/me", h.handleUpdateMe)
	open.HandleFunc("GET /api/profiles/{id}", h.handleGetProfile)
	user.HandleFunc("GET /api/profiles", h.handleGetProfiles)
}

func (h *Handler) handleUpdateMe(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	p, code, msg := h.auth.ProfileFromRequest(ctx, r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if code, msg := requireSignedInProfile(p); code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	var body struct {
		ExpectedProfileID string  `json:"expected_profile_id"`
		DisplayName       *string `json:"display_name"`
		AvatarSeed        *string `json:"avatar_seed"`
	}
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxProfileUpdateBytes))
	decoder.DisallowUnknownFields()
	err := decoder.Decode(&body)
	if err == nil {
		if err = decoder.Decode(&struct{}{}); errors.Is(err, io.EOF) {
			err = nil
		} else if err == nil {
			err = errors.New("multiple JSON values")
		}
	}
	if err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "profile update too large")
			return
		}
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	if body.ExpectedProfileID == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "expected profile required")
		return
	}
	if body.ExpectedProfileID != p.ID {
		httputil.WriteErr(w, http.StatusConflict, "account changed; reload and try again")
		return
	}
	if body.DisplayName == nil && body.AvatarSeed == nil {
		httputil.WriteErr(w, http.StatusBadRequest, "profile update required")
		return
	}
	// Both are shown to every visitor of a public page, so neither is stored as
	// sent. A field the request omitted stays omitted.
	if body.DisplayName != nil {
		name := identitykit.NormalizeDisplayName(*body.DisplayName)
		// The app refuses a blank name; a direct call stored one, and every
		// public surface then showed this member as nobody.
		if name == "" {
			httputil.WriteErr(w, http.StatusBadRequest, "display name required")
			return
		}
		body.DisplayName = &name
	}
	if body.AvatarSeed != nil {
		seed := identitykit.NormalizeAvatarSeed(*body.AvatarSeed)
		body.AvatarSeed = &seed
	}
	updated, err := h.repo.UpdateProfile(ctx, p.ID, body.DisplayName, body.AvatarSeed)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "update failed", "profile_id", p.ID)
		return
	}
	if updated == nil {
		httputil.WriteErr(w, http.StatusNotFound, "profile not found")
		return
	}
	// /api/auth/me answers from a short-lived per-process cache; without this a
	// reload right after renaming shows the old name again.
	if inv, ok := h.auth.(interface{ InvalidateAuthCache(string) }); ok {
		inv.InvalidateAuthCache(p.ID)
	}
	// The ERP links accounts by email: an unverified address must not attach
	// or rename another person's ERP account.
	if h.erpSync != nil && updated.Email != "" && p.EmailVerifiedAt != nil {
		h.erpSync(ctx, updated.ID, updated.Email, updated.DisplayName)
	}
	updated.AdminModules = p.AdminModules
	updated.EmailVerifiedAt = p.EmailVerifiedAt
	updated.IsTest = p.IsTest
	updated.TermsVersion = p.TermsVersion
	httputil.WriteJSON(w, http.StatusOK, updated)
}

func (h *Handler) handleGetProfiles(w http.ResponseWriter, r *http.Request) {
	if !h.allowProfileLookup(w, r) {
		return
	}
	ctx := r.Context()
	// Bulk lookup is an enumeration primitive, so it is account-only: unauthenticated
	// callers could previously walk 50 profile ids per request.
	p, code, msg := h.auth.ProfileFromRequest(ctx, r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if code, msg := requireSignedInProfile(p); code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	idsParam := r.URL.Query().Get("ids")
	if idsParam == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "missing ids parameter")
		return
	}
	ids := strings.Split(idsParam, ",")
	const maxProfileIDs = 50
	if len(ids) > maxProfileIDs {
		httputil.WriteErr(w, http.StatusBadRequest, "too many ids")
		return
	}
	// Same rule as the single-id route: a malformed id is a client mistake, not
	// a 500 with an error-log line per request.
	for i, id := range ids {
		ids[i] = strings.TrimSpace(id)
		if _, err := database.ParseUUID(ids[i]); err != nil {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
			return
		}
	}
	list, err := h.repo.ProfilesByIDs(ctx, ids)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	out := make([]PublicProfile, 0, len(list))
	for _, p := range list {
		out = append(out, toPublicProfile(p))
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (h *Handler) handleGetProfile(w http.ResponseWriter, r *http.Request) {
	if !h.allowProfileLookup(w, r) {
		return
	}
	ctx := r.Context()
	id := r.PathValue("id")
	if id == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "missing id")
		return
	}
	// A malformed id is a client mistake; without this it reached ParseUUID in the
	// repository and surfaced as a 500 plus an error-log line per bad request.
	if _, err := database.ParseUUID(id); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
		return
	}
	p, err := h.repo.ProfileByID(ctx, id)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed", "profile_id", id)
		return
	}
	if p == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, toPublicProfile(*p))
}
