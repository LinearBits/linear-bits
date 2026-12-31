package internalapi

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/enterprise/erpbridge"
	"github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
	"github.com/LinearBits/linear-bits/shared/learncontract"
)

// FlagsPort reads evaluated runtime feature flags for /api/internal/v1/flags.
type FlagsPort interface {
	AllFlags(ctx context.Context) map[string]bool
}

// LearnAuthPort serves verified-email and free-access checks for Linear Learn.
type LearnAuthPort interface {
	HasVerifiedEmailIdentity(ctx context.Context, profileID, email string) (bool, error)
	VerifiedEmailIdentityProfileIDs(ctx context.Context, emailsByProfile map[string]string) (map[string]bool, error)
	FreeAccessConfigMatches(ctx context.Context, guestTasteCount int) (bool, error)
}

// LearnProfilesPort serves Learn-facing identity projections over HTTP.
type LearnProfilesPort interface {
	NonAnonymousProfileExists(ctx context.Context, id string) (bool, error)
	EligibleEducator(ctx context.Context, educatorID string) (learncontract.CoachingProfile, bool, error)
	ListEligibleEducators(ctx context.Context, learnerID string, limit int) ([]learncontract.CoachingProfile, error)
	CoachingProfilesByIDs(ctx context.Context, ids []string) (map[string]learncontract.CoachingProfile, error)
	WalletProfileByID(ctx context.Context, id string) (*learncontract.WalletProfile, error)
	OrbitProfilesByIDs(ctx context.Context, ids []string) (map[string]learncontract.OrbitProfile, error)
	PublicHolderByID(ctx context.Context, id string) (*learncontract.HolderProfile, error)
	HolderSummariesByIDs(ctx context.Context, ids []string) (map[string]learncontract.HolderProfile, error)
	DripProfilesByIDs(ctx context.Context, ids []string) (map[string]learncontract.DripProfile, error)
	ActiveRecipientEmailsByIDs(ctx context.Context, ids []string) (map[string]string, error)
	ReviewDigestViewerByID(ctx context.Context, profileID string, now time.Time) (learncontract.DigestViewer, error)
}

// BillingCorePort serves Core billing paywall and ML signals to Learn.
type BillingCorePort interface {
	PaywalledRefs(ctx context.Context, itemIDs, topicIDs, courseIDs, problemIDs []string) (map[string]bool, error)
	MLAccountBillingSignals(ctx context.Context, profileIDs []string, asOf time.Time) (map[string]learncontract.BillingMLSignal, error)
	ActiveProfilePaidStatus(ctx context.Context, ids []string, now time.Time) (map[string]bool, error)
	MLPayingCohortCandidateIDs(ctx context.Context, asOf time.Time, limit int) ([]string, error)
}

// FeedbackMetricsPort exposes feedback metrics for Learn analytics/ML.
type FeedbackMetricsPort interface {
	DailyProductFeedbackCounts(ctx context.Context, from, to time.Time) (map[string]float64, error)
	ProductFeedbackCountsByProfiles(ctx context.Context, profileIDs []string, since, asOf time.Time) (map[string]int, error)
}

// ClientErrorMetricsPort exposes daily error counts for Learn metrics.
type ClientErrorMetricsPort interface {
	DailyCounts(ctx context.Context, from, to time.Time) (map[string]float64, error)
}

// InterviewEvidencePort exposes ended interview evidence for Learn credentials.
type InterviewEvidencePort interface {
	GetSessionForAttest(ctx context.Context, id string) (*learncontract.InterviewEvidence, error)
	ListApprovedParticipantIDs(ctx context.Context, sessionID string) ([]string, error)
}

// RevenueLeasePort leases and acknowledges Stripe revenue events for standalone ERP.
type RevenueLeasePort interface {
	Claim(ctx context.Context, limit int) (erpbridge.RevenuePostingClaimBatch, error)
	Ack(ctx context.Context, results []erpbridge.RevenuePostingAckResult) error
}

// CatalogCoursesPort exposes live Learn courses for ERP training imports.
type CatalogCoursesPort interface {
	LearnCatalogCourses(ctx context.Context, courseIDs []string) ([]erpcontract.LearnCatalogCourse, error)
}

// NotificationsPort writes member notifications emitted by satellite services.
type NotificationsPort interface {
	CreateInternal(ctx context.Context, sourceModule string, in learncontract.NotificationInput) error
}

// AuditPort writes operational/admin audit entries emitted by satellite services.
type AuditPort interface {
	RecordInternal(ctx context.Context, entry learncontract.AuditEntry) error
}

// AIProvidersPort resolves BYOK provider credentials and per-feature routes.
type AIProvidersPort interface {
	GetAIProviderForProfile(ctx context.Context, profileID, provider string) (jobcontract.AIProviderCredential, bool, error)
	GetActiveAIProviderForProfile(ctx context.Context, profileID string) (jobcontract.AIProviderCredential, bool, error)
	ListAIProviderIntegrations(ctx context.Context, profileID string) ([]jobcontract.AIProviderIntegrationStatus, error)
	GetAIFeatureRoutesForProfile(ctx context.Context, profileID string) (map[string]jobcontract.AIFeatureRoute, error)
}

// AISpendPort manages daily per-account AI spend limits and reservations.
type AISpendPort interface {
	AddAccountDay(ctx context.Context, account string, day time.Time, costCents float64) error
	AccountDayCents(ctx context.Context, account string, day time.Time) (float64, error)
	ReserveAccountReservation(ctx context.Context, account string, day time.Time, cost float64, ceiling int64) (string, error)
	SettleAccountReservation(ctx context.Context, id string, cost float64, known bool) error
}

// ActiveStoragePort uploads exported files through the member's connected storage provider.
type ActiveStoragePort interface {
	UploadToActiveStorage(ctx context.Context, profileID, filename, contentType string, data []byte) (jobcontract.StorageUploadResult, error)
}

// Deps supplies all transport-agnostic ports needed for Core federation endpoints.
type Deps struct {
	Flags              FlagsPort
	LearnAuth          LearnAuthPort
	LearnProfiles      LearnProfilesPort
	BillingCore        BillingCorePort
	LearnBilling       learncontract.BillingEntitlementPort
	FeedbackMetrics    FeedbackMetricsPort
	ClientErrorMetrics ClientErrorMetricsPort
	InterviewEvidence  InterviewEvidencePort
	RevenueLease       RevenueLeasePort
	CatalogCourses     CatalogCoursesPort
	Notifications      NotificationsPort
	Audit              AuditPort
	AIProviders        AIProvidersPort
	AISpend            AISpendPort
	ActiveStorage      ActiveStoragePort
}

// Guards carries issuer-enforcing middleware supplied by internal/app.
type Guards struct {
	ERPOnly     func(http.Handler) http.Handler
	JobsOnly    func(http.Handler) http.Handler
	LearnOnly   func(http.Handler) http.Handler
	LearnOrJobs func(http.Handler) http.Handler
	AllServices func(http.Handler) http.Handler
}

// Server serves Core's extended /api/internal/v1/* endpoints.
type Server struct {
	deps Deps
}

// NewServer constructs a federation sub-router server from deps.
func NewServer(deps Deps) *Server {
	return &Server{deps: deps}
}

// Mount registers all Core federation internal routes on mux.
func (s *Server) Mount(mux *http.ServeMux, g Guards) {
	if s == nil {
		return
	}
	s.mountPlatformRoutes(mux, g)
	s.mountLearnRoutes(mux, g)
	s.mountLearnBillingRoutes(mux, g)
}

func decodeJSON(w http.ResponseWriter, r *http.Request, dst any, maxBytes int64, invalidMsg string) bool {
	if err := httputil.DecodeStrictJSON(w, r, dst, maxBytes); err != nil {
		if errors.Is(err, httputil.ErrRequestTooLarge) {
			httputil.WriteErrForRequest(w, r, http.StatusRequestEntityTooLarge, "payload_too_large", "request body too large")
			return false
		}
		httputil.WriteErrForRequest(w, r, http.StatusBadRequest, "invalid_json", invalidMsg)
		return false
	}
	return true
}

func parseOptionalTime(raw string) time.Time {
	s := strings.TrimSpace(raw)
	if s == "" {
		return time.Now().UTC()
	}
	if t, err := time.Parse(time.RFC3339Nano, s); err == nil {
		return t.UTC()
	}
	if t, err := time.Parse(time.RFC3339, s); err == nil {
		return t.UTC()
	}
	return time.Now().UTC()
}

func parseRFC3339Query(w http.ResponseWriter, r *http.Request, key string) (time.Time, bool) {
	raw := strings.TrimSpace(r.URL.Query().Get(key))
	if t, err := time.Parse(time.RFC3339Nano, raw); err == nil {
		return t.UTC(), true
	}
	if t, err := time.Parse(time.RFC3339, raw); err == nil {
		return t.UTC(), true
	}
	httputil.WriteErrForRequest(w, r, http.StatusBadRequest, "invalid_"+key, key+" must be RFC3339")
	return time.Time{}, false
}
