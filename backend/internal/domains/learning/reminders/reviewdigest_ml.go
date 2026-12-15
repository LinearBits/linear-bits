package reminders

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"math"
	"net/http"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
	"github.com/LinearBits/linear-bits/shared/padml"
)

const (
	moduleStudyTime             = "study_time"
	reviewDigestStudyTimestamps = 500

	// Soft budget for one learner's evidence read plus predict call. Calls shed
	// load (padml.WithLoadShedding), so a full predict pool fails fast instead
	// of queueing next to learner-facing requests.
	reviewDigestMLCallBudget = 2 * time.Second
	// Per pass: wall time spent on timing advice, and Pad calls made.
	reviewDigestMLPassBudget = 20 * time.Second
	reviewDigestMLMaxCalls   = 100

	// study_time's confidence is the share of its estimate that comes from the
	// learner's own sessions (n / (n + alpha)). Below half the hour is mostly the
	// population prior, and the window's first tick is at least as good.
	studyTimeMinConfidence = 0.5

	// Plans are per learner-local day; older ones are dropped each pass.
	reviewDigestPlanRetention = 48 * time.Hour
)

// ReviewDigestPad is the slice of *padml.Client the review digest uses.
type ReviewDigestPad interface {
	Available() bool
	PredictRaw(ctx context.Context, module string, payload any) (json.RawMessage, error)
}

// ReviewDigestEvidence loads one learner's study timestamps.
type ReviewDigestEvidence interface {
	MLStudyTimestamps(ctx context.Context, ownerID string, limit int) ([]string, error)
}

// ConfigureStudyTime adds timing advice inside the learner's send window.
// A nil Pad or evidence source leaves the default schedule.
func (w *ReviewDigestWorker) ConfigureStudyTime(pad ReviewDigestPad, evidence ReviewDigestEvidence) {
	if w == nil {
		return
	}
	w.ml = newReviewDigestAdvisor(pad, evidence)
}

// reviewDigestPlan records the timing advice for one learner's local day.
type reviewDigestPlan struct {
	day time.Time
	// sendHour is the local hour the digest waits for, or -1 for the
	// window's first tick.
	sendHour int
}

// reviewDigestAdvisor outlives passes: its plans let a held learner wait for
// their hour on later ticks without another Pad call or Signal query. The
// worker runs passes one at a time, so it needs no lock.
type reviewDigestAdvisor struct {
	pad        ReviewDigestPad
	evidence   ReviewDigestEvidence
	clock      func() time.Time
	callBudget time.Duration
	passBudget time.Duration
	maxCalls   int
	plans      map[string]reviewDigestPlan
}

func newReviewDigestAdvisor(pad ReviewDigestPad, evidence ReviewDigestEvidence) *reviewDigestAdvisor {
	if pad == nil || evidence == nil {
		return nil
	}
	return &reviewDigestAdvisor{
		pad:        pad,
		evidence:   evidence,
		clock:      time.Now,
		callBudget: reviewDigestMLCallBudget,
		passBudget: reviewDigestMLPassBudget,
		maxCalls:   reviewDigestMLMaxCalls,
		plans:      map[string]reviewDigestPlan{},
	}
}

// reviewDigestMLPass tracks the budget and outcomes of a sweep's timing
// advice. A nil pass uses the default schedule.
type reviewDigestMLPass struct {
	advisor *reviewDigestAdvisor
	stopped string
	spent   time.Duration

	calls    int
	skipped  int
	failures int
	shifted  int
	held     int
}

func (a *reviewDigestAdvisor) beginPass(now time.Time) *reviewDigestMLPass {
	if a == nil {
		return nil
	}
	for key, plan := range a.plans {
		if now.Sub(plan.day) > reviewDigestPlanRetention {
			delete(a.plans, key)
		}
	}
	pass := &reviewDigestMLPass{advisor: a}
	if !a.pad.Available() {
		pass.stopped = "pad_unconfigured"
	}
	return pass
}

func reviewDigestPlanKey(profileID string, localDate time.Time) string {
	return profileID + "|" + localDate.Format(time.DateOnly)
}

// waiting reports whether an earlier tick held this learner for a later hour
// of today's window.
func (p *reviewDigestMLPass) waiting(profileID string, localDate, localNow time.Time) bool {
	if p == nil {
		return false
	}
	plan, ok := p.advisor.plans[reviewDigestPlanKey(profileID, localDate)]
	if ok && plan.sendHour > localNow.Hour() {
		p.held++
		return true
	}
	return false
}

// hold reports whether this learner's digest should wait for a later tick of
// today's window, consulting study_time once per learner per local day.
func (p *reviewDigestMLPass) hold(
	ctx context.Context,
	recipient reminderSettings,
	localDate, localNow time.Time,
	cfg reviewDigestConfig,
) bool {
	if p == nil {
		return false
	}
	key := reviewDigestPlanKey(recipient.ProfileID, localDate)
	plan, known := p.advisor.plans[key]
	if !known {
		hour, ok := p.scoreStudyHour(ctx, recipient.ProfileID, localNow)
		if !ok {
			return false
		}
		plan = reviewDigestPlan{day: localDate, sendHour: studyHourTarget(hour, recipient, cfg)}
		p.advisor.plans[key] = plan
		if plan.sendHour >= 0 {
			p.shifted++
		}
	}
	if plan.sendHour < 0 || localNow.Hour() >= plan.sendHour {
		return false
	}
	p.held++
	return true
}

// studyHourTarget turns study_time's local hour into the hour the digest
// waits for, or -1 to keep the window's first tick. The hour is clamped into
// [DeliveryHour, DeliveryHour+WindowHours-1] — never earlier than today, never
// past the window's last full hour of ticks, never across local midnight — and
// dropped when any minute of it falls in the learner's quiet hours or those
// cannot be read.
func studyHourTarget(hour int, recipient reminderSettings, cfg reviewDigestConfig) int {
	if hour < 0 || hour > 23 {
		return -1
	}
	first := cfg.DeliveryHour
	last := cfg.DeliveryHour + cfg.WindowHours - 1
	target := min(max(hour, first), last)
	if target <= first || quietDuringHour(target, recipient.QuietHoursStart, recipient.QuietHoursEnd) {
		return -1
	}
	return target
}

func quietDuringHour(hour int, quietStart, quietEnd string) bool {
	if quietStart == "" && quietEnd == "" {
		return false
	}
	start, err := notificationemail.ParseClockMinute(quietStart)
	if err != nil {
		return true
	}
	end, err := notificationemail.ParseClockMinute(quietEnd)
	if err != nil || start == end {
		return true
	}
	for minute := hour * 60; minute < (hour+1)*60; minute++ {
		if notificationemail.InQuietMinute(minute, start, end) {
			return true
		}
	}
	return false
}

// scoreStudyHour returns study_time's local reminder hour, or -1 when the
// answer is not usable for this learner (no evidence, low confidence, a
// refusal). ok is false when the learner can still be consulted on a later pass.
func (p *reviewDigestMLPass) scoreStudyHour(
	ctx context.Context, profileID string, localNow time.Time,
) (hour int, ok bool) {
	if !p.admit() {
		return -1, false
	}
	callCtx, done := p.begin(ctx)
	defer done()
	stamps, err := p.advisor.evidence.MLStudyTimestamps(callCtx, profileID, reviewDigestStudyTimestamps)
	if err != nil {
		p.evidenceFailed(err)
		return -1, false
	}
	if len(stamps) == 0 {
		return -1, true
	}
	_, offsetSeconds := localNow.Zone()
	raw, outcome := p.predict(callCtx, map[string]any{
		"timestamps":        stamps,
		"tz_offset_minutes": min(max(offsetSeconds/60, -14*60), 14*60),
	})
	switch outcome {
	case mlSkipped:
		return -1, false
	case mlRefused:
		return -1, true
	}
	var out struct {
		ReminderHourLocal *int     `json:"reminder_hour_local"`
		Confidence        *float64 `json:"confidence"`
	}
	if json.Unmarshal(raw, &out) != nil || out.ReminderHourLocal == nil || out.Confidence == nil ||
		*out.ReminderHourLocal < 0 || *out.ReminderHourLocal > 23 ||
		math.IsNaN(*out.Confidence) || *out.Confidence > 1 {
		p.failures++
		return -1, true
	}
	if *out.Confidence < studyTimeMinConfidence {
		return -1, true
	}
	return *out.ReminderHourLocal, true
}

// admit checks the pass's state and budgets before seeking advice.
func (p *reviewDigestMLPass) admit() bool {
	switch {
	case p.stopped != "":
	case p.calls >= p.advisor.maxCalls:
		p.stop("call_cap")
	case p.spent >= p.advisor.passBudget:
		p.stop("pass_budget")
	default:
		return true
	}
	p.skipped++
	return false
}

// begin bounds one learner's evidence read and predict call by the per-call
// budget or what is left of the pass budget, whichever is shorter.
func (p *reviewDigestMLPass) begin(ctx context.Context) (context.Context, func()) {
	budget := min(p.advisor.callBudget, p.advisor.passBudget-p.spent)
	callCtx, cancel := context.WithTimeout(ctx, budget)
	started := p.advisor.clock()
	return callCtx, func() {
		cancel()
		p.spent += p.advisor.clock().Sub(started)
	}
}

func (p *reviewDigestMLPass) evidenceFailed(err error) {
	if errors.Is(err, context.DeadlineExceeded) {
		p.stop("timeout")
		return
	}
	p.failures++
}

type mlOutcome uint8

const (
	mlAnswered mlOutcome = iota
	// mlRefused: Pad rejected this learner's input (400/422). Other
	// learners may still be scored.
	mlRefused
	// mlSkipped: the module or the service is out for the rest of the pass.
	mlSkipped
)

func (p *reviewDigestMLPass) predict(
	ctx context.Context, payload map[string]any,
) (json.RawMessage, mlOutcome) {
	p.calls++
	raw, err := p.advisor.pad.PredictRaw(padml.WithLoadShedding(ctx), moduleStudyTime, payload)
	if err == nil {
		return raw, mlAnswered
	}
	var status *padml.StatusError
	switch {
	case errors.As(err, &status) &&
		(status.Status == http.StatusNotFound || status.Status == http.StatusConflict):
		p.stop("module_unavailable")
	case errors.As(err, &status) &&
		(status.Status == http.StatusBadRequest || status.Status == http.StatusUnprocessableEntity):
		p.failures++
		return nil, mlRefused
	case errors.Is(err, padml.ErrNotConfigured):
		p.stop("pad_unconfigured")
	case errors.Is(err, padml.ErrOverloaded):
		p.stop("overloaded")
	case errors.Is(err, context.DeadlineExceeded):
		p.stop("timeout")
	default:
		p.stop("unavailable")
	}
	return nil, mlSkipped
}

func (p *reviewDigestMLPass) stop(reason string) {
	if p.stopped == "" {
		p.stopped = reason
	}
}

// logSummary logs timing advice passes at Info and idle passes at Debug.
func (p *reviewDigestMLPass) logSummary(ctx context.Context) {
	if p == nil {
		return
	}
	state := p.stopped
	if state == "" {
		state = "ok"
	}
	level := slog.LevelInfo
	if p.calls == 0 && p.held == 0 && p.skipped == 0 && p.failures == 0 {
		level = slog.LevelDebug
	}
	slog.Log(ctx, level, "notificationemail: review digest timing pass",
		"state", state,
		"padCalls", p.calls,
		"spentMs", p.spent.Milliseconds(),
		"shifted", p.shifted,
		"held", p.held,
		"skipped", p.skipped,
		"failures", p.failures,
	)
}
