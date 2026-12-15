package learning

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"math"
	"net/http"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/padml"
)

// The ML gateway relays the linearml-pad models that have no bespoke Learn
// surface (the insights and the staff console). Their responses pass through
// as json.RawMessage: the payload and response schemas belong to the Python
// predictors, and mirroring them here would only give the two sides a way to
// drift. The tools route never reaches pad: approach, complexity and autotag
// are answered by the learner's own AI provider key (or the platform key for
// staff), and codelang by a Go keyword check (ml_tools_llm.go).
//
// Trust boundary: every learner-evidence field (attempts, active days, study
// timestamps) is read from the database for the signed-in owner. A client can
// only send the per-module keys allow-listed below, so it can neither score
// another account nor feed a model invented history. plan_pacing takes the
// learner's own session values because the server holds no such record.

const (
	maxMLInsightBody      = 64 << 10
	maxMLToolBody         = 64 << 10
	maxMLStaffBody        = 256 << 10
	mlInsightBudget       = 3 * time.Second
	mlStaffBudget         = 20 * time.Second
	mlEvidenceAttempts    = 1000
	mlEvidenceSubmissions = 1000
	mlAccountPool         = 500
	mlStudyTimestamps     = 500
	mlAnomalyMinDays      = 14
	mlAnomalyMaxDays      = 365
	mlAnomalyDefaultDay   = 90
	mlAnomalyMinPoints    = 14
)

var mlInsightModules = map[string][]string{
	"study_time":  {"tz_offset_minutes"},
	"plan_pacing": {"total_items", "completed_at", "started_at", "target_date", "today"},
}

var retiredMLInsights = map[string]bool{
	"knowledge_trace": true, "retention": true, "solve_time": true,
	"stuck": true, "streak_risk": true, "prereq_graph": true,
}

// mlToolModules: stateless utilities over text the caller supplies (not Pro),
// each answered by handleLLMOrDeterministicMLTool.
var mlToolModules = map[string][]string{
	"approach":   {"code", "lang"},
	"complexity": {"code", "lang"},
	"codelang":   {"code", "snippets"},
	"autotag":    {"text", "title", "body", "top_k"},
}

// mlStaffModules is every module the staff predict console may call raw.
var mlStaffModules = map[string]bool{
	"knowledge_trace": true, "retention": true, "solve_time": true, "stuck": true,
	"streak_risk": true, "study_time": true, "plan_pacing": true, "prereq_graph": true,
	"spellfix": true, "neardup": true, "item_analysis": true,
	"churn": true, "upgrade": true, "anomaly": true,
}

// mlAnomalyMetrics are the daily series the anomaly route builds, in order.
var mlAnomalyMetrics = []string{
	"signups", "attempts", "submissions", "active_learners", "client_errors", "feedback",
}

// padMLRawClient is the pass-through surface of *padml.Client. It is kept apart
// from PadMLClient so the many typed test stubs of that interface stay valid;
// a configured client that lacks it reads as "not configured" here.
type padMLRawClient interface {
	PredictRaw(ctx context.Context, module string, payload any) (json.RawMessage, error)
	Models(ctx context.Context) (json.RawMessage, error)
}

func (h *Handler) padMLRaw() padMLRawClient {
	if h.padML == nil || !h.padML.Available() {
		return nil
	}
	raw, _ := h.padML.(padMLRawClient)
	return raw
}

// mlAttempt is the spec's shared `attempt` object.
type mlAttempt struct {
	ProblemID string `json:"problem_id"`
	Tag       string `json:"tag"`
	Correct   bool   `json:"correct"`
	Kind      string `json:"kind"`
	CreatedAt string `json:"created_at"`
}

// mlAccountFeatures is one ACCOUNT_FEATURES row, computed by the same SQL the
// churn/upgrade trainers use (ml_gateway_repository.go).
type mlAccountFeatures struct {
	ProfileID           string
	DisplayName         string
	Email               string
	TenureDays          int
	DaysSinceLastActive int
	ActiveDays7         int
	ActiveDays30        int
	Attempts7           int
	Attempts30          int
	CorrectRate30       float64
	DistinctProblems30  int
	Submissions30       int
	Feedback90          int
	IsYearly            int
	CancelAtPeriodEnd   int
	// Cohort is set by MLNamedAccountFeatures only: which model reads the row
	// ("" when neither does). It never reaches the model payload.
	Cohort mlAccountCohort
}

func finiteOrZero(v float64) float64 {
	if math.IsNaN(v) || math.IsInf(v, 0) {
		return 0
	}
	return v
}

// mlAccountCohort selects whose ACCOUNT_FEATURES the staff routes compute.
type mlAccountCohort string

const (
	// Paying subscribers at T by billing events: churn/dataset.py PAYING_STATUSES.
	mlCohortPaying mlAccountCohort = "paying"
	// Unsubscribed accounts created or active in the 30 days before T (upgrade/dataset.py).
	mlCohortRecentFree mlAccountCohort = "recent_free"
)

// mlDailyMetrics is one UTC day of the anomaly route's series.
type mlDailyMetrics struct {
	Day    string
	Values map[string]float64
}

// mlGatewayStore is the evidence the gateway reads. *Repository implements it
// (ml_gateway_repository.go); tests substitute a fake.
type mlGatewayStore interface {
	// MLRecentAttempts returns the owner's newest `limit` attempts, oldest first.
	MLRecentAttempts(ctx context.Context, ownerID string, limit int) ([]mlAttempt, error)
	// MLRecentSubmissions returns the owner's newest `limit` code submissions as
	// attempts (kind "submission", correct = accepted), oldest first.
	MLRecentSubmissions(ctx context.Context, ownerID string, limit int) ([]mlAttempt, error)
	// MLActiveDays returns the owner's distinct UTC activity days on or after
	// `since`, oldest first, as YYYY-MM-DD.
	MLActiveDays(ctx context.Context, ownerID string, since time.Time) ([]string, error)
	// MLStudyTimestamps returns the owner's newest `limit` learning-event times
	// (attempts, submissions, activity stamps; study_time/dataset.py's sources),
	// oldest first, as RFC 3339 UTC.
	MLStudyTimestamps(ctx context.Context, ownerID string, limit int) ([]string, error)
	// MLAccountFeatures returns ACCOUNT_FEATURES as of `asOf` for up to `limit`
	// accounts of the cohort.
	MLAccountFeatures(ctx context.Context, cohort mlAccountCohort, asOf time.Time, limit int) ([]mlAccountFeatures, error)
	// MLNamedAccountFeatures returns ACCOUNT_FEATURES as of `asOf` for the
	// named accounts that pass the trainers' exclusions (no anonymous, test or
	// staff accounts), each with the Cohort whose model scores it.
	MLNamedAccountFeatures(ctx context.Context, profileIDs []string, asOf time.Time) ([]mlAccountFeatures, error)
	// MLDailyMetrics returns one row per UTC day in [from, to], every
	// mlAnomalyMetrics value filled (0 on a quiet day).
	MLDailyMetrics(ctx context.Context, from, to time.Time) ([]mlDailyMetrics, error)
}

func (h *Handler) mlStore() (mlGatewayStore, bool) {
	store, ok := h.repo.(mlGatewayStore)
	return store, ok
}

// --- gates -------------------------------------------------------------------

// mlStaffProfile admits the admin tier (the platform owner or a granted
// admin). The models inventory and the raw predict console read no account
// data, but they spend model capacity on arbitrary payloads.
func (h *Handler) mlStaffProfile(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	p, ok := h.ownerProfile(w, r)
	if !ok {
		return nil, false
	}
	if !p.IsAdminTier() {
		httputil.WriteErr(w, http.StatusForbidden, "admin required")
		return nil, false
	}
	return p, true
}

// mlOwnerProfile admits the platform owner only. Churn and upgrade rank named
// accounts by subscription state, and the anomaly series are platform growth
// numbers: the same reach as the Revenue module (profile.CanViewBilling), which
// is never delegable to a granted admin.
func (h *Handler) mlOwnerProfile(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	p, ok := h.ownerProfile(w, r)
	if !ok {
		return nil, false
	}
	if !p.IsPlatformOwner() {
		httputil.WriteErr(w, http.StatusForbidden, "platform owner required")
		return nil, false
	}
	return p, true
}

// --- envelope ----------------------------------------------------------------

func privateNoStore(w http.ResponseWriter) {
	w.Header().Set("Cache-Control", "private, no-store")
	w.Header().Set("Pragma", "no-cache")
}

func writeMLUnavailable(w http.ResponseWriter, reason string) {
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"available": false, "reason": reason})
}

func writeMLResult(w http.ResponseWriter, module string, result json.RawMessage) {
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"available": true,
		"module":    module,
		"result":    result,
	})
}

// mlFailureReason turns a pad error into the envelope's public reason. The
// error itself only names a status (padml keeps response bodies out of it), so
// logging it cannot leak learner input either.
func mlFailureReason(err error) string {
	var status *padml.StatusError
	switch {
	case errors.Is(err, padml.ErrCapabilityRetired),
		errors.As(err, &status) && status.Status == http.StatusGone:
		return "local model capability retired"
	case errors.Is(err, padml.ErrNotConfigured):
		return "pad ML service not configured"
	case errors.Is(err, padml.ErrOverloaded):
		return "model service busy"
	case errors.Is(err, context.DeadlineExceeded):
		return "model timed out"
	case errors.As(err, &status) && status.Status == http.StatusNotFound:
		return "model not deployed"
	case errors.As(err, &status) && status.Status == http.StatusConflict:
		// No trained artifact, or none that passed promotion (beat its
		// baseline on real data) yet.
		return "model not trained yet"
	case errors.As(err, &status) && (status.Status == http.StatusUnprocessableEntity || status.Status == http.StatusBadRequest):
		return "model rejected the input"
	default:
		return "model unavailable"
	}
}

func mlFailureLevel(err error) slog.Level {
	var status *padml.StatusError
	if errors.Is(err, padml.ErrCapabilityRetired) ||
		errors.As(err, &status) && (status.Status == http.StatusConflict || status.Status == http.StatusGone) {
		return slog.LevelDebug
	}
	return slog.LevelWarn
}

func logMLFailure(ctx context.Context, message string, err error, attrs ...any) {
	slog.Log(ctx, mlFailureLevel(err), message, append(attrs, "error", err)...)
}

// withMLBudget bounds one gateway call. Learner calls shed load (fail fast when
// this replica's predict slots are full) like every other optional Learn ML
// path; staff calls queue for a slot inside their longer budget.
func withMLBudget(ctx context.Context, budget time.Duration, shed bool) (context.Context, context.CancelFunc) {
	if ctx == nil {
		ctx = context.Background()
	}
	var out context.Context
	var cancel context.CancelFunc
	if deadline, ok := ctx.Deadline(); ok && time.Until(deadline) < budget {
		out, cancel = context.WithCancel(ctx)
	} else {
		out, cancel = context.WithTimeout(ctx, budget)
	}
	if shed {
		out = padml.WithLoadShedding(out)
	}
	return out, cancel
}

func (h *Handler) callPadML(
	ctx context.Context, client padMLRawClient, module string, payload any, budget time.Duration, shed bool,
) (json.RawMessage, error) {
	mlCtx, cancel := withMLBudget(ctx, budget, shed)
	defer cancel()
	return client.PredictRaw(mlCtx, module, payload)
}

// decodeMLObject reads an optional JSON object body. An empty body is {}.
func decodeMLObject(w http.ResponseWriter, r *http.Request, limit int64) (map[string]json.RawMessage, bool) {
	r.Body = http.MaxBytesReader(w, r.Body, limit)
	var body map[string]json.RawMessage
	if !decodeOptional(w, r, &body) {
		return nil, false
	}
	if body == nil {
		body = map[string]json.RawMessage{}
	}
	return body, true
}

// allowMLKeys copies the allow-listed keys of body into a fresh payload. A key
// sent as JSON null is treated as absent so the predictor applies its default.
func allowMLKeys(body map[string]json.RawMessage, keys []string) map[string]any {
	out := make(map[string]any, len(keys)+2)
	for _, key := range keys {
		value, ok := body[key]
		if !ok || bytes.Equal(bytes.TrimSpace(value), []byte("null")) {
			continue
		}
		out[key] = value
	}
	return out
}

// jsonInt reads a whole JSON number (5 or 5.0); anything else is not an int.
func jsonInt(raw json.RawMessage) (int, bool) {
	if len(raw) == 0 {
		return 0, false
	}
	var value float64
	if err := json.Unmarshal(raw, &value); err != nil || math.IsNaN(value) || math.IsInf(value, 0) {
		return 0, false
	}
	if value != math.Trunc(value) || math.Abs(value) > 1e9 {
		return 0, false
	}
	return int(value), true
}

func clampInt(v, lo, hi int) int {
	if v < lo {
		return lo
	}
	if v > hi {
		return hi
	}
	return v
}
