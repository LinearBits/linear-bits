// Package admin serves platform admin HTTP routes (/api/admin/*, /api/config/*, /api/pages/*).
package admin

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	billing "github.com/LinearBits/linear-bits/internal/platform/billingkit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/freeaccess"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/safe"
	"github.com/jackc/pgx/v5"
)

type Authenticator interface {
	ProfileFromRequest(ctx context.Context, r *http.Request) (*identitykit.Profile, int, string)
	StartImpersonation(ctx context.Context, targetID string) error
}

// authCacheInvalidator is optionally implemented by Authenticator (auth.Handler).
type authCacheInvalidator interface {
	InvalidateAuthCache(pid string)
}

func (h *Handler) invalidateAccessCaches(profileID string) {
	if h == nil || strings.TrimSpace(profileID) == "" {
		return
	}
	if inv, ok := h.auth.(authCacheInvalidator); ok {
		inv.InvalidateAuthCache(profileID)
	}
	if h.engine != nil {
		h.engine.InvalidateResolveCache(profileID)
	}
	if h.erpSync != nil && h.profiles != nil {
		pid := profileID
		safe.GoFunc("admin.erp_sync", func() {
			ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
			defer cancel()
			if p, err := h.profiles.ProfileByID(ctx, pid); err == nil && p != nil {
				h.erpSync(ctx, p.ID, p.Email, p.DisplayName)
			}
		})
	}
}

func resourceMutationProfileID(raw json.RawMessage) string {
	if len(raw) == 0 {
		return ""
	}
	var row map[string]any
	if json.Unmarshal(raw, &row) != nil {
		return ""
	}
	for _, key := range []string{"profile_id", "owner_profile_id"} {
		if v, ok := row[key].(string); ok && strings.TrimSpace(v) != "" {
			return v
		}
	}
	return ""
}

// BillingStore is the narrow read surface admin needs from the billing repository.
type BillingStore interface {
	GetByProfileID(ctx context.Context, profileID string) (*billing.BillingState, error)
	RefundSummary(ctx context.Context) (billing.RefundTotals, error)
}

type Handler struct {
	db                     *database.DB
	profiles               ProfileStore
	billing                BillingStore
	credits                CreditsAdjuster
	auth                   Authenticator
	engine                 *entitlement.Engine
	regionalPriceValidator interface {
		ValidateRegionalAccessPriceBook(context.Context, []billing.RegionalPriceCandidate, []billing.RegionalPriceCandidate) error
		ValidateStandardPriceBook(context.Context, []billing.RegionalPriceCandidate, []billing.RegionalPriceCandidate) error
	}
	flags *featureflags.Service
	// telemetryLogs queues Integrations & Logging rows off the request
	// goroutine (StartTelemetryLogs / CloseTelemetryLogs). Nil without a
	// database: the rows are then not kept.
	telemetryLogs *telemetryLogWriter
	// freeAccess is the curated free set: the fixed list of problems a
	// non-subscriber may PRACTICE. Nil leaves the endpoints answering 503 and
	// the public config without a freeAccess block, which is the rollback state.
	freeAccess *freeaccess.Service
	// freeLibrary narrows the published free set to what the paywall leaves
	// free (SetFreeLibraryFilter). Nil publishes the curated list as authored.
	freeLibrary FreeLibraryFilter
	// catalogCache clears the memoized public catalog after plan-template changes.
	catalogCache CatalogCacheInvalidator
	// planTemplates clears the prep handler's published-template cache.
	planTemplates PlanTemplatesInvalidator
	// closureBilling stops a subscription before an erasure scrubs the identity
	// behind it. Injected as a narrow interface so admin does not depend on the
	// billing HTTP handler.
	closureBilling ClosureBilling
	// erasure is the identity domain's erasure steps (SetAccountErasure).
	// Nil leaves anonymize answering 503.
	erasure AccountErasure
	// storedFiles deletes the member's objects in media storage before an
	// erasure deletes the public.user_files rows that name them.
	storedFiles StoredFilePurger
	// runAttestationConfigured advertises durable run_passed support to public site config.
	runAttestationConfigured bool
	// mail reports outbound email config for the template registry.
	mail               MailStatus
	platformReportMail PlatformReportMailer
	lessonMediaStore   LessonMediaStorage
	// siteConfig memoizes the siteLayout row behind every visitor's boot fetch.
	siteConfig siteConfigCache
	// dashCountsCache and jobsOverlay serve the dashboard's 30s poll.
	dashCountsCache  metricsCache[dashCounts]
	extraCaches      dashboardExtraCaches
	jobsOverlay      jobsOverlayCache
	extInspector     ExtensionModulesInspector
	coreInspector    CoreModulesInspector
	erpInspector     ERPModulesInspector
	erpSync          func(ctx context.Context, profileID, email, displayName string)
	interviewRevoker func(ctx context.Context, sessionID, roomCode string, ejectGuests bool)
	mcpTokenRevoker  func(ctx context.Context, tx pgx.Tx, profileID string) (int64, error)
}

// ProfileStore is the identity domain's account reads and the platform AI
// settings the console manages. Satisfied by the profile repository.
type ProfileStore interface {
	ProfileByID(ctx context.Context, id string) (*identitykit.Profile, error)
	platformAISettingsAdminStore
}

// SetERPSyncHook synchronizes Pad identity/role changes with the embedded ERP runtime.
func (h *Handler) SetERPSyncHook(fn func(ctx context.Context, profileID, email, displayName string)) {
	if h != nil {
		h.erpSync = fn
	}
}

// SetAccountErasure wires the erasure steps of an operator anonymization.
func (h *Handler) SetAccountErasure(e AccountErasure) { h.erasure = e }

// ClosureBilling stops a subscription when an account loses access. Satisfied by
// the billing handler.
//
// Both methods exist because both ways of taking access away have to take the
// charge away with it. Erasure already did; suspension did not, and left
// locked-out subscribers renewing every month with no way to reach the portal.
type ClosureBilling interface {
	CancelForAccountClosure(ctx context.Context, profileID string) (bool, error)
	CancelForAccountSuspension(ctx context.Context, profileID string) (bool, error)
}

// SetClosureBilling wires subscription cancellation into admin erasure.
func (h *Handler) SetClosureBilling(b ClosureBilling) { h.closureBilling = b }

// StoredFilePurger deletes a member's objects in media storage, best effort.
// Satisfied by the Jobs hub, which owns the only stored member files today.
type StoredFilePurger interface {
	PurgeStoredFiles(ctx context.Context, profileID string)
}

// SetStoredFilePurger wires stored-file deletion into admin erasure.
func (h *Handler) SetStoredFilePurger(p StoredFilePurger) { h.storedFiles = p }

func (h *Handler) SetRegionalPriceValidator(validator interface {
	ValidateRegionalAccessPriceBook(context.Context, []billing.RegionalPriceCandidate, []billing.RegionalPriceCandidate) error
	ValidateStandardPriceBook(context.Context, []billing.RegionalPriceCandidate, []billing.RegionalPriceCandidate) error
}) {
	h.regionalPriceValidator = validator
}

func NewHandler(db *database.DB, profiles ProfileStore, billingRepo BillingStore, credits CreditsAdjuster, auth Authenticator, opts ...HandlerOption) *Handler {
	h := &Handler{db: db, profiles: profiles, billing: billingRepo, credits: credits, auth: auth}
	applyHandlerOptions(h, opts)
	if db != nil {
		h.flags = featureflags.NewService(db.Pool())
		h.telemetryLogs = newTelemetryLogWriter(telemetryLogQueueSize, h.insertTelemetryLogs, h.pruneTelemetryLogs)
	}
	return h
}

// SetFeatureFlagService shares one cache and capability view across the public
// config endpoint, admin mutations, and every server-side feature gate.
func (h *Handler) SetFeatureFlagService(flags *featureflags.Service) {
	if h == nil || flags == nil {
		return
	}
	h.flags = flags
	h.flags.SetCapability(featureflags.RunAttestation, h.runAttestationConfigured)
}

func (h *Handler) Register(mux httproute.Router) {
	// The console surface is staff-only, declared once here: a helper that
	// mounts nothing but /api/admin routes is handed admin, and one that also
	// mounts member or public routes takes mux and declares its console routes
	// itself. Each handler still checks the module grant it needs.
	admin := httproute.With(mux, httproute.Access(httproute.Staff))
	admin.HandleFunc("GET /api/admin/users", h.handleListUsers)
	admin.HandleFunc("GET /api/admin/users/{id}", h.handleGetUser)
	admin.HandleFunc("PATCH /api/admin/users/{id}", h.handlePatchUser)
	admin.HandleFunc("GET /api/admin/users/{id}/billing", h.handleGetUserBilling)
	admin.HandleFunc("PATCH /api/admin/users/{id}/billing", h.handlePatchUserBilling)
	admin.HandleFunc("POST /api/admin/users/{id}/billing/clear", h.handleClearUserBilling)

	mux.HandleFunc("GET /api/config/site", h.handlePublicSiteConfig)
	admin.HandleFunc("GET /api/admin/config/site", h.handleAdminSiteConfig)
	admin.HandleFunc("PUT /api/admin/config/site", h.handlePutSiteConfig)

	mux.HandleFunc("GET /api/pages/{slug}", h.handlePublicPage)
	admin.HandleFunc("GET /api/admin/pages", h.handleListPages)
	admin.HandleFunc("GET /api/admin/pages/{id}", h.handleGetPage)
	admin.HandleFunc("POST /api/admin/pages", h.handleCreatePage)
	admin.HandleFunc("PUT /api/admin/pages/{id}", h.handleUpdatePage)
	admin.HandleFunc("DELETE /api/admin/pages/{id}", h.handleDeletePage)
	admin.HandleFunc("POST /api/admin/pages/{id}/publish", h.handlePublishPage)
	admin.HandleFunc("POST /api/admin/pages/{id}/unpublish", h.handleUnpublishPage)

	h.registerResourceRoutes(admin)
	h.registerCreditRoutes(admin)
	h.registerLearnTokenRoutes(admin)
	h.registerBillingCatalogRoutes(admin)
	h.registerUsageLimitRoutes(admin)
	h.registerPlanFeatureRoutes(admin)
	h.registerAuditRoutes(admin)
	h.registerConsoleExportRoutes(admin)
	h.registerSearchRoutes(admin)
	h.registerMetricsRoutes(admin)
	h.registerClientErrorRoutes(admin)
	h.registerUserOpsRoutes(admin)
	h.registerFreeSetRoutes(admin)
	h.registerContentAccessRoutes(admin)
	h.registerFeatureFlagRoutes(admin)
	h.registerPlanTemplateRoutes(admin)
	h.registerTemplateRoutes(admin)
	h.registerAccessRoutes(admin)
	h.registerCompRoutes(mux)
	h.registerRevenueLedgerRoutes(admin)
	h.registerReferralRoutes(mux)
	h.registerGrowthReferralRoutes(admin)
	h.registerGrowthPromoRoutes(admin)
	h.registerPlatformReportRoutes(admin)
	h.registerInterviewOpsRoutes(admin)
	h.registerAIProviderRoutes(admin)
	h.registerSystemOpsRoutes(admin)
	h.registerExtensionOpsRoutes(admin)
	h.registerCommunityRoutes(admin)
	h.registerAnalyticsIntegrationRoutes(mux)
	h.registerBillingHistoryRoutes(admin)
	admin.HandleFunc("GET /api/admin/books/problem-memory-rooms.pdf", h.handleProblemMemoryRoomsBook)
	admin.HandleFunc("POST /api/admin/lesson-media", h.handleUploadLessonMedia)
	admin.HandleFunc("GET /api/admin/memory-language/review-2026-10-24/{kind}/{name}", h.handleMemoryLanguageReview)
}

func (h *Handler) adminProfile(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	return identitykit.AuthenticateAdmin(w, r, h.auth)
}

func (h *Handler) adminProfileWith(
	w http.ResponseWriter,
	r *http.Request,
	allowed func(*identitykit.Profile) bool,
) (*identitykit.Profile, bool) {
	return identitykit.AuthenticateAdminWith(w, r, h.auth, allowed)
}

func parsePagination(r *http.Request) (start, end int) {
	return httputil.ParseStartEnd(r, 50, 200)
}

func (h *Handler) handlePublicPage(w http.ResponseWriter, r *http.Request) {
	slug := strings.TrimSpace(r.PathValue("slug"))
	page, err := h.pageBySlug(r.Context(), slug, false)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	if page == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	raw, err := json.Marshal(page)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	// Published CMS pages are the same for every viewer. A short max-age lets
	// the browser and edge absorb repeat landing views; the ETag lets them
	// revalidate without the body once it lapses.
	digest := sha256.Sum256(raw)
	etag := `"page-` + hex.EncodeToString(digest[:12]) + `"`
	w.Header().Set("Cache-Control", "public, max-age=60, stale-while-revalidate=60")
	w.Header().Set("ETag", etag)
	if ifNoneMatch(r.Header.Get("If-None-Match"), etag) {
		w.WriteHeader(http.StatusNotModified)
		return
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(append(raw, '\n'))
}

func (h *Handler) handleListPages(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManagePages); !ok {
		return
	}
	pages, err := h.listPages(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "list failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"rows": pages})
}

func (h *Handler) handleGetPage(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManagePages); !ok {
		return
	}
	id := r.PathValue("id")
	if _, err := database.ParseUUID(id); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
		return
	}
	page, err := h.pageByID(r.Context(), id)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	if page == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, page)
}

// pageAuditState identifies the content revision without storing the document body.
func pageAuditState(p *PageRecord) json.RawMessage {
	if p == nil {
		return nil
	}
	digest := sha256.Sum256(p.Content)
	raw, err := json.Marshal(map[string]any{
		"id":             p.ID,
		"slug":           p.Slug,
		"title":          p.Title,
		"summary":        p.Summary,
		"published":      p.Published,
		"content_sha256": hex.EncodeToString(digest[:]),
	})
	if err != nil {
		return nil
	}
	return raw
}

func writePageMutationError(w http.ResponseWriter, err error, operation string) {
	var inputErr *pageInputError
	switch {
	case errors.As(err, &inputErr):
		httputil.WriteErr(w, http.StatusBadRequest, inputErr.Error())
	case database.IsUniqueViolation(err):
		httputil.WriteErr(w, http.StatusConflict, "page slug already exists")
	default:
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, operation+" failed")
	}
}

func readPageRevision(w http.ResponseWriter, r *http.Request) (time.Time, bool) {
	var raw pageRevisionInput
	if err := json.NewDecoder(r.Body).Decode(&raw); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return time.Time{}, false
	}
	expectedUpdatedAt, err := raw.expectedUpdatedAt()
	if err != nil {
		writePageMutationError(w, err, "page mutation")
		return time.Time{}, false
	}
	return expectedUpdatedAt, true
}

func commitPageMutation(
	w http.ResponseWriter,
	r *http.Request,
	tx pgx.Tx,
	actor *identitykit.Profile,
	entry auditEntry,
	operation string,
) bool {
	if err := insertAudit(r.Context(), tx, actor, r, entry); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, operation+" audit failed")
		return false
	}
	if err := tx.Commit(r.Context()); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, operation+" failed")
		return false
	}
	return true
}

func (h *Handler) handleCreatePage(w http.ResponseWriter, r *http.Request) {
	// CanEditPages (manage), not CanManagePages: that one is the view-level
	// predicate the read handlers use, and a view grant must not write pages.
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanEditPages)
	if !ok {
		return
	}
	var in pageInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	tx, err := h.db.Pool().Begin(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "create failed")
		return
	}
	defer tx.Rollback(r.Context()) //nolint:errcheck
	page, err := createPage(r.Context(), tx, in)
	if err != nil {
		writePageMutationError(w, err, "create")
		return
	}
	if page == nil {
		httputil.WriteErr(w, http.StatusInternalServerError, "create failed")
		return
	}
	entry := auditEntry{
		Action: auditCreate, Resource: "pages", RecordID: page.ID,
		Summary: "Created page /" + page.Slug, After: pageAuditState(page),
	}
	if !commitPageMutation(w, r, tx, actor, entry, "create") {
		return
	}
	httputil.WriteJSON(w, http.StatusCreated, page)
}

func (h *Handler) handleUpdatePage(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanEditPages)
	if !ok {
		return
	}
	var raw pageUpdateInput
	if err := json.NewDecoder(r.Body).Decode(&raw); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	in, err := raw.fullPageInput()
	if err != nil {
		writePageMutationError(w, err, "update")
		return
	}
	id := r.PathValue("id")
	if _, err := database.ParseUUID(id); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
		return
	}
	tx, err := h.db.Pool().Begin(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "update failed")
		return
	}
	defer tx.Rollback(r.Context()) //nolint:errcheck
	before, err := pageByIDForUpdate(r.Context(), tx, id)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	if before == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if before.Published {
		httputil.WriteErr(w, http.StatusConflict, "unpublish the page before editing")
		return
	}
	if !before.UpdatedAt.Equal(in.ExpectedUpdatedAt) {
		httputil.WriteErr(w, http.StatusConflict, "page changed; reload and try again")
		return
	}
	page, err := updatePage(r.Context(), tx, id, in)
	if err != nil {
		writePageMutationError(w, err, "update")
		return
	}
	if page == nil {
		httputil.WriteErr(w, http.StatusConflict, "page changed; reload and try again")
		return
	}
	entry := auditEntry{
		Action: auditUpdate, Resource: "pages", RecordID: id,
		Summary: "Updated page /" + page.Slug,
		Before:  pageAuditState(before), After: pageAuditState(page),
	}
	if !commitPageMutation(w, r, tx, actor, entry, "update") {
		return
	}
	httputil.WriteJSON(w, http.StatusOK, page)
}

func (h *Handler) handleDeletePage(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanDeletePages)
	if !ok {
		return
	}
	id := r.PathValue("id")
	if _, err := database.ParseUUID(id); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
		return
	}
	expectedUpdatedAt, ok := readPageRevision(w, r)
	if !ok {
		return
	}
	tx, err := h.db.Pool().Begin(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "delete failed")
		return
	}
	defer tx.Rollback(r.Context()) //nolint:errcheck
	before, err := pageByIDForUpdate(r.Context(), tx, id)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	if before == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if !before.UpdatedAt.Equal(expectedUpdatedAt) {
		httputil.WriteErr(w, http.StatusConflict, "page changed; reload and try again")
		return
	}
	deleted, err := deletePage(r.Context(), tx, id, expectedUpdatedAt)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "delete failed")
		return
	}
	if !deleted {
		httputil.WriteErr(w, http.StatusConflict, "page changed; reload and try again")
		return
	}
	entry := auditEntry{
		Action: auditDelete, Resource: "pages", RecordID: id,
		Summary: "Deleted page /" + before.Slug, Before: pageAuditState(before),
	}
	if !commitPageMutation(w, r, tx, actor, entry, "delete") {
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) handlePublishPage(w http.ResponseWriter, r *http.Request) {
	h.handlePagePublished(w, r, true)
}

func (h *Handler) handleUnpublishPage(w http.ResponseWriter, r *http.Request) {
	h.handlePagePublished(w, r, false)
}

func (h *Handler) handlePagePublished(w http.ResponseWriter, r *http.Request, published bool) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanEditPages)
	if !ok {
		return
	}
	id := r.PathValue("id")
	if _, err := database.ParseUUID(id); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
		return
	}
	expectedUpdatedAt, ok := readPageRevision(w, r)
	if !ok {
		return
	}
	tx, err := h.db.Pool().Begin(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "publication update failed")
		return
	}
	defer tx.Rollback(r.Context()) //nolint:errcheck
	before, err := pageByIDForUpdate(r.Context(), tx, id)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	if before == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if !before.UpdatedAt.Equal(expectedUpdatedAt) {
		httputil.WriteErr(w, http.StatusConflict, "page changed; reload and try again")
		return
	}
	if published {
		if err := validatePageContent(before.Content); err != nil {
			httputil.WriteClientErr(w, err, http.StatusBadRequest, "page content is invalid")
			return
		}
	}
	page, err := setPagePublished(r.Context(), tx, id, published, expectedUpdatedAt)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "publication update failed")
		return
	}
	if page == nil {
		httputil.WriteErr(w, http.StatusConflict, "page changed; reload and try again")
		return
	}
	action := auditPagePublish
	verb := "Published"
	if !published {
		action = auditPageUnpublish
		verb = "Unpublished"
	}
	entry := auditEntry{
		Action: action, Resource: "pages", RecordID: id,
		Summary: verb + " page /" + page.Slug,
		Before:  pageAuditState(before), After: pageAuditState(page),
	}
	if !commitPageMutation(w, r, tx, actor, entry, "publication update") {
		return
	}
	httputil.WriteJSON(w, http.StatusOK, page)
}
