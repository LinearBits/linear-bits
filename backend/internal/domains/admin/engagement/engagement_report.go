package engagement

import (
	"fmt"
	"net/http"
	"time"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

type engagementWindow struct {
	Period       string    `json:"period"`
	From         time.Time `json:"from"`
	To           time.Time `json:"to"`
	PreviousFrom time.Time `json:"previousFrom"`
	PreviousTo   time.Time `json:"previousTo"`
	ProblemID    string    `json:"problemId,omitempty"`
	Pattern      string    `json:"pattern,omitempty"`
	PlanID       string    `json:"planId,omitempty"`
}

func parseEngagementWindow(r *http.Request, now time.Time) (engagementWindow, error) {
	to := now.UTC()
	period := r.URL.Query().Get("period")
	if period == "" {
		period = "weekly"
	}
	w := engagementWindow{Period: period, To: to}
	switch period {
	case "daily":
		w.From = to.Add(-24 * time.Hour)
	case "weekly":
		w.From = to.Add(-7 * 24 * time.Hour)
	case "monthly":
		w.From = to.Add(-30 * 24 * time.Hour)
	case "custom":
		from, err := time.Parse("2006-01-02", r.URL.Query().Get("from"))
		if err != nil {
			return w, fmt.Errorf("from must be YYYY-MM-DD")
		}
		through, err := time.Parse("2006-01-02", r.URL.Query().Get("to"))
		if err != nil {
			return w, fmt.Errorf("to must be YYYY-MM-DD")
		}
		w.From, w.To = from, through.AddDate(0, 0, 1)
		if !w.From.Before(w.To) || w.To.After(now.UTC().Add(24*time.Hour)) || w.To.Sub(w.From) > 90*24*time.Hour {
			return w, fmt.Errorf("custom range must be 1 to 90 days and cannot be in the future")
		}
	default:
		return w, fmt.Errorf("period must be daily, weekly, monthly, or custom")
	}
	for _, field := range []struct {
		key   string
		value *string
	}{
		{"problem", &w.ProblemID}, {"pattern", &w.Pattern}, {"plan", &w.PlanID},
	} {
		*field.value = r.URL.Query().Get(field.key)
		if field.key == "pattern" {
			if !validEngagementSlug(*field.value, 80) {
				return w, fmt.Errorf("invalid pattern filter")
			}
		} else if !validEngagementID(*field.value) {
			return w, fmt.Errorf("invalid %s filter", field.key)
		}
	}
	w.PreviousTo = w.From
	w.PreviousFrom = w.From.Add(-w.To.Sub(w.From))
	return w, nil
}

type engagementOverview struct {
	RegisteredUsers          int     `json:"registeredUsers"`
	NewUsers                 int     `json:"newUsers"`
	PreviousNewUsers         int     `json:"previousNewUsers"`
	ActiveUsers              int     `json:"activeUsers"`
	ConsentedActiveUsers     int     `json:"consentedActiveUsers"`
	PreviousActiveUsers      int     `json:"previousActiveUsers"`
	ReturningUsers           int     `json:"returningUsers"`
	DAU                      int     `json:"dau"`
	WAU                      int     `json:"wau"`
	MAU                      int     `json:"mau"`
	Sessions                 int     `json:"sessions"`
	ObservedSessionMinutes   float64 `json:"observedSessionMinutes"`
	Logins                   int     `json:"logins"`
	RetainedUsers            int     `json:"retainedUsers"`
	InactiveUsers30D         int     `json:"inactiveUsers30d"`
	ConsistentPracticeUsers  int     `json:"consistentPracticeUsers"`
	SignupReturners          int     `json:"signupReturners"`
	SessionsPerConsentedUser float64 `json:"sessionsPerConsentedUser"`
	LoginsPerConsentedUser   float64 `json:"loginsPerConsentedUser"`
}

type engagementEventCount struct {
	Name     string `json:"name"`
	Feature  string `json:"feature"`
	Action   string `json:"action"`
	Outcome  string `json:"outcome"`
	Uses     int    `json:"uses"`
	Users    int    `json:"users"`
	Sessions int    `json:"sessions"`
}

type engagementFeatureCount struct {
	Name             string `json:"name"`
	Action           string `json:"action"`
	Uses             int    `json:"uses"`
	Users            int    `json:"users"`
	EligibleUsers    int    `json:"eligibleUsers"`
	EligibleAdopters int    `json:"eligibleAdopters"`
}

type engagementProblem struct {
	ID               string `json:"id"`
	Opens            int    `json:"opens"`
	UniqueVisitors   int    `json:"uniqueVisitors"`
	Attempts         int    `json:"attempts"`
	ReportedPasses   int    `json:"reportedPasses"`
	FailedAttempts   int    `json:"failedAttempts"`
	VerifiedSolves   int    `json:"verifiedSolves"`
	RevisitUsers     int    `json:"revisitUsers"`
	CompletedOpeners int    `json:"completedOpeners"`
	MaturedOpeners   int    `json:"maturedOpeners"`
	AbandonedOpeners int    `json:"abandonedOpeners"`
}

type engagementRoom struct {
	ID                      string `json:"id"`
	SceneID                 string `json:"sceneId"`
	Visits                  int    `json:"visits"`
	UniqueVisitors          int    `json:"uniqueVisitors"`
	RepeatVisits            int    `json:"repeatVisits"`
	Interactions            int    `json:"interactions"`
	CodingAfterRoomUsers    int    `json:"codingAfterRoomUsers"`
	VerifiedSolvesAfterRoom int    `json:"verifiedSolvesAfterRoom"`
}

type engagementPlan struct {
	ID                      string  `json:"id"`
	Title                   string  `json:"title"`
	Views                   int     `json:"views"`
	Viewers                 int     `json:"viewers"`
	DetailViews             int     `json:"detailViews"`
	Starts                  int     `json:"starts"`
	ActiveFollowers         int     `json:"activeFollowers"`
	Completions             int     `json:"completions"`
	CompletedItems          int     `json:"completedItems"`
	VerifiedPlanProblems    int     `json:"verifiedPlanProblems"`
	AverageProgressPct      float64 `json:"averageProgressPct"`
	AbandonedFollowers      int     `json:"abandonedFollowers"`
	Users                   int     `json:"users"`
	RunStarts               int     `json:"runStarts"`
	RunFinishes             int     `json:"runFinishes"`
	ItemCompletionsInPeriod int     `json:"itemCompletionsInPeriod"`
	ReturningFollowers      int     `json:"returningFollowers"`
}

type engagementPattern struct {
	ID       string `json:"id"`
	Users    int    `json:"users"`
	Opens    int    `json:"opens"`
	Attempts int    `json:"attempts"`
}

type engagementNavigation struct {
	From  string `json:"from"`
	To    string `json:"to"`
	Users int    `json:"users"`
	Moves int    `json:"moves"`
}

type engagementScheduling struct {
	BookingsCreated       int `json:"bookingsCreated"`
	BookingsCompleted     int `json:"bookingsCompleted"`
	BookingsDue           int `json:"bookingsDue"`
	BookingsCanceled      int `json:"bookingsCanceled"`
	NoShows               int `json:"noShows"`
	UpcomingConfirmed     int `json:"upcomingConfirmed"`
	UniqueKnownBookers    int `json:"uniqueKnownBookers"`
	ReturningKnownBookers int `json:"returningKnownBookers"`
}

type engagementReport struct {
	Window           engagementWindow              `json:"window"`
	Overview         engagementOverview            `json:"overview"`
	Trends           engagementTrends              `json:"trends"`
	Events           []engagementEventCount        `json:"events"`
	Features         []engagementFeatureCount      `json:"features"`
	FeatureJourneys  []engagementFeatureJourney    `json:"featureJourneys"`
	FeatureResources []engagementFeatureResource   `json:"featureResources"`
	Problems         []engagementProblem           `json:"problems"`
	Coding           engagementCoding              `json:"coding"`
	Rooms            []engagementRoom              `json:"rooms"`
	Plans            []engagementPlan              `json:"plans"`
	Patterns         []engagementPattern           `json:"patterns"`
	Navigation       []engagementNavigation        `json:"navigation"`
	Sections         []engagementSection           `json:"sections"`
	NavigationPaths  []engagementPath              `json:"navigationPaths"`
	Scheduling       engagementScheduling          `json:"scheduling"`
	Collaboration    engagementSessionMetrics      `json:"collaboration"`
	Interviews       engagementSessionMetrics      `json:"interviews"`
	Email            engagementEmailMetrics        `json:"email"`
	Feedback         feedbackAnalysis              `json:"feedback"`
	Monetization     engagementMonetizationMetrics `json:"monetization"`
	Telemetry        engagementTelemetryMetrics    `json:"telemetry"`
	Daily            []engagementDay               `json:"daily"`
	Funnel           []engagementFunnelStep        `json:"funnel"`
	Cohorts          []engagementCohort            `json:"cohorts"`
	Definitions      map[string]string             `json:"definitions"`
}

func (h *Handler) handleEngagementReport(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.engagementReader(w, r); !ok {
		return
	}
	window, err := parseEngagementWindow(r, time.Now())
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	report, err := h.queryEngagementReport(r.Context(), window)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "analytics unavailable")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, report)
}
