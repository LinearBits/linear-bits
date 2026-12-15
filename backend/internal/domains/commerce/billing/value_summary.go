package billing

import (
	"context"
	"fmt"
	"math"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// BillingValueMetrics summarizes a member's real progress across LinearBits
// so upgrade and switch-to-annual prompts reflect concrete value earned (#19).
type BillingValueMetrics struct {
	TrackedApplications int `json:"trackedApplications"`
	InterviewingCount   int `json:"interviewingCount"`
	OffersCount         int `json:"offersCount"`
	ResumesCount        int `json:"resumesCount"`
	SolvedProblems      int `json:"solvedProblems"`
	MasteredProblems    int `json:"masteredProblems"`
	DueReviews          int `json:"dueReviews"`
	BestStreakDays      int `json:"bestStreakDays"`
	ActiveDays30        int `json:"activeDays30"`
	MistakeJournalCount int `json:"mistakeJournalCount"`
}

// BillingPlanComparison exposes monthly vs. annual pricing & break-even math.
type BillingPlanComparison struct {
	Currency           string `json:"currency"`
	MonthlyCents       int    `json:"monthlyCents"`
	AnnualCents        int    `json:"annualCents"`
	AnnualSavingsCents int    `json:"annualSavingsCents"`
	SavingsPct         int    `json:"savingsPct"`
	BreakEvenMonths    int    `json:"breakEvenMonths"`
}

// ValueSummaryStore reads the learning half of the metrics.
type ValueSummaryStore interface {
	QueryBillingValueMetrics(ctx context.Context, profileID string) (BillingValueMetrics, error)
}

// JobsProgress is a member's Jobs progress for the value prompts.
type JobsProgress struct {
	TrackedApplications int
	Interviewing        int
	Offers              int
	Resumes             int
}

// JobsProgressSource reads JobsProgress from the Jobs module. Unset when Jobs
// is not mounted, and the Jobs metrics then stay zero.
type JobsProgressSource interface {
	JobsProgress(ctx context.Context, profileID string) (JobsProgress, error)
}

// SetJobsProgress wires the Jobs half of the value summary.
func (h *Handler) SetJobsProgress(source JobsProgressSource) {
	h.jobsProgress = source
}

func (r *Repository) QueryBillingValueMetrics(ctx context.Context, profileID string) (BillingValueMetrics, error) {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return BillingValueMetrics{}, err
	}
	var m BillingValueMetrics
	if err := r.db.Pool().QueryRow(ctx, `
select
  count(*) filter (where correct > 0)::int,
  count(*) filter (where mastered)::int,
  coalesce((select max(run_length)::int from (
    select count(*) as run_length from (
      select day - row_number() over (order by day)::int as run_key
      from (select distinct day from public.learning_activity_days
            where profile_id = $1 and day <= current_date) activity
    ) grouped_days group by run_key
  ) runs), 0)
from public.problem_progress
where profile_id = $1`, pid).Scan(&m.SolvedProblems, &m.MasteredProblems, &m.BestStreakDays); err != nil {
		return BillingValueMetrics{}, err
	}

	if err := r.db.Pool().QueryRow(ctx, `
select count(*)::int from public.review_schedule where profile_id = $1 and due <= now()`, pid).Scan(&m.DueReviews); err != nil {
		return BillingValueMetrics{}, err
	}

	if err := r.db.Pool().QueryRow(ctx, `
select count(distinct day)::int from public.learning_activity_days where profile_id = $1 and day >= current_date - 29 and day <= current_date`, pid).Scan(&m.ActiveDays30); err != nil {
		return BillingValueMetrics{}, err
	}

	if err := r.db.Pool().QueryRow(ctx, `
select count(*)::int from public.learning_mistake_journal where profile_id = $1 and resolved_at is null`, pid).Scan(&m.MistakeJournalCount); err != nil {
		return BillingValueMetrics{}, err
	}

	return m, nil
}

func buildBillingPlanComparison(monthlyCents, annualCents int, currency string) BillingPlanComparison {
	if currency == "" {
		currency = "usd"
	}
	comp := BillingPlanComparison{
		Currency:     currency,
		MonthlyCents: monthlyCents,
		AnnualCents:  annualCents,
	}
	if monthlyCents > 0 && annualCents > 0 && monthlyCents*12 > annualCents {
		comp.AnnualSavingsCents = monthlyCents*12 - annualCents
		comp.SavingsPct = int(math.Round(float64(comp.AnnualSavingsCents) * 100.0 / float64(monthlyCents*12)))
		comp.BreakEvenMonths = (annualCents + monthlyCents - 1) / monthlyCents
	}
	return comp
}

// noActivityValueHighlight is the value card's line before a member has any
// activity to quote. It names what Pro adds over Free: the learning library is
// free for everyone, and saving it to the account is the Pro benefit (migration
// 20261122070000_saved_learning_requires_pro).
const noActivityValueHighlight = "Pro saves your progress, notes, and plans to your account on every device, and adds hosted code runs, AI coaching, and managed AI Apply."

func buildValueHighlights(m BillingValueMetrics) []string {
	highlights := make([]string, 0, 4)
	if m.SolvedProblems > 0 {
		highlights = append(highlights, fmt.Sprintf("%d coding & design problems solved (%d mastered)", m.SolvedProblems, m.MasteredProblems))
	}
	if m.TrackedApplications > 0 {
		highlights = append(highlights, fmt.Sprintf("%d tracked applications & %d resume(s) in your workspace", m.TrackedApplications, m.ResumesCount))
	}
	if m.DueReviews > 0 {
		highlights = append(highlights, fmt.Sprintf("%d spaced-repetition card(s) ready in your FSRS queue", m.DueReviews))
	}
	if m.MistakeJournalCount > 0 {
		highlights = append(highlights, fmt.Sprintf("%d mistake-journal item(s) tracked for targeted mastery", m.MistakeJournalCount))
	}
	if len(highlights) == 0 {
		highlights = append(highlights, noActivityValueHighlight)
	}
	return highlights
}

// handleBillingValueSummary serves GET /api/billing/value-summary (#19).
// Returns real account investment metrics alongside monthly vs annual savings math.
func (h *Handler) handleBillingValueSummary(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	p, code, msg := h.requireSignedIn(r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}

	var metrics BillingValueMetrics
	if store, ok := h.repo.(ValueSummaryStore); ok {
		queried, err := store.QueryBillingValueMetrics(ctx, p.ID)
		if err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "workspace metrics unavailable")
			return
		}
		metrics = queried
	}
	if h.jobsProgress != nil {
		jobs, err := h.jobsProgress.JobsProgress(ctx, p.ID)
		if err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "workspace metrics unavailable")
			return
		}
		metrics.TrackedApplications, metrics.InterviewingCount = jobs.TrackedApplications, jobs.Interviewing
		metrics.OffersCount, metrics.ResumesCount = jobs.Offers, jobs.Resumes
	}

	planID := PlanFree
	if state, err := h.repo.GetByProfileID(ctx, p.ID); err == nil && state != nil {
		planID = EffectivePlanIDAt(state.PlanID, state.SubscriptionStatus, state.CurrentPeriodEnd, time.Now().UTC())
	}

	monthlyCents, annualCents, currency := 1700, 0, "usd"
	if h.engine != nil && h.engine.Registry != nil {
		if cat, err := h.engine.Registry.Catalog(ctx); err == nil {
			book := h.pricingContext(r).PriceBook
			for _, plan := range cat.Plans {
				if plan.ID != PlanPro || !h.planCheckoutPriceAvailableForBook(plan, IntervalMonth, book) {
					continue
				}
				month, _ := plan.PriceForBook(IntervalMonth, book)
				monthlyCents, currency = month.PriceCents, month.Currency
				if h.planCheckoutPriceAvailableForBook(plan, IntervalYear, book) {
					year, _ := plan.PriceForBook(IntervalYear, book)
					if strings.EqualFold(month.Currency, year.Currency) {
						annualCents = year.PriceCents
					}
				}
				break
			}
		}
	}

	setBillingRegionalCatalogCache(w)
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"planId":     planID,
		"metrics":    metrics,
		"pricing":    buildBillingPlanComparison(monthlyCents, annualCents, currency),
		"highlights": buildValueHighlights(metrics),
	})
}
