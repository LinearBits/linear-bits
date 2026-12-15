package admin

import (
	"encoding/json"
	"fmt"
	"net/http"
	"regexp"
	"sort"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// Module exports (Accounts, Revenue, Free Access, Interview bookings, the
// Audit log) are built in the browser from list endpoints, exactly like the
// Database explorer's. They post here first and build the file only once the
// row is written, so a 5,000-email download leaves the same trace as a
// Database export. Each surface is gated by the read its export walks.

type consoleExportSurface struct {
	label string
	can   func(*identitykit.Profile) bool
}

var consoleExportSurfaces = map[string]consoleExportSurface{
	"accounts":            {"accounts", (*identitykit.Profile).CanManageUsers},
	"revenue_subscribers": {"subscribers", (*identitykit.Profile).IsPlatformOwner},
	"revenue_refunds":     {"refunds", (*identitykit.Profile).CanViewBilling},
	"comps":               {"free-access gifts", (*identitykit.Profile).IsPlatformOwner},
	"interview_bookings":  {"bookings", (*identitykit.Profile).CanManageInterviewOps},
	"audit_log":           {"audit log entries", (*identitykit.Profile).CanBrowseDatabase},
	// Each surface below is gated exactly as the list it exports.
	"revenue_events":         {"subscription events", (*identitykit.Profile).CanViewBilling},
	"revenue_past_due":       {"past-due subscriptions", (*identitykit.Profile).CanViewBilling},
	"credential_trust":       {"credentials", (*identitykit.Profile).CanManageUserCredentials},
	"system_mail":            {"mail outbox rows", (*identitykit.Profile).IsPlatformOwner},
	"system_webhooks":        {"webhook receipts", (*identitykit.Profile).IsPlatformOwner},
	"system_alerts":          {"ops alerts", (*identitykit.Profile).IsPlatformOwner},
	"system_ai_spend":        {"AI spend rows", (*identitykit.Profile).IsPlatformOwner},
	"client_errors":          {"client error groups", (*identitykit.Profile).CanManageSiteConfig},
	"pages":                  {"pages", (*identitykit.Profile).CanManagePages},
	"plan_templates":         {"plan templates", permPlanTemplateRead},
	"interview_event_types":  {"event types", canReadInterviewScheduling},
	"admin_access_team":      {"admin team members", (*identitykit.Profile).IsPlatformOwner},
	"growth_referrals":       {"referral claims", (*identitykit.Profile).IsPlatformOwner},
	"analytics_report":       {"analytics report rows", canViewAnalytics},
	"analytics_telemetry":    {"analytics telemetry logs", canViewAnalytics},
	"billing_plan_features":  {"plan feature matrix rows", (*identitykit.Profile).CanViewBillingCatalog},
	"billing_usage_limits":   {"usage limit rows", (*identitykit.Profile).CanViewBillingCatalog},
	"billing_content_access": {"content access rules", canViewContentAccess},

	// Growth promo codes, owner-only like the console module that lists them.
	"growth_promo_codes":       {"promo codes", (*identitykit.Profile).IsPlatformOwner},
	"growth_promo_redemptions": {"promo code redemptions", (*identitykit.Profile).IsPlatformOwner},
}

// canViewAnalytics mirrors engagementReader: any Analytics view grant reads
// the report, so it may export the rows it already shows.
func canViewAnalytics(p *identitykit.Profile) bool {
	return p.CanViewModule(identitykit.ModuleAnalytics)
}

// canReadInterviewScheduling mirrors canReadAdminScheduling in
// internal/calendly/admin_api.go: the event-types list opens to Interview Ops
// view and to Site Config manage, so its export is gated the same way.
func canReadInterviewScheduling(p *identitykit.Profile) bool {
	return p.CanViewModule(identitykit.ModuleInterview) || p.CanManageSiteConfig()
}

var consoleExportFilterKey = regexp.MustCompile(`^[a-z][a-z0-9_]{0,39}$`)

type consoleExportAudit struct {
	Surface string            `json:"surface"`
	Format  string            `json:"format"`
	Rows    int               `json:"rows"`
	Filters map[string]string `json:"filters,omitempty"`
}

func normalizeConsoleExport(in consoleExportAudit) (consoleExportAudit, consoleExportSurface, error) {
	out := consoleExportAudit{
		Surface: strings.TrimSpace(in.Surface),
		Format:  strings.ToLower(strings.TrimSpace(in.Format)),
		Rows:    in.Rows,
	}
	surface, ok := consoleExportSurfaces[out.Surface]
	if !ok {
		return out, surface, fmt.Errorf("unknown export surface")
	}
	if out.Format != "csv" {
		return out, surface, fmt.Errorf("format must be csv")
	}
	if out.Rows < 1 || out.Rows > exportAuditMaxRows {
		return out, surface, fmt.Errorf("rows must be between 1 and %d", exportAuditMaxRows)
	}
	if len(in.Filters) > exportAuditMaxFilters {
		return out, surface, fmt.Errorf("at most %d filters", exportAuditMaxFilters)
	}
	for k, v := range in.Filters {
		v = clipExportValue(v)
		if v == "" || !consoleExportFilterKey.MatchString(k) {
			continue
		}
		if out.Filters == nil {
			out.Filters = map[string]string{}
		}
		out.Filters[k] = v
	}
	return out, surface, nil
}

func consoleExportSummary(e consoleExportAudit, label string) string {
	s := fmt.Sprintf("Exported %d %s as CSV", e.Rows, label)
	keys := make([]string, 0, len(e.Filters))
	for k := range e.Filters {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	parts := make([]string, 0, len(keys))
	for _, k := range keys {
		parts = append(parts, k+"="+e.Filters[k])
	}
	if len(parts) > 0 {
		s += " (" + strings.Join(parts, ", ") + ")"
	}
	return s
}

func (h *Handler) registerConsoleExportRoutes(mux httproute.Router) {
	mux.HandleFunc("POST /api/admin/exports", h.handleConsoleExportAudit)
}

func (h *Handler) handleConsoleExportAudit(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	var body consoleExportAudit
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16<<10)).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	entry, surface, err := normalizeConsoleExport(body)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	if !surface.can(actor) {
		httputil.WriteErr(w, http.StatusForbidden, "forbidden")
		return
	}
	if h.db == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	after, err := json.Marshal(entry)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "audit failed")
		return
	}
	if err := insertAudit(r.Context(), h.db.Pool(), actor, r, auditEntry{
		Action: auditExport, Resource: entry.Surface,
		Summary: consoleExportSummary(entry, surface.label),
		After:   after,
	}); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError,
			"audit failed; the export was not recorded", "surface", entry.Surface)
		return
	}
	httputil.WriteJSON(w, http.StatusCreated, map[string]any{"ok": true})
}
