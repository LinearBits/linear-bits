// Package engagement serves first-party product engagement event ingestion,
// admin engagement analytics reports, feedback digests, and product update
// campaigns.
package engagement

import (
	"context"
	"encoding/json"
	"net/http"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
)

const (
	auditCreate = audit.ActionCreate
	auditConfig = audit.ActionConfig
)

type auditEntry = audit.Entry

// IntegrationTelemetry checks whether first-party analytics is enabled and records
// notable operational telemetry rows.
type IntegrationTelemetry interface {
	AnalyticsIntegrationEnabled(ctx context.Context, provider string) bool
	RecordDomainTelemetryLog(ctx context.Context, category, eventName, outcome, planID, featureKey, meterKey string, metadata json.RawMessage)
}

// ReportConfigProvider resolves the admin platform-report delivery schedule and gating.
type ReportConfigProvider interface {
	LoadPlatformReportSchedule(ctx context.Context) (recipients []string, sendTime, timezone string, err error)
	AutomaticPlatformReportDelivery() bool
}

// ReportMailer delivers prepared feedback-digest emails.
type ReportMailer interface {
	Available() bool
	SendPlatformReport(ctx context.Context, to, subject, text, idempotencyKey string) (string, error)
}

type platformSchedule struct {
	Recipients []string
	SendTime   string
	Timezone   string
}

// Handler serves engagement analytics, feedback digests, and product updates.
type Handler struct {
	configured                 bool
	db                         *database.DB
	auth                       identitykit.Authenticator
	integrations               IntegrationTelemetry
	reportConfig               ReportConfigProvider
	platformReportMail         ReportMailer
	feedbackDigestURL          string
	productUpdateAppURL        string
	productUpdateAPIURL        string
	productUpdateDeliveryWired bool
	productUpdateStarters      productUpdateStarterStore
	ports                      OwnershipPorts
}

// HandlerOption configures optional constructor dependencies on a Handler.
type HandlerOption func(*Handler)

// WithIntegrations wires integration enablement and telemetry logging.
func WithIntegrations(t IntegrationTelemetry) HandlerOption {
	return func(h *Handler) { h.integrations = t }
}

// WithReportConfig wires platform-report delivery schedule configuration.
func WithReportConfig(p ReportConfigProvider) HandlerOption {
	return func(h *Handler) { h.reportConfig = p }
}

// WithPlatformReportMailer wires outbound email delivery for feedback digests.
func WithPlatformReportMailer(mailer ReportMailer) HandlerOption {
	return func(h *Handler) { h.platformReportMail = mailer }
}

// WithProductUpdateDeliveryReady marks whether product-update email delivery is wired.
func WithProductUpdateDeliveryReady(ready bool) HandlerOption {
	return func(h *Handler) { h.productUpdateDeliveryWired = ready }
}

// NewHandler creates an engagement HTTP & worker handler.
func NewHandler(db *database.DB, auth identitykit.Authenticator, opts ...HandlerOption) *Handler {
	h := &Handler{configured: true, db: db, auth: auth, productUpdateStarters: productUpdateStarterStore{pool: db.Pool()}}
	for _, opt := range opts {
		if opt != nil {
			opt(h)
		}
	}
	return h
}

// Register mounts public engagement ingestion and staff engagement console routes.
func (h *Handler) Register(mux httproute.Router) {
	h.registerEngagementRoutes(mux)
}

// StartWorkers registers background loops for feedback digests and product updates.
func (h *Handler) StartWorkers(_ context.Context, run func(name string, fn func(ctx context.Context))) {
	if h == nil {
		return
	}
	run("feedback-digest", h.RunFeedbackDigestWorker)
	run("product-updates", h.RunProductUpdateWorker)
}

func (h *Handler) adminProfileWith(
	w http.ResponseWriter,
	r *http.Request,
	allowed func(*identitykit.Profile) bool,
) (*identitykit.Profile, bool) {
	return identitykit.AuthenticateAdminWith(w, r, h.auth, allowed)
}

func (h *Handler) analyticsIntegrationEnabled(ctx context.Context, provider string) bool {
	if h == nil || h.integrations == nil {
		return true
	}
	return h.integrations.AnalyticsIntegrationEnabled(ctx, provider)
}

func (h *Handler) recordTelemetryLog(category, eventName, outcome, planID, featureKey, meterKey string, metadata json.RawMessage) {
	if h == nil || h.integrations == nil {
		return
	}
	h.integrations.RecordDomainTelemetryLog(context.Background(), category, eventName, outcome, planID, featureKey, meterKey, metadata)
}

func (h *Handler) automaticDeliveryEnabled() bool {
	if h == nil || h.reportConfig == nil {
		return false
	}
	return h.reportConfig.AutomaticPlatformReportDelivery()
}

func (h *Handler) loadPlatformReportConfig(ctx context.Context) (platformSchedule, error) {
	if h != nil && h.reportConfig != nil {
		recipients, sendTime, timezone, err := h.reportConfig.LoadPlatformReportSchedule(ctx)
		if err != nil {
			return platformSchedule{}, err
		}
		if recipients == nil {
			recipients = []string{}
		}
		return platformSchedule{Recipients: recipients, SendTime: sendTime, Timezone: timezone}, nil
	}
	if h == nil {
		return platformSchedule{Recipients: []string{}}, nil
	}
	return platformSchedule{Recipients: []string{}, SendTime: "08:00", Timezone: "UTC"}, nil
}
