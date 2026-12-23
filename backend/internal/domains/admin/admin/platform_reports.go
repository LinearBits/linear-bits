package admin

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	mailaddress "net/mail"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	defaultPlatformReportSendTime = "08:00"
	defaultPlatformReportTimezone = "UTC"
	maxPlatformReportRecipients   = 20
	platformReportMaxAttempts     = 5
	platformReportLease           = 2 * time.Minute
	platformReportRunTimeout      = 2 * time.Minute
	platformReportCycleTimeout    = 5 * time.Minute
)

var (
	errPlatformReportConflict    = errors.New("platform report configuration changed")
	errPlatformReportRunNotFound = errors.New("platform report run not found")
)

func normalizePlatformReportRecipients(values []string) ([]string, error) {
	return normalizePlatformReportRecipientsWithLimit(values, maxPlatformReportRecipients)
}

func normalizePlatformReportRecipientsWithLimit(values []string, maxRecipients int) ([]string, error) {
	if maxRecipients <= 0 {
		maxRecipients = maxPlatformReportRecipients
	}
	if len(values) > maxRecipients {
		return nil, fmt.Errorf("recipients may contain at most %d addresses", maxRecipients)
	}
	seen := make(map[string]struct{}, len(values))
	out := make([]string, 0, len(values))
	for _, value := range values {
		value = strings.TrimSpace(value)
		if value == "" || len(value) > 254 || strings.ContainsAny(value, "\r\n") {
			return nil, fmt.Errorf("each recipient must be a valid email address")
		}
		parsed, err := mailaddress.ParseAddress(value)
		if err != nil || !strings.EqualFold(parsed.Address, value) {
			return nil, fmt.Errorf("each recipient must be a plain email address")
		}
		canonical := strings.ToLower(parsed.Address)
		if _, ok := seen[canonical]; ok {
			continue
		}
		seen[canonical] = struct{}{}
		out = append(out, canonical)
	}
	return out, nil
}

// PlatformReportMailer is kept narrow so admin reporting can be tested without
// depending on a provider. Implementations must send one message to one address.
type PlatformReportMailer interface {
	Available() bool
	SendPlatformReport(ctx context.Context, to, subject, text, idempotencyKey string) (string, error)
}

type platformReportConfig struct {
	Enabled    bool      `json:"enabled"`
	SendTime   string    `json:"sendTime"`
	Timezone   string    `json:"timezone"`
	Recipients []string  `json:"recipients"`
	UpdatedAt  time.Time `json:"updatedAt,omitempty"`
}

type platformReportConfigInput struct {
	Enabled           *bool      `json:"enabled"`
	SendTime          *string    `json:"sendTime"`
	Timezone          *string    `json:"timezone"`
	Recipients        *[]string  `json:"recipients"`
	ExpectedUpdatedAt *time.Time `json:"expectedUpdatedAt"`
}

type platformReportView struct {
	platformReportConfig
	DeliveryConfigured       bool       `json:"deliveryConfigured"`
	AutomaticDeliveryEnabled bool       `json:"automaticDeliveryEnabled"`
	NextScheduledAt          *time.Time `json:"nextScheduledAt"`
	LastSentAt               *time.Time `json:"lastSentAt"`
	LastAttemptAt            *time.Time `json:"lastAttemptAt"`
	LastStatus               string     `json:"lastStatus"`
	LastDeliveredCount       int        `json:"lastDeliveredCount"`
	LastFailedCount          int        `json:"lastFailedCount"`
	LastError                *string    `json:"lastError"`
	RunID                    *int64     `json:"runId"`
	StatusURL                string     `json:"statusUrl,omitempty"`
}

type platformReportRun struct {
	ID          int64
	PeriodStart time.Time
	PeriodEnd   time.Time
	Timezone    string
	Metrics     []byte
}

type platformReportDelivery struct {
	ID         int64
	RunID      int64
	Recipient  string
	Attempts   int
	LeaseToken string
}

// reportDailyActivity's refund count and amount are USD only, so the count is
// of the refunds the amount sums; NonUSDRefundCount is the rest.
type reportDailyActivity struct {
	Available                          bool  `json:"available"`
	Signups                            int   `json:"signups"`
	PreviousSignups                    int   `json:"previousSignups"`
	ActiveLearners                     int   `json:"activeLearners"`
	Submissions                        int   `json:"submissions"`
	LearnerReportedAcceptedSubmissions int   `json:"learnerReportedAcceptedSubmissions"`
	PracticeAttempts                   int   `json:"practiceAttempts"`
	CorrectAttempts                    int   `json:"correctAttempts"`
	NewTrials                          int   `json:"newTrials"`
	TrialConversions                   int   `json:"trialConversions"`
	Cancellations                      int   `json:"cancellations"`
	RefundCount                        int   `json:"refundCount"`
	RefundAmountCents                  int64 `json:"refundAmountCents"`
	NonUSDRefundCount                  int   `json:"nonUsdRefundCount"`
	NewSupportRequests                 int   `json:"newSupportRequests"`
	ClientErrors                       int   `json:"clientErrors"`
	AffectedUsers                      int   `json:"affectedUsers"`
}

type reportDashboard struct {
	Available      bool  `json:"available"`
	UsersTotal     int   `json:"usersTotal"`
	Admins         int   `json:"admins"`
	Starter        int   `json:"starter"`
	Pro            int   `json:"pro"`
	Courses        int   `json:"courses"`
	Problems       int   `json:"problems"`
	Items          int   `json:"items"`
	Companies      int   `json:"companies"`
	ActiveJobs     int   `json:"activeJobs"`
	Applications   int   `json:"applications"`
	JobsAvailable  bool  `json:"jobsAvailable"`
	PagesPublished int   `json:"pagesPublished"`
	AuditEstimated int64 `json:"auditEstimated"`
}

type reportHealth struct {
	Available            bool   `json:"available"`
	DBLatencyMS          int64  `json:"dbLatencyMs"`
	SchemaVersion        string `json:"schemaVersion"`
	LatestVersion        string `json:"latestVersion"`
	PendingMigrations    int    `json:"pendingMigrations"`
	DriftedMigrations    int    `json:"driftedMigrations"`
	UnverifiedMigrations int    `json:"unverifiedMigrations"`
	PoolAcquired         int32  `json:"poolAcquired"`
	PoolIdle             int32  `json:"poolIdle"`
	PoolTotal            int32  `json:"poolTotal"`
	PoolMax              int32  `json:"poolMax"`
	// DatabaseBytes is pg_database_size of the live database; the Railway
	// Postgres plan bills by volume, so a table that doubles overnight is a
	// cost event before it is a performance one. Zero when unavailable.
	DatabaseBytes int64             `json:"databaseBytes"`
	TopTables     []reportTableSize `json:"topTables,omitempty"`
}

type reportTableSize struct {
	Name  string `json:"name"`
	Bytes int64  `json:"bytes"`
}

type platformReportSnapshot struct {
	GeneratedAt          time.Time           `json:"generatedAt"`
	PeriodStart          time.Time           `json:"periodStart"`
	PeriodEnd            time.Time           `json:"periodEnd"`
	Timezone             string              `json:"timezone"`
	Daily                reportDailyActivity `json:"daily"`
	Dashboard            reportDashboard     `json:"dashboard"`
	Ops                  *opsSnapshot        `json:"ops,omitempty"`
	OpsAvailable         bool                `json:"opsAvailable"`
	Acquisition          *acquisitionMetrics `json:"acquisition,omitempty"`
	AcquisitionAvailable bool                `json:"acquisitionAvailable"`
	Health               reportHealth        `json:"health"`
}

func (h *Handler) registerPlatformReportRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/platform-reports/daily", h.handleGetPlatformReport)
	mux.HandleFunc("PUT /api/admin/platform-reports/daily", h.handlePutPlatformReport)
	mux.HandleFunc("POST /api/admin/platform-reports/daily/send", h.handleSendPlatformReport)
	mux.HandleFunc("GET /api/admin/platform-reports/daily/runs/{runID}", h.handleGetPlatformReportRun)
}

func (h *Handler) handleGetPlatformReportRun(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).IsPlatformOwner); !ok {
		return
	}
	runID, err := strconv.ParseInt(r.PathValue("runID"), 10, 64)
	if err != nil || runID <= 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid platform report run")
		return
	}
	view, err := h.platformReportViewForRun(r.Context(), runID)
	if errors.Is(err, errPlatformReportRunNotFound) {
		httputil.WriteErr(w, http.StatusNotFound, "platform report run not found")
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "platform report unavailable")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, view)
}

func (h *Handler) handleGetPlatformReport(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).IsPlatformOwner); !ok {
		return
	}
	view, err := h.platformReportView(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "platform report unavailable")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, view)
}

func (h *Handler) handlePutPlatformReport(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).IsPlatformOwner)
	if !ok {
		return
	}
	var input platformReportConfigInput
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16<<10))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&input); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid platform report configuration")
		return
	}
	if err := decoder.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid platform report configuration")
		return
	}
	cfg, err := normalizePlatformReportInputWithLimit(input, h.RuntimeLimits(r.Context()).PlatformReportMaxRecipients)
	if err != nil {
		httputil.WriteClientErr(w, err, http.StatusBadRequest, "invalid platform report configuration")
		return
	}
	if err := h.savePlatformReportConfig(r.Context(), actor, r, cfg, *input.ExpectedUpdatedAt); err != nil {
		if errors.Is(err, errPlatformReportConflict) {
			httputil.WriteErr(w, http.StatusConflict, "platform report configuration changed; refresh and retry")
			return
		}
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "platform report update failed")
		return
	}
	view, err := h.platformReportView(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "platform report query failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, view)
}

func (h *Handler) handleSendPlatformReport(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).IsPlatformOwner)
	if !ok {
		return
	}
	cfg, err := h.loadPlatformReportConfig(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "platform report unavailable")
		return
	}
	if len(cfg.Recipients) == 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "at least one report recipient is required")
		return
	}
	now := time.Now().UTC()
	requestKey, err := manualPlatformReportRequestKey(r, actor, cfg, now)
	if err != nil {
		httputil.WriteClientErr(w, err, http.StatusBadRequest, "invalid idempotency key")
		return
	}
	if h.platformReportMail == nil || !h.platformReportMail.Available() {
		runID, _, createErr := h.createPlatformReportRun(r.Context(), "manual", cfg, actor, r, now, requestKey, true)
		if createErr != nil {
			httputil.LogAndWriteErr(w, createErr, http.StatusInternalServerError, "platform report send failed")
			return
		}
		view, viewErr := h.platformReportViewForRun(r.Context(), runID)
		if viewErr != nil {
			httputil.LogAndWriteErr(w, viewErr, http.StatusInternalServerError, "platform report query failed")
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		httputil.WriteJSON(w, http.StatusServiceUnavailable, view)
		return
	}
	runID, _, err := h.createPlatformReportRun(r.Context(), "manual", cfg, actor, r, now, requestKey, false)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "platform report send failed")
		return
	}
	view, viewErr := h.platformReportViewForRun(r.Context(), runID)
	if viewErr != nil {
		httputil.LogAndWriteErr(w, viewErr, http.StatusInternalServerError, "platform report query failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusAccepted, view)
}

func platformReportRetryDelay(attempt int) time.Duration {
	switch attempt {
	case 1:
		return time.Minute
	case 2:
		return 5 * time.Minute
	case 3:
		return 30 * time.Minute
	default:
		return 2 * time.Hour
	}
}

func (h *Handler) processPlatformReportRun(ctx context.Context, runID int64) error {
	if h.platformReportMail == nil || !h.platformReportMail.Available() {
		return fmt.Errorf("durable idempotent email delivery is unavailable")
	}
	snapshot, err := h.loadOrCollectPlatformReportSnapshot(ctx, runID)
	if err != nil {
		return err
	}
	subject, text := renderPlatformReport(snapshot)
	var deliveryErr error
	for {
		delivery, err := h.claimPlatformReportDelivery(ctx, runID)
		if err != nil {
			return err
		}
		if delivery == nil {
			break
		}
		recipientHash := sha256.Sum256([]byte(strings.ToLower(delivery.Recipient)))
		idempotencyKey := fmt.Sprintf(
			"lb-platform-report-%d-%d-%d-%s",
			snapshot.PeriodEnd.Unix(), runID, delivery.ID, hex.EncodeToString(recipientHash[:6]),
		)
		providerID, sendErr := h.platformReportMail.SendPlatformReport(
			ctx, delivery.Recipient, subject, text, idempotencyKey,
		)
		completedAt := time.Now().UTC()
		if sendErr != nil {
			deliveryErr = errors.Join(deliveryErr, sendErr)
			if err := h.markPlatformReportDeliveryFailed(ctx, *delivery, sendErr, completedAt); err != nil {
				return errors.Join(deliveryErr, err)
			}
			continue
		}
		if err := h.markPlatformReportDeliverySent(ctx, *delivery, providerID, completedAt); err != nil {
			return err
		}
	}
	_, finalizeErr := h.finalizePlatformReportRun(ctx, runID)
	return errors.Join(deliveryErr, finalizeErr)
}
