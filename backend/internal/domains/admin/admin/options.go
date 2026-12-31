package admin

import (
	"context"

	billing "github.com/LinearBits/linear-bits/internal/platform/billingkit"
	"github.com/LinearBits/linear-bits/internal/platform/freeaccess"
	"github.com/LinearBits/linear-bits/shared/erpcontract"
)

// RegionalPriceValidator validates regional and standard access price books before writes.
type RegionalPriceValidator interface {
	ValidateRegionalAccessPriceBook(context.Context, []billing.RegionalPriceCandidate, []billing.RegionalPriceCandidate) error
	ValidateStandardPriceBook(context.Context, []billing.RegionalPriceCandidate, []billing.RegionalPriceCandidate) error
}

// WithEntitlementEngine wires the billing catalog admin CRUD.
func WithEntitlementEngine(e entitlementEngine) HandlerOption {
	return func(h *Handler) {
		h.engine = e
		if h.credits == nil && e != nil {
			h.credits = e
		}
	}
}

// WithExtensionModulesInspector wires live app.Service module diagnostics into Admin -> Platform -> Modules.
func WithExtensionModulesInspector(fn ExtensionModulesInspector) HandlerOption {
	return func(h *Handler) { h.extInspector = fn }
}

// WithCoreModulesInspector wires the app.Service core module catalog into Admin -> Platform -> Modules.
func WithCoreModulesInspector(fn CoreModulesInspector) HandlerOption {
	return func(h *Handler) { h.coreInspector = fn }
}

// WithERPModulesInspector wires the embedded ERP domain module catalog into Admin -> Platform -> Modules.
func WithERPModulesInspector(fn ERPModulesInspector) HandlerOption {
	return func(h *Handler) { h.erpInspector = fn }
}

// WithERPRevenueReader wires ERP SaaS invoice reads into the unified revenue ledger.
func WithERPRevenueReader(r erpcontract.SaaSRevenueReader) HandlerOption {
	return func(h *Handler) { h.erpRevenue = r }
}

// WithPublicAppURLs configures the public origin/path URLs returned by GET /api/config/apps.
func WithPublicAppURLs(urls PublicAppURLs) HandlerOption {
	return func(h *Handler) { h.publicAppURLs = urls }
}

// WithFreeAccessService wires the curated free set into the admin routes.
// Without it the endpoints answer 503 rather than 404.
func WithFreeAccessService(svc *freeaccess.Service) HandlerOption {
	return func(h *Handler) { h.freeAccess = svc }
}

// WithFreeLibraryFilter wires the paywall check the public free set is derived through.
func WithFreeLibraryFilter(filter FreeLibraryFilter) HandlerOption {
	return func(h *Handler) { h.freeLibrary = filter }
}

// WithERPSyncHook synchronizes Pad identity/role changes with the embedded ERP runtime.
func WithERPSyncHook(fn func(ctx context.Context, profileID, email, displayName string)) HandlerOption {
	return func(h *Handler) { h.erpSync = fn }
}

// WithAccountErasure wires the erasure steps of an operator anonymization.
func WithAccountErasure(e AccountErasure) HandlerOption {
	return func(h *Handler) { h.erasure = e }
}

// WithClosureBilling wires subscription cancellation into admin erasure and suspension.
func WithClosureBilling(b ClosureBilling) HandlerOption {
	return func(h *Handler) { h.closureBilling = b }
}

// WithStoredFilePurger wires stored-file deletion into admin erasure.
func WithStoredFilePurger(p StoredFilePurger) HandlerOption {
	return func(h *Handler) { h.storedFiles = p }
}

// WithRegionalPriceValidator wires regional/standard price book validation.
func WithRegionalPriceValidator(validator RegionalPriceValidator) HandlerOption {
	return func(h *Handler) { h.regionalPriceValidator = validator }
}

// WithRunAttestationConfigured marks whether one-time judge verification can succeed.
func WithRunAttestationConfigured(ok bool) HandlerOption {
	return func(h *Handler) { h.runAttestationConfigured = ok }
}

// WithJobsMetrics wires the Jobs dashboard KPIs.
func WithJobsMetrics(src JobsMetricsSource) HandlerOption {
	return func(h *Handler) { h.jobsOverlay.source = src }
}

// WithLessonMediaStorage wires the media store used for lesson asset uploads.
func WithLessonMediaStorage(store LessonMediaStorage) HandlerOption {
	return func(h *Handler) { h.lessonMediaStore = store }
}

// WithCatalogCacheInvalidator clears the memoized public catalog after plan-template changes.
func WithCatalogCacheInvalidator(inv CatalogCacheInvalidator) HandlerOption {
	return func(h *Handler) { h.catalogCache = inv }
}

// WithPlanTemplatesInvalidator clears the prep handler's published-template cache.
func WithPlanTemplatesInvalidator(inv PlanTemplatesInvalidator) HandlerOption {
	return func(h *Handler) { h.planTemplates = inv }
}

// WithPlatformReportMailer wires durable report delivery into the admin handler.
func WithPlatformReportMailer(mailer PlatformReportMailer) HandlerOption {
	return func(h *Handler) { h.platformReportMail = mailer }
}

// WithMailStatus wires outbound-mail configuration into the template registry.
func WithMailStatus(m MailStatus) HandlerOption {
	return func(h *Handler) { h.mail = m }
}
