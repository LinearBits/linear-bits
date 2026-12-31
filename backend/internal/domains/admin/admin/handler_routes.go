package admin

import (
	"net/http"

	"github.com/LinearBits/linear-bits/shared/httproute"
)

func (h *Handler) Register(mux httproute.Router) {
	// The console surface is staff-only, declared once here: a helper that
	// mounts nothing but /api/admin routes is handed admin, and one that also
	// mounts member or public routes takes mux and declares its console routes
	// itself. Each handler still checks the module grant it needs.
	admin := httproute.With(mux, httproute.Access(httproute.Staff))
	open := httproute.With(mux, httproute.Access(httproute.Public))
	admin.HandleFunc("GET /api/admin/users", h.handleListUsers)
	admin.HandleFunc("GET /api/admin/users/{id}", h.handleGetUser)
	admin.HandleFunc("PATCH /api/admin/users/{id}", h.handlePatchUser)
	admin.HandleFunc("GET /api/admin/users/{id}/billing", h.handleGetUserBilling)
	admin.HandleFunc("PATCH /api/admin/users/{id}/billing", h.handlePatchUserBilling)
	admin.HandleFunc("POST /api/admin/users/{id}/billing/clear", h.handleClearUserBilling)

	open.HandleFunc("GET /api/config/site", h.handlePublicSiteConfig)
	open.HandleFunc("GET /api/config/apps", func(w http.ResponseWriter, r *http.Request) {
		handlePublicAppsConfig(h, w, r)
	})
	admin.HandleFunc("GET /api/admin/config/site", h.handleAdminSiteConfig)
	admin.HandleFunc("PUT /api/admin/config/site", h.handlePutSiteConfig)

	open.HandleFunc("GET /api/pages/{slug}", h.handlePublicPage)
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
